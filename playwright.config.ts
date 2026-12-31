import { execFileSync } from 'node:child_process';
import { defineConfig } from '@playwright/test';

// Pruebas de partidas completas contra la app real. En local usa el Edge instalado (sin descargar
// navegadores); en CI (GitHub Actions define CI=true) usa el Chromium que instala Playwright.
const ci = !!process.env['CI'];
// Cada worktree prueba su propio servidor. Queda en PORT para que los workers no lo recalculen.
const port = process.env['PORT'] ??= execFileSync(process.execPath, ['scripts/worktree.mjs', 'port'], { cwd: __dirname, encoding: 'utf8' }).trim();
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  // El reloj falso sigue avanzando en tiempo real; con demasiados navegadores a la vez la máquina
  // se satura y las pruebas que leen el reloj se desfasan varios segundos.
  workers: ci ? 2 : 6,
  retries: ci ? 1 : 0,
  reporter: 'list',
  use: {
    baseURL: `http://localhost:${port}`,
    channel: ci ? undefined : 'msedge',
    viewport: { width: 1920, height: 1080 },
    trace: 'retain-on-failure'
  },
  // Las partidas de siempre van en el TV con laptop; dispositivos.spec.ts, en cada pantalla
  projects: [
    { name: 'escritorio', testIgnore: 'dispositivos.spec.ts' },
    { name: 'movil', testMatch: 'dispositivos.spec.ts', use: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true } },
    { name: 'movil-chico', testMatch: 'dispositivos.spec.ts', use: { viewport: { width: 375, height: 667 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } },
    { name: 'tablet', testMatch: 'dispositivos.spec.ts', use: { viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true } },
    // Android TV y Fire TV dan 960×540 px de CSS aunque el panel sea 1080p o 4K
    { name: 'tv', testMatch: 'dispositivos.spec.ts', use: { viewport: { width: 960, height: 540 }, deviceScaleFactor: 2 } }
  ],
  webServer: {
    command: `npx ng serve --port ${port}`,
    url: `http://localhost:${port}`,
    reuseExistingServer: true,
    timeout: 120_000
  }
});
