import { expect, Page, test } from '@playwright/test';
import { empezar, puntos, registrar, tablaFinal, terminarTurno, texto } from './helpers';

// Corre una vez por dispositivo (proyectos de playwright.config.ts): teléfonos y tablet con el dedo, TV con flechas y Enter.
const TEMAS = ['nevera', 'beisbol', 'domino', 'cinetico', 'navidad'];
const PAREJAS: [string, string, string?][] = [['Pedro', 'Ana', 'Los Chigüires'], ['Luis', 'Carla', 'Los Echadores de Cuentos']];
const FRASE = 'Estar más pelado que rodilla de chivo';

const esTelefono = () => test.info().project.name.startsWith('movil');
const esTv = () => test.info().project.name === 'tv';

/** Gira el teléfono. En horizontal, los navegadores sin pantalla completa se comen unos 60 px de alto. */
async function girar(page: Page, a: 'horizontal' | 'vertical') {
  const { width, height } = test.info().project.use.viewport!;
  await page.setViewportSize(a === 'vertical' ? { width, height } : { width: height, height: width - 60 });
}

/** El navegador de pruebas no gira de verdad: se quita la pantalla completa para que mande el tamaño del viewport. */
const sinPantallaCompleta = (page: Page) => page.addInitScript(() => {
  Element.prototype.requestFullscreen = () => Promise.reject(new Error('no disponible'));
});

const sinDesborde = async (page: Page) => {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 'desborde horizontal').toBeLessThanOrEqual(0);
  // La página recorta lo que se sale, así que también se mira botón por botón: dentro de la pantalla y sin pisarse
  const mal = await page.locator('button:visible').evaluateAll(els => {
    const caja = (e: Element) => e.getBoundingClientRect();
    const fuera = els.filter(e => caja(e).left < 0 || caja(e).right > innerWidth);
    const pisados = els.filter(e => [...e.parentElement!.children].some(o => o !== e && o.matches('button')
      && caja(o).left < caja(e).right - 1 && caja(e).left < caja(o).right - 1 && caja(o).top < caja(e).bottom - 1 && caja(e).top < caja(o).bottom - 1));
    return [...fuera, ...pisados].map(e => e.textContent!.trim());
  });
  expect(mal, 'botones cortados o encimados').toEqual([]);
};

const cabeEntera = async (page: Page) => {
  await sinDesborde(page);
  expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight), 'hay que desplazar').toBeLessThanOrEqual(0);
  for (const b of await page.locator('.live button:visible').all()) await expect(b).toBeInViewport({ ratio: 1 });
};

/** Con el dedo, todo botón mide 44 px o más de alto. «Detalles» va dentro de un texto y crece con ::after. */
async function botonesGrandes(page: Page) {
  if (esTv()) return;
  const chicos = await page.locator('button:visible:not(.info-btn), .seg label:visible').evaluateAll(els =>
    els.filter(e => e.getBoundingClientRect().height < 43.5).map(e => e.textContent!.trim()));
  expect(chicos).toEqual([]);
}

async function comenzarRonda(page: Page) {
  if (esTelefono()) await girar(page, 'horizontal');
  await page.getByRole('button', { name: /Comenzar|Continuar/ }).click();
  if (esTelefono()) {
    await page.clock.runFor(2000); // la animación de cómo colocarlo
    await page.getByRole('button', { name: 'Empezar', exact: true }).click();
  }
  await page.clock.runFor(3700);
  await expect(page.locator('.live')).toBeVisible();
}

test.beforeEach(({ page }) => sinPantallaCompleta(page));
// Sin animaciones se mide y se fotografía la posición final
test.use({ contextOptions: { reducedMotion: 'reduce' } });

