// observatory web_routes_post: Yazma yetkisi (jeton + aynı köken) gerektiren POST API yönlendiricileri.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import type { AccountPoolManager, PooledAgent } from '../../src/core/account_pool.ts';
import { addMilestone, startOrResumeLoop, stopLoop } from '../../src/core/autonomous_queue.ts';
import { resolveBinary } from '../../src/core/paths.ts';
import { SqliteStore } from '../../src/core/sqlite_store.ts';
import {
  claimUIContinuation,
  continueSchema,
  deleteUI,
  finishUIContinuation,
  readUI,
  readUIContinuation,
  submitUI,
  uiContinuationSource,
  UIError
} from '../../src/features/intelligent_ui/index.ts';
import { globalWorktreeManager } from '../../src/runtime/worktree_manager.ts';
import type { ExtraCtx } from '../../src/commands/serve.ts';
import { ENGINES } from './web_engines.ts';
import type { EngineRegistry } from './web_engines.ts';
import {
  MAX_ACTIVE,
  openNativeFolderPicker,
  openTerminalTab,
  readJson,
  SESSION_ID_RE,
  terminalAttachCommand,
  tooBroad
} from './web_helpers.ts';
import type { RunnerLike } from './web_helpers.ts';
import type { Remote } from './web_remote.ts';
import { handleQuotaPost, QUOTA_POST_PATHS } from './web_routes_quota.ts';
import { handleRunPost } from './web_routes_run.ts';
import { handleScheduledPost, SCHEDULED_POST_PATHS } from './web_routes_scheduled.ts';
import { restoreTree, snapshotTree } from './web_snapshot.ts';
import type { TerminalHub } from './web_terminal.ts';

export const POST_PATHS = [
  '/api/ui/action',
  '/api/ui/continue',
  '/api/ui/delete',
  '/api/lease/accept',
  '/api/session/terminal',
  '/api/terminal/open',
  '/api/terminal/kill',
  '/api/run',
  '/api/cancel',
  '/api/approve',
  '/api/accounts',
  '/api/folders',
  '/api/folders/browse',
  '/api/folders/remove',
  '/api/snapshot',
  '/api/restore',
  '/api/remote',
  '/api/pair/new',
  '/api/devices/write',
  '/api/devices/remove',
  '/api/autonomous/start',
  '/api/autonomous/stop',
  '/api/autonomous/add',
  ...SCHEDULED_POST_PATHS,
  ...QUOTA_POST_PATHS
];

export interface WebPostContext {
  dbPath?: string;
  tokenOk: (given: unknown) => boolean;
  remote: Remote;
  pool: AccountPoolManager;
  safeAccounts: () => Array<Omit<ReturnType<AccountPoolManager['listAccounts']>[number], 'credentialBase64'>>;
  engines: EngineRegistry;
  terminalHub: TerminalHub;
  active: Set<string>;
  getRunner: () => Promise<RunnerLike>;
  getUiWriter: () => SqliteStore;
  allowedDir: (dir: string) => boolean;
  defaultCwd: () => string;
  getFolders: () => string[];
  setFolders: (next: string[]) => void;
  saveFolders: () => void;
}

type FailFn = (status: number, code: string, error: string, params?: Record<string, unknown>) => boolean;

