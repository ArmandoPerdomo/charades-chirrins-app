import { expect, Page, test } from '@playwright/test';
import { comenzar, empezar, registrar, terminarTurno } from './helpers';

/** Cuenta cada sonido sintetizado (osciladores y ruido) que crea la página, sin tocar el código del juego. */
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    (window as any).__sonidos = 0;
    const proto = AudioContext.prototype;
    for (const metodo of ['createOscillator', 'createBufferSource'] as const) {
      const original = proto[metodo] as (this: AudioContext) => AudioNode;
      (proto as any)[metodo] = function (this: AudioContext) {
        (window as any).__sonidos++;
        return original.apply(this);
      };
    }
  });
});

const sonidos = (page: Page) => page.evaluate(() => (window as any).__sonidos as number);
const boton = (page: Page) => page.locator('.sound-toggle:not(.music-toggle, .theme-toggle)');

/** Espera a que la acción produzca sonido nuevo. */
async function suena(page: Page, accion: () => Promise<unknown>) {
  const antes = await sonidos(page);
  await accion();
  await expect.poll(() => sonidos(page)).toBeGreaterThan(antes);
}

test('la ronda suena: arranque, acierto, pase, tic-tac final y bocina', async ({ page }) => {
  await registrar(page, [['Pedro', 'Ana'], ['Luis', 'Carla']]);
  await empezar(page, 'animales');
  await expect(boton(page)).toHaveText(/Sonido activado/);

  let segundos = 0;
  await suena(page, async () => ({ segundos } = await comenzar(page)));
  await suena(page, () => page.keyboard.press('c'));
  await suena(page, () => page.keyboard.press('s'));
  await page.clock.runFor((segundos - 12) * 1000);
  await suena(page, () => page.clock.runFor(3000)); // tic-tac de los últimos 10 s
  await suena(page, () => terminarTurno(page, 10));
});

test('silenciar apaga todos los sonidos y se recuerda al recargar', async ({ page }) => {
  await registrar(page, [['Pedro', 'Ana'], ['Luis', 'Carla']]);
  await boton(page).click();
  await expect(boton(page)).toHaveText(/Sonido apagado/);
  await expect(boton(page)).toHaveAttribute('aria-pressed', 'false');

  await empezar(page, 'comida');
  const antes = await sonidos(page);
  const { segundos } = await comenzar(page);
  await page.keyboard.press('c');
  await page.keyboard.press('s');
  await terminarTurno(page, segundos);
  expect(await sonidos(page)).toBe(antes);

  await page.reload();
  await expect(boton(page)).toHaveText(/Sonido apagado/);
  await suena(page, () => page.keyboard.press('m'));
  await expect(boton(page)).toHaveText(/Sonido activado/);
});

test('la tecla M no silencia mientras se escribe un nombre', async ({ page }) => {
  await registrar(page, [['Pedro', 'Ana']]);
  await page.getByLabel('Jugador 1').fill('');
  await page.getByLabel('Jugador 1').pressSequentially('Mmm');
  await expect(page.getByLabel('Jugador 1')).toHaveValue('Mmm');
  await expect(boton(page)).toHaveText(/Sonido activado/);
});

test('B5 · con la música activada, la ronda tiene base rítmica; apagada, silencio entre acciones', async ({ page }) => {
  await registrar(page, [['Pedro', 'Ana'], ['Luis', 'Carla']]);
  const musica = page.locator('.music-toggle');
  await expect(musica).toHaveText(/Música apagada/);
  await empezar(page, 'animales');
  await comenzar(page);
  const sinMusica = await sonidos(page);
  await page.clock.runFor(5000);
  expect(await sonidos(page)).toBe(sinMusica);

  await musica.click();
  await expect(musica).toHaveText(/Música activada/);
  const antes = await sonidos(page);
  await page.clock.runFor(5000);
  expect(await sonidos(page)).toBeGreaterThan(antes + 10);

  await page.getByRole('button', { name: 'Pausar' }).click();
  const enPausa = await sonidos(page);
  await page.clock.runFor(5000);
  expect(await sonidos(page)).toBe(enPausa);
});

test('B6 · el narrador anuncia turno, últimos 10 s y ganador', async ({ page }) => {
  await page.addInitScript(() => {
    (window as any).__dichos = [];
    speechSynthesis.speak = (u: SpeechSynthesisUtterance) => { (window as any).__dichos.push(u.text); };
  });
  const dichos = () => page.evaluate(() => (window as any).__dichos as string[]);
  await registrar(page, [['Pedro', 'Ana'], ['Luis', 'Carla']]);
  await empezar(page, 'animales', p => p.getByRole('checkbox', { name: /Narrador con voz/ }).check());

  const { nombre, segundos } = await comenzar(page);
  await page.keyboard.press('c');
  await page.clock.runFor((segundos - 9) * 1000);
  await terminarTurno(page, 10);
  const segundo = await comenzar(page);
  await terminarTurno(page, segundo.segundos);

  expect(await dichos()).toEqual([
    `¡Turno de ${nombre}!`, '¡Quedan diez segundos!',
    `¡Turno de ${segundo.nombre}!`, '¡Quedan diez segundos!',
    `¡Ganan ${nombre}!`
  ]);
});