for (const tema of TEMAS) {
  test(`${tema}: todas las pantallas caben`, async ({ page }) => {
    await page.addInitScript(t => localStorage.setItem('chirrins-theme', t), tema);
    await page.route('**/venezolanismos.json', r => r.fulfill({ json: Array(30).fill(FRASE) }));
    const foto = (n: string) => page.screenshot({ path: test.info().outputPath(`${n}.png`) });
    await registrar(page, PAREJAS);
    await sinDesborde(page);
    await botonesGrandes(page);
    await foto('1-parejas');
    await page.getByRole('button', { name: 'Ajustes' }).click();
    await botonesGrandes(page);
    await foto('0-ajustes');
    expect(await page.locator('.settings-dialog').evaluate(d => d.scrollWidth - d.clientWidth), 'ajustes desbordados').toBe(0);
    await expect(page.getByRole('button', { name: 'Listo' })).toBeInViewport({ ratio: 1 });
    await page.getByRole('button', { name: 'Listo' }).click();
    await page.getByRole('button', { name: 'Siguiente: reglas' }).click();
    await sinDesborde(page);
    await botonesGrandes(page);
    await foto('2-reglas');
    await page.locator('.seg-text').first().screenshot({ path: test.info().outputPath('2-opciones.png') });
    await page.screenshot({ path: test.info().outputPath('2-reglas-completa.png'), fullPage: true });
    await page.getByRole('button', { name: 'Empezar partida' }).click();
    await page.clock.runFor(1000);
    await sinDesborde(page);
    await botonesGrandes(page);
    await foto('3-categoria');
    await page.getByRole('button', { name: /venezolanismos/i }).click();
    await expect(page.locator('.ready')).toBeVisible();
    expect(await page.evaluate(() => scrollY), 'cada pantalla empieza arriba').toBe(0);
    await sinDesborde(page);
    await foto('4-turno');
    if (esTelefono()) await girar(page, 'horizontal');
    await expect(page.getByRole('button', { name: /Comenzar|Continuar/ })).toBeInViewport({ ratio: 1 });
    // Comenzar queda fijo abajo: no debe tapar el resto de la ficha
    const tapa = () => page.evaluate(() => {
      const b = document.querySelector('.ready-actions')!.getBoundingClientRect();
      return [...document.querySelectorAll('.ready-name, .ready-mode, .ready-meta')].filter(e => e.getBoundingClientRect().bottom > b.top + 1).map(e => e.className);
    });
    await expect.poll(tapa).toEqual([]);
    await foto('4-turno-horizontal');
    await comenzarRonda(page);
    await page.clock.runFor(1000);
    await cabeEntera(page);
    await botonesGrandes(page);
    await foto('5-ronda');
    // La frase larga queda dentro de su espacio
    const sobra = await page.locator('.w-card.is-in .w-line').evaluateAll(ls => {
      const s = document.querySelector('.live-stage')!.getBoundingClientRect();
      return ls.map(l => l.getBoundingClientRect()).filter(r => r.left < s.left - 12 || r.right > s.right + 12 || r.top < s.top - 12 || r.bottom > s.bottom + 12).length;
    });
    expect(sobra).toBe(0);
    await terminarTurno(page, 60);
    await comenzarRonda(page);
    await terminarTurno(page, 60);
    await expect(page.locator('.results')).toBeVisible();
    await page.clock.runFor(2000);
    await sinDesborde(page);
    await foto('6-resultados');
  });
}

