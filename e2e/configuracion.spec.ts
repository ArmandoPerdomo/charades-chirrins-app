import { expect, Page, test } from '@playwright/test';
import {
  comenzar, elegirCategoria, empezar, jugarTurno, marcador, puntos, registrar, tablaFinal, terminarTurno, texto, pulsarComenzar } from './helpers';

const regla = (page: Page, nombre: string | RegExp) => page.getByRole('checkbox', { name: nombre });
const opcion = (page: Page, nombre: string) => page.getByRole('radio', { name: nombre, exact: true });

test('por defecto: 60 s, 1 vuelta, sin reglas de puntaje', async ({ page }) => {
  await registrar(page, [['Pedro', 'Ana'], ['Luis', 'Carla']]);
  await page.getByRole('button', { name: 'Siguiente: reglas' }).click();

  await expect(opcion(page, '60 s')).toBeChecked();
  await expect(opcion(page, '1')).toBeChecked();
  await expect(opcion(page, 'Una para toda la partida')).toBeChecked();
  await expect(opcion(page, 'Libres')).toBeChecked();
  for (const nombre of [/Rachas/, /Palabra bomba/, /Robo/, /Ventaja al último/]) {
    await expect(regla(page, nombre)).not.toBeChecked();
  }

  await page.getByRole('button', { name: 'Empezar partida' }).click();
  await elegirCategoria(page, 'animales');
  await expect(page.locator('.ready-meta')).toContainText('60 segundos');
  await expect(page.locator('.ready-rules')).toHaveCount(0);

  await pulsarComenzar(page);
  await expect(page.locator('.live-clock')).toHaveText('1:00');
  await page.clock.runFor(30_000);
  await expect(page.locator('.live-clock')).toHaveText('0:30');
});

test('volver a parejas desde las reglas conserva las parejas', async ({ page }) => {
  await registrar(page, [['Pedro', 'Ana'], ['Luis', 'Carla']]);
  await page.getByRole('button', { name: 'Siguiente: reglas' }).click();
  await page.getByRole('button', { name: 'Volver a parejas' }).click();
  await expect(page.locator('.roster-count')).toHaveText('2');
});

test('2 parejas, 30 s y 2 vueltas: cada una juega dos veces y se acumulan los puntos', async ({ page }) => {
  await registrar(page, [['Pedro', 'Ana'], ['Luis', 'Carla']]);
  await empezar(page, 'comida', async p => {
    await opcion(p, '30 s').check();
    await opcion(p, '2').check();
  });

  await expect(page.locator('.ready-meta')).toContainText('30 segundos');
  const total = new Map<string, number>();
  const turnos = [[1, 'Vuelta 1/2', 'Turno 1/2'], [2, 'Vuelta 1/2', 'Turno 2/2'], [3, 'Vuelta 2/2', 'Turno 1/2'], [0, 'Vuelta 2/2', 'Turno 2/2']] as const;
  for (const [aciertos, vuelta, turno] of turnos) {
    await expect(page.locator('.tag-mono').first()).toHaveText(vuelta);
    await expect(page.locator('.tag-mono').nth(1)).toHaveText(turno);
    const nombre = await jugarTurno(page, aciertos);
    total.set(nombre, (total.get(nombre) ?? 0) + aciertos);
  }

  expect(total.size).toBe(2);
  expect(await tablaFinal(page)).toEqual([...total].sort((a, b) => b[1] - a[1]));
});

test('cada pareja elige su categoría antes de su turno', async ({ page }) => {
  await registrar(page, [['Pedro', 'Ana'], ['Luis', 'Carla'], ['José', 'María']]);
  await empezar(page, 'animales', p => opcion(p, 'Cada pareja elige').check());
  await expect(page.locator('.bar .tag').first()).toHaveText('animales');
  await jugarTurno(page, 1);

  const siguiente = (await page.locator('.pick-for b').textContent())!.trim();
  await expect(page.locator('.pick .eyebrow')).toHaveText('Siguiente turno');
  await elegirCategoria(page, 'comida');
  await expect(page.locator('.bar .tag').first()).toHaveText('comida');
  await expect(page.locator('.ready-name')).toHaveText(siguiente);
  await jugarTurno(page, 2);

  await elegirCategoria(page, 'deportes');
  await jugarTurno(page, 0);
  expect((await tablaFinal(page)).map(([, p]) => p)).toEqual([2, 1, 0]);
});