async function handleTerminalAndLeasePost(
  ctx: WebPostContext,
  req: http.IncomingMessage,
  url: URL,
  b: any,
  json: (status: number, body: unknown) => void,
  fail: FailFn
): Promise<boolean> {
  if (url.pathname === '/api/session/terminal') {
    if (ctx.remote.deviceOf(req) && !ctx.remote.deviceOf(req)?.write) return fail(403, 'read_only', 'Salt okunur cihaz');
    const sessionId = String(b.sessionId || '').trim();
    if (!SESSION_ID_RE.test(sessionId)) return fail(400, 'bad_session', 'geçersiz oturum kimliği');
    const agent = String(b.agent || '').trim().toLowerCase();
    const requested = typeof b.cwd === 'string' ? b.cwd.trim() : '';
    const cwd = requested || ctx.defaultCwd();
    if (!cwd || !fs.existsSync(cwd) || !ctx.allowedDir(cwd)) return fail(400, 'cwd_forbidden', 'çalışma klasörü izinli köklerin dışında');
    const attach = terminalAttachCommand(agent, sessionId);
    try {
      const mode = await openTerminalTab(path.resolve(cwd), attach);
      json(200, { ok: true, mode, attached: !!attach, agent, sessionId });
    } catch (error: any) {
      console.error('[session.terminal]', error);
      json(500, { code: 'terminal_failed', error: error?.message || 'terminal açılamadı' });
    }
    return true;
  }

  if (url.pathname === '/api/terminal/open') {
    if (ctx.remote.deviceOf(req) && !ctx.remote.deviceOf(req)?.write) return fail(403, 'read_only', 'Salt okunur cihaz');
    const agent = String(b.agent || '').trim().toLowerCase();
    const sessionId = String(b.sessionId || '').trim();
    if (sessionId && !SESSION_ID_RE.test(sessionId)) return fail(400, 'bad_session', 'geçersiz oturum kimliği');
    const requested = typeof b.cwd === 'string' ? b.cwd.trim() : '';
    const cwd = requested || ctx.defaultCwd();
    if (!cwd || !fs.existsSync(cwd) || !ctx.allowedDir(cwd)) return fail(400, 'cwd_forbidden', 'çalışma klasörü izinli köklerin dışında');
    try {
      const info = await ctx.terminalHub.open({ agent, sessionId, cwd, cols: b.cols, rows: b.rows });
      json(200, info);
    } catch (error: any) {
      if (error?.code === 'pty_unavailable') console.error('[terminal]', error.message);
      json(error?.status || 500, { code: error?.code || 'terminal_failed', error: error?.message || 'terminal açılamadı' });
    }
    return true;
  }

  if (url.pathname === '/api/terminal/kill') {
    if (ctx.remote.deviceOf(req) && !ctx.remote.deviceOf(req)?.write) return fail(403, 'read_only', 'Salt okunur cihaz');
    const termId = String(b.termId || '').trim();
    if (!/^term_[a-f0-9]{6,24}$/.test(termId)) return fail(400, 'bad_terminal', 'geçersiz terminal kimliği');
    json(200, { ok: ctx.terminalHub.kill(termId) });
    return true;
  }

  if (url.pathname === '/api/lease/accept') {
    if (ctx.remote.deviceOf(req) && !ctx.remote.deviceOf(req)?.write) return fail(403, 'read_only', 'Salt okunur cihaz');
    const repo = String(b.repoPath || '');
    if (!repo || !fs.existsSync(repo) || !ctx.allowedDir(repo)) return fail(403, 'bad_repo', 'klasör izinli değil');
    if (b.confirm !== true) return fail(409, 'confirm_required', 'Kabul için açık onay gerekli');
    const branch = String(b.sourceBranch || '').trim();
    const command = String(b.verificationCommand || '').trim();
    if (!branch || !command) return fail(400, 'missing_fields', 'dal ve doğrulama komutu zorunlu');
    try {
      const result = globalWorktreeManager.acceptBranch({
        repoPath: globalWorktreeManager.mainRepoOf(repo),
        sourceBranch: branch,
        targetBranch: b.targetBranch ? String(b.targetBranch) : undefined,
        verificationCommand: command,
        timeoutMs: Math.min(Math.max(Number(b.timeoutSeconds) || 120, 5), 1800) * 1000
      });
      json(result.accepted ? 200 : 409, result);
    } catch (error: any) {
      console.error('[lease.accept]', error);
      json(500, { error: 'Kabul işlemi başarısız.' });
    }
    return true;
  }

  return false;
}

