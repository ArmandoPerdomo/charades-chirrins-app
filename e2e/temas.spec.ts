import { readdirSync, readFileSync } from 'node:fs';
import { expect, Page, test } from '@playwright/test';
import { comenzar, elegirCategoria, empezar, puntos, pulsarComenzar, registrar, tablaFinal, terminarTurno, texto } from './helpers';

/** Selector y animación que debe tener (prefijo del @keyframes). */
type Animacion = [selector: string, nombre: string];

interface Caso {
  id: string;
  nombre: string;
  cuenta: Animacion;
  turno: Animacion;
  entra: Animacion;
  acierto: Animacion[];
  pase: Animacion[];
  /** Con bases llenas / racha. */
  racha: string;
  bomba: { aviso: string; animacion?: Animacion };
  critico: Animacion[];
}

const TEMAS: Caso[] = [
  {
    id: 'nevera', nombre: 'Imanes en la nevera',
    cuenta: ['.count-face', 'nev-pegar'], turno: ['.ready-name', 'nev-pegar'], entra: ['.w-card.is-in .w-ch', 'nev-pegar'],
    acierto: [['.w-card.is-hit .w-ch', 'nev-caer'], ['.t-fruits .t-fruit', 'nev-pegar']],
    pase: [['.w-card.is-pass .w-ch', 'nev-barrer']],
    racha: 'Racha', bomba: { aviso: 'Palabra bomba', animacion: ['.w-card.is-in.is-bomb .w-ch', 'nev-temblar'] },
    critico: [['.live-time', 'nev-timbre']]
  },
  {
    id: 'beisbol', nombre: 'Cartel de béisbol',
    cuenta: ['.count-face', 'bei-lanzar'], turno: ['.ready-name', 'bei-tablilla'], entra: ['.w-card.is-in .w-ch', 'bei-tablilla'],
    acierto: [['.w-card.is-hit .w-ch', 'bei-voltear'], ['.s-ball', 'bei-jonron'], ['.s-crowd i', 'bei-ola'], ['.t-runner', 'bei-correr']],
    pase: [['.w-card.is-pass .w-ch', 'bei-voltear']],
    racha: 'Bases llenas', bomba: { aviso: 'Cuenta llena', animacion: ['.live-panel', 'bei-alarma'] },
    critico: [['.live-clock', 'bei-pulso'], ['.s-crowd i', 'bei-ola']]
  },
  {
    id: 'domino', nombre: 'Dominó en el patio',
    cuenta: ['.count-face', 'dom-colocar'], turno: ['.ready-name', 'dom-repartir'], entra: ['.w-card.is-in', 'dom-repartir'],
    acierto: [['.w-card.is-hit', 'dom-golpe'], ['.live-door', 'dom-mesa'], ['.t-tile', 'dom-colocar']],
    pase: [['.w-card.is-pass', 'dom-voltear'], ['.t-pile i', 'dom-colocar']],
    racha: 'Puros dobles', bomba: { aviso: 'La cochina' },
    critico: [['.live-time', 'dom-nervios']]
  },
  {
    id: 'cinetico', nombre: 'Arte cinético',
    cuenta: ['.count-face span', 'cin-numero'], turno: ['.ready-name', 'cin-revelar'], entra: ['.w-card.is-in', 'cin-revelar'],
    acierto: [['.w-card.is-hit', 'cin-estallar'], ['.s-ring', 'cin-onda'], ['.t-bars i', 'cin-crecer']],
    pase: [['.w-card.is-pass', 'cin-cerrar'], ['.s-sweep', 'cin-barrido']],
    racha: 'Racha', bomba: { aviso: 'Palabra bomba' },
    critico: [['.s-bars i', 'cin-vibrar']]
  },
  {
    id: 'navidad', nombre: 'Navidad en Caracas',
    cuenta: ['.count-face', 'nav-estrella'], turno: ['.ready-name', 'nav-prender'], entra: ['.w-card.is-in .w-ch', 'nav-prender'],
    acierto: [['.w-card.is-hit .w-ch', 'nav-elevar'], ['.s-rocket', 'nav-cohete'], ['.s-lights i', 'nav-luz'], ['.t-food i', 'nav-servir']],
    pase: [['.w-card.is-pass .w-ch', 'nav-apagar'], ['.s-blackout', 'nav-apagon']],
    racha: 'Parranda prendida', bomba: { aviso: 'El tumbarrancho' },
    critico: [['.live-clock', 'nav-campana'], ['.s-lights i', 'nav-luz']]
  }
];

