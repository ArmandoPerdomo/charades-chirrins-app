import { expect, test } from '@playwright/test';
import { comenzar, empezar, jugarTurno, registrar } from './helpers';

const color = (page: import('@playwright/test').Page, sel: string) =>
  page.locator(sel).evaluate(el => getComputedStyle(el).color);

test.describe('B1 · color y monograma por equipo', () => {
  test('cada equipo tiene su monograma y su color tiñe su turno', async ({ page }) => {
    await registrar(page, [['Pedro', 'Ana'], ['Luis', 'Carla', 'Los Chigüires']]);
    await expect(page.locator('.roster-item .mono')).toHaveText(['PA', 'CH']);
    const fondos = await page.locator('.roster-item .mono').evaluateAll(els => els.map(e => getComputedStyle(e).backgroundColor));
    expect(new Set(fondos).size).toBe(2);

    await empezar(page, 'animales');
    const primero = await color(page, '.ready-name');
    const mono = await page.locator('.ready .eyebrow .mono').evaluate(el => getComputedStyle(el).backgroundColor);
    expect(primero).toBe(mono);
    await jugarTurno(page, 1);
    const segundo = await color(page, '.ready-name');
    expect(segundo).not.toBe(primero);
    expect(fondos).toContain(segundo);
  });
});

test.describe('B2 · marcador tipo carrera', () => {
  test('antes de cada turno, el líder va adelante y los demás en proporción', async ({ page }) => {
    await registrar(page, [['Pedro', 'Ana'], ['Luis', 'Carla'], ['Rosa', 'Juan']]);
    await empezar(page, 'animales');
    await expect(page.locator('.race')).toHaveCount(0);
    const lider = await jugarTurno(page, 4);
    const segundo = await jugarTurno(page, 2);

    const pos = async (nombre: string) => page.locator('.race li', { hasText: nombre }).locator('.race-runner')
      .evaluate(el => (el as HTMLElement).style.left);
    await expect(page.locator('.race-name').first()).toHaveText(lider);
    expect(await pos(lider)).toBe('100%');
    expect(await pos(segundo)).toBe('50%');
  });
});

test.describe('B3 · ruleta de categoría', () => {
  test('con el azar fijo, la ruleta elige la categoría esperada y arranca el turno', async ({ page }) => {
    await page.addInitScript(() => { Math.random = () => 0; });
    await registrar(page, [['Pedro', 'Ana'], ['Luis', 'Carla']]);
    await page.getByRole('button', { name: 'Siguiente: reglas' }).click();
    await page.getByRole('button', { name: 'Empezar partida' }).click();
    const primera = (await page.locator('.pick-name').first().textContent())!.trim();

    await page.getByRole('button', { name: /Ruleta/ }).click();
    await expect(page.locator('.pick-grid')).toHaveCount(0);
    await expect(page.locator('.pick-roll')).toBeVisible();
    await page.clock.runFor(3600);
    await expect(page.locator('.bar .tag').first()).toHaveText(primera);
    await comenzar(page);
  });
});

test.describe('B4 · resumen final y logros', () => {
  test('al final se ven los logros con el equipo correcto y las palabras imposibles', async ({ page }) => {
    await registrar(page, [['Pedro', 'Ana'], ['Luis', 'Carla']]);
    await empezar(page, 'animales');
    const { nombre: estrella, segundos } = await comenzar(page);
    for (let i = 0; i < 3; i++) await page.keyboard.press('c');
    const imposible = (await page.locator('.live-word').textContent())!.trim();
    await page.keyboard.press('s');
    await page.clock.runFor(segundos * 1000 + 1000);
    const limpio = await jugarTurno(page, 1);

    const logro = (titulo: string) => page.locator('.awards li', { hasText: titulo }).locator('b');
    await expect(logro('Turno de oro')).toHaveText(estrella);
    await expect(logro('Mejor racha')).toHaveText(estrella);
    await expect(logro('Sin pasar ni una')).toHaveText(limpio);
    await expect(page.locator('.impossible .tag')).toHaveText([imposible]);
  });
});
