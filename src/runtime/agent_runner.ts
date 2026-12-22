import { spawn, execFileSync } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import readline from 'node:readline';
import { EventStore, globalStore } from '../core/event_store.ts';
import { createEvent } from '../core/types.ts';
import { classifyFailure, failureData } from '../core/failure.ts';
import type { TaskSummary } from '../core/types.ts';
import { AccountPoolManager, globalAccountPool } from '../core/account_pool.ts';
import { BaseAdapter } from '../adapters/base_adapter.ts';
import { ClaudeAdapter } from '../adapters/claude_adapter.ts';
import { CodexAdapter } from '../adapters/codex_adapter.ts';
import { AgyAdapter } from '../adapters/agy_adapter.ts';
import { OpenCodeAdapter } from '../adapters/opencode_adapter.ts';
import { FreebuffAdapter } from '../adapters/freebuff_adapter.ts';
import { CommandCodeAdapter } from '../adapters/commandcode_adapter.ts';
import { ClineAdapter } from '../adapters/cline_adapter.ts';
import { LmStudioAdapter } from '../adapters/lmstudio_adapter.ts';
import { CopilotAdapter } from '../adapters/copilot_adapter.ts';
import { chatLmStudio } from '../core/lmstudio.ts';
import { validateCwd } from '../core/paths.ts';
import { autoLaunchTui } from './tui_launcher.ts';
import { globalPortAllocator } from './resource_broker.ts';
import { globalRepoLeaseManager, DEFAULT_HEARTBEAT_MS } from './repo_lease.ts';
import type { RepoLeaseRequestMode } from './repo_lease.ts';

export interface RunTaskOptions {
  agent: string;
  prompt: string;
  cwd?: string;
  sessionId?: string | null;
  timeoutSeconds?: number;
  inactivityTimeoutSeconds?: number;
  dangerouslySkipPermissions?: boolean;
  sandbox?: string;
  parentTaskId?: string;
  effort?: string;
  model?: string;
  account?: string;
  autoFailover?: boolean;
  /** Repo yazma izolasyonu. 'off' → lease/worktree mekanizması devre dışı. */
  repoLease?: RepoLeaseRequestMode | 'off';
  /** Geçici oturum (ephemeral/incognito): kaydedilmez, Obsidian'a aktarılmaz */
  ephemeral?: boolean;
  _failoverDepth?: number;
}

interface ActiveProcessEntry {
  child: ChildProcess;
  timer: NodeJS.Timeout | null;
  inactivityTimer: NodeJS.Timeout | null;
  leaseHeartbeat: NodeJS.Timeout | null;
  options: RunTaskOptions;
  isCancelled: boolean;
}

export interface StartedTask {
  taskId: string;
  promise: Promise<TaskSummary>;
  /** İzole çalışma bilgisi (worktree) — yoksa null. */
  lease: { leaseId: string; mode: string; branch: string | null; worktreePath: string | null } | null;
}

export class AgentRunner {
  private store: EventStore;
  private accountPool: AccountPoolManager;
  private adapters: Map<string, BaseAdapter> = new Map();
  private activeProcesses: Map<string, ActiveProcessEntry> = new Map();
  /** HTTP ile yürüyen görevlerin iptal tutamaçları (LM Studio). */
  private httpTasks: Map<string, AbortController> = new Map();

  constructor(store: EventStore = globalStore, accountPool: AccountPoolManager = globalAccountPool) {
    this.store = store;
    this.accountPool = accountPool;
    this.registerAdapter(new ClaudeAdapter());
    this.registerAdapter(new CodexAdapter());
    this.registerAdapter(new AgyAdapter());
    this.registerAdapter(new OpenCodeAdapter());
    this.registerAdapter(new FreebuffAdapter());
    this.registerAdapter(new CommandCodeAdapter());
    this.registerAdapter(new ClineAdapter());
    this.registerAdapter(new LmStudioAdapter());
    this.registerAdapter(new CopilotAdapter());
  }

