// OpenCode kayıtları: ~/.local/share/opencode/opencode.db
// v1 şeması (OpenCode ≤1.x): session/message/part tabloları.
// v2 şeması (OpenCode 2.x): session_v2/session_message tabloları; mesaj içeriği tek satırda `content[]` dizisi.
// İkisi de salt okunur açılır; hangisinin canlı olduğu tablo varlığından anlaşılır.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { StatementSync } from 'node:sqlite';
import { parseJson, shortId } from './core.ts';
import type { ExtEvent, ManagedCheck } from './core.ts';

export function defaultOpenCodeDb(): string {
  return process.env.OPENCODE_DB || path.join(os.homedir(), '.local', 'share', 'opencode', 'opencode.db');
}

interface SessState { turn: number; open: boolean; skip: boolean; seenUser: Set<string> }

interface MessageRow {
  rid: number;
  id: string;
  message_id?: string;
  session_id: string;
  time_updated: number;
  data: string;
  /** yalnızca v2: session_message.type (user | assistant | idle | ...) */
  type?: string;
  /** yalnızca v2: session_v2.directory */
  directory?: string | null;
  /** yalnızca v2: session_v2.model (JSON: {id, providerID}) */
  session_model?: string | null;
  /** yalnızca v1: message.data (rol bilgisi) */
  mdata?: string | null;
}

const V1_SELECT = `SELECT p.rowid AS rid, p.id, p.message_id, p.session_id, p.time_updated, p.data, m.data AS mdata, s.directory
    FROM part p JOIN message m ON m.id = p.message_id JOIN session s ON s.id = p.session_id
   WHERE p.time_updated > ? OR (p.time_updated = ? AND p.rowid > ?)
   ORDER BY p.time_updated, p.rowid LIMIT 500`;

const V2_SELECT = `SELECT m.rowid AS rid, m.id, m.session_id, m.time_updated, m.type, m.data, s.directory, s.model AS session_model
    FROM session_message m JOIN session_v2 s ON s.id = m.session_id
   WHERE m.time_updated > ? OR (m.time_updated = ? AND m.rowid > ?)
   ORDER BY m.time_updated, m.rowid LIMIT 500`;

/** Geri doldurmada yalnızca son pencerede güncellenen oturumların *son turu* okunur: istem satırını da kapsar. */
const V2_TURN_SELECT = `SELECT m.rowid AS rid, m.id, m.session_id, m.time_updated, m.type, m.data, s.directory, s.model AS session_model
    FROM session_message m JOIN session_v2 s ON s.id = m.session_id
   WHERE s.time_updated >= ?
     AND m.time_updated >= COALESCE((SELECT MAX(u.time_updated) FROM session_message u
                                     WHERE u.session_id = m.session_id AND u.type = 'user'), 0)
   ORDER BY m.time_updated, m.rowid LIMIT 2000`;

function hasTable(db: DatabaseSync, name: string): boolean {
  try {
    return !!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name = ?").get(name);
  } catch { return false; }
}

export class OpenCodeDbSource {
  private readonly db: DatabaseSync;
  private lastTime: number;
  private lastRowid = 0;
  private lastVersion = -1;
  private readonly stmtVersion: StatementSync;
  private readonly stmtRows: StatementSync;
  private stmtTurn: StatementSync | null;
  private readonly sessions = new Map<string, SessState>();
  private readonly v2: boolean;

  private readonly isManaged: ManagedCheck;

  /** startFrom: bu zamandan (ms) sonra güncellenen parçalar okunur */
  constructor(isManaged: ManagedCheck, startFrom: number, dbPath = defaultOpenCodeDb()) {
    this.isManaged = isManaged;
    if (!fs.existsSync(dbPath)) throw new Error(`OpenCode veritabanı yok: ${dbPath}`);
    this.db = new DatabaseSync(dbPath, { readOnly: true });
    this.db.exec('PRAGMA busy_timeout = 3000;');
    this.lastTime = startFrom;
    this.stmtVersion = this.db.prepare('PRAGMA data_version');
    this.v2 = hasTable(this.db, 'session_message') && hasTable(this.db, 'session_v2');
    this.stmtRows = this.db.prepare(this.v2 ? V2_SELECT : V1_SELECT);
    this.stmtTurn = this.v2 ? this.db.prepare(V2_TURN_SELECT) : null;
  }

