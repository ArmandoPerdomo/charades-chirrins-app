import { defineConfig } from '@playwright/test';

// Pruebas de partidas completas contra la app real. Usa el Edge instalado (sin descargar navegadores).
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:4200',
    channel: 'msedge',
    viewport: { width: 1920, height: 1080 },
    trace: 'retain-on-failure'
  },
  webServer: {
    command: 'npx ng serve --port 4200',
    url: 'http://localhost:4200',
    reuseExistingServer: true,
    timeout: 120_000
  }
});