  registerAdapter(adapter: BaseAdapter): void {
    this.adapters.set(adapter.name.toLowerCase(), adapter);
  }

  getAdapter(agentName: string): BaseAdapter | null {
    return this.adapters.get(String(agentName).toLowerCase()) || null;
  }

  startTask(options: RunTaskOptions): StartedTask {
    const {
      agent,
      prompt,
      cwd,
      sessionId = null,
      timeoutSeconds = 1800,
      inactivityTimeoutSeconds = 600
    } = options;

    const adapter = this.getAdapter(agent);
    if (!adapter) {
      throw new Error(`Desteklenmeyen veya tanımlanmamış ajan: "${agent}"`);
    }

    // Süreçsiz motor (LM Studio): CLI spawn edilmez, görev doğrudan HTTP sohbetiyle yürür.
    if (adapter.transport === 'http') {
      return this.startHttpTask(adapter, options);
    }

    const taskId = 'task_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
    const validatedCwd = validateCwd(cwd);

    // Repo lease: aynı depoda ikinci yazar varsa görev izole worktree'de çalışır.
    let effectiveCwd = validatedCwd;
    let leaseMode: string = 'none';
    let leaseId: string | null = null;
    let leaseBranch: string | null = null;
    let leaseWorktree: string | null = null;
    if (options.repoLease !== 'off') {
      const decision = globalRepoLeaseManager.beginTask({
        repoPath: validatedCwd,
        taskId,
        agent: adapter.name,
        mode: options.repoLease ?? 'auto'
      });
      if (!decision.granted) {
        throw new Error(decision.reason || `Repo yazma izni alınamadı: ${validatedCwd}`);
      }
      effectiveCwd = decision.cwd;
      leaseMode = decision.mode;
      leaseId = decision.lease?.leaseId ?? null;
      leaseBranch = decision.lease?.branch ?? null;
      leaseWorktree = decision.lease?.worktreePath ?? null;
    }

    let prepared: ReturnType<AccountPoolManager['prepareAccountForTask']>;
    let cmd: ReturnType<BaseAdapter['buildCommand']>;
    let portReserved = false;
    try {
      prepared = this.accountPool.prepareAccountForTask(adapter.name, options.account);

      cmd = adapter.buildCommand({
        ...options,
        taskId,
        cwd: effectiveCwd,
        effort: options.effort,
        model: options.model
      });

      // Ajan süreci lease kimliğini taşır: git kapısı bu süreçten gelen commit'i kendi yazımı sayar.
      if (leaseId) {
        cmd.env = { ...cmd.env, OBSERVATORY_TASK_ID: taskId, OBSERVATORY_LEASE_ID: leaseId };
      }
      // Görev başına port: iki ajan aynı dev sunucu portunu açmasın.
      const taskPort = globalPortAllocator.reserve(taskId);
      portReserved = true;
      cmd.env = { ...cmd.env, OBSERVATORY_TASK_PORT: String(taskPort) };
      cmd.env = Object.assign({}, cmd.env, prepared.env);

      autoLaunchTui();
    } catch (err) {
      if (portReserved) globalPortAllocator.release(taskId);
      if (options.repoLease !== 'off') globalRepoLeaseManager.finish(taskId, 'hazırlık hatası');
      throw err;
    }

    const promise = new Promise<TaskSummary>((resolve, reject) => {
      let child: ChildProcess;
      try {
        const useShell = process.platform === 'win32' && /\.(cmd|bat|ps1)$/i.test(cmd.exe);
        const quoteShellArg = (s: string) => (s === '' || /[\s"&|<>^%!]/.test(s) ? `"${s.replace(/"/g, '\\"')}"` : s);
        const spawnExe = useShell ? quoteShellArg(cmd.exe) : cmd.exe;
        const spawnArgs = useShell ? cmd.args.map(quoteShellArg) : cmd.args;
        child = spawn(spawnExe, spawnArgs, {
          cwd: cmd.cwd,
          env: cmd.env,
          stdio: ['pipe', 'pipe', 'pipe'],
          windowsHide: true,
          shell: useShell
        });
      } catch (err: any) {
        globalPortAllocator.release(taskId);
        if (options.repoLease !== 'off') globalRepoLeaseManager.finish(taskId, `süreç başlatılamadı: ${err.message}`);
        adapter.cleanupTask?.(taskId);
        this.store.recordEvent(createEvent({
          taskId,
          sessionId,
          agent: adapter.name,
          tier: 1,
          type: 'task.failed',
          data: failureData(`Süreç başlatılamadı: ${err.message}`)
        }));
        return reject(err);
      }

      // Close stdin for non-interactive adapters so CLIs do not hang waiting for EOF.
      // Claude da dahil: `-p` kipinde stdin onay kanalı değildir, açık kalırsa 3 sn bekleyip uyarı basar.
      child.stdin?.end();

      const defaultModel = adapter.name === 'codex'
        ? (process.env.CODEX_DEFAULT_MODEL || 'gpt-6-astra')
        : adapter.name === 'claude'
        ? 'claude-sonnet-5-5'
        : adapter.name === 'opencode'
        ? 'opencode/big-pickle'
        : '';
      const effectiveModel = options.model || defaultModel;

      // Record task.started WITH child.pid for process tree tracking
      this.store.recordEvent(createEvent({
        taskId,
        sessionId,
        agent: adapter.name,
        tier: 1,
        type: 'task.started',
        data: { prompt, cwd: cmd.cwd, model: effectiveModel, timeoutSeconds, pid: child.pid,
          leaseMode, leaseId, leaseBranch, leaseWorktree,
          ephemeral: options.ephemeral === true,
          executionPolicy: { sandbox: options.sandbox ?? null, dangerouslySkipPermissions: options.dangerouslySkipPermissions === true,
            effort: options.effort ?? null, account: prepared.accountName ?? null } },
        parentTaskId: options.parentTaskId
      }), child.pid);

      let stderr = '';

      // Wall-clock maximum duration (default: 1800s, 0 = infinite)
      const timer: NodeJS.Timeout | null =
        timeoutSeconds > 0
          ? setTimeout(() => {
              this.cancelTask(taskId, `Maksimum çalışma süresi aşımı (${timeoutSeconds}s)`);
            }, timeoutSeconds * 1000)
          : null;

      // Inactivity watchdog: resets on any stdout/stderr stream activity
      let inactivityTimer: NodeJS.Timeout | null = null;
      const resetInactivity = () => {
        if (inactivityTimer) clearTimeout(inactivityTimer);
        if (inactivityTimeoutSeconds > 0) {
          inactivityTimer = setTimeout(() => {
            this.cancelTask(taskId, `Hareketsizlik zaman aşımı (${inactivityTimeoutSeconds}s boyunca çıktı üretilmedi)`);
          }, inactivityTimeoutSeconds * 1000);
        }
      };
      resetInactivity();

      // Lease kalp atışı: çökme/TTL durumunda sahiplik sessizce devredilmesin diye fencing token ile tazelenir.
      const leaseHeartbeat: NodeJS.Timeout | null = options.repoLease === 'off'
        ? null
        : setInterval(() => {
            if (!globalRepoLeaseManager.heartbeat(taskId)) {
              process.stderr.write(`[AgentRunner] Lease heartbeat reddedildi (task ${taskId}); sahiplik kaybedilmiş olabilir.\n`);
            }
          }, DEFAULT_HEARTBEAT_MS);
      leaseHeartbeat?.unref?.();

      const clearAllTimers = () => {
        if (timer) clearTimeout(timer);
        if (inactivityTimer) clearTimeout(inactivityTimer);
        if (leaseHeartbeat) clearInterval(leaseHeartbeat);
      };

      const entry: ActiveProcessEntry = {
        child,
        timer,
        inactivityTimer,
        leaseHeartbeat,
        options,
        isCancelled: false
      };
      this.activeProcesses.set(taskId, entry);

      if (child.stdout) {
        const rl = readline.createInterface({ input: child.stdout, terminal: false });
        rl.on('line', (line) => {
          resetInactivity();
          try {
            adapter.handleStdoutLine(line, taskId, this.store);
          } catch {
            // Stream parse safety
          }
        });
      }

      if (child.stderr) {
        child.stderr.on('data', (chunk) => {
          resetInactivity();
          stderr += chunk.toString('utf8');
        });
      }

      child.on('error', (err) => {
        clearAllTimers();
        this.activeProcesses.delete(taskId);
        globalPortAllocator.release(taskId);
        if (options.repoLease !== 'off') globalRepoLeaseManager.finish(taskId, `süreç hatası: ${err.message}`);
        adapter.cleanupTask?.(taskId);
        if (!entry.isCancelled) {
          this.store.recordEvent(createEvent({
            taskId,
            sessionId,
            agent: adapter.name,
            tier: 1,
            type: 'task.failed',
            data: failureData(err.message)
          }));
        }
        reject(err);
      });

      child.on('close', (code) => {
        clearAllTimers();
        this.activeProcesses.delete(taskId);
        globalPortAllocator.release(taskId);
        if (options.repoLease !== 'off') globalRepoLeaseManager.finish(taskId, `süreç kapandı (kod ${code ?? 'yok'})`);

        // If the task was cancelled, do NOT let handleExit overwrite with task.failed
        if (!entry.isCancelled) {
          adapter.handleExit(code, taskId, this.store, stderr);
        }

        const summary = this.store.getTask(taskId);
        if (summary) {
          const canFailover = options.autoFailover !== false && (options._failoverDepth || 0) < 4;
          const isPooled = adapter.name === 'agy' || adapter.name === 'claude';
          const errText = summary.error || stderr || '';
          const failure = summary.status === 'failed' ? classifyFailure(errText) : { kind: 'unknown' as const };
          if (canFailover && isPooled && failure.kind === 'rate_limit') {
            const nextAcc = this.accountPool.failoverToNext(
              adapter.name as 'agy' | 'claude',
              failure.cooldownMs ?? 30 * 60 * 1000,
              errText,
              prepared.accountName
            );
            if (nextAcc) {
              const resumeSessionId = summary.sessionId || sessionId;
              const retryPrompt = resumeSessionId ? 'Kaldığın yerden devam et.' : prompt;
              const retry = this.startTask({
                ...options,
                prompt: retryPrompt,
                sessionId: resumeSessionId,
                account: nextAcc.name,
                parentTaskId: taskId,
                _failoverDepth: (options._failoverDepth || 0) + 1
              });
              retry.promise.then(resolve).catch(reject);
              return;
            }
          }
          resolve(summary);
        } else {
          reject(new Error(`Görev özeti bulunamadı: ${taskId}`));
        }
      });
    });

    // Safety handler: Prevents unhandled promise rejection crashes in Node.js when startTask is called fire-and-forget
    promise.catch((_err) => {
      // The failure is already recorded to eventStore/SQLite above via task.failed
    });

    return {
      taskId,
      promise,
      lease: leaseId ? { leaseId, mode: leaseMode, branch: leaseBranch, worktreePath: leaseWorktree } : null
    };
  }

  async runTask(options: RunTaskOptions): Promise<TaskSummary> {
    return this.startTask(options).promise;
  }

  /**
   * Süreçsiz motor (LM Studio): lease/worktree/port gerekmez, dosya yazılmaz.
   * Akış parçaları message.delta olarak yazılır; özet store'dan okunur.
   */
  private startHttpTask(adapter: BaseAdapter, options: RunTaskOptions): StartedTask {
    const { prompt, cwd, sessionId = null, model = '', timeoutSeconds = 900 } = options;
    const taskId = 'task_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
    const controller = new AbortController();
    this.httpTasks.set(taskId, controller);
    autoLaunchTui();

    this.store.recordEvent(createEvent({
      taskId,
      sessionId,
      agent: adapter.name,
      tier: 1,
      type: 'task.started',
      data: { prompt, cwd: cwd || '', model, timeoutSeconds, transport: 'http', ephemeral: options.ephemeral === true }
    }));

    const limitSignal = AbortSignal.timeout(Math.max(1, timeoutSeconds) * 1000);
    const promise = chatLmStudio({
      model,
      prompt,
      signal: AbortSignal.any([controller.signal, limitSignal]),
      onDelta: (text) => this.store.recordEvent(createEvent({
        taskId, sessionId, agent: adapter.name, tier: 1, type: 'message.delta', data: { text }
      }))
    })
      .then((res) => {
        this.store.recordEvent(createEvent({
          taskId, sessionId, agent: adapter.name, tier: 1, type: 'task.completed',
          data: { result: res.text, transport: 'http', ...(res.usage ? { usage: res.usage } : {}) }
        }));
      })
      .catch((err: any) => {
        // İptal zaten cancelTask tarafından yazıldı; ikinci terminal olay yazılmaz.
        if (controller.signal.aborted) return;
        this.store.recordEvent(createEvent({
          taskId, sessionId, agent: adapter.name, tier: 1, type: 'task.failed', data: failureData(String(err?.message ?? err))
        }));
      })
      .finally(() => { this.httpTasks.delete(taskId); })
      .then(() => {
        const summary = this.store.getTask(taskId);
        if (!summary) throw new Error(`Görev özeti bulunamadı: ${taskId}`);
        return summary;
      });

    promise.catch(() => undefined);
    return { taskId, promise, lease: null };
  }

  getTask(taskId: string): TaskSummary | null {
    return this.store.getTask(taskId);
  }

  cancelTask(taskId: string, reason: string = 'Kullanıcı tarafından iptal edildi'): boolean {
    const httpAbort = this.httpTasks.get(taskId);
    if (httpAbort) {
      this.store.recordEvent(createEvent({
        taskId, sessionId: null, agent: 'lmstudio', tier: 1, type: 'task.cancelled', data: { reason }
      }));
      httpAbort.abort();
      this.httpTasks.delete(taskId);
      return true;
    }

    const entry = this.activeProcesses.get(taskId);
    if (entry) {
      entry.isCancelled = true;
      if (entry.timer) clearTimeout(entry.timer);
      if (entry.inactivityTimer) clearTimeout(entry.inactivityTimer);
      if (entry.leaseHeartbeat) clearInterval(entry.leaseHeartbeat);

      // Record cancellation FIRST so any subsequent exit code is ignored
      this.store.recordEvent(createEvent({
        taskId,
        agent: entry.options.agent as any,
        tier: 1,
        type: 'task.cancelled',
        data: { reason }
      }));

      // Synchronously terminate full process tree on Windows
      if (process.platform === 'win32' && entry.child.pid) {
        try {
          execFileSync('taskkill', ['/pid', String(entry.child.pid), '/T', '/F'], { stdio: 'ignore', timeout: 5000, windowsHide: true });
        } catch {
          try { entry.child.kill('SIGTERM'); } catch {}
        }
      } else {
        try { entry.child.kill('SIGTERM'); } catch {}
      }

      this.activeProcesses.delete(taskId);
      return true;
    }

    // Cross-process fallback via SQLite
    return this.store.cancelTask ? this.store.cancelTask(taskId, reason) : false;
  }

  approveTask(taskId: string, approved: boolean): boolean {
    const entry = this.activeProcesses.get(taskId);
    if (!entry || !entry.child || !entry.child.stdin || entry.child.stdin.destroyed) {
      return false;
    }
    try {
      entry.child.stdin.write(approved ? 'y\n' : 'n\n');
      this.store.recordEvent(createEvent({
        taskId,
        sessionId: null,
        agent: entry.options.agent as any,
        tier: 1,
        type: 'permission.resolved',
        data: { approved }
      }));
      return true;
    } catch {
      return false;
    }
  }

  getActiveTasks(): string[] {
    return Array.from(this.activeProcesses.keys());
  }
}

export const globalRunner = new AgentRunner(globalStore);
