import { expect, Page, test } from '@playwright/test';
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

  test('«Otro reto» vuelve a girar las veces que quieran, con el botón o con ←', async ({ page }) => {
    await registrar(page, [['Pedro', 'Ana'], ['Luis', 'Carla']]);
    await empezar(page, 'animales', p => p.getByRole('checkbox', { name: /Ruleta de retos/ }).check());
    const otro = page.getByRole('button', { name: 'Otro reto' });
    const resultado = page.locator('.reel-result');
    await expect(otro).toBeDisabled();
    await page.clock.runFor(2600);

    for (const girar of [() => otro.click(), () => page.keyboard.press('ArrowLeft'), () => otro.click()]) {
      const antes = (await resultado.textContent())!.trim();
      await girar();
      await expect(otro).toBeDisabled();
      await expect(page.getByRole('button', { name: 'Comenzar' })).toBeDisabled();
      await page.clock.runFor(2600);
      await expect(resultado).not.toHaveText(antes);
    }

    const reto = (await resultado.textContent())!.trim();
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

/** Tarjeta de categoría por su nombre exacto (Ligadito puede mencionar otras en su nota). */
const tarjeta = (page: Page, nombre: string) =>
  page.locator('.pick-tile', { has: page.locator('.pick-name', { hasText: new RegExp(`^${nombre}$`) }) });

test.describe('Cómo se actúa', () => {
  test('cambia cada vuelta: 2 parejas y 3 vueltas van de mímica y voz a solo voz y a mímica y sonidos', async ({ page }) => {
    await registrar(page, [['Pedro', 'Ana'], ['Luis', 'Carla']]);
    await empezar(page, 'animales', async p => {
      await p.getByRole('radio', { name: '3', exact: true }).check();
      await p.getByRole('radio', { name: 'Cambia cada vuelta' }).check();
    });

    for (const [vuelta, modo] of [[1, 'Mímica y voz'], [2, 'Solo voz'], [3, 'Mímica y sonidos']] as const) {
      for (let turno = 0; turno < 2; turno++) {
        await expect(page.locator('.ready-mode .eyebrow')).toContainText(`Vuelta ${vuelta}`);
        await expect(page.locator('.ready-mode b')).toHaveText(modo);
        await comenzar(page);
        await expect(page.locator('.flag-mode')).toHaveText(modo);
        await page.keyboard.press('c');
        await page.clock.runFor(61000);
      }
    }
    await expect(page.locator('.results')).toBeVisible();
  });

  test('por defecto se juega con mímica y voz, y partes del cuerpo sale deshabilitada con su motivo', async ({ page }) => {
    await registrar(page, [['Pedro', 'Ana'], ['Luis', 'Carla']]);
    await page.getByRole('button', { name: 'Siguiente: reglas' }).click();
    await expect(page.getByRole('radio', { name: 'Mímica y voz' })).toBeChecked();
    await page.getByRole('button', { name: 'Empezar partida' }).click();
    const cuerpo = tarjeta(page, 'partes del cuerpo');
    await expect(cuerpo).toBeDisabled();
    await expect(cuerpo).toContainText('basta con señalar');
    await expect(tarjeta(page, 'capitales')).toBeEnabled();
    await expect(tarjeta(page, 'ligadito')).toContainText('Sin partes del cuerpo');
  });

  test('solo mímica: capitales y famosos deshabilitadas, con su motivo', async ({ page }) => {
    await registrar(page, [['Pedro', 'Ana'], ['Luis', 'Carla']]);
    await page.getByRole('button', { name: 'Siguiente: reglas' }).click();
    await page.getByRole('radio', { name: 'Solo mímica' }).check();
    await page.getByRole('button', { name: 'Empezar partida' }).click();
    await expect(tarjeta(page, 'capitales')).toBeDisabled();
    await expect(tarjeta(page, 'capitales')).toContainText('una ciudad casi no se puede actuar');
    await expect(tarjeta(page, 'famosos')).toBeDisabled();
    await page.getByRole('button', { name: /animales/ }).click();
    await expect(page.locator('.ready-mode b')).toHaveText('Solo mímica');
  });

  test('solo voz: todas las categorías disponibles', async ({ page }) => {
    await registrar(page, [['Pedro', 'Ana'], ['Luis', 'Carla']]);
    await page.getByRole('button', { name: 'Siguiente: reglas' }).click();
    await page.getByRole('radio', { name: 'Solo voz' }).check();
    await page.getByRole('button', { name: 'Empezar partida' }).click();
    await expect(page.locator('.pick-tile:disabled')).toHaveCount(0);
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