async function elegirTema(page: Page, nombre: string) {
  await page.getByRole('button', { name: 'Cambiar tema' }).click();
  await page.getByRole('radio', { name: new RegExp(nombre) }).check();
  await page.getByRole('button', { name: 'Listo' }).click();
}

const temaActivo = (page: Page) => page.evaluate(() => document.documentElement.dataset['theme']);

/** Detiene el reloj de la página: así la palabra que sale no se borra mientras se revisa su animación. */
const congelar = async (page: Page) => page.clock.pauseAt(await page.evaluate(() => Date.now() + 100));

/** El elemento está en pantalla con esa animación, y su @keyframes existe de verdad (un nombre mal escrito no anima). */
async function esperaAnimacion(page: Page, [selector, nombre]: Animacion) {
  await expect(page.locator(selector).first(), `${selector} → ${nombre}`).toHaveCSS('animation-name', new RegExp(nombre));
  const definida = await page.locator(selector).first().evaluate(el => {
    const existentes = [...document.styleSheets].flatMap(hoja => {
      try { return [...hoja.cssRules]; } catch { return []; } // hojas de otro dominio (letras)
    }).filter(r => r instanceof CSSKeyframesRule).map(r => (r as CSSKeyframesRule).name);
    return getComputedStyle(el).animationName.split(', ').every(n => existentes.includes(n));
  });
  expect(definida, `@keyframes de ${selector}`).toBe(true);
}

/** Compara el inicio y el final de la animación de salida: algo visible tiene que cambiar. */
const seMueve = (page: Page, selector: string) => page.locator(selector).first().evaluate(el => {
  const animacion = el.getAnimations()[0];
  const foto = () => {
    const { transform, opacity } = getComputedStyle(el);
    return [transform, opacity, getComputedStyle(el).getPropertyValue('--slat')].join('|');
  };
  animacion.pause();
  animacion.currentTime = 0;
  const inicio = foto();
  animacion.currentTime = Number(animacion.effect!.getComputedTiming().endTime);
  return inicio !== foto();
});

/** Texto que se ve en la tarjeta (las letras van sueltas). */
const enTarjeta = (page: Page) => page.locator('.w-card.is-in .w-line').evaluateAll(l => l.map(x => x.textContent).join(' '));

const parejas = [['Pedro', 'Ana'], ['Luis', 'Carla']] as [string, string][];

test.describe('selector de tema', () => {
  test('nevera por defecto; cada tema se aplica al instante, cambia la letra y los colores, y se recuerda', async ({ page }) => {
    await page.goto('/');
    expect(await temaActivo(page)).toBe('nevera');

    const estilos = new Set<string>();
    for (const { id, nombre } of TEMAS) {
      await elegirTema(page, nombre);
      expect(await temaActivo(page)).toBe(id);
      estilos.add(await page.evaluate(() => {
        const s = getComputedStyle(document.documentElement);
        return s.getPropertyValue('--ink') + s.getPropertyValue('--display');
      }));
      await page.reload();
      expect(await temaActivo(page)).toBe(id);
      await page.getByRole('button', { name: 'Cambiar tema' }).click();
      await expect(page.getByRole('radio', { name: new RegExp(nombre) })).toBeChecked();
      await page.getByRole('button', { name: 'Listo' }).click();
    }
    expect(estilos.size).toBe(TEMAS.length);
  });

  test('cambiar de tema a mitad de ronda la pausa y conserva palabra, puntos y tiempo', async ({ page }) => {
    await registrar(page, parejas);
    await empezar(page, 'animales');
    await comenzar(page);
    await page.keyboard.press('c');
    await page.keyboard.press('c');
    await congelar(page);
    const palabra = await texto(page, '.live-word');
    const reloj = await texto(page, '.live-clock');

    for (const { id, nombre } of [...TEMAS.slice(1), TEMAS[0]]) {
      await elegirTema(page, nombre);
      expect(await temaActivo(page)).toBe(id);
      await expect(page.locator('.live-word')).toHaveText('En pausa');
      expect(await enTarjeta(page)).toBe('En pausa'); // la palabra no se filtra
      await expect(page.locator('.live-clock')).toHaveText(reloj);
      await page.getByRole('button', { name: 'Reanudar' }).click();
      await page.clock.runFor(10); // el reloj está congelado: deja que el temporizador arranque
      await expect(page.locator('.live-word')).toHaveText(palabra);
      await expect(puntos(page)).toHaveText('2');
    }
  });
});

