// observatory web_routes_get: Salt okunur GET API yönlendiricileri.
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import type { AccountPoolManager } from '../../src/core/account_pool.ts';
import { getQueueStatus } from '../../src/core/autonomous_queue.ts';
import { getAvailableModelsForAgent } from '../../src/core/model_discovery.ts';
import { globalTasteStore } from '../../src/core/taste_store.ts';
import { listUI, readUI, readUIActions, readUIState, uiContinuationSource, UIError } from '../../src/features/intelligent_ui/index.ts';
import type { UIDocument } from '../../src/features/intelligent_ui/index.ts';
import { globalRepoLeaseManager } from '../../src/runtime/repo_lease.ts';
import { globalWorktreeManager } from '../../src/runtime/worktree_manager.ts';
import type { ExtraCtx } from '../../src/commands/serve.ts';
import { readCapabilities } from './web_capabilities.ts';
import { ENGINES, TEAMS } from './web_engines.ts';
import type { EngineRegistry } from './web_engines.ts';
import { listProjects, MAX_ACTIVE } from './web_helpers.ts';
import type { Remote } from './web_remote.ts';
import { handleQuotaGet } from './web_routes_quota.ts';
import { handleScheduledGet } from './web_routes_scheduled.ts';
import { groupSessions, sessionEvents, subagentsOf } from './web_sessions.ts';

export interface WebGetContext {
  home?: string;
  roots: string[];
  getFolders: () => string[];
  allowedDir: (dir: string) => boolean;
  remote: Remote;
  pool: AccountPoolManager;
  safeAccounts: () => Array<Omit<ReturnType<AccountPoolManager['listAccounts']>[number], 'credentialBase64'>>;
  engines: EngineRegistry;
  handleLibraryGet: (url: URL, res: http.ServerResponse, json: (status: number, body: unknown) => void, db: ExtraCtx['db']) => boolean;
}

export function uiStateOf(db: ExtraCtx['db'], doc: UIDocument, allowedDir: (dir: string) => boolean) {
  const state = readUIState(db, doc.id);
  try {
    const source = uiContinuationSource(db, doc);
    if (!ENGINES.some((e) => e.id === source.agent)) throw new UIError('Bu ajan web üzerinden devam etmeyi desteklemiyor.', 409);
    if (!allowedDir(source.cwd)) throw new UIError('Kaynak klasör izinli köklerin dışında.', 403);
    return { ...state, continuation: { available: true, agent: source.agent, sandbox: source.sandbox } };
  } catch (error) {
    return { ...state, continuation: { available: false, reason: error instanceof Error ? error.message : 'Devam edilemiyor.' } };
  }
}

