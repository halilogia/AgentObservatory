// observatory web_routes_run: Görev başlatma (/api/run), iptal (/api/cancel) ve onay (/api/approve) uçları.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import type { ExtraCtx } from '../../src/commands/serve.ts';
import type { EngineRegistry } from './web_engines.ts';
import { MAX_ACTIVE } from './web_helpers.ts';
import type { RunnerLike } from './web_helpers.ts';
import type { Remote } from './web_remote.ts';

export interface RunRouteContext {
  req: http.IncomingMessage;
  url: URL;
  b: any;
  db: ExtraCtx['db'];
  json: (status: number, body: unknown) => void;
  fail: (status: number, code: string, error: string, params?: Record<string, unknown>) => boolean;
  remote: Remote;
  engines: EngineRegistry;
  active: Set<string>;
  getRunner: () => Promise<RunnerLike>;
  allowedDir: (dir: string) => boolean;
  defaultCwd: () => string;
}

export async function handleRunPost(ctx: RunRouteContext): Promise<boolean> {
  const { req, url, b, db, json, fail, remote, engines, active, getRunner, allowedDir, defaultCwd } = ctx;

  if (url.pathname === '/api/cancel') {
    if (typeof b.taskId !== 'string' || !active.has(b.taskId)) return fail(404, 'no_active_task', 'etkin görev yok');
    const runner = await getRunner();
    runner.cancelTask?.(b.taskId, 'Kullanıcı arayüzden iptal etti');
    json(200, { ok: true });
    return true;
  }

  if (url.pathname === '/api/approve') {
    if (typeof b.taskId !== 'string' || !active.has(b.taskId)) return fail(404, 'no_active_task', 'etkin görev yok');
    if (typeof b.approved !== 'boolean') return fail(400, 'bad_approval', 'onay durumu (true/false) gerekli');
    const runner = await getRunner();
    const ok = runner.approveTask?.(b.taskId, b.approved);
    if (!ok) return fail(400, 'approval_failed', 'onay iletilemedi');
    json(200, { ok: true, taskId: b.taskId, approved: b.approved });
    return true;
  }

  if (url.pathname !== '/api/run') return false;

  const engine = (await engines.enginesNow()).find((e) => e.id === b.engine);
  if (!engine) return fail(400, 'unknown_engine', 'bilinmeyen motor');
  const model = engine.models.find((m) => m.id === b.model);
  if (!model) return fail(400, 'unknown_model', 'bu motor için bilinmeyen model');
  if (typeof b.prompt !== 'string' || !b.prompt.trim() || b.prompt.length > 20000) {
    return fail(400, 'bad_prompt', 'istem boş ya da 20000 karakterden uzun');
  }
  const effort = b.effort === undefined || b.effort === '' ? undefined : String(b.effort);
  if (effort !== undefined && !engine.efforts.includes(effort)) {
    return fail(400, 'bad_effort', 'bu motor bu çabayı desteklemiyor');
  }

  const write = b.mode === 'write';
  const dev = remote.deviceOf(req);
  if (dev && write && !dev.write) return fail(403, 'remote_write_forbidden', 'bu cihazdan yazma izni kapalı');
  if (write && !engine.write) return fail(400, 'no_write', `${engine.label} yazma kipini desteklemiyor`, { engine: engine.label });

  const cwd = typeof b.cwd === 'string' && b.cwd ? b.cwd : defaultCwd();
  if (!allowedDir(cwd)) return fail(400, 'cwd_forbidden', 'çalışma klasörü izinli köklerin dışında');
  if (!fs.existsSync(cwd)) {
    try { fs.mkdirSync(cwd, { recursive: true }); }
    catch (e: any) { return fail(400, 'folder_missing', `klasör oluşturulamadı: ${e.message}`); }
  }
  if (!cwd || !fs.existsSync(cwd) || !allowedDir(cwd)) return fail(400, 'cwd_forbidden', 'çalışma klasörü izinli köklerin dışında');
  if (active.size >= MAX_ACTIVE) return fail(429, 'too_many', `en çok ${MAX_ACTIVE} eşzamanlı görev`, { max: MAX_ACTIVE });

  const st = engines.engineStatus(db, engine);
  if (!st.installed) return fail(409, 'not_installed', `${engine.label} kurulu değil`, { engine: engine.label });
  if (st.limitedUntil) return fail(409, 'limited', `${engine.label} kotası dolu`, { engine: engine.label, limitedUntil: st.limitedUntil });

  const agyEffort = model.id === 'gemini-4-argon' ? (effort === 'low' || effort === 'high' ? effort : 'medium') : (effort === 'low' ? 'low' : 'high');
  const modelId = engine.id === 'agy' ? `${model.id}-${agyEffort}` : model.id;
  const isEphemeral = b.ephemeral === true;
  let promptToSend = b.prompt;
  if (isEphemeral && !promptToSend.trim().startsWith('@@kayitsiz')) {
    promptToSend = `@@kayitsiz\n${promptToSend}`;
  }

  const runner = await getRunner();
  const started = runner.startTask({
    agent: engine.id,
    prompt: promptToSend,
    cwd: path.resolve(cwd),
    model: modelId,
    effort: engine.id === 'claude' || engine.id === 'codex' ? effort : undefined,
    sandbox: write ? 'workspace-write' : 'read-only',
    sessionId: typeof b.sessionId === 'string' && b.sessionId ? b.sessionId : undefined,
    account: typeof b.account === 'string' && b.account.trim() ? b.account.trim() : undefined,
    dangerouslySkipPermissions: false,
    timeoutSeconds: 900,
    ephemeral: isEphemeral
  });
  const taskId = started.taskId;
  active.add(taskId);
  started.promise.catch(() => undefined).finally(() => active.delete(taskId));
  const lease = (started as any).lease ?? null;
  json(200, { taskId, engine: engine.id, model: modelId, lease });
  return true;
}