async function handleUiPost(
  ctx: WebPostContext,
  req: http.IncomingMessage,
  url: URL,
  b: any,
  db: ExtraCtx['db'],
  json: (status: number, body: unknown) => void,
  fail: FailFn
): Promise<boolean> {
  if (url.pathname === '/api/ui/delete') {
    if (ctx.remote.deviceOf(req) && !ctx.remote.deviceOf(req)?.write) return fail(403, 'read_only', 'Salt okunur cihaz');
    try {
      json(200, deleteUI(ctx.getUiWriter(), b));
    } catch (error) {
      if (error instanceof UIError) json(error.status, { error: error.message });
      else { console.error('[ui.delete]', error); json(500, { error: 'Silme işlemi başarısız.' }); }
    }
    return true;
  }

  if (url.pathname === '/api/ui/continue') {
    if (ctx.remote.deviceOf(req) && !ctx.remote.deviceOf(req)?.write) return fail(403, 'read_only', 'Salt okunur cihaz');
    try {
      const parsed = continueSchema.safeParse(b);
      if (!parsed.success) throw new UIError('Geçersiz devam isteği.');
      const previous = readUIContinuation(db, parsed.data.id, parsed.data.requestId);
      if (previous) { json(200, { continuation: previous }); return true; }
      const doc = readUI(db, parsed.data.id);
      if (!doc) throw new UIError('UI not found', 404);
      const source = uiContinuationSource(db, doc);
      if (!ctx.allowedDir(source.cwd)) throw new UIError('Kaynak klasör izinli köklerin dışında.', 403);
      const engine = ENGINES.find((e) => e.id === source.agent);
      if (!engine) throw new UIError('Bu ajan web üzerinden devam etmeyi desteklemiyor.', 409);
      const status = ctx.engines.engineStatus(db, engine);
      if (!status.installed) throw new UIError('Kaynak ajan kurulu değil.', 409);
      if (status.limitedUntil) throw new UIError('Kaynak ajanın kotası dolu. Yanıt kaydedildi; kota açılınca tekrar deneyin.', 429);
      if (source.agent === 'claude' || source.agent === 'agy') {
        const accounts = ctx.pool.listAccounts(source.agent);
        const original = source.account ? accounts.find((a) => a.name === source.account) : undefined;
        if ((source.account && !original) || (!source.account && accounts.length)) {
          throw new UIError('Kaynak hesap doğrulanamıyor. Başka hesaba otomatik geçiş yapılmadı.', 409);
        }
        if (original && !original.isAvailable) throw new UIError('Kaynak hesabın kotası dolu. Başka hesaba geçilmedi.', 429);
      }
      const runner = await ctx.getRunner();
      if (ctx.active.size >= MAX_ACTIVE) throw new UIError('Etkin görev sınırına ulaşıldı.', 429);
      const writer = ctx.getUiWriter();
      const claim = claimUIContinuation(writer, parsed.data);
      if (claim.existing) { json(200, { continuation: claim.existing }); return true; }
      let started: ReturnType<RunnerLike['startTask']>;
      try {
        started = runner.startTask({ ...claim.source, prompt: claim.prompt, dangerouslySkipPermissions: false, autoFailover: false, timeoutSeconds: 900 });
      } catch (error) {
        const continuation = finishUIContinuation(writer, claim.document, { ...claim.state!, state: 'failed', error: error instanceof Error ? error.message : 'Ajan başlatılamadı.' });
        json(200, { continuation });
        return true;
      }
      ctx.active.add(started.taskId);
      started.promise.catch(() => undefined).finally(() => ctx.active.delete(started.taskId));
      const continuation = finishUIContinuation(writer, claim.document, { ...claim.state!, state: 'started', continuationTaskId: started.taskId });
      json(200, { continuation });
    } catch (error) {
      json(error instanceof UIError ? error.status : 500, { error: error instanceof Error ? error.message : 'Devam işlemi başarısız.' });
    }
    return true;
  }

  if (url.pathname === '/api/ui/action') {
    if (ctx.remote.deviceOf(req) && !ctx.remote.deviceOf(req)?.write) return fail(403, 'read_only', 'Salt okunur cihaz');
    try {
      json(200, { action: submitUI(ctx.getUiWriter(), b) });
    } catch (err) {
      json(err instanceof UIError ? err.status : 500, { error: err instanceof Error ? err.message : 'UI action failed' });
    }
    return true;
  }

  return false;
}