test('rachas: aviso tras 3 aciertos y desde el 4.º valen doble', async ({ page }) => {
  await registrar(page, [['Pedro', 'Ana'], ['Luis', 'Carla']]);
  await empezar(page, 'animales', p => regla(p, /Rachas/).check());
  await expect(page.locator('.ready-rules')).toContainText('Rachas ×2');

  const { segundos } = await comenzar(page);
  for (const esperado of [1, 2, 3]) {
    await page.keyboard.press('c');
    await expect(puntos(page)).toHaveText(String(esperado));
  }
  await expect(page.locator('.flag-streak')).toBeVisible();
  await page.keyboard.press('c');
  await page.keyboard.press('c');
  await expect(puntos(page)).toHaveText('7');

  await page.keyboard.press('s');
  await expect(page.locator('.flag-streak')).toBeHidden();
  await page.keyboard.press('c');
  await expect(puntos(page)).toHaveText('8');
  await terminarTurno(page, segundos);
});

test('palabra bomba: se marca en pantalla, acertarla da 3 y pasarla quita 2', async ({ page }) => {
  await page.addInitScript(() => { Math.random = () => 0; }); // fuerza que todas las palabras sean bomba
  await registrar(page, [['Pedro', 'Ana'], ['Luis', 'Carla']]);
  await empezar(page, 'comida', p => regla(p, /Palabra bomba/).check());

  const { segundos } = await comenzar(page);
  await expect(page.locator('.flag-bomb')).toBeVisible();
  await expect(page.locator('.live')).toHaveClass(/is-bomb/);
  await page.keyboard.press('c');
  await expect(puntos(page)).toHaveText('3');
  await page.keyboard.press('s');
  await expect(puntos(page)).toHaveText('1');
  await page.keyboard.press('s');
  await expect(puntos(page)).toHaveText('0');
  await terminarTurno(page, segundos);
});

test('pases limitados: máximo 3 por turno y se reinician con la siguiente pareja', async ({ page }) => {
  await registrar(page, [['Pedro', 'Ana'], ['Luis', 'Carla']]);
  await empezar(page, 'objetos', p => opcion(p, 'Máximo 3').check());

  const { segundos } = await comenzar(page);
  const pasar = page.getByRole('button', { name: /Pasar/ });
  await expect(pasar).toContainText('3 restantes');
  for (const quedan of [2, 1, 0]) {
    await page.keyboard.press('s');
    await expect(pasar).toContainText(`${quedan} restantes`);
  }
  await expect(pasar).toBeDisabled();
  const palabra = await texto(page, '.live-word');
  await page.keyboard.press('s');
  await expect(page.locator('.live-word')).toHaveText(palabra);
  await terminarTurno(page, segundos);

  await comenzar(page);
  await expect(pasar).toBeEnabled();
  await expect(pasar).toContainText('3 restantes');
});

test('pases con penalización: cada pase resta 1 sin bajar de 0', async ({ page }) => {
  await registrar(page, [['Pedro', 'Ana'], ['Luis', 'Carla']]);
  await empezar(page, 'objetos', p => opcion(p, 'Restan 1 punto').check());

  const { segundos } = await comenzar(page);
  await page.keyboard.press('c');
  await page.keyboard.press('c');
  await page.keyboard.press('s');
  await expect(puntos(page)).toHaveText('1');
  await page.keyboard.press('s');
  await page.keyboard.press('s');
  await expect(puntos(page)).toHaveText('0');
  await terminarTurno(page, segundos);
});

