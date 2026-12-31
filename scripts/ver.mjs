// Abre el juego en una ventana con el tamaño, la densidad y el dedo (o no) de otro dispositivo.
//   npm run ver -- movil | movil-horizontal | tablet | tv     (con `npm start` corriendo)
// En `tv`, las flechas y Enter del teclado hacen de control remoto.
import { execFileSync } from 'node:child_process';
import { chromium } from '@playwright/test';

const DEVICES = {
  movil: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  'movil-horizontal': { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  tablet: { viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true },
  tv: { viewport: { width: 960, height: 540 }, deviceScaleFactor: 2 }
};
const name = process.argv[2] ?? 'movil';
if (!DEVICES[name]) {
  console.error(`✖ Dispositivos: ${Object.keys(DEVICES).join(', ')}`);
  process.exit(1);
}
const port = process.env.PORT || execFileSync(process.execPath, ['scripts/worktree.mjs', 'port'], { encoding: 'utf8' }).trim();
const browser = await chromium.launch({ channel: 'msedge', headless: false });
const page = await (await browser.newContext(DEVICES[name])).newPage();
try {
  await page.goto(`http://localhost:${port}`);
  console.log(`✔ ${name} en http://localhost:${port} · cierra la ventana para terminar`);
  await page.waitForEvent('close', { timeout: 0 });
} catch (e) {
  console.error(`✖ No responde el puerto ${port}: corre npm start en otra terminal (${e.message.split('\n')[0]})`);
  process.exitCode = 1;
}
await browser.close();
