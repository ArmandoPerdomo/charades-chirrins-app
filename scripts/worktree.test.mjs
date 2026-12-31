// node --test scripts/worktree.test.mjs
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { portFor } from './worktree.mjs';

// El hook pre-push define GIT_DIR y similares: sin quitarlos, git miraría el repositorio real
for (const key of Object.keys(process.env)) if (key.startsWith('GIT_')) delete process.env[key];

test('cada worktree tiene un puerto propio y estable, que se recicla al quitarlo', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'chirrins-wt-'));
  const main = join(tmp, 'main');
  const git = (...args) => execFileSync('git', ['-C', main, '-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { stdio: 'pipe' });
  try {
    execFileSync('git', ['init', '-q', main]);
    git('commit', '-q', '--allow-empty', '-m', 'x');
    const [a, b, c] = ['a', 'b', 'c'].map(n => join(tmp, n));
    git('worktree', 'add', '-q', a);
    git('worktree', 'add', '-q', b);

    assert.equal(portFor(main), 4200);
    assert.equal(portFor(a), 4215);
    assert.equal(portFor(b), 4225);
    assert.equal(portFor(a), 4215);
    if (process.platform === 'win32') {
      assert.equal(portFor(main.toUpperCase()), 4200, 'la ruta no distingue mayúsculas');
      assert.equal(portFor(a.toUpperCase()), 4215);
    }

    git('worktree', 'remove', a);
    assert.equal(portFor(b), 4225, 'quitar otro worktree no mueve el puerto');
    git('worktree', 'add', '-q', c);
    assert.equal(portFor(c), 4215, 'recicla el puerto libre');
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});
