import { expect, Page, test } from '@playwright/test';

type Pareja = [jugador1: string, jugador2: string, equipo?: string];

/** Instala un reloj falso (para adelantar las rondas) y registra las parejas desde el formulario. */
async function registrar(page: Page, parejas: Pareja[]) {
  await page.clock.install();
  await page.goto('/');
  for (const [j1, j2, equipo] of parejas) {
    await page.getByLabel('Jugador 1').fill(j1);
    await page.getByLabel('Jugador 2').fill(j2);
    if (equipo) await page.getByLabel(/Nombre del equipo/).fill(equipo);
    await page.getByLabel('Jugador 1').press('Enter');
    await expect(page.getByLabel('Jugador 1')).toBeFocused();
  }
  await expect(page.locator('.roster-count')).toHaveText(String(parejas.length));
}

async function empezar(page: Page, categoria = 'venezolanismos') {
  await page.getByRole('button', { name: 'Empezar partida' }).click();
  await page.getByRole('button', { name: new RegExp(categoria, 'i') }).click();
}

const texto = async (page: Page, selector: string) => (await page.locator(selector).textContent())!.trim();

/**
 * Juega el turno de la pareja que está en pantalla: acierta `aciertos` palabras (tecla C),
 * pasa `pases` (tecla S) y deja correr el tiempo. Devuelve el nombre de la pareja.
 */
async function jugarTurno(page: Page, aciertos: number, pases = 0, opciones: { pausar?: boolean } = {}) {
  const nombre = await texto(page, '.ready-name');
  const segundos = Number((await texto(page, '.ready-meta')).match(/\d+/)![0]);

  await page.getByRole('button', { name: 'Comenzar' }).click();
  await expect(page.locator('.live-team')).toHaveText(nombre);
  await expect(page.locator('.live-word')).not.toBeEmpty();

  for (let i = 0; i < pases; i++) {
    const antes = await texto(page, '.live-word');
    await page.keyboard.press('s');
    await expect(page.locator('.live-word')).not.toHaveText(antes);
  }
  for (let i = 0; i < aciertos; i++) {
    await page.keyboard.press('c');
    await expect(page.locator('.live-score b')).toHaveText(String(i + 1));
  }
  await expect(page.locator('.live-score b')).toHaveText(String(aciertos));

  if (opciones.pausar) {
    await page.clock.runFor(1000);
    await page.getByRole('button', { name: 'Pausar' }).click();
    await expect(page.locator('.live-word')).toHaveText('En pausa');
    await page.keyboard.press('c'); // con pausa no suma
    await page.clock.runFor(segundos * 3000);
    await expect(page.locator('.live-team')).toHaveText(nombre);
    await page.getByRole('button', { name: 'Reanudar' }).click();
    await expect(page.locator('.live-score b')).toHaveText(String(aciertos));
  }

  await page.clock.runFor(segundos * 1000 + 1000);
  await expect(page.locator('.live')).toBeHidden();
  return nombre;
}

/** Lee la tabla final como [nombre, puntos][]. */
async function tablaFinal(page: Page) {
  await expect(page.locator('.results')).toBeVisible();
  const filas = page.locator('.board-row');
  const nombres = await filas.locator('.board-name').allTextContents();
  const puntos = await filas.locator('.board-score').allTextContents();
  return nombres.map((n, i) => [n.trim(), Number(puntos[i])] as const);
}

test('2 parejas: partida completa con ganador', async ({ page }) => {
  await registrar(page, [['Pedro', 'Ana'], ['Samuel', 'Paola', 'Los Chigüires']]);
  await expect(page.locator('.roster-name').nth(1)).toContainText('Samuel y Paola');

  await empezar(page);
  await expect(page.locator('.tag-mono')).toHaveText('Turno 1/2');
  const primero = await jugarTurno(page, 3, 1);
  await expect(page.locator('.tag-mono')).toHaveText('Turno 2/2');
  await expect(page.locator('.mini-board')).toContainText(`${primero}3`);
  const segundo = await jugarTurno(page, 1, 2);

  expect(await tablaFinal(page)).toEqual([[primero, 3], [segundo, 1]]);
  await expect(page.locator('.results-title')).toHaveText(primero);
  await expect(page.locator('.results .eyebrow')).toHaveText('Ganadores');
});

test('2 parejas: empate en el primer lugar', async ({ page }) => {
  await registrar(page, [['Luis', 'Carla'], ['José', 'María']]);
  await empezar(page, 'comida');
  await jugarTurno(page, 2);
  await jugarTurno(page, 2);

  const tabla = await tablaFinal(page);
  expect(tabla.map(([, p]) => p)).toEqual([2, 2]);
  await expect(page.locator('.results-title')).toHaveText('Empate en el primer lugar');
  await expect(page.locator('.confetti')).toHaveCount(0);
});

test('4 parejas: puntajes distintos, pausa y tabla ordenada', async ({ page }) => {
  await registrar(page, [
    ['Pedro', 'Ana', 'Los Chigüires'], ['Samuel', 'Paola'], ['Luis', 'Carla', 'Las Cachapas'], ['José', 'María']
  ]);
  await empezar(page, 'ligadito');

  const aciertos = [1, 4, 2, 3];
  const puntos = new Map<string, number>();
  for (const [i, n] of aciertos.entries()) {
    await expect(page.locator('.tag-mono')).toHaveText(`Turno ${i + 1}/4`);
    puntos.set(await jugarTurno(page, n, 1, { pausar: i === 1 }), n);
  }

  const esperado = [...puntos].sort((a, b) => b[1] - a[1]);
  expect(await tablaFinal(page)).toEqual(esperado);
  await expect(page.locator('.results-title')).toHaveText(esperado[0][0]);
  await expect(page.locator('.results-sub')).toContainText('4 puntos');
});

test('4 parejas: reiniciar a mitad de partida vuelve al registro con todas', async ({ page }) => {
  await registrar(page, [['A', '1'], ['B', '2'], ['C', '3'], ['D', '4']]);
  await empezar(page, 'animales');
  await jugarTurno(page, 2);

  await page.getByRole('button', { name: 'Comenzar' }).click();
  await page.keyboard.press('c');
  await page.getByRole('button', { name: 'Reiniciar partida' }).click();
  await page.getByRole('button', { name: 'Sí, reiniciar' }).click();

  await expect(page.locator('.setup')).toBeVisible();
  await expect(page.locator('.roster-count')).toHaveText('4');
  const nombres = (await page.locator('.roster-name').allTextContents()).map(n => n.trim()).sort();
  expect(nombres).toEqual(['A y 1', 'B y 2', 'C y 3', 'D y 4']);
});

test('nueva partida conserva las parejas con puntaje en cero', async ({ page }) => {
  await registrar(page, [['Pedro', 'Ana'], ['Luis', 'Carla']]);
  await empezar(page);
  await jugarTurno(page, 2);
  await jugarTurno(page, 1);
  await tablaFinal(page);

  await page.getByRole('button', { name: 'Nueva partida' }).click();
  await expect(page.locator('.roster-count')).toHaveText('2');
  await empezar(page, 'deportes');
  await page.getByRole('button', { name: 'Comenzar' }).click();
  await expect(page.locator('.live-score b')).toHaveText('0');
});