test('robo: las palabras que pasa un equipo le salen primero al siguiente', async ({ page }) => {
  await registrar(page, [['A', '1'], ['B', '2'], ['C', '3'], ['D', '4']]);
  await empezar(page, 'acciones', p => regla(p, /Robo/).check());

  const primero = await comenzar(page);
  const pasadas = [await texto(page, '.live-word')];
  await page.keyboard.press('s');
  pasadas.push(await texto(page, '.live-word'));
  await page.keyboard.press('s');
  await page.keyboard.press('c');
  await expect(page.locator('.flag-stolen')).toHaveCount(0);
  await terminarTurno(page, primero.segundos);

  const segundo = await comenzar(page);
  await expect(page.locator('.live-word')).toHaveText(pasadas[0]);
  await expect(page.locator('.flag-stolen')).toHaveText(`Robada · la pasó ${primero.nombre}`);
  await page.keyboard.press('c');
  await expect(puntos(page)).toHaveText('1');
  await expect(page.locator('.live-word')).toHaveText(pasadas[1]);
  await page.keyboard.press('s'); // la vuelve a pasar
  await expect(page.locator('.flag-stolen')).toHaveCount(0);
  await terminarTurno(page, segundo.segundos);

  await comenzar(page);
  await expect(page.locator('.live-word')).toHaveText(pasadas[1]);
  await expect(page.locator('.flag-stolen')).toHaveText(`Robada · la pasó ${segundo.nombre}`);
});

test('el paso de reglas explica el robo como palabras que pasan al siguiente equipo', async ({ page }) => {
  await registrar(page, [['Pedro', 'Ana'], ['Luis', 'Carla']]);
  await page.getByRole('button', { name: 'Siguiente: reglas' }).click();
  await expect(page.locator('.toggle', { hasText: 'Robo' })).toContainText('le salen primero al siguiente equipo');
});

test('ventaja al último: en la vuelta 2 quien va de último juega con 15 s extra', async ({ page }) => {
  await registrar(page, [['Pedro', 'Ana'], ['Luis', 'Carla']]);
  await empezar(page, 'animales', async p => {
    await opcion(p, '30 s').check();
    await opcion(p, '2').check();
    await regla(p, /Ventaja al último/).check();
  });

  await expect(page.locator('.ready-bonus')).toHaveCount(0);
  const lider = await jugarTurno(page, 3);
  const ultimo = await jugarTurno(page, 0);

  await expect(page.locator('.ready-name')).toHaveText(lider);
  await expect(page.locator('.ready-meta')).toContainText('30 segundos');
  await expect(page.locator('.ready-bonus')).toHaveCount(0);
  await jugarTurno(page, 1);

  await expect(page.locator('.ready-name')).toHaveText(ultimo);
  await expect(page.locator('.ready-meta')).toContainText('45 segundos');
  await expect(page.locator('.ready-bonus')).toHaveText('+15 s de ventaja por ir de último');
  const { segundos } = await comenzar(page);
  expect(segundos).toBe(45);
  await expect(page.locator('.live-clock')).toHaveText('0:45');
  await terminarTurno(page, segundos);
  await tablaFinal(page);
});

test('la configuración se recuerda al recargar la página', async ({ page }) => {
  await registrar(page, [['Pedro', 'Ana'], ['Luis', 'Carla']]);
  await empezar(page, 'animales', async p => {
    await opcion(p, '45 s').check();
    await regla(p, /Rachas/).check();
    await opcion(p, 'Máximo 3').check();
  });

  await page.reload();
  await expect(page.locator('.roster-item')).toHaveCount(2); // las parejas también se recuerdan
  await page.getByRole('button', { name: 'Siguiente: reglas' }).click();
  await expect(opcion(page, '45 s')).toBeChecked();
  await expect(regla(page, /Rachas/)).toBeChecked();
  await expect(opcion(page, 'Máximo 3')).toBeChecked();
  await expect(regla(page, /Robo/)).not.toBeChecked();
});

