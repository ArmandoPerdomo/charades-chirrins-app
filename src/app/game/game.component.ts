import {Component, ElementRef, DoCheck, HostListener, inject, OnDestroy, OnInit, ViewChild, ChangeDetectionStrategy} from '@angular/core';
import {CommonModule} from "@angular/common";
import {WordsService} from "../words.service";
import {musicTempo, SoundService} from "../sound.service";
import {NARRATION, NarratorService} from "../narrator.service";
import {RouletteComponent} from "../roulette/roulette.component";
import {Moment, Note} from "../theme/moment";
import {ReactionComponent} from "../theme/reaction.component";
import {PipsComponent} from "../theme/pips.component";
import {SceneComponent} from "../theme/scene.component";
import {TallyComponent} from "../theme/tally.component";
import {Answer, ARROWS, swipeAnswer} from "../device/controls";
import {DeviceService} from "../device/device.service";
import {focused, keepsArrow, moveFocus} from "../device/focus";
import {THEMES} from "../theme/themes";
import {ThemeService} from "../theme/theme.service";
import {WordCardComponent} from "../theme/word-card.component";
import {initials, loadRoster, nextColor, racePosition, saveRoster} from "./team";
import {Achievement, achievements, impossibleWords, TurnRecord} from "./summary";
import {championRanking, clearHistory, GameRecord, loadHistory, recordGame} from "./history";
import {buildCustom, CUSTOM_MIN_WORDS, CUSTOM_PREFIX, loadCustom, saveCustom} from "../custom-categories";
import {ACTING_STYLES, ActingMode, actingMode, categoryBlock, ligaditoExclusions, modesInGame, PER_LAP} from "./acting";
import {FormBuilder, FormGroup, FormsModule, ReactiveFormsModule} from "@angular/forms";
import {v4 as uuidv4} from 'uuid';
import {map, Observable, Subscription, takeWhile, timer} from "rxjs";
import {shuffle} from "../array.utils";
import Swal from 'sweetalert2';
import {
  activeRules, canPass, CHALLENGES, pickChallenge, RULE_INFO, RuleInfo, RuleInfoKey, baseSeconds, isLightning, DUEL_SECONDS, duelWinners, comebackSeconds, COMEBACK_SECONDS, COUNTDOWN_SECONDS, GameConfig, hitPoints, LAP_OPTIONS, loadConfig,
  PASS_LIMIT, passPoints, rollBomb, ROUND_OPTIONS, saveConfig, STREAK_FROM
} from './game-rules';

type Couple = { id: string; name: string; members?: string; score: number; color: string; };

/** Lo que tarda la animación de colocar el teléfono en llegar a la frente. */
const PLACE_MS = 2000;
/** Lo que dura cada forma de responder que enseña el muñeco. */
const DEMO_MS = 1800;

/** Lo que espera el narrador (ms) para no hablar encima del sonido de cada momento. */
const AFTER_TIME_UP = 1000;
const AFTER_BOMB = 700;
const AFTER_WIN = 2000;

/** Nombres de equipo que se sugieren al registrar parejas. */
const TEAM_NAMES = [
  'Los Chigüires', 'Las Cachapas Locas', 'Los Tequeños', 'Los Panas', 'Las Arepas Rellenas', 'Los Morrocoyes',
  'Los Pichirres', 'Los Sifrinos', 'Los Enratonados', 'Las Hallacas', 'Los Cachicamos', 'Los Zamuros',
  'Los del Guayabo', 'Los Mamadores de Gallo', 'Las Guacamayas', 'Los Turpiales', 'Los Pelúos',
  'Las Reinas Pepiadas', 'Los Chamos', 'Los Echadores de Cuentos', 'Los Cauchos Espichaos',
  'Los del Zaperoco', 'Los Papagayos', 'Los Tostones', 'Las Cotufas', 'Las Mandocas', 'Los Bachacos', 'Los Araguatos',
  'Los Coleadores', 'Los Gaiteros', 'Los Pasapalos', 'Los Llaneros', 'Los Pirulines', 'Las Chupetas'
];

@Component({
  selector: 'app-game',
  templateUrl: './game.component.html',
  styleUrls: ['./game.component.sass'],
  providers: [WordsService],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, RouletteComponent, PipsComponent, ReactionComponent, SceneComponent, TallyComponent, WordCardComponent]
})
export class GameComponent implements DoCheck, OnInit, OnDestroy {
  /**
   * Couples pending to participate
   * */
  startingCouples: Couple[] = [];
  /**
   * Couples who participating in the game
   * */
  endingCouples: Couple[] = [];
  selectedCategory: string = '';
  words: string[] = [];
  currentCouple!: Couple | null;
  timer$!: Observable<number>;
  winner!: Couple | null;
  isCouplePlaying: boolean = false;
  roundEnded: boolean = false;
  gameStarted: boolean = false;
  form!: FormGroup;
  timerRunning: boolean = false;
  hasSelectedCategory: boolean = false;
  hasATie: boolean = false;
  categories: string[] = [];
  isPaused: boolean = false;
  pausedTimeRemaining: number = 0;
  suggestions: string[] = [];

