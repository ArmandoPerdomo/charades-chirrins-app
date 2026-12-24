import { ComponentFixture, TestBed, discardPeriodicTasks, fakeAsync, flush, tick } from '@angular/core/testing';
import { of } from 'rxjs';
import Swal from 'sweetalert2';

import { GameComponent } from './game.component';
import { WordsService } from '../words.service';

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

  beforeEach(async () => {
    wordsStub = jasmine.createSpyObj('WordsService', ['getCategories', 'getWords']);
    wordsStub.getCategories.and.returnValue(['animales', 'comida']);
    wordsStub.getWords.and.callFake(() => of([...WORDS]));

    // WordsService se provee a nivel de componente, así que se reemplaza ahí.
    await TestBed.configureTestingModule({ imports: [GameComponent] })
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

  const roundTime = () => game.REMAINING_TIME_IN_SECONDS * 1000;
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
      expect(wordsStub.getWords).toHaveBeenCalledWith('animales');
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

      game.startRound();
      press('c');
      press('s');
      press('c');
      expect(game.currentCouple!.score).toBe(2);
      finish();
    }));

    it('en pausa las teclas c y s no hacen nada', fakeAsync(() => {
      game.startRound();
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
      game.startRound();
      tick(roundTime());
      expect(game.endingCouples).toEqual([first!]);
      expect(game.currentCouple).not.toBe(first);
      expect(game.isCouplePlaying).toBeFalse();
      finish();
    }));

    it('pausar congela el tiempo y reanudar continúa donde quedó', fakeAsync(() => {
      const first = game.currentCouple;
      game.startRound();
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
      game.startRound();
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
      game.startRound();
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
    game.startRound();
    game.correctWord();
    tick(roundTime());
    game.startRound();
    game.correctWord();

    await game.resetGame();
    finish();

    expect(game.gameStarted).toBeFalse();
    expect(game.isCouplePlaying).toBeFalse();
    expect(game.startingCouples.map(c => c.name).sort()).toEqual(['A', 'B', 'C']);
    expect(game.startingCouples.every(c => c.score === 0)).toBeTrue();
  }));

  it('renderiza la pantalla inicial', () => {
    expect(fixture.nativeElement.querySelector('h1').textContent).toContain('Charadas');
  });
});
