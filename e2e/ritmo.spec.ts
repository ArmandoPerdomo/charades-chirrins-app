import { expect, test } from '@playwright/test';
import { comenzar, empezar, jugarTurno, registrar } from './helpers';

test.describe('A1 · cuenta regresiva', () => {
  test('3-2-1-¡YA! antes de la ronda; el reloj y la palabra esperan', async ({ page }) => {
    await registrar(page, [['Pedro', 'Ana'], ['Luis', 'Carla']]);
    await empezar(page, 'animales');
    await page.getByRole('button', { name: 'Comenzar' }).click();

    const cuenta = page.locator('.countdown span');
    await expect(cuenta).toHaveText('3');
    await expect(page.locator('.live')).toBeHidden();
    await page.keyboard.press('c'); // no cuenta durante la cuenta regresiva

    await page.clock.runFor(1000);
    await expect(cuenta).toHaveText('2');
    await page.clock.runFor(1000);
    await expect(cuenta).toHaveText('1');
    await page.clock.runFor(1000);
    await expect(cuenta).toHaveText('¡YA!');
    await expect(page.locator('.live-clock')).toHaveText('1:00');
    await expect(page.locator('.live-score b')).toHaveText('0');

    await page.clock.runFor(1000);
    await expect(page.locator('.countdown')).toBeHidden();
    await expect(page.locator('.live-word')).not.toBeEmpty();
  });
});

test.describe('A2 · ruleta de retos', () => {
  test('gira antes del turno, bloquea Comenzar hasta parar y el reto se ve en la ronda', async ({ page }) => {
    await registrar(page, [['Pedro', 'Ana'], ['Luis', 'Carla']]);
    await empezar(page, 'animales', p => p.getByRole('checkbox', { name: /Ruleta de retos/ }).check());

    const comenzarBtn = page.getByRole('button', { name: 'Comenzar' });
    await expect(page.locator('.ready-challenge')).toBeVisible();
    await expect(comenzarBtn).toBeDisabled();
    await page.clock.runFor(2600);
    await expect(comenzarBtn).toBeEnabled();
    const reto = (await page.locator('.reel-result').textContent())!.trim();
    expect(reto.length).toBeGreaterThan(3);
    await expect(page.locator('.ready-rules')).toContainText('Retos');

    await comenzar(page);
    await expect(page.locator('.flag-challenge')).toHaveText(`Reto · ${reto}`);
  });

  test('cambia de reto entre turnos', async ({ page }) => {
    await registrar(page, [['Pedro', 'Ana'], ['Luis', 'Carla']]);
    await empezar(page, 'comida', p => p.getByRole('checkbox', { name: /Ruleta de retos/ }).check());
    await page.clock.runFor(2600);
    const primero = (await page.locator('.reel-result').textContent())!.trim();
    await jugarTurno(page, 1);
    await page.clock.runFor(2600);
    await expect(page.locator('.reel-result')).not.toHaveText(primero);
  });

  test('sin la regla no hay ruleta', async ({ page }) => {
    await registrar(page, [['Pedro', 'Ana'], ['Luis', 'Carla']]);
    await empezar(page, 'comida');
    await expect(page.locator('.ready-challenge')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Comenzar' })).toBeEnabled();
  });
});
