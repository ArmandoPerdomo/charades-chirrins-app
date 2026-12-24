import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { expect, Page, test } from '@playwright/test';
import { empezar, pulsarComenzar, registrar } from './helpers';

const TEMAS = { nevera: 'Imanes en la nevera', beisbol: 'Cartel de béisbol', domino: 'Dominó en el patio', cinetico: 'Arte cinético', navidad: 'Navidad en Caracas' };
const SONIDOS = ['count', 'start', 'spin', 'reveal', 'tick', 'tickUrgent', 'timeUp', 'hit', 'pass', 'streak', 'lost', 'bombAppear',
  'bombHit', 'bombPass', 'stolen', 'lead', 'win', 'tie', 'beatA', 'beatB', 'bass'];

test('cada tema tiene todos sus sonidos y ninguno se repite entre temas', () => {
  const vistos = new Set<string>();
  for (const tema of Object.keys(TEMAS)) {
    for (const sonido of SONIDOS) {
      const archivo = `src/assets/sounds/${tema}/${sonido}.mp3`;
      expect(existsSync(archivo), archivo).toBe(true);
      vistos.add(createHash('md5').update(readFileSync(archivo)).digest('hex'));
    }
  }
  expect(vistos.size).toBe(Object.keys(TEMAS).length * SONIDOS.length);
});

/** Anota qué archivo suena cada vez y si algo se sintetizó, sin tocar el código del juego. */
async function escuchar(page: Page) {
  await page.addInitScript(() => {
    const w = window as any;
    w.__suenan = [];
    w.__sintetizados = 0;
    const origen = new WeakMap<object, string>();
    const fetchReal = window.fetch;
    window.fetch = async (...args) => {
      const r = await fetchReal(...args);
      const bytes = r.arrayBuffer.bind(r);
      r.arrayBuffer = async () => { const b = await bytes(); origen.set(b, String(args[0])); return b; };
      return r;
    };
    const decodificar = BaseAudioContext.prototype.decodeAudioData;
    BaseAudioContext.prototype.decodeAudioData = async function (b: ArrayBuffer) {
      const url = origen.get(b)!;
      const audio = await decodificar.call(this, b);
      origen.set(audio, url);
      w.__cargados = (w.__cargados ?? 0) + 1;
      return audio;
    };
    const iniciar = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...a) {
      if (this.buffer) w.__suenan.push(origen.get(this.buffer) ?? 'ruido');
      return iniciar.apply(this, a);
    };
    const oscilador = AudioContext.prototype.createOscillator;
    AudioContext.prototype.createOscillator = function () { w.__sintetizados++; return oscilador.call(this); };
  });
}

for (const [id, nombre] of Object.entries(TEMAS)) {
  test(`${id}: la partida suena con los archivos de su tema`, async ({ page }) => {
    await escuchar(page);
    await page.addInitScript(t => localStorage.setItem('chirrins-theme', t), id === 'nevera' ? 'domino' : 'nevera');
    await registrar(page, [['Pedro', 'Ana'], ['Luis', 'Carla']]);
    await expect.poll(() => page.evaluate(() => (window as any).__cargados)).toBe(SONIDOS.length);

    // Al elegirlo, el tema da una muestra
    await page.getByRole('button', { name: 'Cambiar tema' }).click();
    await page.getByRole('radio', { name: new RegExp(nombre) }).check();
    await expect.poll(() => page.evaluate(() => (window as any).__suenan)).toContain(`assets/sounds/${id}/reveal.mp3`);
    await page.getByRole('button', { name: 'Listo' }).click();

    await page.getByRole('button', { name: /Música/ }).click();
    await empezar(page, 'animales', async p => {
      await p.getByRole('radio', { name: '30 s', exact: true }).check();
      await p.getByRole('checkbox', { name: /Rachas/ }).check();
    });
    await page.evaluate(() => { (window as any).__suenan = []; });
    await pulsarComenzar(page);
    for (const tecla of ['c', 'c', 'c', 's']) await page.keyboard.press(tecla);
    await page.clock.runFor(31_000);

    const suenan: string[] = await page.evaluate(() => (window as any).__suenan);
    for (const s of ['count', 'start', 'hit', 'streak', 'pass', 'lost', 'tick', 'tickUrgent', 'timeUp', 'beatA', 'beatB', 'bass']) {
      expect(suenan, s).toContain(`assets/sounds/${id}/${s}.mp3`);
    }
    expect(suenan.filter(s => !s.includes(`/${id}/`))).toEqual([]);
    expect(await page.evaluate(() => (window as any).__sintetizados)).toBe(0);
  });
}
