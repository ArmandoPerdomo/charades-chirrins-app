import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { Moment } from './moment';
import { ReactionComponent } from './reaction.component';
import { SceneComponent } from './scene.component';
import { dominoChain, runners, TallyComponent } from './tally.component';
import { ThemeService } from './theme.service';
import { THEMES } from './themes';
import { CARD_EXIT_MS, WordCardComponent } from './word-card.component';

const hit = (id: number, points = 1): Moment => ({ id, kind: 'hit', points });
const pass = (id: number): Moment => ({ id, kind: 'pass', points: 0 });

function set<T>(fixture: ComponentFixture<T>, inputs: Partial<Record<keyof T & string, unknown>>) {
  for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
  fixture.detectChanges();
}
const count = (f: ComponentFixture<unknown>, selector: string) => f.nativeElement.querySelectorAll(selector).length as number;

describe('ThemeService', () => {
  afterEach(() => {
    localStorage.removeItem('chirrins-theme');
    document.documentElement.dataset['theme'] = 'nevera';
  });

  it('aplica el tema al documento y lo recuerda', () => {
    localStorage.removeItem('chirrins-theme');
    const service = TestBed.inject(ThemeService);
    expect(document.documentElement.dataset['theme']).toBe('nevera');
    for (const { id } of THEMES) {
      service.set(id);
      expect(service.current.id).toBe(id);
      expect(document.documentElement.dataset['theme']).toBe(id);
      expect(localStorage.getItem('chirrins-theme')).toBe(id);
    }
  });
});

describe('WordCardComponent', () => {
  let fixture: ComponentFixture<WordCardComponent>;
  const text = (selector: string) => (fixture.nativeElement.querySelector(selector)?.textContent ?? '').replace(/\s+/g, ' ').trim();

  beforeEach(() => {
    fixture = TestBed.createComponent(WordCardComponent);
    set(fixture, { word: 'uno', theme: THEMES[0], moment: null });
  });
  afterEach(() => fixture.destroy());

  it('pinta la palabra letra por letra', () => {
    expect(count(fixture, '.w-card')).toBe(1);
    expect(count(fixture, '.is-in .w-ch')).toBe(3);
    expect(text('.is-in')).toBe('uno');
  });

  for (const [kind, moment] of [['hit', hit(1)], ['pass', pass(1)]] as const) {
    it(`${kind}: la palabra anterior sale animada y luego desaparece`, fakeAsync(() => {
      set(fixture, { word: 'dos', moment });
      expect(text(`.is-${kind}`)).toBe('uno');
      expect(text('.is-in')).toBe('dos');
      tick(CARD_EXIT_MS);
      fixture.detectChanges();
      expect(count(fixture, '.w-card')).toBe(1);
      expect(text('.is-in')).toBe('dos');
    }));
  }

  it('si sale la misma palabra dos veces, igual se anima', fakeAsync(() => {
    set(fixture, { moment: hit(1) });
    expect(count(fixture, '.is-hit')).toBe(1);
    expect(count(fixture, '.is-in')).toBe(1);
    tick(CARD_EXIT_MS);
  }));

  it('aciertos muy seguidos: siempre queda una sola palabra activa, la última', fakeAsync(() => {
    ['dos', 'tres', 'cuatro'].forEach((word, i) => set(fixture, { word, moment: hit(i + 1) }));
    expect(count(fixture, '.is-in')).toBe(1);
    expect(text('.is-in')).toBe('cuatro');
    tick(CARD_EXIT_MS);
    fixture.detectChanges();
    expect(count(fixture, '.w-card')).toBe(1);
  }));

  it('la pausa cambia el texto sin contarlo como acierto ni pase', fakeAsync(() => {
    set(fixture, { word: 'En pausa' });
    expect(count(fixture, '.is-swap')).toBe(1);
    expect(count(fixture, '.is-hit, .is-pass')).toBe(0);
    tick(CARD_EXIT_MS);
  }));

  it('marca la bomba', () => {
    set(fixture, { bomb: true });
    expect(count(fixture, '.is-in.is-bomb')).toBe(1);
  });
});

describe('dominoChain', () => {
  it('cada ficha empata con la anterior y solo los aciertos que valen más de 1 son dobles', () => {
    const hits = [1, 1, 1, 2, 2, 1, 3, 1, 1, 1, 1, 1];
    const chain = dominoChain(hits);
    chain.forEach((tile, i) => {
      if (i) expect(tile.a).toBe(chain[i - 1].b);
      expect(tile.double).toBe(hits[i] > 1);
      expect(tile.a === tile.b).withContext(`ficha ${i}`).toBe(tile.double);
      expect(tile.b).toBeGreaterThanOrEqual(0);
      expect(tile.b).toBeLessThanOrEqual(6);
    });
  });
});

describe('runners', () => {
  it('con tres aciertos seguidos hay bases llenas; el cuarto manda uno a home', () => {
    expect(runners(0, 0)).toEqual([]);
    expect(runners(3, 3).map(r => r.base)).toEqual([1, 2, 3]);
    expect(runners(4, 4)).toEqual([{ id: 3, base: 1 }, { id: 2, base: 2 }, { id: 1, base: 3 }, { id: 0, base: 4 }]);
  });

  it('pasar rompe la racha y vacía las bases', () => {
    expect(runners(5, 0)).toEqual([]);
    expect(runners(6, 1)).toEqual([{ id: 5, base: 1 }]);
  });
});