test('categoría por turno: mientras se elige no queda visible el turno anterior', async ({ page }) => {
  await registrar(page, [['Pedro', 'Ana'], ['Luis', 'Carla']]);
  await empezar(page, 'animales', p => opcion(p, 'Cada pareja elige').check());
  const { segundos } = await comenzar(page);
  await terminarTurno(page, segundos);
  await expect(page.locator('.pick')).toBeVisible();
  await expect(page.locator('.ready')).toHaveCount(0);
});

test('4 parejas con todas las reglas y 2 vueltas: la partida termina sin errores', async ({ page }) => {
  const errores: string[] = [];
  page.on('pageerror', e => errores.push(e.message));
  // Errores y avisos de Angular (NG0…). Se ignora NG0956 en listas de 1 elemento: es el truco
  // @for (x of [valor]) que recrea el nodo a propósito para reiniciar la animación.
  page.on('console', m => {
    const t = m.text();
    if ((m.type() === 'error' || /NG0\d/.test(t)) && !/NG0956.*size 1\./.test(t)) errores.push(t);
  });

  await registrar(page, [['A', '1', 'Los Chigüires'], ['B', '2'], ['C', '3', 'Las Cachapas'], ['D', '4']]);
  await empezar(page, 'ligadito', async p => {
    await opcion(p, '30 s').check();
    await opcion(p, '2').check();
    await opcion(p, 'Cada pareja elige').check();
    for (const r of [/Rachas/, /Palabra bomba/, /Robo/, /Ventaja al último/]) await regla(p, r).check();
    await opcion(p, 'Máximo 3').check();
  });

  const categorias = ['animales', 'comida', 'deportes', 'objetos', 'acciones', 'famosos', 'lugares'];
  for (let turno = 0; turno < 8; turno++) {
    if (turno > 0) await elegirCategoria(page, categorias[turno - 1]);
    await expect(page.locator('.ready-rules .tag')).toHaveCount(5);
    const { segundos } = await comenzar(page);
    for (let i = 0; i < turno % 4 + 1; i++) await page.keyboard.press('c');
    await page.keyboard.press('s');
    await terminarTurno(page, segundos);
  }

  const tabla = await tablaFinal(page);
  expect(tabla).toHaveLength(4);
  expect(tabla.map(([, p]) => p)).toEqual([...tabla.map(([, p]) => p)].sort((a, b) => b - a));
  expect(errores).toEqual([]);
});

test('detalles de reglas: el panel de retos lista todos (acentos incluidos), se cierra con Esc o Entendido y no cambia la regla', async ({ page }) => {
  await registrar(page, [['Pedro', 'Ana'], ['Luis', 'Carla']]);
  await page.getByRole('button', { name: 'Siguiente: reglas' }).click();

  await page.getByRole('button', { name: 'Ver los 29 retos' }).click();
  const panel = page.getByRole('dialog');
  await expect(panel).toBeVisible();
  await expect(panel.getByRole('heading', { name: 'Ruleta de retos' })).toBeVisible();
  await expect(panel.locator('.info-list li')).toHaveCount(29);
  await expect(panel.locator('.info-list li', { hasText: 'Con acento gringo' })).toContainText('con voz');
  await expect(panel.locator('.info-list li', { hasText: 'Todo gritado' })).toContainText('con voz');
  await expect(panel.locator('.info-list li', { hasText: 'De rodillas' })).toContainText('sin hablar');
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await expect(page.getByRole('checkbox', { name: /Ruleta de retos/ })).not.toBeChecked();

  await page.locator('.toggle', { hasText: 'Palabra bomba' }).getByRole('button', { name: 'Detalles' }).click();
  await expect(panel).toContainText('15 %');
  await panel.getByRole('button', { name: 'Entendido' }).click();
  await expect(panel).toBeHidden();
  await expect(page.getByRole('checkbox', { name: /Palabra bomba/ })).not.toBeChecked();

  // Ya no existen las reglas quitadas
  await expect(page.getByText('Eventos sorpresa')).toHaveCount(0);
  await expect(page.getByText('Castigo al último')).toHaveCount(0);
});