export async function handleWebGet(
  ctx: WebGetContext,
  { req, res, url, json, db }: Pick<ExtraCtx, 'req' | 'res' | 'url' | 'json' | 'db'>
): Promise<boolean> {
  if (ctx.handleLibraryGet(url, res, json, db)) return true;

  if (url.pathname === '/api/taste') {
    json(200, { rules: globalTasteStore.getRules(), categories: globalTasteStore.getCategories() });
    return true;
  }

  if (url.pathname === '/api/autonomous/queue') {
    json(200, getQueueStatus(url.searchParams.get('cwd') || undefined));
    return true;
  }

  if (handleScheduledGet(url, json)) return true;

  if (url.pathname === '/api/models' || url.pathname === '/api/models/discovered') {
    const ag = url.searchParams.get('agent') || 'claude';
    const models = await getAvailableModelsForAgent(ag);
    json(200, { success: true, agent: ag, models });
    return true;
  }

  if (await handleQuotaGet(url, json)) return true;

  if (url.pathname === '/api/capabilities') {
    const q = url.searchParams.get('cwd') || '';
    json(200, readCapabilities(ctx.home || os.homedir(), q && fs.existsSync(q) && ctx.allowedDir(q) ? path.resolve(q) : undefined));
    return true;
  }

  if (url.pathname === '/api/sessions') {
    const rows = db.prepare('SELECT task_id, session_id, agent, model, status, prompt, start_time, end_time FROM tasks WHERE session_id IS NOT NULL AND parent_task_id IS NULL AND is_ephemeral = 0 ORDER BY start_time DESC LIMIT 800').all() as any[];
    const subRows = db.prepare('SELECT p.session_id, c.status, c.start_time FROM tasks c JOIN tasks p ON p.task_id = c.parent_task_id WHERE c.parent_task_id IS NOT NULL AND p.session_id IS NOT NULL AND p.is_ephemeral = 0').all() as any[];
    json(200, groupSessions(rows, Date.now(), subRows).slice(0, 60));
    return true;
  }

  if (url.pathname === '/api/session') {
    const id = url.searchParams.get('id') || '';
    const tasks = db.prepare('SELECT task_id, agent, model, status, prompt, start_time, end_time, error FROM tasks WHERE session_id = ? AND parent_task_id IS NULL ORDER BY start_time ASC, rowid ASC').all(id) as any[];
    if (!tasks.length) { json(404, { code: 'no_session', error: 'oturum yok' }); return true; }
    const rawEvents = db.prepare('SELECT task_id, type, data, timestamp FROM events WHERE session_id = ? AND parent_task_id IS NULL ORDER BY rowid ASC').all(id) as any[];
    const subTasks = db.prepare('SELECT task_id, parent_task_id, agent, model, status, prompt, start_time, end_time FROM tasks WHERE parent_task_id IS NOT NULL AND (session_id = ? OR parent_task_id IN (SELECT task_id FROM tasks WHERE session_id = ?)) ORDER BY start_time ASC, rowid ASC').all(id, id) as any[];
    const subRaw = subTasks.length ? db.prepare(`SELECT task_id, type, data, timestamp FROM events WHERE task_id IN (${subTasks.map(() => '?').join(',')}) ORDER BY rowid ASC`).all(...subTasks.map((t) => t.task_id)) as any[] : [];
    const tastes = globalTasteStore.getSessionTastes(id);
    json(200, { id, tasks, events: sessionEvents(tasks, rawEvents), subs: subagentsOf(subTasks, subRaw), tastes });
    return true;
  }

  if (url.pathname === '/api/remote') {
    await ctx.remote.manage(url.pathname, 'GET', {}, json);
    return true;
  }

  if (url.pathname === '/api/accounts') {
    json(200, {
      accounts: ctx.safeAccounts(),
      active: {
        agy: ctx.pool.getActiveAccount('agy')?.name || null,
        claude: ctx.pool.getActiveAccount('claude')?.name || null
      }
    });
    return true;
  }

  if (url.pathname === '/api/config') {
    const same = (a: string, b: string) => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();
    const added = ctx.getFolders().filter((f) => fs.existsSync(f)).map((f) => ({ name: path.basename(f), path: f, custom: true }));
    const projects: Array<{ name: string; path: string; custom?: boolean }> = [
      ...added,
      ...listProjects(ctx.roots).filter((p) => !added.some((a) => same(a.path, p.path)))
    ];
    json(200, {
      engines: (await ctx.engines.enginesNow()).map((e) => ({ ...e, ...ctx.engines.engineStatus(db, e) })),
      teams: TEAMS,
      roots: ctx.roots,
      projects,
      defaultCwd: projects[0]?.path || ctx.roots[0] || '',
      maxActive: MAX_ACTIVE,
      accounts: ctx.safeAccounts(),
      remote: !!ctx.remote.deviceOf(req),
      writeAllowed: ctx.remote.deviceOf(req)?.write ?? true
    });
    return true;
  }

  if (url.pathname === '/api/lease/conflicts') {
    const repo = url.searchParams.get('repo') || '';
    const source = (url.searchParams.get('source') || '').trim();
    if (!repo || !fs.existsSync(repo) || !ctx.allowedDir(repo)) { json(403, { code: 'bad_repo', error: 'klasör izinli değil' }); return true; }
    if (!source) { json(400, { code: 'missing_fields', error: 'dal ve doğrulama komutu zorunlu' }); return true; }
    try {
      const mainRepo = globalWorktreeManager.mainRepoOf(repo);
      json(200, globalWorktreeManager.checkConflicts({ repoPath: mainRepo, sourceBranch: source, targetBranch: url.searchParams.get('target') || undefined }));
    } catch (error: any) {
      json(400, { code: 'lease_failed', error: error.message });
    }
    return true;
  }

  if (url.pathname === '/api/lease') {
    const repo = url.searchParams.get('repo') || '';
    if (!repo || !fs.existsSync(repo) || !ctx.allowedDir(repo)) { json(403, { code: 'bad_repo', error: 'klasör izinli değil' }); return true; }
    try {
      json(200, globalRepoLeaseManager.repoStatus(repo));
    } catch (error: any) {
      json(400, { code: 'lease_failed', error: error.message });
    }
    return true;
  }

  if (url.pathname === '/api/ui') {
    const id = url.searchParams.get('id');
    if (id) {
      const document = readUI(db, id);
      json(document ? 200 : 404, document ? { document, actions: readUIActions(db, id), state: uiStateOf(db, document, ctx.allowedDir) } : { error: 'UI not found' });
    } else {
      const taskId = url.searchParams.get('taskId') || undefined;
      const sessionId = url.searchParams.get('sessionId') || undefined;
      const documents = listUI(db, { taskId, sessionId });
      json(200, { documents, states: taskId || sessionId ? Object.fromEntries(documents.map((doc) => [doc.id, uiStateOf(db, doc, ctx.allowedDir)])) : {} });
    }
    return true;
  }

  return false;
}