  private st(id: string): SessState {
    let s = this.sessions.get(id);
    if (!s) { s = { turn: 0, open: false, skip: false, seenUser: new Set() }; this.sessions.set(id, s); }
    return s;
  }

  private event(r: MessageRow, st: SessState, type: ExtEvent['type'], data: Record<string, unknown>, seed: string): ExtEvent {
    return {
      taskId: `ext_opencode_${shortId(r.session_id)}_${st.turn}`,
      sessionId: r.session_id,
      agent: 'opencode',
      type,
      data,
      ts: Number(r.time_updated),
      seed: `oc:${r.id}:${seed}`
    };
  }

  private sessionModel(r: MessageRow, md: any): string {
    const m = md?.model ?? parseJson(String(r.session_model ?? '')) ?? {};
    const id = m?.modelID ?? m?.id;
    const provider = m?.providerID;
    return id ? `${provider ?? 'opencode'}/${id}` : '';
  }

  /** v1: message + part satırları. part.data parça, mdata mesaj zarfı. */
  private mapV1(r: MessageRow, out: ExtEvent[]): void {
    const pd = parseJson(r.data);
    const md = parseJson(r.mdata ?? '');
    if (!pd || !md) return;
    const st = this.st(r.session_id);
    if (md.role === 'user' && pd.type === 'text' && pd.text && !st.seenUser.has(String(r.message_id ?? r.id))) {
      st.seenUser.add(String(r.message_id ?? r.id));
      if (st.open && !st.skip) out.push(this.event(r, st, 'task.cancelled', { reason: 'yeni istem geldi' }, 'cancel'));
      st.turn++;
      st.skip = this.isManaged('opencode', String(pd.text), Number(r.time_updated));
      st.open = !st.skip;
      if (!st.skip) {
        out.push(this.event(r, st, 'task.started', {
          prompt: String(pd.text),
          cwd: r.directory,
          model: this.sessionModel(r, md)
        }, 'start'));
      }
      return;
    }
    if (md.role !== 'assistant' || !st.open || st.skip) return;
    if (md.error) {
      out.push(this.event(r, st, 'task.failed', { error: JSON.stringify(md.error) }, 'error'));
      st.open = false;
      return;
    }
    if (pd.type === 'text' && pd.text && pd.time?.end) {
      out.push(this.event(r, st, 'message.delta', { text: String(pd.text) }, 'text'));
    } else if (pd.type === 'tool' && (pd.state?.status === 'completed' || pd.state?.status === 'error')) {
      out.push(this.event(r, st, 'tool.invoked', { id: pd.callID, name: pd.tool, input: pd.state.input ?? {} }, 'call'));
      out.push(this.event(r, st, 'tool.completed', { toolUseId: pd.callID, output: String(pd.state.output ?? pd.state.error ?? '') }, 'out'));
    } else if (pd.type === 'step-finish') {
      if (pd.tokens) {
        const inTok = pd.tokens.input ?? 0;
        const outTok = pd.tokens.output ?? 0;
        const cacheTok = pd.tokens.cache?.read ?? 0;
        const reasonTok = pd.tokens.reasoning ?? 0;
        out.push(this.event(r, st, 'usage.updated', {
          usage: {
            inputTokens: inTok,
            cachedTokens: cacheTok,
            outputTokens: outTok,
            reasoningTokens: reasonTok,
            input_tokens: inTok,
            output_tokens: outTok
          }
        }, 'usage'));
      }
      if (pd.reason === 'stop') { out.push(this.event(r, st, 'task.completed', { exitCode: 0 }, 'end')); st.open = false; }
    }
  }

