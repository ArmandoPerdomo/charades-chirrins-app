import { expect, test } from '@playwright/test';
import { empezar, registrar } from './helpers';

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