function handleAccountsPost(
  ctx: WebPostContext,
  req: http.IncomingMessage,
  b: any,
  json: (status: number, body: unknown) => void,
  fail: FailFn
): boolean {
  if (ctx.remote.deviceOf(req)) return fail(403, 'local_only', 'bu işlem yalnızca bilgisayardaki sayfadan yapılır');
  const agent = b.agent === 'agy' || b.agent === 'claude' ? (b.agent as PooledAgent) : null;
  if (!agent) return fail(400, 'acc_bad_agent', 'geçersiz motor (agy veya claude olmalı)');
  const action = String(b.action || '');
  const name = typeof b.name === 'string' ? b.name.trim().replace(/[^a-zA-Z0-9_-]/g, '_') : '';
  try {
    if (action === 'save') {
      if (!name) return fail(400, 'acc_name_needed', 'hesap adı gerekli');
      const label = typeof b.label === 'string' && b.label.trim() ? b.label.trim().slice(0, 60) : undefined;
      const { credentialBase64: _s, ...entry } = ctx.pool.saveAccount(agent, name, label);
      json(200, { ok: true, entry, accounts: ctx.safeAccounts() });
      return true;
    }
    if (action === 'switch') {
      if (!name) return fail(400, 'acc_name_needed', 'hesap adı gerekli');
      const { credentialBase64: _s, ...entry } = ctx.pool.switchAccount(agent, name);
      json(200, { ok: true, entry, accounts: ctx.safeAccounts() });
      return true;
    }
    if (action === 'clear') {
      if (!name) return fail(400, 'acc_name_needed', 'hesap adı gerekli');
      json(200, { ok: ctx.pool.clearCooldown(agent, name), accounts: ctx.safeAccounts() });
      return true;
    }
    if (action === 'remove') {
      if (!name) return fail(400, 'acc_name_needed', 'hesap adı gerekli');
      json(200, { ok: ctx.pool.removeAccount(agent, name), accounts: ctx.safeAccounts() });
      return true;
    }
    if (action === 'login') {
      const bin = resolveBinary(agent);
      const env: Record<string, string> = { ...(process.env as Record<string, string>) };
      if (agent === 'claude' && name) {
        const entry = ctx.pool.saveAccount('claude', name, typeof b.label === 'string' && b.label.trim() ? b.label.trim().slice(0, 60) : undefined);
        if (entry.configDir) env.CLAUDE_CONFIG_DIR = entry.configDir;
      }
      if (process.platform === 'win32' && process.env.NODE_ENV !== 'test') {
        const title = agent === 'agy' ? 'Antigravity (agy) Hesap Girisi' : `Claude Code Hesap Girisi (${name || 'varsayilan'})`;
        const hint = agent === 'agy'
          ? '1) Acilan agy ekraninda /logout ve ardindan /login yazip diger Google Pro hesabinizla giris yapin. 2) Giris bitince Web arayuzunde Hesap Adi yazip [Mevcut Oturumu Kaydet] dugmesine basin.'
          : `1) Acilan claude ekraninda /login yazip hesabinizla giris yapin (${name || 'claude'}).`;
        const child = spawn('cmd.exe', ['/c', 'start', title, 'cmd.exe', '/k', `echo ${hint} & echo. & "${bin}"`], {
          env, stdio: 'ignore', windowsHide: false, detached: true
        });
        child.unref();
      }
      json(200, { ok: true, accounts: ctx.safeAccounts() });
      return true;
    }
    return fail(400, 'acc_bad_action', 'geçersiz hesap işlemi');
  } catch (err: any) {
    return fail(400, 'acc_failed', err?.message || 'hesap işlemi başarısız');
  }
}

