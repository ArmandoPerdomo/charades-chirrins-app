import { expect, test } from '@playwright/test';
import { empezar, jugarTurno, registrar, tablaFinal, pulsarComenzar } from './helpers';

test('2 parejas: partida completa con ganador', async ({ page }) => {
  await registrar(page, [['Pedro', 'Ana'], ['Samuel', 'Paola', 'Los Chigüires']]);
  await expect(page.locator('.roster-name').nth(1)).toContainText('Samuel y Paola');

  await empezar(page);
  await expect(page.locator('.tag-mono')).toHaveText('Turno 1/2');
  const primero = await jugarTurno(page, 3, 1);
  await expect(page.locator('.tag-mono')).toHaveText('Turno 2/2');
  await expect(page.locator('.race li', { hasText: primero }).locator('b')).toHaveText('3');
  const segundo = await jugarTurno(page, 1, 2);

  expect(await tablaFinal(page)).toEqual([[primero, 3], [segundo, 1]]);
  await expect(page.locator('.results-title')).toHaveText(primero);
  await expect(page.locator('.results > .eyebrow')).toHaveText('Ganadores');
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

  await pulsarComenzar(page);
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
  await pulsarComenzar(page);
  await expect(page.locator('.live-score b')).toHaveText('0');
});

test('C1 · partida completa solo con el clicker (→ ← B)', async ({ page }) => {
  await registrar(page, [['Pedro', 'Ana'], ['Luis', 'Carla']]);
  await empezar(page, 'animales');
  for (let turno = 0; turno < 2; turno++) {
    const nombre = (await page.locator('.ready-name').textContent())!.trim();
    await page.keyboard.press('PageDown');
    await page.clock.runFor(3000);
    await expect(page.locator('.live-team')).toHaveText(nombre);
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('.live-score b')).toHaveText('2');
    const palabra = (await page.locator('.live-word').textContent())!.trim();
    await page.keyboard.press('ArrowLeft');
    await expect(page.locator('.live-word')).not.toHaveText(palabra);
    await page.keyboard.press('b');
    await expect(page.locator('.live-word-paused')).toBeVisible();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('b');
    await expect(page.locator('.live-score b')).toHaveText('2');
    await page.clock.runFor(61000);
  }
  await expect(page.locator('.results')).toBeVisible();
});

test('C2 · recargar conserva las parejas; "Vaciar lista" las borra', async ({ page }) => {
  await registrar(page, [['Pedro', 'Ana'], ['Luis', 'Carla', 'Los Chigüires']]);
  await page.reload();
  await expect(page.locator('.roster-name')).toHaveText(['Pedro y Ana', /Los Chigüires/]);
  await page.getByRole('button', { name: 'Vaciar lista' }).click();
  await expect(page.locator('.roster-item')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.roster-item')).toHaveCount(0);
});

test('C3 · crear una categoría propia, jugar con ella y borrarla', async ({ page }) => {
  await registrar(page, [['Pedro', 'Ana'], ['Luis', 'Carla']]);
  await page.getByRole('button', { name: 'Siguiente: reglas' }).click();
  await page.getByRole('button', { name: 'Empezar partida' }).click();

  await page.getByRole('button', { name: 'Crear categoría' }).click();
  await page.locator('input[name=customName]').fill('La familia');
  await page.locator('textarea[name=customWords]').fill('Tía Rosa\nAbuelo Juan\ntía rosa');
  await page.getByRole('button', { name: 'Guardar categoría' }).click();
  await expect(page.locator('.custom-error')).toContainText('llevas 2');

  const palabras = ['Tía Rosa', 'Abuelo Juan', 'El perro Toby', 'Madrina', 'Primo Luis'];
  await page.locator('textarea[name=customWords]').fill(palabras.join('\n'));
  await page.getByRole('button', { name: 'Guardar categoría' }).click();
  await expect(page.locator('.custom-form')).toHaveCount(0);

  await page.reload(); // sigue ahí tras recargar
  await page.getByRole('button', { name: 'Siguiente: reglas' }).click();
  await page.getByRole('button', { name: 'Empezar partida' }).click();
  await page.getByRole('button', { name: /La familia/ }).first().click();
  await expect(page.locator('.bar .tag').first()).toHaveText('La familia');
  await page.getByRole('button', { name: 'Comenzar' }).click();
  await page.clock.runFor(3000);
  expect(palabras).toContain((await page.locator('.live-word').textContent())!.trim());

  await page.getByRole('button', { name: 'Reiniciar partida' }).click();
  await page.getByRole('button', { name: 'Sí, reiniciar' }).click();
  await page.getByRole('button', { name: 'Siguiente: reglas' }).click();
  await page.getByRole('button', { name: 'Empezar partida' }).click();
  await page.getByRole('button', { name: 'Borrar La familia' }).click();
  await expect(page.getByRole('button', { name: /La familia/ })).toHaveCount(0);
});

test('C4 · tras dos partidas, el salón de la fama muestra al campeón', async ({ page }) => {
  await registrar(page, [['Pedro', 'Ana'], ['Luis', 'Carla']]);
  await page.getByRole('button', { name: 'Salón de la fama' }).click();
  await expect(page.locator('.fame .empty')).toContainText('Todavía no hay partidas');
  await page.getByRole('button', { name: 'Volver' }).click();

  await empezar(page, 'animales');
  const campeon = await jugarTurno(page, 3);
  await jugarTurno(page, 1);
  await page.getByRole('button', { name: 'Nueva partida' }).click();
  await page.getByRole('button', { name: 'Siguiente: reglas' }).click();
  await page.getByRole('button', { name: 'Empezar partida' }).click();
  await page.getByRole('button', { name: /animales/ }).click();
  for (let i = 0; i < 2; i++) {
    const nombre = (await page.locator('.ready-name').textContent())!.trim();
    await jugarTurno(page, nombre === campeon ? 2 : 0);
  }
  await page.getByRole('button', { name: 'Nueva partida' }).click();
  await page.reload();

  await page.getByRole('button', { name: 'Salón de la fama' }).click();
  await expect(page.locator('.fame-ranking li').first()).toContainText(campeon);
  await expect(page.locator('.fame-ranking li').first().locator('b')).toHaveText('2');
  await expect(page.locator('.fame-games li')).toHaveCount(2);
});
