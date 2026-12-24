import { expect, Page } from '@playwright/test';

export type Pareja = [jugador1: string, jugador2: string, equipo?: string];

/** Instala un reloj falso (para adelantar las rondas) y registra las parejas desde el formulario. */
export async function registrar(page: Page, parejas: Pareja[]) {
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

/** Pasa al paso de reglas, aplica `reglas` (si hay) y empieza la partida con la categoría dada. */
export async function empezar(page: Page, categoria = 'venezolanismos', reglas?: (page: Page) => Promise<void>) {
  await page.getByRole('button', { name: 'Siguiente: reglas' }).click();
  if (reglas) await reglas(page);
  await page.getByRole('button', { name: 'Empezar partida' }).click();
  await elegirCategoria(page, categoria);
}

export async function elegirCategoria(page: Page, categoria: string) {
  await page.getByRole('button', { name: new RegExp(categoria, 'i') }).click();
}

export const texto = async (page: Page, selector: string) => (await page.locator(selector).textContent())!.trim();

export const puntos = (page: Page) => page.locator('.live-score b');

/** Pulsa Comenzar y deja pasar la cuenta regresiva 3-2-1. */
export async function pulsarComenzar(page: Page) {
  await page.getByRole('button', { name: 'Comenzar' }).click();
  await page.clock.runFor(3000);
}

/** Arranca el turno que está en pantalla. Devuelve el nombre de la pareja y la duración del turno. */
export async function comenzar(page: Page) {
  const nombre = await texto(page, '.ready-name');
  const segundos = Number((await texto(page, '.ready-meta')).match(/\d+/)![0]);
  await pulsarComenzar(page);
  await expect(page.locator('.live-team')).toHaveText(nombre);
  await expect(page.locator('.live-word')).not.toBeEmpty();
  return { nombre, segundos };
}

/** Deja correr el reloj hasta que se acabe el turno. */
export async function terminarTurno(page: Page, segundos: number) {
  await page.clock.runFor(segundos * 1000 + 1000);
  await expect(page.locator('.live')).toBeHidden();
}

/**
 * Juega el turno con las reglas por defecto: acierta `aciertos` palabras (tecla C),
 * pasa `pases` (tecla S) y deja correr el tiempo. Devuelve el nombre de la pareja.
 */
export async function jugarTurno(page: Page, aciertos: number, pases = 0, opciones: { pausar?: boolean } = {}) {
  const { nombre, segundos } = await comenzar(page);
  const base = Number(await puntos(page).textContent()); // en vueltas siguientes ya trae puntos

  for (let i = 0; i < pases; i++) {
    const antes = await texto(page, '.live-word');
    await page.keyboard.press('s');
    await expect(page.locator('.live-word')).not.toHaveText(antes);
  }
  for (let i = 0; i < aciertos; i++) {
    await page.keyboard.press('c');
    await expect(puntos(page)).toHaveText(String(base + i + 1));
  }
  await expect(puntos(page)).toHaveText(String(base + aciertos));

  if (opciones.pausar) {
    await page.clock.runFor(1000);
    await page.getByRole('button', { name: 'Pausar' }).click();
    await expect(page.locator('.live-word')).toHaveText('En pausa');
    await page.keyboard.press('c'); // con pausa no suma
    await page.clock.runFor(segundos * 3000);
    await expect(page.locator('.live-team')).toHaveText(nombre);
    await page.getByRole('button', { name: 'Reanudar' }).click();
    await expect(puntos(page)).toHaveText(String(base + aciertos));
  }

  await terminarTurno(page, segundos);
  return nombre;
}

/** Lee la tabla final como [nombre, puntos][]. */
export async function tablaFinal(page: Page) {
  await expect(page.locator('.results')).toBeVisible();
  const filas = page.locator('.board-row');
  const nombres = await filas.locator('.board-name').allTextContents();
  const pts = await filas.locator('.board-score').allTextContents();
  return nombres.map((n, i) => [n.trim(), Number(pts[i])] as const);
}

/** Puntos de cada pareja según el marcador que se ve antes de cada turno. */
export async function marcador(page: Page) {
  const filas = await page.locator('.mini-board li').all();
  const out = new Map<string, number>();
  for (const fila of filas) {
    out.set((await fila.locator('span').textContent())!.trim(), Number(await fila.locator('b').textContent()));
  }
  return out;
}