  config: GameConfig = loadConfig();
  showConfig = false;
  lap = 1;
  /** Duración del turno actual: tiempo de ronda + ventaja, si aplica. */
  turnSeconds = this.config.roundSeconds;
  bonusSeconds = 0;
  streak = 0;
  passesUsed = 0;
  isBomb = false;
  /** Número de la cuenta regresiva en pantalla (0 = "¡YA!"); null si no hay cuenta. */
  countdown: number | null = null;
  private countdownSub?: Subscription;
  private countdownHide?: ReturnType<typeof setTimeout>;
  /** Reto del turno (índice en CHALLENGES) y si la ruleta ya terminó de girar. */
  challengeIndex: number | null = null;
  /** Reto con el que jugó el turno anterior: tampoco sale al volver a girar. */
  private previousChallenge: number | null = null;
  challengeRevealed = false;
  /** Muerte súbita en curso: ronda, tiempos de cada pareja (ms; null = no adivinó) y tabla al empatar. */
  duel: { round: number; times: Map<string, number | null>; standings: Couple[] } | null = null;
  /** Tiempo con el que se ganó la muerte súbita, en ms. */
  duelWinTime: number | null = null;
  private turnStartedAt = 0;
  /** Panel «Detalles» de una regla (null = cerrado). */
  info: RuleInfo | null = null;
  @ViewChild('infoDialog') infoDialog?: ElementRef<HTMLDialogElement>;
  @ViewChild('settingsDialog') settingsDialog?: ElementRef<HTMLDialogElement>;
  readonly THEMES = THEMES;
  readonly device = inject(DeviceService);
  /**
   * Teléfono: paso que enseña el muñeco antes de la cuenta (null = cerrado). 0 = colocarlo en la frente;
   * desde 1 sale «Empezar» y se turnan las formas de responder: tocar derecha, tocar izquierda, inclinar arriba, inclinar abajo.
   */
  placeStep: number | null = null;
  private placeSub?: Subscription;
  /** Pausa puesta por girar el teléfono: se quita sola al volver a la horizontal. */
  private pausedByTurn = false;
  /** El último toque ya respondió deslizando: que al levantar el dedo no cuente también como toque. */
  swiped = false;
  swipeStart: { x: number; y: number } | null = null;
  /** Partículas que saltan en cada acierto. */
  readonly BURST = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  /** Último acierto o pase del turno y puntos de cada acierto: alimentan las animaciones del tema. */
  moment: Moment | null = null;
  turnHits: number[] = [];
  private momentId = 0;
  /** Cómo terminó el último turno: aviso que baja un momento sobre la pantalla siguiente. */
  turnEnd: string | null = null;
  /** Historial de turnos para el resumen final. */
  private turns: TurnRecord[] = [];
  private guessedThisTurn: string[] = [];
  private bestStreak = 0;
  summary: { achievements: Achievement[]; impossible: string[] } | null = null;
  /** Salón de la fama (pantalla desde el inicio). */
  showFame = false;
  history: GameRecord[] = loadHistory();

  get ranking() {
    return championRanking(this.history);
  }