  /** v2: session_message satırları. Zarf `session_message.type`; içerik `data.content[]`. */
  private mapV2(r: MessageRow, out: ExtEvent[]): void {
    const pd = parseJson(r.data);
    if (!pd) return;
    const st = this.st(r.session_id);
    const type = String(r.type ?? '');

    if (type === 'user') {
      const text = typeof pd.text === 'string' ? pd.text : '';
      if (!text || st.seenUser.has(r.id)) return;
      st.seenUser.add(r.id);
      if (st.open && !st.skip) out.push(this.event(r, st, 'task.cancelled', { reason: 'yeni istem geldi' }, 'cancel'));
      st.turn++;
      st.skip = this.isManaged('opencode', text, Number(r.time_updated));
      st.open = !st.skip;
      if (!st.skip) {
        out.push(this.event(r, st, 'task.started', { prompt: text, cwd: r.directory, model: this.sessionModel(r, pd) }, 'start'));
      }
      return;
    }

    if (!st.open || st.skip) return;

    if (type === 'assistant') {
      if (pd.error) {
        out.push(this.event(r, st, 'task.failed', { error: JSON.stringify(pd.error) }, 'error'));
        st.open = false;
        return;
      }
      if (pd.tokens) {
        const inTok = pd.tokens.input ?? 0;
        const outTok = pd.tokens.output ?? 0;
        const cacheTok = pd.tokens.cache?.read ?? 0;
        const reasonTok = pd.tokens.reasoning ?? 0;
        out.push(this.event(r, st, 'usage.updated', {
          usage: {
            inputTokens: inTok,
            cachedTokens: cacheTok,
            outputTokens: outTok,
            reasoningTokens: reasonTok,
            input_tokens: inTok,
            output_tokens: outTok
          }
        }, 'usage'));
      }
      const content: any[] = Array.isArray(pd.content) ? pd.content : [];
      const final = !!(pd.time?.completed || pd.time?.streamed);
      content.forEach((item, i) => {
        if (!item || typeof item !== 'object') return;
        if (item.type === 'tool' && (item.state?.status === 'completed' || item.state?.status === 'error')) {
          const callId = String(item.id ?? `tool_${i}`);
          out.push(this.event(r, st, 'tool.invoked', { id: callId, name: item.name ?? item.tool ?? 'tool', input: item.state?.input ?? {} }, `call:${callId}`));
          out.push(this.event(r, st, 'tool.completed', { toolUseId: callId, output: String(item.state?.output ?? item.state?.error ?? '') }, `out:${callId}`));
        } else if (item.type === 'text' && typeof item.text === 'string' && item.text && (final || item.time?.completed)) {
          out.push(this.event(r, st, 'message.delta', { text: item.text }, `text:${i}`));
        }
      });
      if (pd.finish === 'stop') {
        out.push(this.event(r, st, 'task.completed', { exitCode: 0 }, 'end'));
        st.open = false;
      }
      return;
    }

    if (type === 'idle') {
      // OpenCode v2 turu bitirirken idle satırı yazar; sonucu taşır.
      if (pd.outcome === 'failed') {
        out.push(this.event(r, st, 'task.failed', { error: 'oturum boşta kaldı: başarısız' }, 'idle-error'));
      } else {
        out.push(this.event(r, st, 'task.completed', { exitCode: 0 }, 'idle-end'));
      }
      st.open = false;
    }
  }

  poll(): ExtEvent[] {
    // v1: part.time_updated indekssiz; PRAGMA data_version başka bağlantı yazana kadar sabit kalır.
    // v2: session_message.time_updated benzer biçimde taranır.
    const version = Number((this.stmtVersion.get() as any).data_version);
    const out: ExtEvent[] = [];

    // Geri doldurma: canlı pencerede güncellenen oturumların son turu (istem satırı dahil) bir kez okunur.
    if (this.stmtTurn) {
      const turnRows = this.stmtTurn.all(this.lastTime) as unknown as MessageRow[];
      this.stmtTurn = null;
      for (const r of turnRows) {
        this.lastTime = Number(r.time_updated);
        this.lastRowid = Number(r.rid);
        this.mapV2(r, out);
      }
      this.lastVersion = -1;
      return out;
    }

    if (version === this.lastVersion) return out;
    const rows = this.stmtRows.all(this.lastTime, this.lastTime, this.lastRowid) as unknown as MessageRow[];
    // 500'lük sayfa doluysa geride okunmamış satır var: sürümü kaydetme, sonraki poll devam etsin
    this.lastVersion = rows.length < 500 ? version : -1;
    for (const r of rows) {
      this.lastTime = Number(r.time_updated);
      this.lastRowid = Number(r.rid);
      if (this.v2) this.mapV2(r, out);
      else this.mapV1(r, out);
    }
    return out;
  }

  // Closing the observer does not prove the producer exited. Missing stop events
  // (including producer crashes) are reconciled by SqliteStore.reapStaleTasks.
  close(): void { this.db.close(); }
}
