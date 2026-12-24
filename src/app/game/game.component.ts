import {Component, HostListener, OnInit} from '@angular/core';
import {CommonModule} from "@angular/common";
import {WordsService} from "../words.service";
import {SoundService} from "../sound.service";
import {RouletteComponent} from "../roulette/roulette.component";
import {FormBuilder, FormGroup, FormsModule, ReactiveFormsModule} from "@angular/forms";
import {v4 as uuidv4} from 'uuid';
import {map, Observable, Subscription, takeWhile, timer} from "rxjs";
import {shuffle} from "../array.utils";
import Swal from 'sweetalert2';
import {
  activeRules, canPass, CHALLENGES, pickChallenge, roundMode, RoundMode, SURPRISE_EVENTS, SURPRISE_SECONDS, surpriseAt, baseSeconds, isLightning, comebackSeconds, COMEBACK_SECONDS, COUNTDOWN_SECONDS, GameConfig, hitPoints, LAP_OPTIONS, loadConfig,
  PASS_LIMIT, passPoints, rollBomb, ROUND_OPTIONS, saveConfig
} from './game-rules';

type Couple = { id: string; name: string; members?: string; score: number; };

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
  standalone: true,
  providers: [WordsService],
  imports: [CommonModule, FormsModule, ReactiveFormsModule, RouletteComponent]
})
export class GameComponent implements OnInit {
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
  /** Reto del turno (índice en CHALLENGES) y si la ruleta ya terminó de girar. */
  challengeIndex: number | null = null;
  challengeRevealed = false;
  /** Evento sorpresa del turno: segundo (restante) en que salta y cuál es. */
  private surpriseSecond: number | null = null;
  private surpriseIndex = 0;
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
    if (event.key === 'm' && !(event.target instanceof HTMLInputElement)) {
      this.sound.toggle();
      return;
    }
    if (!this.isCouplePlaying || this.isPaused) {
      return;
    }
    if (event.key === 'c') {
      this.correctWord();
    } else if (event.key === 's') {
      this.passWord();
    }
  }

  /** Texto del evento sorpresa mientras está en pantalla (se deriva del reloj, así respeta la pausa). */
  get surprise(): string | null {
    const at = this.surpriseSecond;
    if (at === null || !this.isCouplePlaying) {
      return null;
    }
    const left = this.pausedTimeRemaining / 1000;
    return left <= at && left > at - SURPRISE_SECONDS ? SURPRISE_EVENTS[this.surpriseIndex] : null;
  }

  get lightning(): boolean {
    return isLightning(this.config, this.lap);
  }

  get mode(): RoundMode | null {
    return roundMode(this.config, this.lap);
  }

  get challenge(): string | null {
    return this.challengeIndex === null ? null : CHALLENGES[this.challengeIndex].text;
  }

  /** Se puede pulsar Comenzar: no hay cuenta en curso y, si hay reto, la ruleta ya paró. */
  get canStartRound(): boolean {
    return this.countdown === null && (this.challengeIndex === null || this.challengeRevealed);
  }

  /** Si la palabra en pantalla la pasó el equipo anterior, su nombre. */
  get stolenWordFrom(): string | undefined {
    return this.stolenFrom.get(this.words[0]);
  }

  /** Todas las parejas ordenadas por puntos. */
  get standings(): Couple[] {
    const current = this.currentCouple && !this.endingCouples.includes(this.currentCouple) ? [this.currentCouple] : [];
    return [...this.endingCouples, ...this.startingCouples, ...current].sort((a, b) => b.score - a.score);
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
    public sound: SoundService
  ) {
  }

  ngOnInit(): void {
    this.categories = this.wordsService.getCategories();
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
    this.startingCouples.push({ id: uuidv4(), name, members: team ? members : '', score: 0 });
    this.form.reset();
    this.shuffleSuggestions();
  }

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
    }
  }

  deleteCouple(coupleId: string): void {
    this.startingCouples = this.startingCouples.filter(c => c.id !== coupleId);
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

  loadWords() {
    this.hasSelectedCategory = true;
    this.wordsService.getWords(this.selectedCategory).subscribe(words => {
      this.words = words;
      this.nextCouple();
    });
  }

  /** Cuenta 3-2-1-¡YA! y luego arranca la ronda. */
  startRound() {
    if (this.countdown !== null) {
      return;
    }
    this.countdown = COUNTDOWN_SECONDS;
    this.countdownSub = timer(0, 1000).pipe(takeWhile(n => n <= COUNTDOWN_SECONDS)).subscribe(n => {
      this.countdown = COUNTDOWN_SECONDS - n;
      if (this.countdown > 0) {
        this.sound.play('count');
        return;
      }
      this.sound.play('start');
      this.isCouplePlaying = true;
      this.startTimer();
      setTimeout(() => this.countdown = null, 600);
    });
  }

  endRound() {
    this.timerRunning = false;
    this.isCouplePlaying = false;
    this.isBomb = false;
    this.carryover = this.config.steal && this.passedThisTurn.length
      ? { words: [...new Set(this.passedThisTurn)], from: this.currentCouple!.name, category: this.selectedCategory }
      : null;
    this.passedThisTurn = [];
    this.endingCouples.push(<Couple>this.currentCouple);
  }

  /** Tras cada ronda: siguiente pareja, nueva vuelta o fin de la partida. */
  private afterRound() {
    if (this.startingCouples.length === 0) {
      if (this.lap >= this.config.laps) {
        this.endGame();
        return;
      }
      this.lap++;
      this.startingCouples = this.endingCouples;
      this.endingCouples = [];
    }
    if (this.config.categoryPerTurn) {
      this.hasSelectedCategory = false;
      this.selectedCategory = '';
    } else {
      this.nextCouple();
    }
  }

  startTimer() {
    const startTime = this.isPaused ? this.pausedTimeRemaining / 1000 : this.turnSeconds;
    this.timerRunning = true;
    this.isPaused = false;
    this.timer$ = timer(0, 1000).pipe(
      map(n => (startTime - n) * 1000),
      takeWhile(n => n >= 0),
      takeWhile(() => this.timerRunning),
    );

    this.timer$.subscribe(n => {
      this.pausedTimeRemaining = n;
      if (n > 0 && n <= 10000) {
        this.sound.play(n <= 3000 ? 'tickUrgent' : 'tick');
      }
      if (n === (this.surpriseSecond ?? -1) * 1000) {
        this.sound.play('alarm');
      }
      if (n === 0) {
        this.sound.play('timeUp');
        this.endRound();
        this.afterRound();
      }
    });
  }

  pauseGame() {
    if (this.isCouplePlaying && this.timerRunning) {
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
    couple.score += hitPoints(this.config, this.streak, this.isBomb) * (this.lightning ? 2 : 1);
    this.sound.play(this.isBomb ? 'bombHit' : 'hit', this.streak);
    this.streak++;
    if (this.config.streaks && this.streak === 3) {
      this.sound.play('streak');
    }
    this.dropWord();
    this.announceWord();
  }

  passWord() {
    if (!this.canPassWord) {
      return;
    }
    const couple = this.currentCouple as Couple;
    couple.score = Math.max(0, couple.score + passPoints(this.config, this.isBomb));
    this.sound.play(this.isBomb ? 'bombPass' : 'pass');
    this.streak = 0;
    this.passesUsed++;
    if (this.config.steal) {
      this.passedThisTurn.push(this.words[0]);
    }
    this.dropWord();
    this.announceWord();
  }

  /** Avisa con sonido si la palabra nueva es bomba o heredada del equipo anterior. */
  private announceWord() {
    if (this.isBomb) {
      this.sound.play('bombAppear');
    } else if (this.stolenWordFrom) {
      this.sound.play('stolen');
    }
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

  private nextCouple() {
    this.currentCouple = this.startingCouples.shift() as Couple;
    this.streak = 0;
    this.passesUsed = 0;
    this.bonusSeconds = comebackSeconds(this.config, this.lap, this.currentCouple, this.standings);
    this.turnSeconds = baseSeconds(this.config, this.lap) + this.bonusSeconds;
    this.challengeIndex = this.config.challenges ? pickChallenge(this.challengeIndex, this.mode?.voice ?? true) : null;
    this.challengeRevealed = false;
    this.surpriseSecond = this.config.surprises ? surpriseAt(this.turnSeconds) : null;
    this.surpriseIndex = Math.floor(Math.random() * SURPRISE_EVENTS.length);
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
    this.countdownSub?.unsubscribe();
    this.countdown = null;
    this.challengeIndex = null;
    this.challengeRevealed = false;
    this.surpriseSecond = null;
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
    // Calculate the winner and display scores
    this.roundEnded = true;
    let maxScore = 0;
    for (const couple of this.endingCouples) {
      if (couple.score > maxScore) {
        maxScore = couple.score;
        this.winner = couple;
      }
    }

    const tie = this.endingCouples.some(couple => couple.score === maxScore && couple !== this.winner);
    if (tie) {
      this.winner = null;
      this.hasATie = true;
    }

    this.isCouplePlaying = false;
    this.endingCouples.sort((a, b) => b.score - a.score);
    
    this.sound.play(this.winner ? 'win' : 'tie');
  }

  reset() {
    this.startingCouples = [];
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
