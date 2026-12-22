import './isolate_worktrees.ts';
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { FleetOrchestrator } from '../src/runtime/fleet_orchestrator.ts';
import { ResourceBroker } from '../src/runtime/resource_broker.ts';

const orchestrator = new FleetOrchestrator();

// 1. Yinelenen ID hatası
assert.throws(() => {
  orchestrator.validateDag([
    { id: 'dup', agent: 'claude', prompt: 'a' },
    { id: 'dup', agent: 'codex', prompt: 'b' }
  ]);
}, /Yinelenen görev ID/, 'Yinelenen ID tespit edilmeli');

// 2. Olmayan bağımlılık referansı
assert.throws(() => {
  orchestrator.validateDag([
    { id: 't1', agent: 'claude', prompt: 'a', dependsOn: ['ghost'] }
  ]);
}, /bulunmayan bir bağımlılığa referans/, 'Eksik bağımlılık tespit edilmeli');

// 3. Döngüsel bağımlılık (Cycle) tespiti
assert.throws(() => {
  orchestrator.validateDag([
    { id: 'A', agent: 'claude', prompt: 'a', dependsOn: ['B'] },
    { id: 'B', agent: 'codex', prompt: 'b', dependsOn: ['C'] },
    { id: 'C', agent: 'agy', prompt: 'c', dependsOn: ['A'] }
  ]);
}, /döngüsel bağımlılık/, 'A -> B -> C -> A döngüsü tespit edilmeli');

// 4. Geçerli DAG başarıyla geçmeli
assert.doesNotThrow(() => {
  orchestrator.validateDag([
    { id: 'schema', agent: 'claude', prompt: 'DB schema' },
    { id: 'api', agent: 'claude', prompt: 'Backend API', dependsOn: ['schema'] },
    { id: 'ui', agent: 'codex', prompt: 'Frontend UI', dependsOn: ['schema'] },
    { id: 'e2e', agent: 'agy', prompt: 'E2E Tests', dependsOn: ['api', 'ui'] }
  ]);
}, 'Geçerli DAG doğrulamasını hatasız geçmeli');

// 5. Olay güdümlü DAG yürütmesi: hızlı dal yavaş dalı beklemeden alt görevini başlatmalı ve maxConcurrency geri yüklenmeli
const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'observatory-fleet-dag-'));
try {
  const repo = path.join(tempRoot, 'repo');
  fs.mkdirSync(repo);
  const git = (args: string[]) => execFileSync('git', args, { cwd: repo, stdio: 'ignore' });
  git(['init', '-b', 'main']);
  git(['config', 'user.name', 'Test']);
  git(['config', 'user.email', 'test@example.invalid']);
  fs.writeFileSync(path.join(repo, 'README.md'), 'init\n');
  git(['add', 'README.md']);
  git(['commit', '-m', 'init']);

  const events: string[] = [];
  const fakeRunner = {
    async runTask(opts: any) {
      const id = opts.prompt;
      events.push(`start:${id}`);
      const delay = id === 'slow' ? 120 : 15;
      await new Promise((r) => setTimeout(r, delay));
      events.push(`end:${id}`);
      return {
        taskId: id, sessionId: null, agent: opts.agent, status: 'completed',
        prompt: id, model: '', startTime: 0, endTime: 1, durationMs: 1,
        toolsUsed: [], assistantText: '', usage: { inputTokens: 0, cachedTokens: 0, outputTokens: 0, reasoningTokens: 0, totalTokens: 0 },
        error: null
      };
    }
  } as any;

  const broker = new ResourceBroker({ maxConcurrentTasks: 4 });
  const fleet = new FleetOrchestrator(fakeRunner, undefined, broker);
  const res = await fleet.runFleet({
    repoPath: repo,
    isolateWorktrees: false,
    autoIntegrate: false,
    maxConcurrency: 3,
    tasks: [
      { id: 'slow', agent: 'claude', prompt: 'slow' },
      { id: 'fast', agent: 'claude', prompt: 'fast' },
      { id: 'after_fast', agent: 'claude', prompt: 'after_fast', dependsOn: ['fast'] }
    ]
  });

  assert.strictEqual(res.status, 'completed');
  assert.strictEqual(broker.getMaxSlots(), 4, 'maxConcurrency çalışma sonrası geri yüklenmeli');
  const startAfterFast = events.indexOf('start:after_fast');
  const endSlow = events.indexOf('end:slow');
  assert.ok(startAfterFast !== -1 && startAfterFast < endSlow, `after_fast, slow bitmeden başlamalı: ${events.join(', ')}`);
} finally {
  fs.rmSync(tempRoot, { recursive: true, force: true });
}

console.log('✔ fleet_orchestrator.test.ts başarıyla geçti!');
