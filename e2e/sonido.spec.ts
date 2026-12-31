import { expect, Locator, Page, test } from '@playwright/test';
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
/** Abre los ajustes, hace algo con los interruptores y cierra. */
async function ajustes(page: Page, accion: (musica: Locator, efectos: Locator) => Promise<unknown>) {
  await page.getByRole('button', { name: 'Ajustes' }).first().click();
  await accion(page.getByRole('checkbox', { name: /Música de fondo/ }), page.getByRole('checkbox', { name: /Efectos de sonido/ }));
  await page.getByRole('button', { name: 'Listo' }).click();
}

const estado = async (page: Page) => {
  let r = {};
  await ajustes(page, async (musica, efectos) => { r = { musica: await musica.isChecked(), efectos: await efectos.isChecked() }; });
  return r;
};

/** Espera a que la acción produzca sonido nuevo. */
async function suena(page: Page, accion: () => Promise<unknown>) {
  const antes = await sonidos(page);
  await accion();
  await expect.poll(() => sonidos(page)).toBeGreaterThan(antes);
}

test('la ronda suena: arranque, acierto, pase, tic-tac final y bocina', async ({ page }) => {
  await registrar(page, [['Pedro', 'Ana'], ['Luis', 'Carla']]);
  await empezar(page, 'animales');
  await ajustes(page, musica => musica.uncheck()); // que solo cuenten los efectos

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
  await page.locator('h1').click(); // fuera del campo, para que la M no se escriba
  await page.keyboard.press('m');
  expect(await estado(page)).toEqual({ musica: false, efectos: false });

  await empezar(page, 'comida');
  const antes = await sonidos(page);
  const { segundos } = await comenzar(page);
  await page.keyboard.press('c');
  await page.keyboard.press('s');
  await terminarTurno(page, segundos);
  expect(await sonidos(page)).toBe(antes);

  await page.reload();
  expect(await estado(page)).toEqual({ musica: false, efectos: false });
  await suena(page, () => page.keyboard.press('m'));
  expect(await estado(page)).toEqual({ musica: true, efectos: true });
});

test('la tecla M no silencia mientras se escribe un nombre', async ({ page }) => {
  await registrar(page, [['Pedro', 'Ana']]);
  await page.getByLabel('Jugador 1').fill('');
  await page.getByLabel('Jugador 1').pressSequentially('Mmm');
  await expect(page.getByLabel('Jugador 1')).toHaveValue('Mmm');
  expect(await estado(page)).toEqual({ musica: true, efectos: true });
});

test('B5 · la música viene encendida, va aparte de los efectos y se detiene en pausa', async ({ page }) => {
  await registrar(page, [['Pedro', 'Ana'], ['Luis', 'Carla']]);
  expect(await estado(page)).toEqual({ musica: true, efectos: true });
  await ajustes(page, (_, efectos) => efectos.uncheck());
  await empezar(page, 'animales');
  await comenzar(page);
  const antes = await sonidos(page);
  await page.clock.runFor(5000);
  expect(await sonidos(page)).toBeGreaterThan(antes + 10);

  await page.getByRole('button', { name: 'Pausar' }).click();
  const enPausa = await sonidos(page);
  await page.clock.runFor(5000);
  expect(await sonidos(page)).toBe(enPausa);

  await ajustes(page, musica => musica.uncheck());
  await page.getByRole('button', { name: 'Reanudar' }).click();
  const sinMusica = await sonidos(page);
  await page.clock.runFor(5000);
  expect(await sonidos(page)).toBe(sinMusica);
});

test('B6 · el narrador anuncia turno, últimos 10 s y ganador', async ({ page }) => {
  await page.addInitScript(() => {
    (window as any).__dichos = [];
    speechSynthesis.speak = (u: SpeechSynthesisUtterance) => { (window as any).__dichos.push(u.text); };
  });
  const dichos = () => page.evaluate(() => (window as any).__dichos as string[]);
  await registrar(page, [['Pedro', 'Ana'], ['Luis', 'Carla']]);
  await empezar(page, 'animales'); // viene encendido

  const { nombre, segundos } = await comenzar(page);
  await page.keyboard.press('c');
  await page.clock.runFor((segundos - 9) * 1000);
  await terminarTurno(page, 10);
  const segundo = await comenzar(page);
  await terminarTurno(page, segundo.segundos);
  await page.clock.runFor(2000); // el narrador espera a la fanfarria

  const textos = await dichos();
  expect(textos).toHaveLength(5);
  expect(textos[0]).toContain(nombre);
  expect(textos[1]).toBe('¡Quedan diez segundos!');
  expect(textos[2]).toContain('¡Tiempo! Un acierto. ');
  expect(textos[2]).toContain(segundo.nombre);
  expect(textos[3]).toBe('¡Quedan diez segundos!');
  expect(textos[4]).toBe(`¡Tiempo! Ningún acierto. ¡Ganan ${nombre} con un punto!`);

  // Apagado en Ajustes no dice nada más
  const voz = page.getByRole('checkbox', { name: /Narrador con voz/ });
  await ajustes(page, () => voz.uncheck());
  await page.getByRole('button', { name: 'Nueva partida' }).click();
  await empezar(page, 'animales');
  await comenzar(page);
  expect(await dichos()).toHaveLength(5);
});