test('teléfono: la ronda solo se juega en horizontal', async ({ page }) => {
  test.skip(!esTelefono());
  await registrar(page, PAREJAS);
  await empezar(page);
  const colocar = page.getByRole('dialog', { name: 'Cómo jugar con el teléfono' });
  const empezarBtn = page.getByRole('button', { name: 'Empezar', exact: true });
  const foto = (n: string) => page.screenshot({ path: test.info().outputPath(`${n}.png`) });
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(colocar).toBeVisible();
  await page.clock.runFor(5000);
  await expect(colocar.getByText('Gira el teléfono para empezar')).toBeVisible();
  await expect(empezarBtn).toHaveCount(0); // en vertical no se empieza
  await sinDesborde(page);
  await foto('colocar-vertical');

  await page.getByRole('button', { name: 'Volver' }).click();
  await expect(colocar).toBeHidden();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await girar(page, 'horizontal');
  await page.clock.runFor(1500);
  await expect(empezarBtn).toHaveCount(0); // primero se ve la animación
  await page.clock.runFor(600);
  await expect(empezarBtn).toBeInViewport({ ratio: 1 });
  await expect(page.locator('.countdown')).toHaveCount(0); // la cuenta espera el toque
  // El muñeco enseña las cuatro formas de responder y vuelve a empezar
  const activo = page.locator('.place-way.is-on');
  for (const [paso, texto] of [[1, 'toca la derecha'], [2, 'toca la izquierda'], [3, 'inclina hacia arriba'], [4, 'inclina hacia abajo'], [1, 'Acertó']] as const) {
    await expect(page.locator(`.demo-${paso}`)).toBeVisible();
    await expect(activo).toContainText(texto);
    await sinDesborde(page);
    await foto(`colocar-${paso}`);
    await page.clock.runFor(1800);
  }
  await empezarBtn.click();
  await expect(page.locator('.countdown')).toBeVisible();
  await page.clock.runFor(3700);
  await expect(page.locator('.live-word')).not.toHaveText('En pausa');

  await girar(page, 'vertical');
  await expect(page.getByText('Gira el teléfono')).toBeVisible();
  await expect(page.locator('.live-word')).toHaveText('En pausa');
  await page.clock.runFor(120_000); // el reloj no corre
  await girar(page, 'horizontal');
  await expect(page.locator('.live-word')).not.toHaveText('En pausa');
  await expect(page.locator('.live')).toBeVisible();
});

test('dedo: tocar cualquier parte de la mitad derecha acierta y de la izquierda pasa', async ({ page }) => {
  test.skip(esTv());
  await registrar(page, PAREJAS);
  await empezar(page);
  await comenzarRonda(page);
  const door = (await page.locator('.live-door').boundingBox())!;
  const en = (x: number, y: number) => page.touchscreen.tap(door.x + door.width * x, door.y + door.height * y);
  let aciertos = 0;
  for (const [x, y] of [[.98, .05], [.55, .5], [.75, .3], [.95, .9]]) {
    await en(x, y);
    await expect(puntos(page)).toHaveText(String(++aciertos));
  }
  for (const [x, y] of [[.02, .05], [.45, .5], [.25, .3], [.05, .9]]) {
    const palabra = await texto(page, '.live-word');
    await en(x, y);
    await expect(page.locator('.live-word')).not.toHaveText(palabra);
    await expect(puntos(page)).toHaveText(String(aciertos));
  }
  if (esTelefono()) await expect(page.getByRole('button', { name: 'Reiniciar partida' })).toBeHidden();
  await page.getByRole('button', { name: 'Pausar' }).tap();
  await en(.75, .3);
  await expect(puntos(page)).toHaveText(String(aciertos)); // en pausa no responde
  await expect(page.getByRole('button', { name: 'Reiniciar partida' })).toBeVisible(); // en teléfono, solo en pausa
});

test('dedo: deslizar arriba acierta y abajo pasa', async ({ page }) => {
  test.skip(esTv());
  await registrar(page, PAREJAS);
  await empezar(page);
  await comenzarRonda(page);
  const cdp = await page.context().newCDPSession(page);
  const deslizar = async (dy: number) => {
    const caja = (await page.locator('.live-stage').boundingBox())!;
    const x = caja.x + caja.width / 2, y = caja.y + caja.height / 2;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (const paso of [.3, .6, 1]) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y + dy * paso }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  await deslizar(-80);
  await expect(puntos(page)).toHaveText('1');
  const palabra = await texto(page, '.live-word');
  await deslizar(80);
  await expect(page.locator('.live-word')).not.toHaveText(palabra);
  await expect(puntos(page)).toHaveText('1');
  await deslizar(-10);
  await expect(puntos(page)).toHaveText('1');
});