for (const tema of TEMAS) {
  test.describe(`tema ${tema.id}`, () => {
    /** Registra, elige el tema por la interfaz y deja el turno listo para comenzar. */
    async function preparar(page: Page, categoria: string, reglas?: (page: Page) => Promise<void>) {
      await registrar(page, parejas);
      await elegirTema(page, tema.nombre);
      await empezar(page, categoria, reglas);
      expect(await temaActivo(page)).toBe(tema.id);
    }

    test('animaciones de turno, cuenta regresiva, acierto, pase y racha', async ({ page }) => {
      await preparar(page, 'animales', p => p.getByRole('checkbox', { name: /Rachas/ }).check());
      await esperaAnimacion(page, tema.turno);

      await congelar(page);
      await page.getByRole('button', { name: 'Comenzar' }).click();
      await page.clock.runFor(10);
      await expect(page.locator('.countdown')).toBeVisible();
      await esperaAnimacion(page, tema.cuenta);
      await page.clock.runFor(4000);
      await expect(page.locator('.countdown')).toBeHidden();
      await esperaAnimacion(page, tema.entra);

      const primera = await texto(page, '.live-word');
      expect(await enTarjeta(page)).toBe(primera);
      await page.keyboard.press('c');
      await expect(page.locator('.live-plus')).toHaveText('+1');
      for (const a of tema.acierto) await esperaAnimacion(page, a);
      expect(await seMueve(page, tema.acierto[0][0])).toBe(true);
      expect(await enTarjeta(page)).toBe(await texto(page, '.live-word'));
      await esperaAnimacion(page, ['.btn-hit', 'g-pulsar']); // el botón se hunde aunque se use el teclado
      await esperaAnimacion(page, ['.live-stage .g-p', 'g-volar']);

      await page.clock.runFor(1000); // la palabra acertada ya se fue
      await expect(page.locator('.w-card')).toHaveCount(1);

      await page.keyboard.press('s');
      await expect(page.locator('.live-plus')).toHaveCount(0);
      for (const a of tema.pase) await esperaAnimacion(page, a);
      expect(await seMueve(page, tema.pase[0][0])).toBe(true);
      await page.clock.runFor(1000);

      for (let i = 0; i < 3; i++) await page.keyboard.press('c');
      await expect(page.locator('.live')).toHaveClass(/is-hot/);
      await expect(page.locator('.flag-streak')).toContainText(tema.racha);
      await esperaAnimacion(page, ['.g-note.is-streak', 'g-aviso']);
      await page.keyboard.press('c');
      await expect(page.locator('.live-plus')).toHaveText('+2');
      await page.keyboard.press('s');
      await esperaAnimacion(page, ['.g-note.is-lost b', 'g-partir']);
    });

    test('la ruleta gira con topes y al caer estalla; el fin del turno avisa y no estorba', async ({ page }) => {
      await registrar(page, parejas);
      await elegirTema(page, tema.nombre);
      await page.getByRole('button', { name: 'Siguiente: reglas' }).click();
      await page.getByRole('button', { name: 'Empezar partida' }).click();
      await congelar(page);
      await page.getByRole('button', { name: /Ruleta/ }).click();
      await page.clock.runFor(200);
      await esperaAnimacion(page, ['.reel.is-rolling ul', 'g-girar']);
      await page.clock.runFor(2400);
      await esperaAnimacion(page, ['.reel.is-done', 'g-caer']);
      await esperaAnimacion(page, ['app-roulette .g-p', 'g-volar']);
      await page.clock.runFor(1000);
      await pulsarComenzar(page);
      await page.keyboard.press('c');
      await page.clock.runFor(61_000);
      await expect(page.locator('.turn-end')).toHaveText('¡Tiempo! 1 acierto');
      await esperaAnimacion(page, ['.turn-end', 'g-telon']);
      await page.getByRole('button', { name: 'Comenzar' }).click(); // con el aviso todavía en pantalla
      await expect(page.locator('.countdown')).toBeVisible();
      await expect(page.locator('.turn-end')).toHaveCount(0);
    });

    test('bomba, últimos segundos y pausa', async ({ page }) => {
      await page.addInitScript(() => { Math.random = () => 0; }); // todas las palabras son bomba
      await preparar(page, 'comida', p => p.getByRole('checkbox', { name: /Palabra bomba/ }).check());
      await pulsarComenzar(page);
      await congelar(page);

      await expect(page.locator('.flag-bomb')).toContainText(tema.bomba.aviso);
      await expect(page.locator('.w-card.is-in')).toHaveClass(/is-bomb/);
      if (tema.bomba.animacion) await esperaAnimacion(page, tema.bomba.animacion);
      await esperaAnimacion(page, ['.g-bomb', 'g-rodar']);
      await page.keyboard.press('c');
      await esperaAnimacion(page, ['.is-defused .g-sprite', 'g-desactivar']);
      await expect(page.locator('.live-plus')).toHaveText('+3');
      await page.keyboard.press('s');
      await expect(page.locator('.live-plus')).toHaveText('−2');
      await esperaAnimacion(page, ['.is-boom .g-flash', 'g-explotar']);
      await esperaAnimacion(page, ['.is-boom .g-puff', 'g-humo']);
      await esperaAnimacion(page, ['.live-stage', 'g-sacudir']);

      await expect(page.locator('.live')).not.toHaveClass(/is-critical/);
      await page.clock.runFor(52_000);
      await expect(page.locator('.live')).toHaveClass(/is-critical/);
      for (const a of tema.critico) await esperaAnimacion(page, a);

      const palabra = await texto(page, '.live-word');
      await page.keyboard.press('b');
      await page.clock.runFor(1000);
      await expect(page.locator('.live')).toHaveClass(/is-paused/);
      expect(await enTarjeta(page)).toBe('En pausa');
      await expect(page.locator('.w-card')).toHaveCount(1); // ni rastro de la palabra
      if (tema.id === 'nevera') {
        await expect(page.locator('.s-inside')).toContainText('En pausa');
        await expect(page.locator('.s-door')).not.toHaveCSS('transform', 'none'); // la puerta se abrió
      }
      await page.getByRole('button', { name: 'Reanudar' }).click();
      await expect(page.locator('.live-word')).toHaveText(palabra);
    });

    test('las palabras más largas del juego caben enteras en pantalla', async ({ page }) => {
      const dir = 'src/assets/words/';
      const todas = [...new Set(readdirSync(dir).flatMap(f => (Object.values(JSON.parse(readFileSync(dir + f, 'utf8'))) as unknown[]).flat())
        .filter((w): w is string => typeof w === 'string'))];
      const letras = (w: string) => Math.max(...w.split(' ').map(p => p.length));
      const dificiles = [...new Set([
        ...[...todas].sort((a, b) => b.length - a.length).slice(0, 14),
        ...[...todas].sort((a, b) => letras(b) - letras(a)).slice(0, 14)
      ])];
      await page.addInitScript(words => localStorage.setItem('chirrins-custom-categories', JSON.stringify([{ name: 'Largas', words }])), dificiles);
      await preparar(page, 'tuya Largas');
      await pulsarComenzar(page);
      await page.evaluate(() => document.fonts.ready);
      await congelar(page);

      const vistas = new Set<string>();
      for (let i = 0; i < dificiles.length - 1; i++) {
        vistas.add(await texto(page, '.live-word'));
        const sobra = () => page.evaluate(() => {
          const caja = document.querySelector('.live-stage')!.getBoundingClientRect();
          document.querySelectorAll('.w-card.is-in, .w-card.is-in *').forEach(e => e.getAnimations().forEach(a => a.cancel()));
          const letras = [...document.querySelectorAll('.w-card.is-in .w-ch')].map(e => e.getBoundingClientRect());
          // En vertical se mide la línea: la caja de cada letra incluye aire propio de la fuente
          const lineas = [...document.querySelectorAll('.w-card.is-in .w-line')].map(e => e.getBoundingClientRect());
          return Math.max(caja.left - Math.min(...letras.map(l => l.left)), Math.max(...letras.map(l => l.right)) - caja.right,
            caja.top - Math.min(...lineas.map(l => l.top)), Math.max(...lineas.map(l => l.bottom)) - caja.bottom);
        });
        // El tamaño se reajusta un cuadro después de que cambia el espacio: se espera a que se asiente
        await expect.poll(sobra, { message: await texto(page, '.live-word'), timeout: 2000 }).toBeLessThan(4);
        await page.keyboard.press('s');
      }
      expect(vistas.size).toBeGreaterThan(20);
    });

    test('integración: partida completa con todas las reglas, sin errores y con ganador', async ({ page }) => {
      const errores: string[] = [];
      page.on('pageerror', e => errores.push(e.message));
      page.on('console', m => {
        const t = m.text();
        if ((m.type() === 'error' || /NG0\d/.test(t)) && !/NG0956.*size 1\./.test(t)) errores.push(t);
      });
      await preparar(page, 'animales', async p => {
        await p.getByRole('radio', { name: '30 s', exact: true }).check();
        await p.getByRole('radio', { name: '2', exact: true }).check();
        await p.getByRole('radio', { name: 'Cada pareja elige' }).check();
        for (const r of [/Rachas/, /Robo/, /Relámpago final/, /Ventaja al último/]) await p.getByRole('checkbox', { name: r }).check();
        await p.getByRole('radio', { name: 'Máximo 3' }).check();
      });

      const total = new Map<string, number>();
      for (const [turno, aciertos] of [2, 5, 1, 4].entries()) {
        if (turno) await elegirCategoria(page, ['', 'comida', 'deportes', 'objetos'][turno]);
        const { nombre, segundos } = await comenzar(page);
        for (let i = 0; i < aciertos; i++) {
          // Con el ratón: ningún adorno del tema puede tapar los botones
          await page.getByRole('button', { name: /Acertó/ }).click();
        }
        await page.getByRole('button', { name: /Pasar/ }).click();
        expect(await enTarjeta(page)).toBe(await texto(page, '.live-word'));
        total.set(nombre, Number(await puntos(page).textContent()));
        expect(await page.evaluate(() => document.querySelector('.live-actions')!.getBoundingClientRect().bottom <= innerHeight)).toBe(true);
        await terminarTurno(page, segundos);
      }

      const esperado = [...total].sort((a, b) => b[1] - a[1]);
      expect(esperado[0][1]).toBeGreaterThan(esperado[1][1]);
      expect(await tablaFinal(page)).toEqual(esperado);
      await expect(page.locator('.results-title')).toHaveText(esperado[0][0]);
      await expect(page.locator('app-scene')).toHaveClass(/is-party/);
      await expect(page.locator('.confetti i').first()).toHaveCSS('animation-name', tema.id === 'domino' ? 'dom-cascada' : /fall/);
      await page.getByRole('button', { name: 'Nueva partida' }).click();
      await expect(page.locator('.roster-count')).toHaveText('2');
      expect(await temaActivo(page)).toBe(tema.id);
      expect(errores).toEqual([]);
    });

    test('ningún adorno en movimiento les roba el clic a los botones', async ({ page }) => {
      await preparar(page, 'animales');
      /** Recorre las animaciones paso a paso y cuenta cuándo algo tapa el centro del botón. */
      const tapado = (boton: string) => page.evaluate(selector => {
        const animaciones = document.getAnimations();
        const tapas = new Set<string>();
        for (let ms = 0; ms <= 1000; ms += 25) {
          animaciones.forEach(a => { a.pause(); a.currentTime = ms; });
          const el = document.querySelector(selector)!;
          const { x, y, width, height } = el.getBoundingClientRect();
          const arriba = document.elementFromPoint(x + width / 2, y + height / 2);
          if (!el.contains(arriba)) tapas.add(`${ms} ms: ${arriba?.className}`);
        }
        animaciones.forEach(a => a.finish !== undefined && a.effect!.getComputedTiming().endTime !== Infinity ? a.finish() : a.play());
        return [...tapas];
      }, boton);

      // La ficha de turno sale cuando cargan las palabras; se reinicia su entrada para revisarla completa
      await expect(page.locator('.ready .btn-xl')).toBeVisible();
      await page.locator('.ready-name').evaluate(el => {
        el.style.animation = 'none';
        void el.offsetWidth;
        el.style.animation = '';
      });
      expect(await tapado('.ready .btn-xl')).toEqual([]);
      await pulsarComenzar(page);
      await page.clock.runFor(700); // se va el cartel de ¡YA!
      await congelar(page);
      for (const tecla of ['c', 's']) {
        await page.keyboard.press(tecla);
        expect(await tapado('.btn-hit')).toEqual([]);
        expect(await tapado('.btn-pass')).toEqual([]);
      }
    });

    test('con movimiento reducido no hay animaciones largas y se juega igual', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await preparar(page, 'animales');
      await pulsarComenzar(page);
      await page.keyboard.press('c');
      await expect(puntos(page)).toHaveText('1');
      const lentas = await page.evaluate(() => document.getAnimations()
        .filter(a => Number(a.effect!.getComputedTiming().endTime) > 50).map(a => (a as CSSAnimation).animationName ?? 'transición'));
      expect(lentas).toEqual([]);
    });
  });
}
