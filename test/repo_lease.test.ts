import './isolate_worktrees.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { SqliteStore } from '../src/core/sqlite_store.ts';
import { WorktreeManager } from '../src/runtime/worktree_manager.ts';
import { RepoLeaseManager } from '../src/runtime/repo_lease.ts';

function makeGitRepo(root: string): string {
  const repo = path.join(root, 'repo');
  fs.mkdirSync(repo);
  const git = (args: string[], cwd = repo) => execFileSync('git', args, { cwd, stdio: 'ignore' });
  git(['init', '-b', 'main']);
  git(['config', 'user.name', 'Test']);
  git(['config', 'user.email', 'test@example.invalid']);
  fs.writeFileSync(path.join(repo, 'base.txt'), 'base\n');
  git(['add', 'base.txt']);
  git(['commit', '-m', 'base']);
  return repo;
}

test('repo lease: ikinci yazar git deposunda otomatik worktree alir, git olmayan klasorde reddedilir', () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'observatory-lease-'));
  const store = new SqliteStore(':memory:');
  const worktrees = new WorktreeManager();
  const manager = new RepoLeaseManager(store, worktrees);
  try {
    const repo = makeGitRepo(tempRoot);

    const first = manager.beginTask({ repoPath: repo, taskId: 'task_a', agent: 'claude' });
    assert.equal(first.granted, true, first.reason || '');
    assert.equal(first.mode, 'in_place');
    assert.equal(first.cwd, path.resolve(repo));

    const second = manager.beginTask({ repoPath: repo, taskId: 'task_b', agent: 'codex' });
    assert.equal(second.granted, true, second.reason || '');
    assert.equal(second.mode, 'worktree');
    assert.notEqual(path.resolve(second.cwd), path.resolve(repo));
    assert.equal(fs.existsSync(path.join(second.cwd, 'base.txt')), true);
    assert.equal(second.lease?.baseSha?.length, 40);

    // Yerinde yazma zorlanirsa ikinci gorev reddedilir.
    const forced = manager.beginTask({ repoPath: repo, taskId: 'task_c', agent: 'agy', mode: 'in_place' });
    assert.equal(forced.granted, false);
    assert.equal(forced.blockedBy?.taskId, 'task_a');

    // repo_status/listRepoLeases ana depo + worktree lease'lerini birlikte görmeli.
    const leases = store.listRepoLeases({ repoPath: repo });
    assert.deepEqual(leases.map((l) => l.taskId).sort(), ['task_a', 'task_b']);
    assert.equal(leases.find((l) => l.taskId === 'task_b')?.mode, 'worktree');
    assert.equal(manager.repoStatus(repo).leases.length, 2);

    // Git olmayan klasorde ikinci yazar reddedilir (izolasyon mumkun degil).
    const plain = path.join(tempRoot, 'plain');
    fs.mkdirSync(plain);
    assert.equal(manager.beginTask({ repoPath: plain, taskId: 'task_d', agent: 'claude' }).granted, true);
    const blocked = manager.beginTask({ repoPath: plain, taskId: 'task_e', agent: 'codex' });
    assert.equal(blocked.granted, false);
    assert.match(String(blocked.reason), /Git deposu/);

    manager.finish('task_b', 'test');
    manager.finish('task_a', 'test');
    const afterRelease = manager.beginTask({ repoPath: repo, taskId: 'task_f', agent: 'claude' });
    assert.equal(afterRelease.mode, 'in_place');
    manager.finish('task_f', 'test');
  } finally {
    store.close();
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test('repo lease: heartbeat yalnizca dogru fencing token ile tazelenir, TTL dolunca karantinaya alinir', () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'observatory-lease-ttl-'));
  const store = new SqliteStore(':memory:');
  const manager = new RepoLeaseManager(store, new WorktreeManager());
  try {
    const repo = path.join(tempRoot, 'plain');
    fs.mkdirSync(repo);

    const first = manager.beginTask({ repoPath: repo, taskId: 'task_a', agent: 'claude', ttlMs: 1000 });
    assert.equal(first.granted, true, first.reason || '');
    const lease = first.lease!;
    assert.equal(lease.fencingToken, 1);

    assert.equal(store.heartbeatRepoLease(lease.leaseId, 999, 1000), false, 'yanlis token kabul edilmemeli');
    assert.equal(manager.heartbeat('task_a'), true);

    // TTL doldu: sahiplik devredilmez, lease karantinaya alinir ve yerinde yazmayi bloklar.
    const reaped = store.reapRepoLeases(Date.now() + 5 * 60_000);
    assert.equal(reaped, 1);
    assert.equal(store.getRepoWriterLease(repo)?.status, 'quarantined');

    const blocked = manager.beginTask({ repoPath: repo, taskId: 'task_b', agent: 'codex' });
    assert.equal(blocked.granted, false);
    assert.equal(blocked.blockedBy?.leaseId, lease.leaseId);

    // Acik kapatma sonrasi yeni yazar lease alir ve fencing token artar.
    manager.releaseStale(lease.leaseId);
    const next = manager.beginTask({ repoPath: repo, taskId: 'task_c', agent: 'codex' });
    assert.equal(next.granted, true, next.reason || '');
    assert.equal(next.lease?.fencingToken, 2);
    manager.finish('task_c', 'test');
  } finally {
    store.close();
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test('repo lease: OBSERVATORY_WORKTREE_LINK_DEPS=1 iken node_modules worktree ye baglanir', () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'observatory-lease-deps-'));
  const store = new SqliteStore(':memory:');
  const manager = new RepoLeaseManager(store, new WorktreeManager());
  const previous = process.env.OBSERVATORY_WORKTREE_LINK_DEPS;
  process.env.OBSERVATORY_WORKTREE_LINK_DEPS = '1';
  try {
    const repo = makeGitRepo(tempRoot);
    fs.mkdirSync(path.join(repo, 'node_modules'));
    fs.writeFileSync(path.join(repo, 'node_modules', 'marker.txt'), 'ok\n');

    manager.beginTask({ repoPath: repo, taskId: 'task_a', agent: 'claude' });
    const isolated = manager.beginTask({ repoPath: repo, taskId: 'task_b', agent: 'codex' });
    assert.equal(isolated.mode, 'worktree');
    assert.equal(fs.existsSync(path.join(isolated.cwd, 'node_modules', 'marker.txt')), true, 'bagimlilik klasoru gorunmeli');
  } finally {
    if (previous === undefined) delete process.env.OBSERVATORY_WORKTREE_LINK_DEPS;
    else process.env.OBSERVATORY_WORKTREE_LINK_DEPS = previous;
    store.close();
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});
test('repo lease: cleanup worktree ve dali siler', () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'observatory-lease-cleanup-'));
  const store = new SqliteStore(':memory:');
  const worktrees = new WorktreeManager();
  const manager = new RepoLeaseManager(store, worktrees);
  try {
    const repo = makeGitRepo(tempRoot);
    manager.beginTask({ repoPath: repo, taskId: 'task_a', agent: 'claude' });
    const isolated = manager.beginTask({ repoPath: repo, taskId: 'task_b', agent: 'codex' });
    assert.equal(isolated.mode, 'worktree');

    manager.finish('task_b', 'test');
    const result = manager.cleanup(isolated.lease!.leaseId, { reason: 'test temizligi' });
    assert.equal(result.worktreeRemoved, true);
    assert.equal(fs.existsSync(isolated.cwd), false);
    assert.equal(result.lease?.status, 'released');

    // Alt dizinden alinan lease ana repo ile ayni kilidi paylasmali
    const subDir = path.join(repo, 'packages', 'sub');
    fs.mkdirSync(subDir, { recursive: true });
    const subLease = manager.beginTask({ repoPath: subDir, taskId: 'task_sub', agent: 'claude', mode: 'in_place' });
    assert.equal(subLease.granted, false, 'Alt dizin ana repo yazicisiyla cakismali');

    // Git olmayan klasorde mode=worktree firlatmadan reddedilmeli
    const nonGit = path.join(tempRoot, 'non_git');
    fs.mkdirSync(nonGit);
    const nonGitWt = manager.beginTask({ repoPath: nonGit, taskId: 'task_nongit', agent: 'codex', mode: 'worktree' });
    assert.equal(nonGitWt.granted, false);
  } finally {
    store.close();
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});
