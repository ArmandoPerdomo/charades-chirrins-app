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

    // Los pasos 2 y 1 los cubren las unitarias (fakeAsync, exactas); aquí el reloj falso corre
    // también en tiempo real y bajo carga se salta valores intermedios.
    await page.clock.runFor(3000);
    await expect(page.locator('.live-clock')).toHaveText(/^(1:00|0:5\d)$/);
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

test.describe('A3 · modos por vuelta', () => {
  test('2 parejas y 3 vueltas: descripción, mímica y una sola palabra', async ({ page }) => {
    await registrar(page, [['Pedro', 'Ana'], ['Luis', 'Carla']]);
    await empezar(page, 'animales', async p => {
      await p.getByRole('radio', { name: '3', exact: true }).check();
      await p.getByRole('checkbox', { name: /Modos por vuelta/ }).check();
    });

    for (const modo of ['Descripción', 'Solo mímica', 'Una sola palabra']) {
      for (let turno = 0; turno < 2; turno++) {
        await expect(page.locator('.ready-mode b')).toHaveText(modo);
        await comenzar(page);
        await expect(page.locator('.flag-mode')).toHaveText(modo);
        await page.keyboard.press('c');
        await page.clock.runFor(61000);
      }
    }
    await expect(page.locator('.results')).toBeVisible();
  });

  test('con una sola vuelta no hay modos', async ({ page }) => {
    await registrar(page, [['Pedro', 'Ana'], ['Luis', 'Carla']]);
    await empezar(page, 'animales', p => p.getByRole('checkbox', { name: /Modos por vuelta/ }).check());
    await expect(page.locator('.ready-mode')).toHaveCount(0);
    await comenzar(page);
    await expect(page.locator('.flag-mode')).toHaveCount(0);
  });
});

test.describe('A4 · evento sorpresa', () => {
  test('con el azar fijo, el aviso sale en el segundo esperado y se va a los 5 s', async ({ page }) => {
    await page.addInitScript(() => { Math.random = () => 0; });
    await registrar(page, [['Pedro', 'Ana'], ['Luis', 'Carla']]);
    await empezar(page, 'animales', p => p.getByRole('checkbox', { name: /Eventos sorpresa/ }).check());
    await expect(page.locator('.ready-rules')).toContainText('Eventos sorpresa');
    await comenzar(page);

    // 60 s con azar 0: salta al quedar 20 s (a los 40 s de juego). El segundo exacto lo prueban
    // las unitarias; aquí el reloj falso también corre en tiempo real, así que se deja margen.
    const aviso = page.locator('.surprise');
    await page.clock.runFor(30000);
    await expect(aviso).toHaveCount(0);
    await page.clock.runFor(9000);
    await expect(aviso).toBeVisible({ timeout: 10_000 });
    await expect(page.locator('.live-clock')).toHaveText(/^0:1\d|0:20$/);
    await page.clock.runFor(6000);
    await expect(aviso).toHaveCount(0);
  });

  test('en pausa no se ve el aviso', async ({ page }) => {
    await page.addInitScript(() => { Math.random = () => 0; });
    await registrar(page, [['Pedro', 'Ana'], ['Luis', 'Carla']]);
    await empezar(page, 'animales', p => p.getByRole('checkbox', { name: /Eventos sorpresa/ }).check());
    await comenzar(page);
    await page.clock.runFor(41000);
    await expect(page.locator('.surprise')).toBeVisible();
    await page.getByRole('button', { name: 'Pausar' }).click();
    await expect(page.locator('.surprise')).toHaveCount(0);
  });
});

test.describe('A5 · relámpago final', () => {
  test('la última vuelta dura la mitad, avisa y cada acierto suma 2', async ({ page }) => {
    await registrar(page, [['Pedro', 'Ana'], ['Luis', 'Carla']]);
    await empezar(page, 'animales', async p => {
      await p.getByRole('radio', { name: '2', exact: true }).check();
      await p.getByRole('checkbox', { name: /Relámpago final/ }).check();
    });
    for (let i = 0; i < 2; i++) {
      await expect(page.locator('.ready-lightning')).toHaveCount(0);
      await jugarTurno(page, 1);
    }

    await expect(page.locator('.ready-lightning')).toBeVisible();
    await expect(page.locator('.ready-meta')).toContainText('30 segundos');
    await comenzar(page);
    await expect(page.locator('.flag-lightning')).toBeVisible();
    await expect(page.locator('.live-clock')).toHaveText('0:30');
    const antes = Number(await page.locator('.live-score b').textContent());
    await page.keyboard.press('c');
    await expect(page.locator('.live-score b')).toHaveText(String(antes + 2));
  });
});

test.describe('A6 · muerte súbita', () => {
  test('un empate lleva al duelo y termina con un ganador', async ({ page }) => {
    await registrar(page, [['Pedro', 'Ana'], ['Luis', 'Carla']]);
    await empezar(page, 'animales', p => p.getByRole('checkbox', { name: /Muerte súbita/ }).check());
    await jugarTurno(page, 2);
    await jugarTurno(page, 2);

    await expect(page.locator('.ready-lightning')).toContainText('Muerte súbita');
    await expect(page.locator('.ready-meta')).toContainText('30 segundos');
    const { nombre: lento } = await comenzar(page);
    await expect(page.locator('.flag-lightning')).toContainText('Muerte súbita');
    await page.clock.runFor(6000);
    await page.keyboard.press('c');

    const { nombre: rapido } = await comenzar(page);
    await page.clock.runFor(2000);
    await page.keyboard.press('c');

    await expect(page.locator('.results-title')).toHaveText(rapido);
    await expect(page.locator('.results-duel')).toContainText(/en \d+,\d s/); // valor exacto: unitarias
    await expect(page.locator('.board-name').first()).toHaveText(rapido);
    await expect(page.locator('.board-name').nth(1)).toHaveText(lento);
  });
});

test.describe('A7 · castigo al último', () => {
  test('aparece en resultados con la ruleta, para el último', async ({ page }) => {
    await registrar(page, [['Pedro', 'Ana'], ['Luis', 'Carla']]);
    await empezar(page, 'animales', p => p.getByRole('checkbox', { name: /Castigo al último/ }).check());
    await jugarTurno(page, 3);
    const ultimo = await jugarTurno(page, 1);

    await expect(page.locator('.punishment')).toContainText(`Castigo para el último: ${ultimo}`);
    await page.clock.runFor(2600);
    await expect(page.locator('.punishment .reel-result')).not.toBeEmpty();
  });

  test('sin la regla no hay castigo', async ({ page }) => {
    await registrar(page, [['Pedro', 'Ana'], ['Luis', 'Carla']]);
    await empezar(page, 'animales');
    await jugarTurno(page, 3);
    await jugarTurno(page, 1);
    await expect(page.locator('.results')).toBeVisible();
    await expect(page.locator('.punishment')).toHaveCount(0);
  });
});