test('inclinar: hacia el techo acierta, hacia el piso pasa; se puede apagar', async ({ page }) => {
  test.skip(!esTelefono());
  await registrar(page, PAREJAS);
  await empezar(page);
  /** Postura del teléfono en horizontal: 0 al frente, 90 pantalla al techo. */
  const postura = async (grados: number) => {
    for (let i = 0; i < 2; i++) {
      await page.evaluate(g => dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: 0, beta: g < 0 ? 180 : 0, gamma: g < 0 ? 90 + g : g - 90 })), grados);
      await page.clock.runFor(500);
    }
  };
  await comenzarRonda(page);
  await postura(10);
  await postura(60);
  await expect(puntos(page)).toHaveText('1');
  await postura(10);
  const palabra = await texto(page, '.live-word');
  await postura(-40);
  await expect(page.locator('.live-word')).not.toHaveText(palabra);
  await expect(puntos(page)).toHaveText('1');

  await terminarTurno(page, 60);
  await page.getByLabel(/Responder inclinando/).uncheck();
  await comenzarRonda(page);
  await postura(10);
  await postura(60);
  await expect(puntos(page)).toHaveText('0');
});

test('TV: partida completa solo con flechas y OK', async ({ page }) => {
  test.skip(!esTv());
  await registrar(page, PAREJAS);
  const enfocado = () => page.evaluate(() => document.activeElement?.textContent?.trim() || document.activeElement?.getAttribute('formcontrolname') || (document.activeElement as HTMLInputElement).name || 'página');
  /** Pulsa flechas hasta llegar al botón, como haría una persona. */
  const irA = async (destino: RegExp, ...flechas: string[]) => {
    for (const f of flechas) for (let i = 0; i < 25 && !destino.test(await enfocado()); i++) {
      const antes = await page.evaluateHandle(() => document.activeElement);
      await page.keyboard.press(`Arrow${f}`);
      if (await antes.evaluate(e => e === document.activeElement)) break;
    }
    expect(await enfocado()).toMatch(destino);
    await expect(page.locator(':focus')).toBeInViewport();
  };
  await irA(/player2/, 'Right');
  await irA(/Siguiente: reglas|Vaciar lista/, 'Right', 'Down');
  await irA(/Siguiente: reglas/, 'Left');
  await page.keyboard.press('Enter');

  await page.keyboard.press('ArrowDown'); // primer foco: Empezar partida
  expect(await enfocado()).toMatch(/Empezar partida/);
  await irA(/challenges|comeback/, 'Up', 'Down');
  await irA(/comeback/, 'Down');
  await page.keyboard.press('Enter'); // OK enciende la regla
  await expect(page.locator('input[name=comeback]')).toBeChecked();
  await irA(/Empezar partida/, 'Down', 'Right');
  await page.keyboard.press('Enter');

  await page.keyboard.press('ArrowDown');
  await expect(page.locator('.pick-tile').first()).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await expect(page.locator('.ready')).toBeVisible();

  for (const aciertos of [2, 1]) {
    await page.keyboard.press('Enter'); // OK comienza
    await page.clock.runFor(3700);
    for (let i = 0; i < aciertos; i++) await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowLeft');
    await expect(puntos(page)).toHaveText(String(aciertos));
    await page.keyboard.press('Enter');
    await expect(page.locator('.live-word')).toHaveText('En pausa');
    await page.keyboard.press('Enter');
    await expect(page.locator('.live-word')).not.toHaveText('En pausa');
    await terminarTurno(page, 60);
  }
  expect((await tablaFinal(page)).map(f => f[1])).toEqual([2, 1]);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page.locator('.setup')).toBeVisible();
});

test('TV: los ajustes se usan con flechas', async ({ page }) => {
  test.skip(!esTv());
  await page.goto('/');
  await page.getByRole('button', { name: 'Ajustes' }).focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter'); // el foco empieza en la música
  await expect(page.getByRole('checkbox', { name: /Música de fondo/ })).not.toBeChecked();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowRight');
  expect(await page.evaluate(() => document.documentElement.dataset['theme'])).not.toBe('nevera');
  for (let i = 0; i < 8 && !(await page.getByRole('button', { name: 'Listo' }).evaluate(b => b === document.activeElement)); i++) await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Enter');
  await expect(page.locator('dialog[open]')).toHaveCount(0);
});