  formatDate(iso: string): string {
    return new Date(iso).toLocaleDateString('es', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  }

  async clearFame(): Promise<void> {
    const { isConfirmed } = await Swal.fire({
      icon: 'question',
      title: 'Borrar historial',
      text: 'Se borrarán todas las partidas y el ranking de campeones.',
      showCancelButton: true,
      confirmButtonText: 'Sí, borrar',
      cancelButtonText: 'Cancelar',
      customClass: { popup: 'swal-glass', confirmButton: 'swal-button-confirm', cancelButton: 'swal-button-cancel' }
    });
    if (isConfirmed) {
      clearHistory();
      this.history = [];
    }
  }
  readonly challengeTexts = CHALLENGES.map(c => c.text);
  /** Palabras pasadas en este turno; con robo, le salen primero al siguiente equipo. */
  private passedThisTurn: string[] = [];
  private carryover: { words: string[]; from: string; category: string } | null = null;
  /** Palabra heredada → equipo que la pasó. */
  private stolenFrom = new Map<string, string>();

  readonly ROUND_OPTIONS = ROUND_OPTIONS;
  readonly LAP_OPTIONS = LAP_OPTIONS;
  readonly PASS_LIMIT = PASS_LIMIT;
  readonly COMEBACK_SECONDS = COMEBACK_SECONDS;

  @HostListener('window:keydown', ['$event'])
  handleKeyDown(event: KeyboardEvent): void {
    const arrow = ARROWS[event.key];
    const inField = event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement;
    if (inField || document.querySelector('dialog[open]')) {
      if (arrow && !keepsArrow(event.target, arrow)) {
        event.preventDefault();
        moveFocus(arrow);
      } else if (event.key === 'Enter' && event.target instanceof HTMLInputElement && /radio|checkbox/.test(event.target.type)) {
        event.target.click(); // el OK del control remoto llega como Enter, que en estos campos no hace nada
      }
      return;
    }
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    // Clicker de presentación: avanzar = comenzar / acertó, retroceder = otro reto / pasar, B o punto = pausa.
    const next = key === 'ArrowRight' || key === 'PageDown';
    const back = key === 'ArrowLeft' || key === 'PageUp';
    const pause = key === 'b' || key === '.';
    if (key === 'm') {
      this.sound.toggle();
      return;
    }
    if (next || back || pause) {
      event.preventDefault();
    }
    const current = focused();
    const enter = key === 'Enter' && !current; // con un botón enfocado, Enter es suyo
    // Las flechas mueven el foco, salvo cuando son el clicker: en la ronda, o antes del turno (comenzar, otro reto) si no se está en otro botón
    const clicker = this.isCouplePlaying ? !this.isPaused
      : !!this.countdown || ((key === 'ArrowRight' || (key === 'ArrowLeft' && this.challengeIndex !== null)) && this.isReadyScreen && (!current || current.matches('.ready .btn-xl')));
    if (arrow && !clicker) {
      event.preventDefault();
      moveFocus(arrow);
      return;
    }
    if (this.isReadyScreen) {
      if ((next || enter) && this.canStartRound) this.startRound();
      if (back) this.respinChallenge();
      return;
    }
    if (!this.isCouplePlaying) {
      return;
    }
    if (pause || enter) {
      this.isPaused ? this.resumeGame() : this.pauseGame();
    } else if (this.isPaused) {
      return;
    } else if (key === 'c' || next) {
      this.correctWord();
    } else if (key === 's' || back) {
      this.passWord();
    }
  }

  /** Pantalla de "Turno de…", antes de pulsar Comenzar. */
  get isReadyScreen(): boolean {
    return !!this.currentCouple && this.hasSelectedCategory && !this.roundEnded && !this.isCouplePlaying && !this.countdown;
  }

  showInfo(key: RuleInfoKey, event?: Event) {
    event?.preventDefault(); // el botón vive dentro del interruptor: que no lo active
    this.info = RULE_INFO[key];
    this.infoDialog?.nativeElement.showModal();
  }

  closeInfo() {
    this.infoDialog?.nativeElement.close();
  }

  /** Clic en el fondo oscuro (fuera del panel) cierra. */
  onInfoBackdrop(event: MouseEvent) {
    if (event.target === this.infoDialog?.nativeElement) this.closeInfo();
  }

  /** Abrir los ajustes a mitad de ronda la pausa, para no perder tiempo. */
  openSettings() {
    this.pauseGame();
    this.settingsDialog?.nativeElement.showModal();
  }

  closeSettings() {
    this.settingsDialog?.nativeElement.close();
  }

  onSettingsBackdrop(event: MouseEvent) {
    if (event.target === this.settingsDialog?.nativeElement) this.closeSettings();
  }

  /** Tiempo que queda del turno, de 0 a 1 (1 fuera de la ronda). */
  get timeLeft(): number {
    return this.isCouplePlaying ? Math.min(1, this.pausedTimeRemaining / (this.turnSeconds * 1000)) : 1;
  }

  /** Reloj de dominó: 12 pintas para todo el turno. */
  get clockPips(): number {
    return Math.ceil(this.timeLeft * 12);
  }

  get critical(): boolean {
    return this.isCouplePlaying && !this.isPaused && this.pausedTimeRemaining <= 10000;
  }

  get hot(): boolean {
    return this.isCouplePlaying && this.config.streaks && this.streak >= STREAK_FROM;
  }

  get lightning(): boolean {
    return !this.duel && isLightning(this.config, this.lap);
  }

  /** Cómo se actúa en este turno (el desempate se juega como la primera vuelta). */
  get mode(): ActingMode {
    return actingMode(this.config.acting, this.duel ? 1 : this.lap);
  }

  get challenge(): string | null {
    return this.challengeIndex === null ? null : CHALLENGES[this.challengeIndex].text;
  }

  /** Se puede pulsar Comenzar: no hay cuenta en curso y, si hay reto, la ruleta ya paró. */
  get canStartRound(): boolean {
    return !this.countdown && (this.challengeIndex === null || this.challengeRevealed);
  }

  /** Vuelve a girar la ruleta de retos, sin límite. Mientras gira no hace nada. */
  respinChallenge() {
    if (!this.isReadyScreen || this.placeStep !== null || this.challengeIndex === null || !this.challengeRevealed) {
      return;
    }
    this.challengeIndex = pickChallenge([this.challengeIndex, this.previousChallenge], this.mode);
    this.challengeRevealed = false;
    this.narrator.stop(); // que no siga diciendo el reto descartado
  }

  /** La ruleta de retos paró. */
  challengeStopped() {
    this.challengeRevealed = true;
    if (this.challenge) {
      this.narrator.add(NARRATION.challenge(this.challenge)); // tras el anuncio del turno, sin cortarlo
    }
  }

  /** Si la palabra en pantalla la pasó el equipo anterior, su nombre. */
  get stolenWordFrom(): string | undefined {
    return this.stolenFrom.get(this.words[0]);
  }

  /** Todas las parejas ordenadas por puntos. */
  get standings(): Couple[] {
    // Set: entre vueltas la pareja actual también vuelve a estar en la cola
    const all = new Set([...this.endingCouples, ...this.startingCouples]);
    if (this.currentCouple) all.add(this.currentCouple);
    return [...all].sort((a, b) => b.score - a.score);
  }

  get canPassWord(): boolean {
    return canPass(this.config, this.passesUsed);
  }

  get activeRules(): string[] {
    return activeRules(this.config);
  }

  constructor(
    private wordsService: WordsService,
    private formBuilder: FormBuilder,
    public sound: SoundService,
    private narrator: NarratorService,
    public themes: ThemeService) {
  }

  ngOnInit(): void {
    this.refreshCategories();
    this.startingCouples = loadRoster().map(t => ({ ...t, score: 0 }));
    this.form = this.formBuilder.group({
      player1: [''],
      player2: [''],
      teamName: ['']
    });
    this.shuffleSuggestions();
  }

  /** Agrega una pareja: se llama como el equipo, o "Jugador 1 y Jugador 2" si no tiene nombre. */
  addCouple(): void {
    const { player1, player2, teamName } = this.form.value;
    const members = [player1, player2].map(p => p?.trim()).filter(Boolean).join(' y ');
    const team = teamName?.trim();
    const name = team || members;
    if (!name) {
      return;
    }
    const color = nextColor(this.startingCouples.map(c => c.color));
    this.startingCouples.push({ id: uuidv4(), name, members: team ? members : '', score: 0, color });
    saveRoster(this.startingCouples);
    this.form.reset();
    this.shuffleSuggestions();
  }

  readonly initials = initials;
  readonly racePosition = racePosition;

  shuffleSuggestions(): void {
    const used = new Set(this.startingCouples.map(c => c.name));
    this.suggestions = shuffle(TEAM_NAMES.filter(n => !used.has(n))).slice(0, 4);
  }

  useSuggestion(name: string): void {
    this.form.patchValue({ teamName: name });
  }

  async editCouple(couple: Couple): Promise<void> {
    const { value: newName } = await Swal.fire({
      title: 'Editar Pareja',
      input: 'text',
      inputLabel: 'Nuevo nombre de la pareja',
      inputValue: couple.name,
      showCancelButton: true,
      confirmButtonText: 'Guardar',
      cancelButtonText: 'Cancelar',
      inputValidator: (value) => {
        if (!value || !value.trim()) {
          return 'El nombre no puede estar vacío';
        }
        return null;
      },
      customClass: {
        popup: 'swal-glass',
        confirmButton: 'swal-button-confirm',
        cancelButton: 'swal-button-cancel'
      }
    });

    if (newName && newName.trim()) {
      couple.name = newName.trim();
      saveRoster(this.startingCouples);
    }
  }

  deleteCouple(coupleId: string): void {
    this.startingCouples = this.startingCouples.filter(c => c.id !== coupleId);
    saveRoster(this.startingCouples);
  }

  async startGame(): Promise<void> {
    if (this.startingCouples.length <= 1) {
      await Swal.fire({
        icon: 'warning',
        title: 'Atención',
        text: 'Necesitas al menos 2 parejas para comenzar el juego',
        confirmButtonText: 'Entendido',
        customClass: {
          popup: 'swal-glass'
        }
      });
      return;
    }
    saveConfig(this.config);
    shuffle(this.startingCouples);
    this.showConfig = false;
    this.lap = 1;
    this.gameStarted = true;
  }

  /** Ruleta de categoría: índice que salió (null = no está girando). */
  categoryRoll: number | null = null;

  categoryLabel(category: string): string {
    return category.startsWith(CUSTOM_PREFIX) ? category.slice(CUSTOM_PREFIX.length) : category.split('-').join(' ');
  }

  isCustom(category: string): boolean {
    return category.startsWith(CUSTOM_PREFIX);
  }

  private refreshCategories() {
    this.categories = [...this.wordsService.getCategories(), ...this.wordsService.getCustomCategories()];
    this.categoryLabels = this.categories.map(c => this.categoryLabel(c));
  }

  /** Formulario de categoría personalizada (null = cerrado). */
  customForm: { name: string; words: string; error?: string } | null = null;
  readonly CUSTOM_MIN_WORDS = CUSTOM_MIN_WORDS;

  get customWordCount(): number {
    return new Set((this.customForm?.words ?? '').split('\n').map(w => w.trim().toLowerCase()).filter(Boolean)).size;
  }

  saveCustomCategory() {
    const form = this.customForm!;
    const { category, error } = buildCustom(form.name, form.words, this.categoryLabels);
    if (!category) {
      form.error = error;
      return;
    }
    saveCustom([...loadCustom(), category]);
    this.customForm = null;
    this.refreshCategories();
  }

  deleteCustomCategory(category: string) {
    saveCustom(loadCustom().filter(c => CUSTOM_PREFIX + c.name !== category));
    this.refreshCategories();
  }

  /** Nombres para la ruleta. Arreglo fijo: si cambiara en cada detección de cambios, la ruleta se reiniciaría. */
  categoryLabels: string[] = [];

  readonly ACTING_STYLES = ACTING_STYLES;
  readonly PER_LAP = PER_LAP;

  /** Modos con los que se jugará la categoría que se elige ahora: el del turno, o todos los de la partida. */
  private get pickModes(): ActingMode[] {
    return this.config.categoryPerTurn ? [this.mode] : modesInGame(this.config.acting, this.config.laps);
  }

  /** Por qué no se puede elegir esta categoría con cómo se actúa (null = sí se puede). */
  blockReason(category: string): string | null {
    return this.isCustom(category) ? null : categoryBlock(category, this.pickModes);
  }

  /** Categorías que Ligadito deja fuera, para decirlo en su tarjeta. */
  get ligaditoLeftOut(): string {
    return ligaditoExclusions(this.pickModes).map(c => this.categoryLabel(c)).join(', ');
  }

  /** La ruleta solo cae en categorías que se pueden jugar. */
  spinCategory() {
    if (this.categoryRoll === null) {
      const open = this.categories.map((c, i) => i).filter(i => !this.blockReason(this.categories[i]));
      this.categoryRoll = open[Math.floor(Math.random() * open.length)];
    }
  }

  /** Al parar la ruleta, se deja ver el resultado un momento y arranca. */
  categoryRolled() {
    this.lines.push(NARRATION.category(this.categoryLabels[this.categoryRoll!]));
    setTimeout(() => {
      this.selectedCategory = this.categories[this.categoryRoll!];
      this.categoryRoll = null;
      this.loadWords();
    }, 900);
  }

  loadWords() {
    this.wordsService.getWords(this.selectedCategory, ligaditoExclusions(this.pickModes)).subscribe(words => {
      // Recién aquí: si se marcara antes, mientras cargan las palabras la ficha de turno
      // mostraría a la pareja que acaba de jugar.
      this.hasSelectedCategory = true;
      this.words = words;
      this.nextCouple();
    });
  }

  /** Cuenta 3-2-1-¡YA! y luego arranca la ronda. En un teléfono, antes enseña cómo colocarlo. */
  startRound() {
    if (this.countdown || this.isCouplePlaying) {
      return;
    }
    if (this.placeStep !== null && (!this.placeStep || this.device.phonePortrait)) {
      return;
    }
    this.device.enterRound();
    if (this.device.phone && !this.placeStep) {
      const demos = this.device.canTilt && this.device.tilt ? 4 : 2;
      this.placeStep = 0;
      this.placeSub = timer(PLACE_MS, DEMO_MS).subscribe(n => this.placeStep = 1 + n % demos);
      return;
    }
    this.cancelPlacing();
    clearTimeout(this.countdownHide);
    this.turnEnd = null;
    this.countdown = COUNTDOWN_SECONDS;
    this.countdownSub = timer(0, 1000).pipe(takeWhile(n => n <= COUNTDOWN_SECONDS)).subscribe(n => {
      this.countdown = COUNTDOWN_SECONDS - n;
      if (this.countdown > 0) {
        this.sound.play('count');
        return;
      }
      this.sound.play('start');
      this.narrator.stop(); // que no tape la primera pista
      if (this.isBomb) {
        this.narrate(NARRATION.bomb(), AFTER_BOMB);
      }
      this.turnStartedAt = Date.now();
      this.isCouplePlaying = true;
      this.startTimer();
      this.onResize(); // pudo girarse durante la cuenta
      this.countdownHide = setTimeout(() => this.countdown = null, 600);
    });
  }

  cancelPlacing() {
    this.placeSub?.unsubscribe();
    this.placeStep = null;
  }

  /** El teléfono se giró: en vertical la ronda se pausa y en horizontal sigue. */
  @HostListener('window:resize')
  onResize() {
    if (this.device.phonePortrait) {
      if (this.isCouplePlaying && this.timerRunning) {
        this.pauseGame();
        this.pausedByTurn = true;
      }
    } else if (this.pausedByTurn) {
      this.resumeGame();
    }
  }

  private screen = '';

  /** Cada pantalla empieza arriba: en un teléfono la anterior pudo quedar desplazada. */
  ngDoCheck() {
    const screen = [this.showFame, this.showConfig, this.gameStarted, this.hasSelectedCategory, this.isCouplePlaying, this.roundEnded].join();
    if (this.screen && screen !== this.screen) {
      window.scrollTo(0, 0);
    }
    this.screen = screen;
  }

  ngOnDestroy() {
    this.narrator.stop();
    this.cancelPlacing();
    this.device.leaveGame();
  }

  /** Respuesta sin botones: deslizar el dedo o inclinar el teléfono. */
  private answer(answer: Answer | null) {
    if (answer && this.isCouplePlaying && !this.isPaused) {
      navigator.vibrate?.(40); // se siente que respondió, sin mirar la pantalla
      answer === 'hit' ? this.correctWord() : this.passWord();
    }
  }

  swipeFrom(event: PointerEvent) {
    this.swiped = false;
    this.swipeStart = event.pointerType === 'touch' ? { x: event.clientX, y: event.clientY } : null;
  }

  /** Responde apenas el recorrido alcanza, sin esperar a que levante el dedo. Un gesto, una respuesta. */
  swipeMove(event: PointerEvent) {
    const answer = this.swipeStart && swipeAnswer(event.clientX - this.swipeStart.x, event.clientY - this.swipeStart.y);
    if (answer) {
      this.swipeStart = null;
      this.swiped = true;
      this.answer(answer);
    }
  }

  endRound() {
    this.device.watchTilt(null);
    this.pausedByTurn = false;
    this.sound.stopMusic();
    this.timerRunning = false;
    this.isCouplePlaying = false;
    this.isBomb = false;
    if (this.duel && !this.duel.times.has(this.currentCouple!.id)) {
      this.duel.times.set(this.currentCouple!.id, null);
    }
    this.carryover = !this.duel && this.config.steal && this.passedThisTurn.length
      ? { words: [...new Set(this.passedThisTurn)], from: this.currentCouple!.name, category: this.selectedCategory }
      : null;
    if (!this.duel) {
      this.turns.push({ team: this.currentCouple!.name, guessed: this.guessedThisTurn, passed: this.passedThisTurn, bestStreak: this.bestStreak });
    }
    this.passedThisTurn = [];
    this.guessedThisTurn = [];
    this.bestStreak = 0;
    this.endingCouples.push(<Couple>this.currentCouple);
  }

  /** Tras cada ronda: siguiente pareja, nueva vuelta o fin de la partida. */
  private afterRound() {
    if (this.duel) {
      this.startingCouples.length ? this.nextCouple() : this.resolveDuel();
      return;
    }
    if (this.startingCouples.length === 0) {
      if (this.lap >= this.config.laps) {
        this.endGame();
        return;
      }
      const before = this.mode;
      this.lap++;
      this.lines.push(NARRATION.lap(this.lap, this.config.laps));
      if (this.mode !== before) {
        this.lines.push(NARRATION.mode(this.mode.name));
      }
      this.startingCouples = this.endingCouples;
      this.endingCouples = [];
    }
    if (this.config.categoryPerTurn) {
      this.hasSelectedCategory = false;
      this.selectedCategory = '';
      this.narrate('', AFTER_TIME_UP);
    } else {
      this.nextCouple();
    }
  }

  startTimer() {
    const startTime = this.isPaused ? this.pausedTimeRemaining / 1000 : this.turnSeconds;
    this.timerRunning = true;
    this.isPaused = false;
    this.pausedByTurn = false;
    focused()?.blur(); // que el OK del control remoto pause, y no repita el último botón
    this.device.watchTilt(a => this.answer(a));
    this.timer$ = timer(0, 1000).pipe(
      map(n => (startTime - n) * 1000),
      takeWhile(n => n >= 0),
      takeWhile(() => this.timerRunning),
    );

    this.timer$.subscribe(n => {
      this.pausedTimeRemaining = n;
      if (n > 0 && !this.duel) {
        this.sound.playMusic(musicTempo(n));
      }
      if (n > 0 && n <= 10000) {
        this.sound.play(n <= 3000 ? 'tickUrgent' : 'tick');
      }
      if (n === 10000) {
        this.narrate(NARRATION.tenSeconds());
      }
      if (n === 0) {
        this.sound.play('timeUp');
        const hits = this.turnHits.length;
        this.turnEnd = '¡Tiempo!' + (this.duel ? '' : ` ${hits} ${hits === 1 ? 'acierto' : 'aciertos'}`);
        this.lines.push(this.duel ? NARRATION.duelTimeUp() : NARRATION.timeUp(hits));
        this.endRound();
        this.afterRound();
      }
    });
  }

  pauseGame() {
    if (this.isCouplePlaying && this.timerRunning) {
      this.device.watchTilt(null);
      this.sound.stopMusic();
      this.narrator.stop();
      this.isPaused = true;
      this.timerRunning = false;
    }
  }

  resumeGame() {
    if (this.isCouplePlaying && this.isPaused) {
      this.startTimer();
    }
  }

  async resetGame(): Promise<void> {
    const result = await Swal.fire({
      icon: 'question',
      title: 'Reiniciar Juego',
      text: '¿Estás seguro de que deseas reiniciar el juego? Se perderán todos los puntajes actuales.',
      showCancelButton: true,
      confirmButtonText: 'Sí, reiniciar',
      cancelButtonText: 'Cancelar',
      customClass: {
        popup: 'swal-glass',
        confirmButton: 'swal-button-confirm',
        cancelButton: 'swal-button-cancel'
      }
    });

    if (result.isConfirmed) {
      this.timerRunning = false;
      this.isPaused = false;
      this.pausedTimeRemaining = 0;
      
      // Recuperar todas las parejas (las que ya jugaron + las que están por jugar + la actual)
      const allCouples = [
        ...this.endingCouples,
        ...this.startingCouples,
        ...(this.currentCouple ? [this.currentCouple] : [])
      ];
      
      // Reiniciar puntajes
      this.startingCouples = allCouples.map(couple => ({
        ...couple,
        score: 0
      }));
      
      this.endingCouples = [];
      this.currentCouple = null;
      this.gameStarted = false;
      this.isCouplePlaying = false;
      this.hasSelectedCategory = false;
      this.selectedCategory = '';
      this.roundEnded = false;
      this.winner = null;
      this.hasATie = false;
      this.clearTurnState();
    }
  }

  correctWord() {
    const couple = this.currentCouple as Couple;
    if (this.duel) {
      const ms = Date.now() - this.turnStartedAt;
      this.duel.times.set(couple.id, ms);
      this.turnEnd = `¡Adivinada en ${(ms / 1000).toFixed(1).replace('.', ',')} s!`;
      this.sound.play('hit');
      this.endRound();
      this.afterRound();
      return;
    }
    const points = hitPoints(this.config, this.streak, this.isBomb) * (this.lightning ? 2 : 1);
    const note = this.hitNote(couple, points);
    couple.score += points;
    this.turnHits = [...this.turnHits, points];
    this.moment = { id: ++this.momentId, kind: 'hit', points, bomb: this.isBomb, note };
    this.sound.play(this.isBomb ? 'bombHit' : 'hit', this.streak);
    this.guessedThisTurn.push(this.words[0]);
    this.streak++;
    this.bestStreak = Math.max(this.bestStreak, this.streak);
    if (this.config.streaks && this.streak === 3) {
      this.sound.play('streak');
    }
    if (note?.kind === 'lead') {
      this.sound.play('lead');
      this.lines.push(NARRATION.lead());
    }
    this.dropWord();
    this.announceWord();
  }

  /** Lo más importante que logra este acierto, además de los puntos: tomar la punta, armar racha o robar. */
  private hitNote(couple: Couple, points: number): Note | undefined {
    const best = Math.max(0, ...this.standings.filter(c => c !== couple).map(c => c.score));
    if (best > 0 && couple.score <= best && couple.score + points > best) {
      return { kind: 'lead', text: '¡Al frente!' };
    }
    if (this.config.streaks && this.streak + 1 === STREAK_FROM) {
      return { kind: 'streak', text: `¡${this.themes.current.streak}!` };
    }
    return this.stolenWordFrom ? { kind: 'steal', text: '¡Robada!' } : undefined;
  }

  passWord() {
    if (this.duel) {
      this.sound.play('pass');
      this.endRound();
      this.afterRound();
      return;
    }
    if (!this.canPassWord) {
      return;
    }
    const couple = this.currentCouple as Couple;
    const before = couple.score;
    couple.score = Math.max(0, before + passPoints(this.config, this.isBomb));
    this.moment = { id: ++this.momentId, kind: 'pass', points: couple.score - before, bomb: this.isBomb, note: this.hot ? { kind: 'lost', text: 'Se cortó la racha' } : undefined };
    this.sound.play(this.isBomb ? 'bombPass' : 'pass');
    if (this.hot) {
      this.sound.play('lost');
    }
    this.streak = 0;
    this.passesUsed++;
    this.passedThisTurn.push(this.words[0]);
    this.dropWord();
    this.announceWord();
  }

  /** Avisa si la palabra nueva es bomba (también con voz) o heredada del equipo anterior. */
  private announceWord() {
    if (this.isBomb) {
      this.sound.play('bombAppear');
      this.lines.push(NARRATION.bomb());
    } else if (this.stolenWordFrom) {
      this.sound.play('stolen');
    }
    this.narrate('', AFTER_BOMB);
  }

  private dropWord() {
    this.stolenFrom.delete(this.words[0]);
    if (this.words.length === 1) {
      this.wordsService.getWords(this.selectedCategory).subscribe(words => {
        this.words = words;
      });
    } else {
      this.words.shift();
    }
    this.isBomb = rollBomb(this.config);
  }

  /** Frases que se dirán juntas con la próxima: sueltas, se interrumpirían una a otra. */
  private lines: string[] = [];

  private narrate(text: string, delay = 0) {
    const all = [...this.lines, text].filter(Boolean).join(' ');
    this.lines = [];
    if (all) {
      this.narrator.say(all, delay);
    }
  }

  private nextCouple() {
    this.currentCouple = this.startingCouples.shift() as Couple;
    this.narrate((this.duel ? NARRATION.duel() + ' ' : '') + NARRATION.turn(this.currentCouple.name), this.turnEnd ? AFTER_TIME_UP : 0);
    this.streak = 0;
    this.passesUsed = 0;
    this.moment = null;
    this.turnHits = [];
    this.bonusSeconds = comebackSeconds(this.config, this.lap, this.currentCouple, this.standings);
    this.turnSeconds = baseSeconds(this.config, this.lap) + this.bonusSeconds;
    if (this.duel) {
      this.bonusSeconds = 0;
      this.turnSeconds = DUEL_SECONDS;
      this.challengeIndex = null;
      this.carryover = null;
      this.stolenFrom.clear();
      this.dropWord();
      return;
    }
    this.previousChallenge = this.challengeIndex;
    this.challengeIndex = this.config.challenges ? pickChallenge([this.previousChallenge], this.mode) : null;
    this.challengeRevealed = false;
    this.dropWord();

    // Robo: las palabras que pasó el equipo anterior salen primero (si es la misma categoría).
    const carry = this.carryover;
    this.carryover = null;
    this.stolenFrom.clear();
    if (carry && carry.category === this.selectedCategory) {
      this.words.unshift(...carry.words);
      carry.words.forEach(w => this.stolenFrom.set(w, carry.from));
    }
  }

  private clearTurnState() {
    this.device.leaveGame();
    this.cancelPlacing();
    this.pausedByTurn = false;
    this.sound.stopMusic();
    this.narrator.stop();
    this.lines = [];
    this.turnEnd = null;
    this.countdownSub?.unsubscribe();
    clearTimeout(this.countdownHide);
    this.countdown = null;
    this.challengeIndex = null;
    this.challengeRevealed = false;
    this.duel = null;
    this.duelWinTime = null;
    this.turns = [];
    this.guessedThisTurn = [];
    this.passedThisTurn = [];
    this.bestStreak = 0;
    this.summary = null;
    this.lap = 1;
    this.streak = 0;
    this.passesUsed = 0;
    this.passedThisTurn = [];
    this.carryover = null;
    this.stolenFrom.clear();
    this.isBomb = false;
    this.bonusSeconds = 0;
    this.showConfig = false;
  }

  private endGame() {
    const ranked = [...this.endingCouples].sort((x, y) => y.score - x.score);
    const top = ranked.filter(c => c.score === ranked[0].score);
    if (top.length > 1 && this.config.suddenDeath) {
      this.duel = { round: 1, times: new Map(), standings: ranked };
      this.endingCouples = [];
      this.startingCouples = top;
      this.nextCouple();
      return;
    }
    this.showResults(ranked, top.length === 1 ? top[0] : null);
  }

  /** Muerte súbita: si alguien fue el más rápido gana; si no, otra ronda entre los mejores. */
  private resolveDuel() {
    const duel = this.duel!;
    const ids = duelWinners(duel.times);
    if (ids.length === 1) {
      const winner = duel.standings.find(c => c.id === ids[0])!;
      this.duelWinTime = duel.times.get(ids[0])!;
      this.showResults([winner, ...duel.standings.filter(c => c !== winner)], winner);
      return;
    }
    duel.round++;
    duel.times = new Map();
    this.startingCouples = duel.standings.filter(c => ids.includes(c.id));
    this.endingCouples = [];
    this.nextCouple();
  }

  private showResults(ranked: Couple[], winner: Couple | null) {
    this.roundEnded = true;
    this.device.leaveGame();
    this.isCouplePlaying = false;
    this.endingCouples = ranked;
    this.winner = winner;
    this.hasATie = !winner;
    this.narrate(!winner ? NARRATION.tie() : this.duelWinTime !== null ? NARRATION.duelWinner(winner.name) : NARRATION.winner(winner.name, winner.score), AFTER_WIN);
    this.summary = { achievements: achievements(this.turns), impossible: impossibleWords(this.turns) };
    this.history = recordGame({
      date: new Date().toISOString(),
      winner: winner?.name ?? null,
      teams: ranked.map(c => ({ name: c.name, score: c.score }))
    });
    this.sound.play(winner ? 'win' : 'tie');
  }

  reset() {
    this.startingCouples = [];
    saveRoster([]);
  }

  restartGame() {
    // Recuperar las parejas de endingCouples y reiniciar sus puntajes
    this.startingCouples = this.endingCouples.map(couple => ({
      ...couple,
      score: 0
    }));
    
    this.endingCouples = [];
    this.currentCouple = null;
    this.gameStarted = false;
    this.isCouplePlaying = false;
    this.hasSelectedCategory = false;
    this.selectedCategory = '';
    this.roundEnded = false;
    this.winner = null;
    this.hasATie = false;
    this.clearTurnState();
  }
}
