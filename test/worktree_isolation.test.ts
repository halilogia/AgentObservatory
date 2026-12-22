// Merkezî kopya klasörü: projeler birbirine karışmaz, bir kopyada tek yazar olur.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { SqliteStore } from '../src/core/sqlite_store.ts';
import { RepoLeaseManager } from '../src/runtime/repo_lease.ts';
import { WorktreeManager } from '../src/runtime/worktree_manager.ts';
import { discoverWorktreeRoots } from '../src/runtime/worktree_reconciler.ts';

const root = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'obs-iso-')));
process.env.OBSERVATORY_WORKTREES_ROOT = path.join(root, 'kopyalar');
const git = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
const repo = (parent: string) => {
  const dir = path.join(root, parent, 'oyun');
  fs.mkdirSync(dir, { recursive: true });
  git(dir, 'init', '-b', 'main');
  git(dir, '-c', 'user.name=T', '-c', 'user.email=t@e.invalid', 'commit', '--allow-empty', '-m', 'ilk');
  return dir;
};
const store = new SqliteStore(':memory:');
try {
  const wt = new WorktreeManager();
  const [a, b] = [repo('a'), repo('b')];
  const ka = wt.createWorktree(a, 'ozellik');
  const kb = wt.createWorktree(b, 'ozellik');
  assert.notEqual(ka.worktreePath, kb.worktreePath, 'aynı adlı depo ve dal çakışmamalı');

  // Bir deponun ön temizliği diğer projeye uzanmaz
  wt.reconcileOrphans({ roots: [a] });
  assert.deepEqual([fs.existsSync(ka.worktreePath), fs.existsSync(kb.worktreePath)], [false, true]);
  assert.deepEqual(discoverWorktreeRoots([b]), [path.dirname(kb.worktreePath)]);

  // Kopyanın içinde ilk görev yerinde çalışır, ikincisi o kopyanın commit'inden ayrılır
  git(kb.worktreePath, '-c', 'user.name=T', '-c', 'user.email=t@e.invalid', 'commit', '--allow-empty', '-m', 'kopyada');
  const leases = new RepoLeaseManager(store, wt);
  const one = leases.beginTask({ repoPath: kb.worktreePath, taskId: 't1', agent: 'claude' });
  const two = leases.beginTask({ repoPath: kb.worktreePath, taskId: 't2', agent: 'codex' });
  assert.deepEqual([one.granted, one.cwd, one.worktreeCreated], [true, kb.worktreePath, false]);
  assert.equal(two.granted, true, two.reason ?? '');
  assert.notEqual(two.cwd.toLowerCase(), one.cwd.toLowerCase());
  assert.equal(git(two.cwd, 'rev-parse', 'HEAD'), git(kb.worktreePath, 'rev-parse', 'HEAD'));
  assert.equal(leases.beginTask({ repoPath: kb.worktreePath, taskId: 't3', agent: 'agy', mode: 'in_place' }).granted, false);
  // Ana depo bu sırada serbesttir
  assert.equal(leases.beginTask({ repoPath: b, taskId: 't4', agent: 'claude' }).mode, 'in_place');
  leases.finish('t1');
  assert.equal(leases.beginTask({ repoPath: kb.worktreePath, taskId: 't5', agent: 'agy' }).cwd, kb.worktreePath);
  console.log('worktree_isolation OK');
} finally {
  store.close();
  fs.rmSync(root, { recursive: true, force: true, maxRetries: 3 });
}
