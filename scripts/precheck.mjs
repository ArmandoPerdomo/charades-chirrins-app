// Prechecks locales antes de desplegar: unitarias, build de producción y partidas e2e.
// Uso: npm run precheck (también lo corre el hook pre-push al subir a master).
import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';

const env = { ...process.env };
// Karma necesita Chrome; en Windows sin Chrome se usa Edge (mismo motor).
const edge = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
if (!env.CHROME_BIN && process.platform === 'win32' && existsSync(edge)) env.CHROME_BIN = edge;

const steps = [
  ['Puertos por worktree', 'node --test scripts/worktree.test.mjs'],
  ['Unitarias', 'npx ng test --watch=false --browsers=ChromeHeadless'],
  ['Build de producción', 'npx ng build'],
  ['Partidas (e2e)', 'npx playwright test']
];
for (const [name, cmd] of steps) {
  console.log(`\n▶ ${name}`);
  try {
    execSync(cmd, { stdio: 'inherit', env });
  } catch {
    console.error(`\n✖ Falló: ${name}. No se despliega.`);
    process.exit(1);
  }
}
console.log('\n✔ Todo en verde: listo para desplegar');
