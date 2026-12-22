import './isolate_worktrees.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { SqliteStore } from '../src/core/sqlite_store.ts';
import { createEvent } from '../src/core/types.ts';
import { RepoLeaseManager } from '../src/runtime/repo_lease.ts';
import { evaluateLeaseGate, installLeaseHooks, HOOK_MARKER } from '../src/runtime/lease_gate.ts';

function makeRepo(root: string): string {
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

function leaseWithLiveTask(store: SqliteStore, repo: string, taskId: string, pid: number) {
  store.recordEvent(createEvent({ taskId, agent: 'opencode', type: 'task.started', data: { prompt: 'test' } }), pid);
  const manager = new RepoLeaseManager(store);
  return manager.beginTask({ repoPath: repo, taskId, agent: 'opencode' });
}

test('lease gate: canlı yazar engellenir, ölü/quarantined uyarır, baypas edilebilir', () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'observatory-gate-'));
  const store = new SqliteStore(':memory:');
  try {
    const repo = makeRepo(tempRoot);

    assert.equal(evaluateLeaseGate({ repoPath: repo, store }).decision, 'allow', 'lease yoksa serbest');

    const decision = leaseWithLiveTask(store, repo, 'task_live', process.pid);
    assert.equal(decision.granted, true, decision.reason || '');

    const blocked = evaluateLeaseGate({ repoPath: repo, store });
    assert.equal(blocked.decision, 'block');
    assert.equal(blocked.writerAlive, true);
    assert.match(blocked.reason, /task_live/);

    const dead = evaluateLeaseGate({ repoPath: repo, store, pidAlive: () => false });
    assert.equal(dead.decision, 'warn', 'süreç ölüyse yalnızca uyarır');

    // Lease sahibi ajanın kendi commit'i geçer, başka görev kimliği geçmez.
    assert.equal(evaluateLeaseGate({ repoPath: repo, store, env: { OBSERVATORY_TASK_ID: 'task_live' } }).decision, 'allow');
    assert.equal(evaluateLeaseGate({ repoPath: repo, store, env: { OBSERVATORY_LEASE_ID: 'baska-lease' } }).decision, 'block');

    assert.equal(evaluateLeaseGate({ repoPath: repo, store, env: { OBSERVATORY_LEASE_BYPASS: '1' } }).decision, 'allow');
    assert.equal(evaluateLeaseGate({ repoPath: repo, store, env: { OBSERVATORY_LEASE_GATE: 'off' } }).decision, 'allow');

    store.reapRepoLeases(Date.now() + 10 * 60_000);
    const quarantined = evaluateLeaseGate({ repoPath: repo, store });
    assert.equal(quarantined.decision, 'warn');
    assert.equal(quarantined.writer?.status, 'quarantined');
  } finally {
    store.close();
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test('lease gate: kanca kurulumu var olanı yedekler, tekrar kurulum idempotent', () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'observatory-gate-install-'));
  try {
    const repo = makeRepo(tempRoot);
    const hooksDir = path.join(repo, '.git', 'hooks');
    const preCommit = path.join(hooksDir, 'pre-commit');
    fs.writeFileSync(preCommit, '#!/bin/sh\necho kullanici-kancasi\n', { mode: 0o755 });

    const first = installLeaseHooks(repo, 'node "/x/observatory.js"');
    assert.deepEqual(first.installed.sort(), ['pre-commit', 'pre-push']);
    assert.ok(first.backedUp.includes('pre-commit'), `pre-commit yedeklenmeli: ${first.backedUp.join(',')}`);
    assert.ok(fs.readFileSync(preCommit, 'utf8').includes(HOOK_MARKER));
    const backup = fs.readFileSync(preCommit + '.pre-lease-gate', 'utf8');
    assert.match(backup, /kullanici-kancasi/);

    const second = installLeaseHooks(repo, 'node "/x/observatory.js"');
    assert.deepEqual(second.installed.sort(), ['pre-commit', 'pre-push']);
    assert.deepEqual(second.backedUp, []);
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test('lease gate: zincirlenen eski kanca çalışır, hatası commit i engeller', () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'observatory-gate-chain-'));
  const observatoryBin = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'observatory.js');
  try {
    const repo = makeRepo(tempRoot);
    const preCommit = path.join(repo, '.git', 'hooks', 'pre-commit');
    // Eski kanca başarısız olursa commit durmalı.
    fs.writeFileSync(preCommit, '#!/bin/sh\necho eski-kanca-calisti >&2\nexit 3\n', { mode: 0o755 });
    installLeaseHooks(repo, `node "${observatoryBin}"`);

    fs.writeFileSync(path.join(repo, 'c.txt'), 'c\n');
    execFileSync('git', ['add', 'c.txt'], { cwd: repo, stdio: 'ignore' });
    const run = spawnSync('git', ['commit', '-m', 'chain'], { cwd: repo, encoding: 'utf8', shell: false });
    assert.notEqual(run.status, 0, 'zincirlenen kancanın hatası commit i durdurmalı');
    assert.match(`${run.stdout}${run.stderr}`, /eski-kanca-calisti/);

    // Eski kanca başarılıysa ve lease yoksa commit geçmeli.
    fs.writeFileSync(preCommit + '.pre-lease-gate', '#!/bin/sh\necho eski-kanca-ok >&2\nexit 0\n', { mode: 0o755 });
    const ok = spawnSync('git', ['commit', '-m', 'chain ok'], { cwd: repo, encoding: 'utf8', shell: false });
    assert.equal(ok.status, 0, `zincir başarılıyken commit geçmeli: ${ok.stderr}`);
    assert.match(`${ok.stdout}${ok.stderr}`, /eski-kanca-ok/);
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test('lease gate: kurulu kanca gerçek git commit ini canlı lease varken reddeder', () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'observatory-gate-git-'));
  const dbPath = path.join(tempRoot, 'gate.sqlite');
  const observatoryBin = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'observatory.js');
  const store = new SqliteStore(dbPath);
  try {
    const repo = makeRepo(tempRoot);
    installLeaseHooks(repo, `node "${observatoryBin}"`);

    const env: NodeJS.ProcessEnv = { ...process.env, OBSERVATORY_DB: dbPath };
    delete env.OBSERVATORY_LEASE_BYPASS;
    delete env.OBSERVATORY_LEASE_GATE;

    // Lease yokken commit geçmeli.
    fs.writeFileSync(path.join(repo, 'a.txt'), 'a\n');
    execFileSync('git', ['add', 'a.txt'], { cwd: repo, stdio: 'ignore' });
    const ok = spawnSync('git', ['commit', '-m', 'no lease'], { cwd: repo, encoding: 'utf8', env, shell: false });
    assert.equal(ok.status, 0, `lease yokken commit geçmeli: ${ok.stderr}`);

    // Canlı lease varken commit reddedilmeli.
    const decision = leaseWithLiveTask(store, repo, 'task_git_gate', process.pid);
    assert.equal(decision.granted, true, decision.reason || '');
    fs.writeFileSync(path.join(repo, 'b.txt'), 'b\n');
    execFileSync('git', ['add', 'b.txt'], { cwd: repo, stdio: 'ignore' });
    const blocked = spawnSync('git', ['commit', '-m', 'blocked'], { cwd: repo, encoding: 'utf8', env, shell: false });
    assert.notEqual(blocked.status, 0, 'canlı lease varken commit reddedilmeli');
    assert.match(`${blocked.stdout}${blocked.stderr}`, /lease-gate|ENGELLEND/i);

    // Baypas ile geçmeli.
    const bypass = spawnSync('git', ['commit', '-m', 'bypass'], {
      cwd: repo, encoding: 'utf8', env: { ...env, OBSERVATORY_LEASE_BYPASS: '1' }, shell: false
    });
    assert.equal(bypass.status, 0, `baypas ile commit geçmeli: ${bypass.stderr}`);
  } finally {
    store.close();
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test('lease gate: araç taşınmış ya da çöküyorsa commit engellenmez, uyarı yazılır', () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'observatory-gate-broken-'));
  try {
    const repo = makeRepo(tempRoot);
    installLeaseHooks(repo, `node "${path.join(tempRoot, 'yok', 'observatory.js')}"`);
    fs.writeFileSync(path.join(repo, 'd.txt'), 'd\n');
    execFileSync('git', ['add', 'd.txt'], { cwd: repo, stdio: 'ignore' });
    const run = spawnSync('git', ['commit', '-m', 'arac yok'], { cwd: repo, encoding: 'utf8', shell: false });
    assert.equal(run.status, 0, `kapı aracı yokken commit geçmeli: ${run.stderr}`);
    assert.match(`${run.stdout}${run.stderr}`, /kapı çalıştırılamadı/);
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});
