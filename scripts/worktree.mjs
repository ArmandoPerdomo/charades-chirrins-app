// Un puerto propio por worktree, para trabajar varias ramas (o agentes) a la vez.
// El checkout principal usa 4200; el worktree N usa 4205 + 10N (4215, 4225…). Terminan en 5 para no
// chocar con los slots de bonos-arquidiocesanos (4200, 4201, 4202 y 4204 + 10N).
// El número se reserva solo la primera vez, sin importar quién creó el worktree, y se libera al quitarlo.
//
//   node scripts/worktree.mjs serve [opciones de ng serve]   (npm start)
//   node scripts/worktree.mjs port                           (npm run -s port)
//   node scripts/worktree.mjs new <nombre> [base]            (npm run wt:new -- <nombre>)
//   node scripts/worktree.mjs list                           (npm run wt:list)
//
// La variable PORT manda sobre todo lo anterior en `serve` y `port`.
import { execFileSync, execSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const MAX = 99;
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();

/** Puerto del checkout en `dir`; reserva uno si es un worktree que todavía no tiene. */
export function portFor(dir) {
  // Ruta canónica: en Windows, C:\armando y C:\Armando son la misma carpeta
  const own = realpathSync.native(git(dir, 'rev-parse', '--absolute-git-dir'));
  const common = realpathSync.native(resolve(dir, git(dir, 'rev-parse', '--git-common-dir')));
  if (own === common) return 4200;

  // Una reserva es un archivo <N> en el .git compartido con la carpeta git de su worktree.
  // `git worktree remove` borra esa carpeta, y con eso la reserva queda libre.
  const claims = join(common, 'chirrins-puertos');
  mkdirSync(claims, { recursive: true });
  const owner = n => {
    try {
      return readFileSync(join(claims, String(n)), 'utf8');
    } catch {
      return null;
    }
  };
  const slots = Array.from({ length: MAX }, (_, i) => i + 1);
  const mine = slots.find(n => owner(n) === own);
  if (mine) return 4205 + 10 * mine;

  for (const n of slots) {
    const current = owner(n);
    // ponytail: dos worktrees que reciclen a la vez la misma reserva muerta podrían pisarse; un lock lo evitaría
    if (current && !existsSync(current)) rmSync(join(claims, String(n)), { force: true });
    try {
      writeFileSync(join(claims, String(n)), own, { flag: 'wx' }); // falla si otro la tomó antes
      return 4205 + 10 * n;
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
    }
  }
  throw new Error(`Los ${MAX} puertos de worktree están ocupados: quita alguno con git worktree remove`);
}

function currentPort() {
  if (!process.env.PORT) return portFor(ROOT);
  const port = Number(process.env.PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error(`PORT no es válido: ${process.env.PORT}`);
  return port;
}

/** Worktrees que existen en disco; git lista primero el checkout principal. */
const worktrees = () => git(ROOT, 'worktree', 'list', '--porcelain').split(/\r?\n/)
  .filter(l => l.startsWith('worktree ')).map(l => resolve(l.slice(9))).filter(d => existsSync(d));

function create(name, base = 'master') {
  if (!/^[\w][\w.-]*$/.test(name ?? '')) throw new Error('Uso: npm run wt:new -- <nombre> [base]  (letras, números, punto y guion)');
  const main = worktrees()[0];
  const dir = join(dirname(main), `${basename(main)}-wt`, name);
  execFileSync('git', ['worktree', 'add', '-b', name, dir, base], { cwd: main, stdio: 'inherit' });
  execSync('npm ci --no-audit --no-fund', { cwd: dir, stdio: 'inherit' });
  console.log(`\n✔ ${dir}\n  rama ${name} · npm start → http://localhost:${portFor(dir)}`);
}

async function main([command, ...args]) {
  if (command === 'port') console.log(currentPort());
  else if (command === 'new') create(...args);
  else if (command === 'list') {
    for (const dir of worktrees()) console.log(`${portFor(dir)}  ${git(dir, 'branch', '--show-current') || '(sin rama)'}  ${dir}`);
  } else if (command === 'serve') {
    // En el mismo proceso: al detenerlo no queda un ng serve huérfano ocupando el puerto
    process.argv = [process.argv[0], 'ng', 'serve', '--port', String(currentPort()), ...args];
    await import('@angular/cli/bin/ng.js');
  } else throw new Error('Comandos: serve, port, new, list');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch(e => {
    console.error(`✖ ${e.message}`);
    process.exitCode = 1;
  });
}