describe('TallyComponent', () => {
  let fixture: ComponentFixture<TallyComponent>;
  beforeEach(() => fixture = TestBed.createComponent(TallyComponent));

  it('nevera: un imán por acierto, máximo 8', () => {
    set(fixture, { theme: 'nevera', hits: [1, 1, 2] });
    expect(count(fixture, '.t-fruit')).toBe(3);
    set(fixture, { hits: Array(12).fill(1) });
    expect(count(fixture, '.t-fruit')).toBe(8);
  });

  it('béisbol: un corredor por acierto seguido', () => {
    set(fixture, { theme: 'beisbol', hits: [1, 1], streak: 2 });
    expect(count(fixture, '.t-runner')).toBe(2);
    set(fixture, { streak: 0 });
    expect(count(fixture, '.t-runner')).toBe(0);
  });

  it('dominó: fichas en la cadena, dobles atravesados y pases boca abajo', () => {
    set(fixture, { theme: 'domino', hits: [1, 2], passes: 2 });
    expect(count(fixture, '.t-tile')).toBe(2);
    expect(count(fixture, '.t-tile.is-double')).toBe(1);
    expect(count(fixture, '.t-pile i')).toBe(2);
  });

  it('Navidad: una hallaca por acierto; si vale más, pan de jamón', () => {
    set(fixture, { theme: 'navidad', hits: [1, 2, 1] });
    expect(count(fixture, '.t-food i')).toBe(3);
    expect(count(fixture, '.t-food .is-double')).toBe(1);
  });

  it('cinético: una franja por acierto, más alta si vale más', () => {
    set(fixture, { theme: 'cinetico', hits: [1, 1, 3] });
    expect(count(fixture, '.t-bars i')).toBe(3);
    expect(count(fixture, '.t-bars .is-double')).toBe(1);
  });
});

describe('SceneComponent', () => {
  let fixture: ComponentFixture<SceneComponent>;
  beforeEach(() => fixture = TestBed.createComponent(SceneComponent));

  it('cada tema pinta su propio fondo', () => {
    for (const [theme, own] of [['nevera', '.s-door'], ['beisbol', '.s-crowd'], ['domino', '.s-palm'], ['cinetico', '.s-bars'], ['navidad', '.s-avila']]) {
      set(fixture, { theme });
      for (const selector of ['.s-door', '.s-crowd', '.s-palm', '.s-bars', '.s-avila']) {
        expect(count(fixture, selector) > 0).withContext(`${theme} ${selector}`).toBe(selector === own);
      }
    }
  });

  it('cinético: el color se retira según el tiempo que queda', () => {
    for (const [time, off] of [[1, 0], [.5, 24], [0, 48]]) {
      set(fixture, { theme: 'cinetico', time });
      expect(count(fixture, '.s-bars .off')).withContext(String(time)).toBe(off);
    }
  });

  it('cinético: ondas al acertar (más si vale más) y barrido al pasar', () => {
    set(fixture, { theme: 'cinetico', moment: hit(1) });
    expect(count(fixture, '.s-ring')).toBe(2);
    set(fixture, { moment: hit(2, 3) });
    expect(count(fixture, '.s-ring')).toBe(4);
    set(fixture, { moment: pass(3) });
    expect(count(fixture, '.s-ring')).toBe(0);
    expect(count(fixture, '.s-sweep')).toBe(1);
  });

  it('Navidad: la guirnalda se apaga con el tiempo; cohetes al acertar y apagón al pasar', () => {
    set(fixture, { theme: 'navidad', time: .5, moment: hit(1, 2) });
    expect(count(fixture, '.s-lights .off')).toBe(16);
    expect(count(fixture, '.s-rocket')).toBe(3);
    set(fixture, { moment: pass(2) });
    expect(count(fixture, '.s-rocket')).toBe(0);
    expect(count(fixture, '.s-blackout')).toBe(1);
  });

  it('béisbol: el público hace la ola en cada acierto y no al pasar', () => {
    set(fixture, { theme: 'beisbol', moment: hit(1) });
    expect(count(fixture, '.ola-b')).toBe(2);
    set(fixture, { moment: hit(2) });
    expect(count(fixture, '.ola-a')).toBe(2); // cambia de nombre para reiniciar la animación
    set(fixture, { moment: pass(3) });
    expect(count(fixture, '.ola-a, .ola-b')).toBe(0);
  });
});

describe('ReactionComponent', () => {
  let fixture: ComponentFixture<ReactionComponent>;
  beforeEach(() => fixture = TestBed.createComponent(ReactionComponent));

  it('la bomba aparece con su mecha; acertarla la desactiva y pasarla la explota', () => {
    set(fixture, { bomb: true });
    expect(count(fixture, '.g-bomb .g-spark')).toBe(1);
    set(fixture, { bomb: false, moment: { ...hit(1, 3), bomb: true } });
    expect(count(fixture, '.g-bomb')).toBe(0);
    expect(count(fixture, '.is-defused')).toBe(1);
    set(fixture, { moment: { ...pass(2), bomb: true } });
    expect(count(fixture, '.is-defused')).toBe(0);
    expect(count(fixture, '.is-boom .g-puff')).toBe(5);
  });

  it('un acierto o pase corriente no agrega nada', () => {
    set(fixture, { moment: hit(1) });
    expect(fixture.nativeElement.children.length).toBe(0);
  });

  it('muestra el aviso: corona al tomar la punta y dos mitades al perder la racha', () => {
    set(fixture, { moment: { ...hit(1), note: { kind: 'lead', text: '¡Al frente!' } } });
    expect(count(fixture, '.is-lead .g-crown')).toBe(1);
    set(fixture, { moment: { ...pass(2), note: { kind: 'lost', text: 'Se cortó la racha' } } });
    expect(count(fixture, '.is-lost b')).toBe(2);
  });
});
