import { expect, test } from '@playwright/test';
import { empezar, jugarTurno, registrar } from './helpers';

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