for (const tema of ['nevera', 'domino', 'cinetico', 'navidad']) {
  test(`${tema}: seis parejas con retos y bomba no tapan ni cortan nada`, async ({ page }) => {
    await page.addInitScript(t => localStorage.setItem('chirrins-theme', t), tema);
    await registrar(page, [...PAREJAS, ['María Fernanda', 'José Gregorio'], ['Beto', 'Tito', 'Los Mamadores de Gallo'], ['Rosa', 'Juan', 'Los Panas'], ['Eva', 'Leo', 'Los Cauchos Espichaos']]);
    await empezar(page, 'objetos', async p => {
      for (const regla of ['challenges', 'bomb', 'streaks']) await p.locator(`input[name=${regla}]`).evaluate((e: HTMLInputElement) => e.click());
    });
    const girarRuleta = async () => {
      await page.clock.runFor(4000);
      await expect(page.getByRole('button', { name: /Comenzar|Continuar/ })).toBeEnabled();
    };
    await girarRuleta();
    // Todos los retos, hasta el más largo, caben en la ruleta
    const cortados = () => page.locator('.reel li').evaluateAll(ls => ls.filter(l => {
      const g = document.createRange();
      g.selectNodeContents(l);
      return g.getBoundingClientRect().width > l.closest('.reel')!.clientWidth + 1;
    }).map(l => l.textContent));
    await expect.poll(cortados).toEqual([]); // la ruleta rebota al parar
    await expect(page.getByRole('button', { name: 'Otro reto' })).toBeInViewport({ ratio: 1 });
    if (esTelefono()) await girar(page, 'horizontal');
    // Continuar siempre se alcanza y no tapa el reto
    const encima = () => page.evaluate(() => {
      const b = document.querySelector('.ready-actions')!.getBoundingClientRect(), r = document.querySelector('.reel')!.getBoundingClientRect();
      return b.bottom > innerHeight + 1 || (b.top < r.bottom - 3 && b.bottom > r.top + 3);
    });
    await expect.poll(encima).toBe(false);
    await comenzarRonda(page);
    await page.evaluate(() => { Math.random = () => .1; }); // la próxima palabra es bomba
    await page.keyboard.press('c');
    await page.clock.runFor(1500);
    await expect(page.locator('.g-bomb')).toBeVisible();
    const tapadas = () => page.evaluate(() => {
      const a = document.querySelector('.g-bomb')!.getBoundingClientRect();
      return [...document.querySelectorAll('.w-card.is-in .w-ch')].map(l => l.getBoundingClientRect())
        .filter(b => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 4 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 4).length;
    });
    await expect.poll(tapadas).toBe(0);
    await terminarTurno(page, 60);
    if (esTelefono()) await girar(page, 'vertical');
    await girarRuleta();
    // El marcador de seis parejas queda dentro de la pantalla
    const fuera = () => page.locator('.race li > *').evaluateAll(es => es.filter(e => e.getBoundingClientRect().left < 0 || e.getBoundingClientRect().right > innerWidth).length);
    await expect(page.locator('.race li')).toHaveCount(6);
    await expect.poll(fuera).toBe(0); // la pantalla puede estar terminando de girar
    await sinDesborde(page);
  });
}

test('con el control del TV, ← gira otro reto y → comienza', async ({ page }) => {
  test.skip(test.info().project.name !== 'tv', 'solo TV');
  await registrar(page, PAREJAS);
  await empezar(page, 'objetos', p => p.locator('input[name=challenges]').evaluate((e: HTMLInputElement) => e.click()));
  const reto = page.locator('.reel-result');
  await page.clock.runFor(4000);
  for (let i = 0; i < 2; i++) {
    const antes = (await reto.textContent())!.trim();
    await page.getByRole('button', { name: 'Comenzar' }).focus();
    await page.keyboard.press('ArrowLeft');
    await expect(page.getByRole('button', { name: 'Comenzar' })).toBeDisabled();
    await page.clock.runFor(4000);
    await expect(reto).not.toHaveText(antes);
  }
  await page.keyboard.press('ArrowRight');
  await page.clock.runFor(4000);
  await expect(page.locator('.live')).toBeVisible();
});
