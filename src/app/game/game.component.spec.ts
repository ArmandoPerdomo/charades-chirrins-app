import { CHALLENGES } from './game-rules';
import { ComponentFixture, TestBed, discardPeriodicTasks, fakeAsync, flush, tick } from '@angular/core/testing';
import { of, Subject } from 'rxjs';
import Swal from 'sweetalert2';

import { GameComponent } from './game.component';
import { WordsService } from '../words.service';
import { SoundService } from '../sound.service';
import { NarratorService } from '../narrator.service';

/** Cierra un test fakeAsync: corre timeouts pendientes y descarta el intervalo del timer, que muere un tic tarde. */
function finish() {
  flush();
  discardPeriodicTasks();
}

const WORDS = ['uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis'];

describe('GameComponent', () => {
  let fixture: ComponentFixture<GameComponent>;
  let game: GameComponent;
  let wordsStub: jasmine.SpyObj<WordsService>;
  let sound: jasmine.SpyObj<SoundService>;
  let narrator: jasmine.SpyObj<NarratorService>;

  beforeEach(async () => {
    localStorage.removeItem('chirrins-config');
    localStorage.removeItem('chirrins-couples');
    localStorage.removeItem('chirrins-history');
    wordsStub = jasmine.createSpyObj('WordsService', ['getCategories', 'getCustomCategories', 'getWords']);
    wordsStub.getCustomCategories.and.returnValue([]);
    wordsStub.getCategories.and.returnValue(['animales', 'comida']);
    wordsStub.getWords.and.callFake(() => of([...WORDS]));

    // WordsService se provee a nivel de componente, así que se reemplaza ahí.
    narrator = jasmine.createSpyObj('NarratorService', ['say', 'add', 'stop']);
    sound = jasmine.createSpyObj('SoundService', ['play', 'toggle', 'playMusic', 'stopMusic', 'useTheme'], { muted: false, music: false });
    sound.useTheme.and.resolveTo();

    await TestBed.configureTestingModule({ imports: [GameComponent], providers: [{ provide: SoundService, useValue: sound }, { provide: NarratorService, useValue: narrator }] })
      .overrideComponent(GameComponent, {
        set: { providers: [{ provide: WordsService, useValue: wordsStub }] }
      })
      .compileComponents();

    fixture = TestBed.createComponent(GameComponent);
    game = fixture.componentInstance;
    fixture.detectChanges();
  });

  function addCouple(player1: string, player2 = '', teamName = '') {
    game.form.setValue({ player1, player2, teamName });
    game.addCouple();
  }

  /** Agrega parejas usando cada nombre como nombre de equipo. */
  function addCouples(...names: string[]) {
    for (const name of names) addCouple('', '', name);
  }

  /** Arranca el juego y deja a la primera pareja lista para su ronda. */
  async function startWith(...names: string[]) {
    addCouples(...names);
    await game.startGame();
    game.selectedCategory = 'animales';
    game.loadWords();
  }

  const roundTime = () => game.turnSeconds * 1000;
  /** Pulsa Comenzar y deja pasar la cuenta regresiva 3-2-1. */
  const begin = () => { game.startRound(); tick(3000); };
  const press = (key: string) => game.handleKeyDown(new KeyboardEvent('keydown', { key }));

  it('carga las categorías del servicio', () => {
    expect(game.categories).toEqual(['animales', 'comida']);
  });

  describe('registro de parejas', () => {
    it('sin nombre de equipo, la pareja se llama "Jugador 1 y Jugador 2"', () => {
      addCouple('  Pedro ', ' Ana  ');
      expect(game.startingCouples[0].name).toBe('Pedro y Ana');
      expect(game.startingCouples[0].members).toBe('');
      expect(game.startingCouples[0].score).toBe(0);
    });

    it('con nombre de equipo, guarda el equipo como nombre y los jugadores aparte', () => {
      addCouple('Pedro', 'Ana', '  Los Chigüires ');
      expect(game.startingCouples[0].name).toBe('Los Chigüires');
      expect(game.startingCouples[0].members).toBe('Pedro y Ana');
    });

    it('acepta un solo jugador y limpia el formulario al agregar', () => {
      addCouple('Pedro');
      expect(game.startingCouples[0].name).toBe('Pedro');
      expect(game.form.value).toEqual({ player1: null, player2: null, teamName: null });
    });

    it('sugiere 4 nombres de equipo que no estén usados', () => {
      expect(game.suggestions.length).toBe(4);
      const used = game.suggestions[0];
      game.useSuggestion(used);
      expect(game.form.value.teamName).toBe(used);
      game.addCouple();
      expect(game.startingCouples[0].name).toBe(used);
      expect(game.suggestions).not.toContain(used);
    });

    it('ignora nombres vacíos', () => {
      addCouples('', '   ');
      expect(game.startingCouples.length).toBe(0);
    });

    it('elimina una pareja por id', () => {
      addCouples('A', 'B');
      game.deleteCouple(game.startingCouples[0].id);
      expect(game.startingCouples.map(c => c.name)).toEqual(['B']);
    });

    it('no arranca con menos de 2 parejas y avisa', async () => {
      const swal = spyOn(Swal, 'fire').and.resolveTo({} as any);
      addCouples('Solitos');
      await game.startGame();
      expect(game.gameStarted).toBeFalse();
      expect(swal).toHaveBeenCalled();
    });

    it('arranca con 2 o más parejas', async () => {
      addCouples('A', 'B');
      await game.startGame();
      expect(game.gameStarted).toBeTrue();
    });
  });

  describe('ronda', () => {
    beforeEach(async () => await startWith('A', 'B'));

    it('al elegir categoría pasa a la primera pareja y muestra una palabra', () => {
      expect(wordsStub.getWords).toHaveBeenCalledWith('animales', jasmine.any(Array));
      expect(game.currentCouple).not.toBeNull();
      expect(game.startingCouples.length).toBe(1);
      expect(game.words.length).toBeGreaterThan(0);
    });

    it('acertar suma un punto y cambia la palabra; pasar no suma', () => {
      const first = game.words[0];
      game.correctWord();
      expect(game.currentCouple!.score).toBe(1);
      expect(game.words[0]).not.toBe(first);

      game.passWord();
      expect(game.currentCouple!.score).toBe(1);
    });

    it('las teclas c y s solo funcionan mientras la pareja juega', fakeAsync(() => {
      press('c');
      expect(game.currentCouple!.score).toBe(0);

      begin();
      press('c');
      press('s');
      press('c');
      expect(game.currentCouple!.score).toBe(2);
      finish();
    }));

    it('en pausa las teclas c y s no hacen nada', fakeAsync(() => {
      begin();
      press('c');
      game.pauseGame();
      const word = game.words[0];
      press('c');
      press('s');
      expect(game.currentCouple!.score).toBe(1);
      expect(game.words[0]).toBe(word);
      finish();
    }));

    it('si se acaban las palabras, recarga la categoría', () => {
      wordsStub.getWords.calls.reset();
      for (let i = 0; i < WORDS.length + 3; i++) game.passWord();
      expect(wordsStub.getWords).toHaveBeenCalled();
      expect(game.words.length).toBeGreaterThan(0);
    });

    it('al terminar el tiempo pasa a la siguiente pareja', fakeAsync(() => {
      const first = game.currentCouple;
      begin();
      tick(roundTime());
      expect(game.endingCouples).toEqual([first!]);
      expect(game.currentCouple).not.toBe(first);
      expect(game.isCouplePlaying).toBeFalse();
      finish();
    }));

    it('pausar congela el tiempo y reanudar continúa donde quedó', fakeAsync(() => {
      const first = game.currentCouple;
      begin();
      tick(1000);
      game.pauseGame();
      tick(roundTime() * 3);
      expect(game.currentCouple).toBe(first);
      expect(game.isPaused).toBeTrue();

      game.resumeGame();
      tick(roundTime() - 1000);
      expect(game.currentCouple).not.toBe(first);
      finish();
    }));

    it('pausar y reanudar rápido no deja dos timers corriendo', fakeAsync(() => {
      const first = game.currentCouple!;
      begin();
      tick(1500);
      game.pauseGame();
      game.resumeGame();
      tick(roundTime() * 2);

      expect(game.endingCouples.filter(c => c === first).length)
        .withContext('la pareja terminó su ronda una sola vez').toBe(1);
      finish();
    }));
  });

  describe('final del juego', () => {
    /** Juega una ronda completa acertando `hits` palabras. */
    function playRound(hits: number) {
      begin();
      for (let i = 0; i < hits; i++) game.correctWord();
      tick(roundTime());
    }

    it('declara ganador a la pareja con más puntos y ordena la tabla', fakeAsync(async () => {
      await startWith('A', 'B', 'C');
      const order = [game.currentCouple!.name, ...game.startingCouples.map(c => c.name)];
      playRound(2);
      playRound(5);
      playRound(1);
      finish();

      expect(game.roundEnded).toBeTrue();
      expect(game.hasATie).toBeFalse();
      expect(game.winner!.name).toBe(order[1]);
      expect(game.endingCouples.map(c => c.score)).toEqual([5, 2, 1]);
    }));

    it('detecta empate en el primer lugar', fakeAsync(async () => {
      await startWith('A', 'B', 'C');
      playRound(3);
      playRound(3);
      playRound(1);
      finish();

      expect(game.winner).toBeNull();
      expect(game.hasATie).toBeTrue();
    }));

    it('volver a jugar conserva las parejas con puntaje en cero', fakeAsync(async () => {
      await startWith('A', 'B');
      playRound(2);
      playRound(1);
      finish();

      game.restartGame();
      expect(game.gameStarted).toBeFalse();
      expect(game.startingCouples.map(c => c.name).sort()).toEqual(['A', 'B']);
      expect(game.startingCouples.every(c => c.score === 0)).toBeTrue();
    }));
  });

  it('reiniciar a mitad de partida recupera todas las parejas en cero', fakeAsync(async () => {
    spyOn(Swal, 'fire').and.resolveTo({ isConfirmed: true } as any);
    await startWith('A', 'B', 'C');
    begin();
    game.correctWord();
    tick(roundTime());
    begin();
    game.correctWord();

    await game.resetGame();
    finish();

    expect(game.gameStarted).toBeFalse();
    expect(game.isCouplePlaying).toBeFalse();
    expect(game.startingCouples.map(c => c.name).sort()).toEqual(['A', 'B', 'C']);
    expect(game.startingCouples.every(c => c.score === 0)).toBeTrue();
  }));

  describe('clicker de presentación', () => {
    beforeEach(async () => await startWith('A', 'B'));

    it('→ y AvPág comienzan el turno; ← no', fakeAsync(() => {
      press('ArrowLeft');
      expect(game.countdown).toBeNull();
      press('PageDown');
      tick(3000);
      expect(game.isCouplePlaying).toBeTrue();
      finish();
    }));

    it('en la ronda: → acertó, ← pasar, RePág pasar, mayúsculas también', fakeAsync(() => {
      begin();
      press('ArrowRight');
      press('C');
      expect(game.currentCouple!.score).toBe(2);
      const w = game.words[0];
      press('ArrowLeft');
      expect(game.words[0]).not.toBe(w);
      const w2 = game.words[0];
      press('PageUp');
      expect(game.words[0]).not.toBe(w2);
      expect(game.currentCouple!.score).toBe(2);
      finish();
    }));

    it('B y punto pausan y reanudan; en pausa → no suma', fakeAsync(() => {
      begin();
      press('b');
      expect(game.isPaused).toBeTrue();
      press('ArrowRight');
      expect(game.currentCouple!.score).toBe(0);
      press('.');
      expect(game.isPaused).toBeFalse();
      finish();
    }));

    it('las flechas no hacen desplazar la página', fakeAsync(() => {
      begin();
      const e = new KeyboardEvent('keydown', { key: 'PageDown', cancelable: true });
      game.handleKeyDown(e);
      expect(e.defaultPrevented).toBeTrue();
      finish();
    }));
  });

  describe('narrador', () => {
    it('anuncia el turno, los 10 s finales y al ganador', fakeAsync(async () => {
      await startWith('A', 'B');
      const first = game.currentCouple!.name;
      const said = () => narrator.say.calls.mostRecent().args[0];
      expect(said()).toContain(first);
      begin();
      game.correctWord();
      tick(roundTime());
      expect(narrator.say).toHaveBeenCalledWith('¡Quedan diez segundos!', 0);
      expect(said()).toContain('¡Tiempo! Un acierto. ');
      begin();
      tick(roundTime());
      expect(said()).toBe(`¡Tiempo! Ningún acierto. ¡Ganan ${first} con un punto!`);
      finish();
    }));

    it('avisa la palabra bomba, también si es la primera, sin decir cuál es', fakeAsync(async () => {
      game.config.bomb = true;
      await startWith('A', 'B');
      game.isBomb = true;
      begin();
      expect(narrator.say.calls.mostRecent().args[0]).toMatch(/bomba/);
      narrator.say.calls.reset();
      spyOn(Math, 'random').and.returnValue(0);
      game.correctWord();
      expect(narrator.say).toHaveBeenCalledOnceWith('¡Palabra bomba!', jasmine.any(Number));
      finish();
    }));

    it('dice el reto al parar la ruleta y se calla al volver a girar', fakeAsync(async () => {
      game.config.challenges = true;
      await startWith('A', 'B');
      game.challengeStopped();
      expect(narrator.add).toHaveBeenCalledOnceWith(`Reto: ${game.challenge}.`);
      narrator.stop.calls.reset();
      game.respinChallenge();
      expect(narrator.stop).toHaveBeenCalled();
      finish();
    }));

    it('anuncia la vuelta y el modo nuevos', fakeAsync(async () => {
      Object.assign(game.config, { laps: 2, acting: 'perLap' });
      await startWith('A', 'B');
      for (let i = 0; i < 2; i++) { begin(); tick(roundTime()); }
      expect(narrator.say.calls.mostRecent().args[0]).toContain('¡Última vuelta! Ahora, solo voz. ');
      finish();
    }));

    it('pausar lo calla', fakeAsync(async () => {
      await startWith('A', 'B');
      begin();
      narrator.stop.calls.reset();
      game.pauseGame();
      expect(narrator.stop).toHaveBeenCalled();
      finish();
    }));
  });

  describe('música de fondo', () => {
    it('suena durante la ronda, acelera al final y para en pausa y al terminar', fakeAsync(async () => {
      await startWith('A', 'B');
      begin();
      expect(sound.playMusic).toHaveBeenCalledWith(108);
      tick(1000);
      game.pauseGame();
      expect(sound.stopMusic).toHaveBeenCalled();
      sound.playMusic.calls.reset();
      game.resumeGame();
      tick(game.pausedTimeRemaining - 5000);
      expect(sound.playMusic).toHaveBeenCalledWith(150);
      sound.stopMusic.calls.reset();
      tick(6000);
      expect(sound.stopMusic).toHaveBeenCalled();
      finish();
    }));
  });

  describe('resumen final', () => {
    it('registra cada turno y calcula logros y palabras imposibles al final', fakeAsync(async () => {
      await startWith('A', 'B');
      const first = game.currentCouple!.name;
      begin();
      game.correctWord(); game.correctWord(); game.correctWord();
      const impossible = game.words[0];
      game.passWord();
      tick(roundTime());
      begin();
      game.correctWord();
      tick(roundTime());

      const second = first === 'A' ? 'B' : 'A';
      expect(game.summary!.impossible).toEqual([impossible]);
      expect(game.summary!.achievements).toEqual([
        { title: 'Turno de oro', teams: [first], detail: '3 aciertos en un turno' },
        { title: 'Mejor racha', teams: [first], detail: '3 seguidas sin fallar' },
        { title: 'Sin pasar ni una', teams: [second], detail: 'No pasaron ninguna palabra' }
      ]);
      game.restartGame();
      expect(game.summary).toBeNull();
      finish();
    }));
  });

  describe('ruleta de categoría', () => {
    it('gira, elige la categoría que salió y arranca el turno', fakeAsync(async () => {
      addCouples('A', 'B');
      await game.startGame();
      spyOn(Math, 'random').and.returnValue(0.99);
      game.spinCategory();
      expect(game.categoryRoll).toBe(1);
      game.spinCategory(); // un segundo clic mientras gira no cambia nada
      expect(game.categoryRoll).toBe(1);
      game.categoryRolled();
      expect(game.hasSelectedCategory).toBeFalse();
      tick(900);
      expect(game.selectedCategory).toBe('comida');
      expect(game.categoryRoll).toBeNull();
      expect(game.currentCouple).not.toBeNull();
      finish();
    }));
  });

  describe('salón de la fama', () => {
    it('cada partida terminada se guarda y suma al ranking de campeones', fakeAsync(async () => {
      await startWith('A', 'B');
      const first = game.currentCouple!.name;
      begin(); game.correctWord(); tick(roundTime());
      begin(); tick(roundTime());
      expect(game.history.length).toBe(1);
      expect(game.history[0].winner).toBe(first);
      expect(game.history[0].teams.map(t => t.score)).toEqual([1, 0]);

      game.restartGame();
      await game.startGame();
      game.selectedCategory = 'animales';
      game.loadWords();
      begin(); tick(roundTime());
      begin(); tick(roundTime());
      expect(game.history.length).toBe(2);
      expect(game.history[0].winner).toBeNull();
      expect(game.ranking).toEqual([{ name: first, wins: 1 }]);
      const fire = spyOn(Swal, 'fire').and.resolveTo({ isConfirmed: false } as any);
      await game.clearFame();
      expect(game.history.length).toBe(2);
      fire.and.resolveTo({ isConfirmed: true } as any);
      await game.clearFame();
      expect(game.history).toEqual([]);
      finish();
    }));
  });

  describe('recordar parejas', () => {
    it('las parejas registradas vuelven al abrir de nuevo, sin puntajes', fakeAsync(async () => {
      await startWith('A', 'B');
      begin(); game.correctWord(); tick(roundTime());
      const again = TestBed.createComponent(GameComponent).componentInstance;
      again.ngOnInit();
      expect(again.startingCouples.map(c => c.name)).toEqual(['A', 'B']);
      expect(again.startingCouples.every(c => c.score === 0)).toBeTrue();
      again.reset();
      expect(localStorage.getItem('chirrins-couples')).toBe('[]');
      finish();
    }));
  });

  describe('identidad de equipo', () => {
    it('cada pareja recibe un color distinto y lo conserva en la nueva partida', fakeAsync(async () => {
      await startWith('A', 'B', 'C');
      const colors = new Map([game.currentCouple!, ...game.startingCouples].map(c => [c.name, c.color]));
      expect(new Set(colors.values()).size).toBe(3);
      for (let i = 0; i < 3; i++) { begin(); tick(roundTime()); }
      game.restartGame();
      for (const c of game.startingCouples) expect(c.color).toBe(colors.get(c.name)!);
      finish();
    }));
  });

  describe('cuenta regresiva', () => {
    beforeEach(async () => await startWith('A', 'B'));

    it('la ronda arranca 3 s después de pulsar Comenzar, con 3-2-1-¡YA!', fakeAsync(() => {
      game.startRound();
      expect(game.countdown).toBe(3);
      expect(game.isCouplePlaying).toBeFalse();
      tick(1000);
      expect(game.countdown).toBe(2);
      tick(1000);
      expect(game.countdown).toBe(1);
      expect(game.isCouplePlaying).toBeFalse();
      tick(1000);
      expect(game.countdown).toBe(0);
      expect(game.isCouplePlaying).toBeTrue();
      expect(game.pausedTimeRemaining).toBe(roundTime());
      tick(600);
      expect(game.countdown).toBeNull();
      finish();
    }));

    it('durante la cuenta las teclas no suman ni pasan', fakeAsync(() => {
      game.startRound();
      const word = game.words[0];
      press('c');
      press('s');
      tick(2000);
      press('c');
      expect(game.currentCouple!.score).toBe(0);
      expect(game.words[0]).toBe(word);
      finish();
    }));

    it('pulsar Comenzar dos veces no inicia dos cuentas', fakeAsync(() => {
      game.startRound();
      tick(500);
      game.startRound();
      tick(2500);
      expect(sound.play.calls.allArgs().filter(([x]) => x === 'start').length).toBe(1);
      finish();
    }));
  });

  describe('reglas de partida', () => {
    /** Juega el turno actual acertando `hits` palabras y deja correr el tiempo. */
    function playTurn(hits: number) {
      const time = roundTime();
      begin();
      for (let i = 0; i < hits; i++) game.correctWord();
      tick(time);
    }

    it('por defecto la ronda dura 60 segundos', async () => {
      await startWith('A', 'B');
      expect(game.turnSeconds).toBe(60);
    });

    it('con 2 vueltas cada pareja juega dos veces y los puntos se acumulan', fakeAsync(async () => {
      game.config.laps = 2;
      await startWith('A', 'B');
      const first = game.currentCouple!;
      playTurn(1);
      playTurn(2);
      expect(game.lap).toBe(2);
      expect(game.currentCouple).toBe(first);
      expect(game.roundEnded).toBeFalse();
      playTurn(3);
      playTurn(1);
      finish();

      expect(game.roundEnded).toBeTrue();
      expect(game.endingCouples.map(c => c.score)).toEqual([4, 3]);
      expect(game.winner).toBe(first);
    }));

    it('con categoría por turno, vuelve a pedir categoría antes de cada pareja', fakeAsync(async () => {
      game.config.categoryPerTurn = true;
      await startWith('A', 'B');
      playTurn(1);
      expect(game.hasSelectedCategory).toBeFalse();
      expect(game.isCouplePlaying).toBeFalse();

      game.selectedCategory = 'comida';
      game.loadWords();
      expect(wordsStub.getWords).toHaveBeenCalledWith('comida', jasmine.any(Array));
      expect(game.endingCouples.length).toBe(1);
      expect(game.currentCouple).not.toBe(game.endingCouples[0]);
      finish();
    }));

    it('con categoría por turno, mientras cargan las palabras no se muestra el turno de la pareja anterior', fakeAsync(async () => {
      game.config.categoryPerTurn = true;
      await startWith('A', 'B');
      const played = game.currentCouple!;
      playTurn(0);
      const slow = new Subject<string[]>();
      wordsStub.getWords.and.returnValue(slow);
      game.selectedCategory = 'comida';
      game.loadWords();
      expect(game.hasSelectedCategory).toBeFalse(); // sigue la pantalla de categorías
      slow.next([...WORDS]);
      expect(game.hasSelectedCategory).toBeTrue();
      expect(game.currentCouple).not.toBe(played);
      finish();
    }));

    it('con categoría por turno y 2 vueltas, el marcador no repite a la pareja entre vueltas', fakeAsync(async () => {
      game.config.categoryPerTurn = true;
      game.config.laps = 2;
      await startWith('A', 'B');
      playTurn(1);
      game.selectedCategory = 'comida';
      game.loadWords();
      playTurn(0); // termina la vuelta 1; aún no se elige categoría
      expect(game.lap).toBe(2);
      expect(game.standings.length).toBe(2);
      expect(new Set(game.standings.map(c => c.id)).size).toBe(2);
      finish();
    }));

    it('rachas: 5 aciertos seguidos dan 7 puntos', fakeAsync(async () => {
      game.config.streaks = true;
      await startWith('A', 'B');
      begin();
      for (let i = 0; i < 5; i++) press('c');
      expect(game.currentCouple!.score).toBe(7);
      press('s');
      press('c');
      expect(game.currentCouple!.score).toBe(8);
      finish();
    }));

    it('palabra bomba: acertarla da 3 y pasarla quita 2', fakeAsync(async () => {
      spyOn(Math, 'random').and.returnValue(0);
      game.config.bomb = true;
      await startWith('A', 'B');
      begin();
      expect(game.isBomb).toBeTrue();
      press('c');
      expect(game.currentCouple!.score).toBe(3);
      press('s');
      expect(game.currentCouple!.score).toBe(1);
      press('s');
      expect(game.currentCouple!.score).toBe(0);
      finish();
    }));

    it('límite de pases: después de 3, pasar no hace nada', fakeAsync(async () => {
      game.config.passMode = 'limit';
      await startWith('A', 'B');
      begin();
      press('s');
      press('s');
      press('s');
      expect(game.canPassWord).toBeFalse();
      const word = game.words[0];
      press('s');
      expect(game.words[0]).toBe(word);
      finish();
    }));

    it('pasar con penalización resta 1, sin bajar de 0', fakeAsync(async () => {
      game.config.passMode = 'penalty';
      await startWith('A', 'B');
      begin();
      press('c');
      press('c');
      press('s');
      expect(game.currentCouple!.score).toBe(1);
      press('s');
      press('s');
      expect(game.currentCouple!.score).toBe(0);
      finish();
    }));

    it('robo: las palabras que un equipo pasa le salen primero al siguiente', fakeAsync(async () => {
      game.config.steal = true;
      await startWith('A', 'B', 'C');
      const first = game.currentCouple!;
      begin();
      const passed = [game.words[0], game.words[1]];
      press('s');
      press('s');
      press('c');
      tick(roundTime());

      expect(game.words.slice(0, 2)).toEqual(passed);
      expect(game.stolenWordFrom).toBe(first.name);
      begin();
      press('c');
      expect(game.stolenWordFrom).toBe(first.name);
      press('s'); // la vuelve a pasar: ahora la hereda el tercer equipo
      expect(game.stolenWordFrom).toBeUndefined();
      const second = game.currentCouple!;
      tick(roundTime());

      expect(game.words[0]).toBe(passed[1]);
      expect(game.stolenWordFrom).toBe(second.name);
      finish();
    }));

    it('robo con categoría por turno: no hereda palabras de otra categoría', fakeAsync(async () => {
      game.config.steal = true;
      game.config.categoryPerTurn = true;
      await startWith('A', 'B');
      begin();
      press('s');
      tick(roundTime());
      game.selectedCategory = 'comida';
      game.loadWords();
      expect(game.stolenWordFrom).toBeUndefined();
      finish();
    }));

    it('sin robo, pasar no traslada palabras', fakeAsync(async () => {
      await startWith('A', 'B');
      begin();
      const passed = game.words[0];
      press('s');
      tick(roundTime());
      expect(game.stolenWordFrom).toBeUndefined();
      expect(game.words[0]).not.toBe(passed);
      finish();
    }));

    it('ventaja al último: en la vuelta 2 el de menos puntos juega con 15 s extra', fakeAsync(async () => {
      game.config.laps = 2;
      game.config.comeback = true;
      await startWith('A', 'B');
      expect(game.turnSeconds).toBe(60);
      playTurn(3);
      playTurn(0);

      const leader = game.currentCouple!;
      expect(leader.score).toBe(3);
      expect(game.turnSeconds).toBe(60);
      playTurn(0);
      expect(game.currentCouple!.score).toBe(0);
      expect(game.bonusSeconds).toBe(15);
      expect(game.turnSeconds).toBe(75);
      finish();
    }));

    it('ruleta de retos: cada turno trae un reto distinto y no se puede empezar hasta que pare', fakeAsync(async () => {
      game.config.challenges = true;
      await startWith('A', 'B', 'C');
      const first = game.challengeIndex;
      expect(first).not.toBeNull();
      expect(game.canStartRound).toBeFalse();
      game.challengeRevealed = true;
      expect(game.canStartRound).toBeTrue();
      playTurn(1);
      expect(game.challengeIndex).not.toBe(first);
      expect(game.challengeRevealed).toBeFalse();
      finish();
    }));

    it('otro reto: vuelve a girar sin límite, bloquea Comenzar y no repite ni el actual ni el del turno anterior', fakeAsync(async () => {
      game.config.challenges = true;
      await startWith('A', 'B', 'C');
      const first = game.challengeIndex;
      game.respinChallenge(); // todavía gira: no cambia nada
      expect(game.challengeIndex).toBe(first);
      game.challengeRevealed = true;
      playTurn(1);
      for (let i = 0; i < 50; i++) {
        const current = game.challengeIndex;
        game.challengeRevealed = true;
        game.handleKeyDown(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
        expect(game.challengeIndex).not.toBe(current);
        expect(game.challengeIndex).not.toBe(first);
        expect(game.canStartRound).toBeFalse();
      }
      finish();
    }));

    it('cambia cada vuelta: cambia el modo con la vuelta y solo voz no trae retos de mímica', fakeAsync(async () => {
      game.config = { ...game.config, acting: 'perLap', challenges: true, laps: 4 };
      await startWith('A', 'B');
      expect(game.mode.name).toBe('Mímica y voz');
      playTurn(0);
      playTurn(0);
      expect(game.lap).toBe(2);
      expect(game.mode.name).toBe('Solo voz');
      expect(CHALLENGES[game.challengeIndex!].when.modes).toContain(game.mode);
      finish();
    }));

    it('categorías que no encajan: deshabilitadas con su motivo, fuera de Ligadito y de la ruleta', async () => {
      wordsStub.getCategories.and.returnValue(['animales', 'capitales', 'famosos', 'ligadito']);
      game.ngOnInit();
      game.config.acting = 'mime';
      expect(game.blockReason('capitales')).toContain('ciudad');
      expect(game.blockReason('animales')).toBeNull();
      expect(game.blockReason('ligadito')).toBeNull();
      expect(game.ligaditoLeftOut).toContain('capitales');
      spyOn(Math, 'random').and.returnValue(0.99);
      game.spinCategory();
      expect(['animales', 'ligadito']).toContain(game.categories[game.categoryRoll!]);
      game.categoryRoll = null;
      game.startingCouples = [{ id: 'x', name: 'X', score: 0, color: '#fff' }];
      game.selectedCategory = 'ligadito';
      game.loadWords();
      expect(wordsStub.getWords).toHaveBeenCalledWith('ligadito', jasmine.arrayContaining(['capitales', 'famosos']));
      game.config.acting = 'voice';
      expect(game.blockReason('capitales')).toBeNull();
    });

    it('relámpago final: la última vuelta dura la mitad y cada acierto vale doble', fakeAsync(async () => {
      game.config = { ...game.config, lightning: true, laps: 2, roundSeconds: 60 };
      await startWith('A', 'B');
      expect(game.turnSeconds).toBe(60);
      playTurn(1);
      playTurn(1);
      expect(game.lap).toBe(2);
      expect(game.lightning).toBeTrue();
      expect(game.turnSeconds).toBe(30);
      const before = game.currentCouple!.score;
      begin();
      game.correctWord();
      expect(game.currentCouple!.score).toBe(before + 2);
      finish();
    }));

    describe('muerte súbita', () => {
      /** Termina 1–1 entre A y B (C con 0) y devuelve el componente en el duelo. */
      async function tieAB() {
        game.config.suddenDeath = true;
        await startWith('A', 'B', 'C');
        for (let i = 0; i < 3; i++) playTurn(game.currentCouple!.name === 'C' ? 0 : 1);
      }

      it('un empate arriba lleva al duelo solo entre los empatados, a 30 s', fakeAsync(async () => {
        await tieAB();
        expect(game.roundEnded).toBeFalse();
        expect(game.duel!.round).toBe(1);
        expect(game.turnSeconds).toBe(30);
        expect(['A', 'B']).toContain(game.currentCouple!.name);
        finish();
      }));

      it('gana quien adivina más rápido y queda primero en la tabla', fakeAsync(async () => {
        await tieAB();
        const first = game.currentCouple!.name;
        begin(); tick(5000); game.correctWord();          // 5 s
        begin(); tick(2000); game.correctWord();          // 2 s: gana el segundo
        const second = first === 'A' ? 'B' : 'A';
        expect(game.roundEnded).toBeTrue();
        expect(game.winner!.name).toBe(second);
        expect(game.hasATie).toBeFalse();
        expect(game.duelWinTime).toBe(2000);
        expect(game.endingCouples.map(c => c.name)).toEqual([second, first, 'C']);
        expect(game.endingCouples.map(c => c.score)).toEqual([1, 1, 0]);
        finish();
      }));

      it('si nadie adivina, se juega otra ronda', fakeAsync(async () => {
        await tieAB();
        begin(); game.passWord();
        begin(); tick(game.turnSeconds * 1000);
        expect(game.roundEnded).toBeFalse();
        expect(game.duel!.round).toBe(2);
        begin(); game.correctWord();
        begin(); game.passWord();
        expect(game.roundEnded).toBeTrue();
        finish();
      }));

      it('sin la regla, el empate termina la partida como antes', fakeAsync(async () => {
        await startWith('A', 'B');
        playTurn(1); playTurn(1);
        expect(game.roundEnded).toBeTrue();
        expect(game.hasATie).toBeTrue();
        expect(game.duel).toBeNull();
        finish();
      }));
    });

    it('detalles: abre el panel con la regla y no activa el interruptor; se cierra', async () => {
      game.showConfig = true;
      fixture.detectChanges();
      const btn = [...fixture.nativeElement.querySelectorAll('.info-btn')].find((b: HTMLButtonElement) => b.textContent!.includes('retos')) as HTMLButtonElement;
      expect(btn.textContent).toContain(`Ver los ${CHALLENGES.length} retos`);
      btn.click();
      fixture.detectChanges();
      const dialog: HTMLDialogElement = fixture.nativeElement.querySelector('dialog.info-dialog');
      expect(dialog.open).toBeTrue();
      expect(dialog.querySelectorAll('.info-list li').length).toBe(CHALLENGES.length);
      expect(game.config.challenges).toBeFalse();
      game.closeInfo();
      dialog.dispatchEvent(new Event('close'));
      fixture.detectChanges();
      expect(dialog.open).toBeFalse();
      expect(game.info).toBeNull();
    });

    it('sin la ruleta de retos no hay reto y se puede empezar de una', async () => {
      await startWith('A', 'B');
      expect(game.challenge).toBeNull();
      expect(game.canStartRound).toBeTrue();
    });

    it('empezar la partida guarda la configuración', async () => {
      game.config.roundSeconds = 30;
      await startWith('A', 'B');
      expect(JSON.parse(localStorage.getItem('chirrins-config')!).roundSeconds).toBe(30);
      localStorage.removeItem('chirrins-config');
    });
  });

  describe('sonidos', () => {
    const played = () => sound.play.calls.allArgs().map(([sfx]) => sfx);

    it('arranque, acierto, pase, tic-tac final y bocina', fakeAsync(async () => {
      await startWith('A', 'B');
      begin();
      press('c');
      press('s');
      expect(played()).toEqual(['count', 'count', 'count', 'start', 'hit', 'pass']);

      sound.play.calls.reset();
      tick(roundTime());
      const sfx = played();
      expect(sfx.filter(x => x === 'tick').length).toBe(7);
      expect(sfx.filter(x => x === 'tickUrgent').length).toBe(3);
      expect(sfx).toContain('timeUp');
      finish();
    }));

    it('la racha sube el tono y avisa al llegar a 3', fakeAsync(async () => {
      game.config.streaks = true;
      await startWith('A', 'B');
      begin();
      press('c');
      press('c');
      press('c');
      expect(sound.play.calls.allArgs()).toEqual([['count'], ['count'], ['count'], ['start'], ['hit', 0], ['hit', 1], ['hit', 2], ['streak']]);
      finish();
    }));

    it('bomba: sirena al aparecer, fanfarria al acertar, explosión al pasar', fakeAsync(async () => {
      spyOn(Math, 'random').and.returnValue(0);
      game.config.bomb = true;
      await startWith('A', 'B');
      begin();
      press('c');
      press('s');
      expect(played()).toEqual(['count', 'count', 'count', 'start', 'bombHit', 'bombAppear', 'bombPass', 'bombAppear']);
      finish();
    }));

    it('al final suena la fanfarria si hay ganador y otra cosa si hay empate', fakeAsync(async () => {
      await startWith('A', 'B');
      begin(); press('c'); tick(roundTime());
      begin(); tick(roundTime());
      finish();
      expect(played()).toContain('win');
    }));

    it('la tecla M silencia, salvo cuando se escribe en un campo', () => {
      game.handleKeyDown(new KeyboardEvent('keydown', { key: 'm' }));
      expect(sound.toggle).toHaveBeenCalledTimes(1);

      const input = document.createElement('input');
      const event = new KeyboardEvent('keydown', { key: 'm' });
      Object.defineProperty(event, 'target', { value: input });
      game.handleKeyDown(event);
      expect(sound.toggle).toHaveBeenCalledTimes(1);
    });
  });

  describe('tema y animaciones de la ronda', () => {
    it('cada acierto y pase deja un momento nuevo con los puntos que cambió', fakeAsync(async () => {
      game.config.streaks = true;
      game.config.passMode = 'penalty';
      await startWith('A', 'B');
      begin();
      expect(game.moment).toBeNull();
      press('s'); // en cero, la penalización no baja más
      expect(game.moment).toEqual(jasmine.objectContaining({ kind: 'pass', points: 0 }));
      const ids = [game.moment!.id];
      for (const points of [1, 1, 1, 2]) {
        press('c');
        expect(game.moment).toEqual(jasmine.objectContaining({ kind: 'hit', points }));
        ids.push(game.moment!.id);
      }
      press('s');
      expect(game.moment).toEqual(jasmine.objectContaining({ kind: 'pass', points: -1 }));
      expect(new Set(ids).size).toBe(ids.length);
      expect(game.turnHits).toEqual([1, 1, 1, 2]);
      tick(roundTime());
      expect(game.moment).withContext('el siguiente turno empieza limpio').toBeNull();
      expect(game.turnHits).toEqual([]);
      finish();
    }));

    it('el tiempo que queda va de 1 a 0 y avisa en los últimos 10 s', fakeAsync(async () => {
      await startWith('A', 'B');
      expect(game.timeLeft).toBe(1);
      begin();
      tick(roundTime() / 2);
      expect(game.timeLeft).toBeCloseTo(.5, 1);
      expect(game.critical).toBeFalse();
      tick(roundTime() / 2 - 10000);
      expect(game.critical).toBeTrue();
      game.pauseGame();
      expect(game.critical).toBeFalse();
      finish();
    }));

    it('avisa lo que logra cada acierto: robar, armar racha y tomar la punta', fakeAsync(async () => {
      game.config.streaks = true;
      game.config.steal = true;
      await startWith('A', 'B');
      begin();
      press('c'); press('c');
      expect(game.moment!.note).withContext('sin rival con puntos no hay punta que tomar').toBeUndefined();
      press('c');
      expect(game.moment!.note!.kind).toBe('streak');
      press('s');
      expect(game.moment!.note!.kind).toBe('lost');
      expect(sound.play).toHaveBeenCalledWith('lost');
      tick(roundTime());
      expect(game.turnEnd).toBe('¡Tiempo! 3 aciertos');

      begin();
      expect(game.turnEnd).withContext('se quita al comenzar').toBeNull();
      press('c');
      expect(game.moment!.note!.kind).toBe('steal');
      press('c'); press('c'); // 3 a 3: racha, todavía sin pasar
      expect(game.moment!.note!.kind).toBe('streak');
      expect(sound.play).not.toHaveBeenCalledWith('lead');
      press('c');
      expect(game.moment!.note!.kind).toBe('lead');
      expect(sound.play).toHaveBeenCalledWith('lead');
      press('c');
      expect(game.moment!.note).withContext('ya iba de primero').toBeUndefined();
      finish();
    }));

    it('la bomba queda marcada al acertarla y al pasarla', fakeAsync(async () => {
      game.config.bomb = true;
      await startWith('A', 'B');
      begin();
      for (const [key, bomb] of [['c', true], ['s', true], ['c', false], ['s', false]] as const) {
        game.isBomb = bomb;
        press(key);
        expect(game.moment!.bomb).withContext(key).toBe(bomb);
      }
      finish();
    }));

    it('elegir tema a mitad de ronda la pausa y las teclas no juegan con el panel abierto', fakeAsync(async () => {
      await startWith('A', 'B');
      fixture.detectChanges();
      begin();
      game.openSettings();
      expect(game.isPaused).toBeTrue();
      press('b');
      press('c');
      expect(game.isPaused).toBeTrue();
      expect(game.currentCouple!.score).toBe(0);
      game.closeSettings();
      press('b');
      expect(game.isPaused).toBeFalse();
      finish();
    }));
  });

  it('renderiza la pantalla inicial', () => {
    expect(fixture.nativeElement.querySelector('h1').textContent).toContain('Charadas');
  });
});