export async function handleWebPost(
  ctx: WebPostContext,
  { req, url, json, db }: Pick<ExtraCtx, 'req' | 'url' | 'json' | 'db'>
): Promise<boolean> {
  if (!POST_PATHS.includes(url.pathname)) return false;

  const fail: FailFn = (status, code, error, params = {}) => { json(status, { code, error, params }); return true; };
  const site = req.headers['sec-fetch-site'];
  if (site && site !== 'same-origin') return fail(403, 'bad_origin', 'yalnızca aynı kökenden');
  if (!ctx.tokenOk(req.headers['x-observatory-token'])) return fail(403, 'bad_token', 'jeton geçersiz');
  if (!String(req.headers['content-type'] || '').startsWith('application/json')) return fail(415, 'bad_content_type', 'application/json gerekli');

  let b: any;
  try { b = await readJson(req); } catch (e: any) { return fail(e.status || 400, e.status === 413 ? 'too_large' : 'bad_json', e.message); }

  if (url.pathname.startsWith('/api/accounts/google/') && ctx.remote.deviceOf(req)) {
    return fail(403, 'local_only', 'bu işlem yalnızca bilgisayardaki sayfadan yapılır');
  }
  if (handleQuotaPost(url, b, json, fail)) return true;

  if (url.pathname === '/api/autonomous/start') {
    if (ctx.remote.deviceOf(req) && !ctx.remote.deviceOf(req)?.write) return fail(403, 'read_only', 'Salt okunur cihaz');
    if (b?.cwd !== undefined && (typeof b.cwd !== 'string' || !fs.existsSync(b.cwd) || !ctx.allowedDir(b.cwd))) {
      return fail(400, 'cwd_forbidden', 'çalışma klasörü izinli köklerin dışında');
    }
    const res = startOrResumeLoop(b?.cwd);
    json(res.success ? 200 : 500, res);
    return true;
  }
  if (url.pathname === '/api/autonomous/stop') {
    if (ctx.remote.deviceOf(req) && !ctx.remote.deviceOf(req)?.write) return fail(403, 'read_only', 'Salt okunur cihaz');
    json(200, stopLoop());
    return true;
  }
  if (url.pathname === '/api/autonomous/add') {
    if (ctx.remote.deviceOf(req) && !ctx.remote.deviceOf(req)?.write) return fail(403, 'read_only', 'Salt okunur cihaz');
    if (b?.cwd !== undefined && (typeof b.cwd !== 'string' || !fs.existsSync(b.cwd) || !ctx.allowedDir(b.cwd))) {
      return fail(400, 'cwd_forbidden', 'çalışma klasörü izinli köklerin dışında');
    }
    const res = addMilestone(b?.milestone || b, b?.cwd);
    json(res.success ? 200 : 400, res);
    return true;
  }

  if (url.pathname.startsWith('/api/scheduled/') && ctx.remote.deviceOf(req) && !ctx.remote.deviceOf(req)?.write) {
    return fail(403, 'read_only', 'Salt okunur cihaz');
  }
  if (handleScheduledPost(url, b, json, fail)) return true;
  if (await handleTerminalAndLeasePost(ctx, req, url, b, json, fail)) return true;
  if (await handleUiPost(ctx, req, url, b, db, json, fail)) return true;

  if (url.pathname === '/api/remote' || url.pathname === '/api/pair/new' || url.pathname.startsWith('/api/devices/')) {
    await ctx.remote.manage(url.pathname, 'POST', b, json);
    return true;
  }

  if (url.pathname === '/api/accounts') {
    return handleAccountsPost(ctx, req, b, json, fail);
  }

  if (url.pathname === '/api/folders/browse') {
    const chosen = await openNativeFolderPicker();
    if (!chosen) { json(200, { canceled: true }); return true; }
    const dir = path.resolve(chosen);
    const same = (a: string, c: string) => path.resolve(a).toLowerCase() === path.resolve(c).toLowerCase();
    if (tooBroad(dir)) return fail(400, 'folder_too_broad', 'çok geniş klasör: sürücü kökü ya da kullanıcı klasörü eklenemez');
    const folders = ctx.getFolders();
    if (!folders.some((f) => same(f, dir))) { folders.unshift(dir); ctx.saveFolders(); }
    json(200, { ok: true, path: dir, name: path.basename(dir) });
    return true;
  }

  if (url.pathname === '/api/folders' || url.pathname === '/api/folders/remove') {
    const raw = typeof b.path === 'string' ? b.path.trim().replace(/^"(.*)"$/, '$1') : '';
    if (!raw || !path.isAbsolute(raw)) return fail(400, 'folder_not_absolute', 'tam yol gerekli (ör. C:\\Users\\...\\proje)');
    const dir = path.resolve(raw);
    const same = (a: string, c: string) => path.resolve(a).toLowerCase() === path.resolve(c).toLowerCase();
    if (url.pathname === '/api/folders/remove') {
      ctx.setFolders(ctx.getFolders().filter((f) => !same(f, dir)));
      ctx.saveFolders();
      json(200, { ok: true });
      return true;
    }
    let st: fs.Stats;
    try { st = fs.statSync(dir); } catch { return fail(400, 'folder_missing', 'klasör bulunamadı'); }
    if (!st.isDirectory()) return fail(400, 'folder_not_dir', 'bu bir klasör değil');
    if (tooBroad(dir)) return fail(400, 'folder_too_broad', 'çok geniş klasör: sürücü kökü ya da kullanıcı klasörü eklenemez');
    const folders = ctx.getFolders();
    if (!folders.some((f) => same(f, dir))) { folders.unshift(dir); ctx.saveFolders(); }
    json(200, { ok: true, path: dir });
    return true;
  }

  if (url.pathname === '/api/snapshot' || url.pathname === '/api/restore') {
    const dir = typeof b.cwd === 'string' ? b.cwd : '';
    if (!dir || !fs.existsSync(dir) || !ctx.allowedDir(dir)) return fail(400, 'cwd_forbidden', 'çalışma klasörü izinli köklerin dışında');
    if (url.pathname === '/api/snapshot') { json(200, { snap: await snapshotTree(path.resolve(dir)) }); return true; }
    if (typeof b.snap !== 'string' || !/^[0-9a-f]{40,64}$/.test(b.snap)) return fail(400, 'bad_snap', 'anlık görüntü kimliği geçersiz');
    if (ctx.active.size) return fail(409, 'busy', 'görev çalışırken dosyalar geri alınamaz');
    try { json(200, await restoreTree(path.resolve(dir), b.snap)); }
    catch (e: any) { return fail(e.message === 'snap_missing' ? 410 : 400, ['snap_missing', 'not_git', 'bad_snap'].includes(e.message) ? e.message : 'restore_failed', 'geri alma başarısız'); }
    return true;
  }

  return handleRunPost({
    req, url, b, db, json, fail,
    remote: ctx.remote,
    engines: ctx.engines,
    active: ctx.active,
    getRunner: ctx.getRunner,
    allowedDir: ctx.allowedDir,
    defaultCwd: ctx.defaultCwd
  });
}
