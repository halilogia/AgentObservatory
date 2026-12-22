// observatory ingest [--follow] [--sources claude,codex,opencode,agy,commandcode] [--active-minutes 30] [--backfill]
// Observatory dışında (terminalde elle) başlatılan Claude Code, Codex, OpenCode, Antigravity ve Command Code oturumlarını, ajanların
// kendi kayıt dosyalarını OKUYARAK (salt okunur) olay deposuna ekler. Kimlik bilgisi dosyalarına dokunmaz.
import { AGY_NO_SHELL_NOTE } from '../adapters/agy_adapter.ts';
import { redactText } from '../core/redact.ts';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import type { StatementSync } from 'node:sqlite';
import { globalSqlite, SqliteStore } from '../core/sqlite_store.ts';
import { toTaskEvent } from './core.ts';
import type { ExtEvent, LineParser, ManagedCheck } from './core.ts';
import { AntigravityLineParser, conversationIdFromPath } from './antigravity.ts';
import { ClaudeLineParser, ClaudeSubagentParser } from './claude.ts';
import { CodexLineParser } from './codex.ts';
import { CommandCodeLineParser, commandCodeSessionIdFromPath, countCommandCodeTurns } from './commandcode.ts';
import { OpenCodeDbSource } from './opencode.ts';
import { ClineSessionSource } from './cline.ts';

type Src = 'claude' | 'codex' | 'opencode' | 'agy' | 'commandcode' | 'cline';

/** Antigravity konuşma kayıtlarının kök klasörü. */
export function defaultAntigravityDir(): string {
  return path.join(os.homedir(), '.gemini', 'antigravity', 'brain');
}

/** Taranmayacak klasörler: node_modules/scratch gibi 40.000+ dosyalık dizinler event loop'u kilitlemesin. */
const IGNORE_DIRS = new Set([
  'node_modules', '.git', 'scratch', '.user_uploaded', 'dist', 'build',
  'temp', 'tmp', 'cache', '.cache', 'Pods', '.gradle', '.idea', '.vscode'
]);

function walkJsonl(dir: string, out: string[], depth = 0): void {
  if (depth > 5) return;
  let entries: fs.Dirent[];
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; } // klasör yok/erişilemez
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (IGNORE_DIRS.has(e.name)) continue;
      walkJsonl(p, out, depth + 1);
    } else if (e.name.endsWith('.jsonl')) out.push(p);
  }
}

/** walkJsonl'ın asenkron eşi: readdir libuv iş parçacığında çalışır, TUI'nin event loop'u beklemez. */
async function walkJsonlAsync(dir: string, out: string[], depth = 0): Promise<void> {
  if (depth > 5) return;
  let entries: fs.Dirent[];
  try { entries = await fs.promises.readdir(dir, { withFileTypes: true }); } catch { return; } // klasör yok/erişilemez
  const subdirs: Promise<void>[] = [];
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (!IGNORE_DIRS.has(e.name)) subdirs.push(walkJsonlAsync(p, out, depth + 1));
    } else if (e.name.endsWith('.jsonl')) out.push(p);
  }
  await Promise.all(subdirs);
}

/** Antigravity konuşmaları doğrudan <root>/<konuşma>/.system_generated/logs/transcript.jsonl: yalnızca birinci seviye klasörler (varlık stat ile denetlenir). */
function agyCandidates(root: string, entries: fs.Dirent[]): string[] {
  return entries.filter((e) => e.isDirectory()).map((e) => path.join(root, e.name, '.system_generated', 'logs', 'transcript.jsonl'));
}

/** Observatory'nin kendi başlattığı görevle aynı istem + yakın zaman: çift kayıt olmasın. */
export function makeManagedCheck(dbPath?: string): ManagedCheck & { close?: () => void } {
  const p = dbPath || process.env.OBSERVATORY_DB || path.join(os.homedir(), '.observatory', 'observatory.sqlite');
  let db: DatabaseSync | null = null;
  let stmt: StatementSync | null = null;
  const check = ((agent, prompt, ts) => {
    try {
      // her yeni istemde yeniden derlenmesin: bağlantı ve ifade bir kez hazırlanır
      if (!stmt) {
        db = new DatabaseSync(p, { readOnly: true });
        stmt = db.prepare(
          "SELECT 1 FROM tasks WHERE agent = ? AND prompt = ? AND ABS(start_time - ?) < 180000 AND task_id NOT LIKE 'ext\\_%' ESCAPE '\\' LIMIT 1"
        );
      }
      const row = stmt.get(agent, redactText(prompt.replace(AGY_NO_SHELL_NOTE.trim(), '').trimEnd()), ts); // depodaki istem süzülmüş ve notsuzdur
      return !!row;
    } catch { return false; }
  }) as ManagedCheck & { close?: () => void };
  check.close = () => {
    try { db?.close(); } catch { /* ignore */ }
    db = null;
    stmt = null;
  };
  return check;
}

/** Dosyayı 1 MB parçalarla okuyup her satırı işler (büyük dosyalarda tur/alt-ajan taraması kesilmesin). */
function scanFileLines(filePath: string, onLine: (line: string) => void): void {
  const fd = fs.openSync(filePath, 'r');
  try {
    const buf = Buffer.alloc(1024 * 1024);
    let carry = '';
    let pos = 0;
    while (true) {
      const bytesRead = fs.readSync(fd, buf, 0, buf.length, pos);
      if (bytesRead <= 0) break;
      pos += bytesRead;
      const parts = (carry + buf.toString('utf8', 0, bytesRead)).split('\n');
      carry = parts.pop() || '';
      for (const line of parts) {
        if (line.trim()) onLine(line);
      }
    }
    if (carry.trim()) onLine(carry);
  } finally {
    fs.closeSync(fd);
  }
}

/** subagents/agent-<id>.jsonl için ayrıştırıcı; ebeveyn bilinmiyorsa null. */
function openSubagent(file: string, toolTurns: Map<string, string>): LineParser | null {
  const base = path.basename(file, '.jsonl');
  try {
    const meta = JSON.parse(fs.readFileSync(path.join(path.dirname(file), base + '.meta.json'), 'utf8'));
    const parent = toolTurns.get(String(meta.toolUseId || ''));
    return parent ? new ClaudeSubagentParser(base.replace(/^agent-/, ''), parent) : null;
  } catch { return null; }
}


const TASTE_WORKER_PATH = path.join(os.homedir(), '.gemini', 'config', 'taste_worker.py');
// Command Code runs its own native taste system; feeding ours would split the
// profile in two. Antigravity has its own Stop hook, so it is excluded as well.
const TASTE_EXCLUDED_AGENTS = new Set(['agy', 'commandcode']);

// Ayni tur icin birden fazla ingest gecisi ayni worker'i yeniden spawn ediyordu
// (her spawn = bir konsol penceresi + bir API cagrisi). Bir kez spawn edilen
// (ajan|oturum|istem) uclusu surec omru boyunca atlanir.
const TASTE_SPAWNED = new Set<string>();
// Otomasyon istemleri kullanici zevki degildir: devlog analizi ve alt ajan
// talimatlari ayni metinle dakikada onlarca kez tetikleniyordu.
const TASTE_SYNTHETIC = /^(?:SEN BIR |You are an? |Sen bir uzman|Asagida bir )/;
// taste_worker.py --disable (settings.json learning=false) ise hic spawn etme:
// aksi halde ogrenme kapali olsa bile her turda bir konsol penceresi aciliyordu.
const TASTE_SETTINGS = path.join(os.homedir(), '.gemini', 'config', 'taste', 'settings.json');
let tasteEnabledCache: { at: number; value: boolean } = { at: 0, value: true };

function tasteLearningEnabled(): boolean {
  const now = Date.now();
  if (now - tasteEnabledCache.at < 5000) return tasteEnabledCache.value;
  let value = true;
  try {
    const s = JSON.parse(fs.readFileSync(TASTE_SETTINGS, 'utf8'));
    value = s.learning !== false;
  } catch {
    value = true;
  }
  tasteEnabledCache = { at: now, value };
  return value;
}

function triggerTasteLearner(agent: string, sessionId: string, prompt: string, context?: string): void {
  if (!fs.existsSync(TASTE_WORKER_PATH)) return;
  if (!tasteLearningEnabled()) return;
  if (TASTE_SYNTHETIC.test(prompt.trim())) return;
  const key = `${agent}|${sessionId}|${prompt.slice(0, 200)}`;
  if (TASTE_SPAWNED.has(key)) return;
  TASTE_SPAWNED.add(key);
  if (TASTE_SPAWNED.size > 2000) TASTE_SPAWNED.clear();
  try {
    const args = [TASTE_WORKER_PATH, '--agent', agent, '--session', sessionId, '--prompt', prompt];
    if (context && context.trim()) args.push('--context', context.slice(-3000));
    const child = spawn('python', args, { detached: true, stdio: 'ignore', windowsHide: true });
    child.unref();
  } catch (err) {
    if (process.env.DEBUG_TASTE) console.error('[Ingest] Taste learner spawn error:', err);
  }
}

interface FileState { offset: number; buf: string; parser: LineParser; src: Src }

export interface IngestOptions {
  sources: Src[];
  activeMinutes: number;
  backfill: boolean;
  follow: boolean;
  store?: SqliteStore;
  claudeDir?: string;
  codexDir?: string;
  antigravityDir?: string;
  commandcodeDir?: string;
  clineDir?: string;
  isManaged?: ManagedCheck;
  log?: (s: string) => void;
  /** İlk taramadan sonraki periyodik taramalar asenkron (varsayılan: follow). Tek seferlik/test çağrılarında senkron kalır. */
  asyncDiscover?: boolean;
}

export function startIngest(opts: IngestOptions): { tick: () => number; stop: () => void } {
  const store = opts.store || globalSqlite;
  const isManaged = opts.isManaged || makeManagedCheck();
  const log = opts.log || (() => undefined);
  const roots: Array<[Src, string]> = [];
  if (opts.sources.includes('claude')) roots.push(['claude', opts.claudeDir || path.join(os.homedir(), '.claude', 'projects')]);
  if (opts.sources.includes('codex')) roots.push(['codex', opts.codexDir || path.join(os.homedir(), '.codex', 'sessions')]);
  if (opts.sources.includes('agy')) roots.push(['agy', opts.antigravityDir || defaultAntigravityDir()]);
  if (opts.sources.includes('commandcode')) roots.push(['commandcode', opts.commandcodeDir || path.join(os.homedir(), '.commandcode', 'projects')]);
  const files = new Map<string, FileState>();
  const toolTurns = new Map<string, string>(); // Task/Agent araç çağrısı kimliği -> ana görev kimliği
  const startedAt = Date.now();
  let oc: OpenCodeDbSource | null = null;
  if (opts.sources.includes('opencode')) {
    try { oc = new OpenCodeDbSource(isManaged, opts.backfill ? Date.now() - opts.activeMinutes * 60000 : Date.now()); } catch (e: any) { log(`OpenCode atlandı: ${e.message}`); }
  }
  let cl: ClineSessionSource | null = null;
  if (opts.sources.includes('cline')) {
    cl = new ClineSessionSource({
      dir: opts.clineDir,
      activeMinutes: opts.activeMinutes,
      backfill: opts.backfill,
      isManaged,
      log
    });
  }
  let count = 0;
  const write = (evs: ExtEvent[]) => {
    if (!evs || evs.length === 0) return;
    const batch = evs.map(toTaskEvent);
    try {
      // Tek işlemde toplu yazım: olay başına BEGIN/COMMIT açmak SQLite'ı kilitlemesin.
      store.recordEvents(batch);
      count += batch.length;
      if (!opts.backfill) {
        for (const ev of evs) {
          if (ev.type === 'task.completed' && !TASTE_EXCLUDED_AGENTS.has(ev.agent)) {
            const task = store.getTask(ev.taskId);
            // Subagent runs carry synthetic prompts ("You are ...") — they are
            // not the user's taste, they are delegated instructions.
            if (task && task.prompt && !task.parentTaskId) {
              const p = String(task.prompt);
              if (p.length > 5) {
                triggerTasteLearner(
                  ev.agent,
                  ev.sessionId || task.sessionId || 'session',
                  p,
                  task.assistantText || ''
                );
              }
            }
          }
        }
      }
    } catch (err: any) {
      log(`yazılamadı: ${err.message}`);
    }
  };

  let pendingSubs = false;
  let stopped = false;
  /** stat'ı alınmış aday dosyayı (son activeMinutes içinde değiştiyse) izlemeye alır. */
  const track = (src: Src, f: string, st: fs.Stats, cutoff: number) => {
    if (files.has(f) || st.mtimeMs < cutoff) return;
    // Command Code checkpoint dosyaları da .jsonl uzantılıdır; kayıt içermezler (yalnızca dosya anlık görüntüleri).
    if (src === 'commandcode' && f.endsWith('.checkpoints.jsonl')) return;
    let parser: LineParser;
    if (src === 'claude' && path.basename(path.dirname(f)) === 'subagents') {
      // alt ajan dosyası: ebeveyn görev, meta dosyasındaki toolUseId ile bulunur; ana kayıt henüz okunmadıysa sonra yeniden denenir
      const sub = openSubagent(f, toolTurns);
      if (!sub) { pendingSubs = true; return; }
      if (!opts.backfill && st.birthtimeMs < startedAt) {
        try {
          let lineIdx = 0;
          scanFileLines(f, (line) => { sub.push(line, `prescan:${lineIdx++}`); });
        } catch { /* okunamazsa baştan başlar */ }
      }
      parser = sub;
    } else if (src === 'agy') {
      let initialTurn = 0;
      const willStartAtEnd = !opts.backfill && st.birthtimeMs < startedAt;
      if (willStartAtEnd) {
        try {
          scanFileLines(f, (line) => {
            if (/"type"\s*:\s*"USER_INPUT"/.test(line)) initialTurn++;
          });
        } catch { /* dosya okuma hatasında 0'dan başlar */ }
      }
      parser = new AntigravityLineParser(isManaged, conversationIdFromPath(f), f, initialTurn);
    }
    else if (src === 'commandcode') {
      // Dosya sonundan izlemeye başlanıyorsa oturum kimliği dosya adından, tur numarası önceki istemlerden gelir.
      let initialTurn = 0;
      if (!opts.backfill && st.birthtimeMs < startedAt) {
        try {
          scanFileLines(f, (line) => {
            initialTurn += countCommandCodeTurns(line);
          });
        } catch { /* okunamazsa 0'dan başlar */ }
      }
      parser = new CommandCodeLineParser(isManaged, commandCodeSessionIdFromPath(f), initialTurn);
    }
    else if (src === 'claude') {
      let initialTurn = 0;
      if (!opts.backfill && st.birthtimeMs < startedAt) {
        try {
          const preParser = new ClaudeLineParser(() => false, toolTurns);
          let lineIdx = 0;
          scanFileLines(f, (line) => {
            const evs = preParser.push(line, `prescan:${lineIdx++}`);
            for (const ev of evs) {
              if (ev.type === 'task.started') initialTurn++;
            }
          });
        } catch { /* okunamazsa 0'dan başlar */ }
      }
      parser = new ClaudeLineParser(isManaged, toolTurns, initialTurn);
    }
    else parser = new CodexLineParser(isManaged);
    // ingest başladıktan sonra oluşan dosya baştan okunur; eski dosyada yalnızca yeni eklenenler
    files.set(f, { offset: opts.backfill || st.birthtimeMs >= startedAt ? 0 : st.size, buf: '', parser, src });
    log(`izleniyor (${src}): ${path.basename(f)}`);
  };

  const discover = () => {
    pendingSubs = false;
    const cutoff = Date.now() - opts.activeMinutes * 60000;
    for (const [src, root] of roots) {
      const found: string[] = [];
      if (src === 'agy') {
        // Özyinelemeli tarama yerine yalnızca birinci seviye klasörler kontrol edilir (7.1 sn -> ~18 ms).
        let entries: fs.Dirent[];
        try { entries = fs.readdirSync(root, { withFileTypes: true }); } catch { entries = []; }
        found.push(...agyCandidates(root, entries));
      } else {
        walkJsonl(root, found);
      }
      for (const f of found) {
        if (files.has(f)) continue;
        let st: fs.Stats;
        try { st = fs.statSync(f); } catch { continue; } // agy adayında transcript yok
        track(src, f, st, cutoff);
      }
    }
  };

  // Periyodik tarama yüzlerce dosyayı stat'lar (Windows'ta ~150-250 ms): canlı modda event loop'u kilitlememek için
  // readdir/stat libuv iş parçacıklarında yapılır; yeni dosyalar bir sonraki tick'te okunur.
  let discovering = false;
  const discoverAsync = async () => {
    if (discovering) return;
    discovering = true;
    try {
      pendingSubs = false;
      const cutoff = Date.now() - opts.activeMinutes * 60000;
      for (const [src, root] of roots) {
        const found: string[] = [];
        if (src === 'agy') {
          let entries: fs.Dirent[];
          try { entries = await fs.promises.readdir(root, { withFileTypes: true }); } catch { entries = []; }
          found.push(...agyCandidates(root, entries));
        } else {
          await walkJsonlAsync(root, found);
        }
        const fresh = found.filter((f) => !files.has(f));
        const stats = await Promise.all(fresh.map((f) => fs.promises.stat(f).catch(() => null)));
        if (stopped) return;
        fresh.forEach((f, i) => { const st = stats[i]; if (st) track(src, f, st, cutoff); });
      }
    } finally {
      discovering = false;
    }
  };
  const asyncDiscover = opts.asyncDiscover ?? opts.follow;
  // Canlı modda dosya başına tick'te en fazla 2 MB: büyük geçmişi yetiştirirken tek tick yüzlerce ms kilitlemesin.
  const chunkLimit = (asyncDiscover ? 2 : 8) * 1024 * 1024;

  // Canlı modda bir tick'te en fazla bu kadar dosya okunur: 24 saatlik birikim tek tick'te
  // event loop'u kilitlemesin (ölçüm: derin backfill 350 sn), iş turlara yayılır.
  const READ_FILES_PER_TICK = asyncDiscover ? 20 : Number.POSITIVE_INFINITY;
  let readCursor = 0;

  const readNew = () => {
    const entries = [...files.entries()];
    if (entries.length === 0) return;
    const budget = Math.min(READ_FILES_PER_TICK, entries.length);
    for (let k = 0; k < budget; k++) {
      const [f, s] = entries[(readCursor + k) % entries.length];
      let size: number;
      try { size = fs.statSync(f).size; } catch (err: any) {
        if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') files.delete(f);
        continue;
      }
      if (size < s.offset) { s.offset = 0; s.buf = ''; }
      if (size === s.offset) continue;
      const fd = fs.openSync(f, 'r');
      try {
        let len = Math.min(size - s.offset, chunkLimit);
        let chunk = Buffer.alloc(len);
        fs.readSync(fd, chunk, 0, len, s.offset);
        // parça sınırı çok baytlı UTF-8 karakteri bölmesin: dosyada devamı varsa son satır sonunda kes
        if (s.offset + len < size) {
          const nl = chunk.lastIndexOf(10);
          if (nl >= 0) { len = nl + 1; chunk = chunk.subarray(0, len); }
        }
        // satırın dosyadaki mutlak bayt konumu = olay kimliği tohumu (yeniden okumada aynı kimlik, çift kayıt yok)
        let lineStart = s.offset - Buffer.byteLength(s.buf);
        s.offset += len;
        const text = s.buf + chunk.toString('utf8');
        const lines = text.split('\n');
        s.buf = lines.pop() || '';
        // Antigravity'de tüm konuşmaların dosya adı transcript.jsonl: kimlik çakışmasın diye konuşma kimliği eklenir
        const seedBase = s.src === 'agy' ? `${conversationIdFromPath(f)}/${path.basename(f)}` : path.basename(f);
        for (const line of lines) {
          if (line.trim()) write(s.parser.push(line, `${seedBase}:${lineStart}`));
          lineStart += Buffer.byteLength(line) + 1;
        }
      } finally { fs.closeSync(fd); }
    }
    readCursor = (readCursor + budget) % entries.length;
  };

  let n = 0;
  let lastReap = 0;
  const tick = () => {
    const before = count;
    // Disk taraması en sık 5 sn'de bir (bekleyen alt ajan varsa), normalde 15 sn'de bir.
    // İlk tarama her zaman senkron (ilk tick dosyaları hemen görsün); sonrakiler canlı modda arka planda.
    if (n === 0) {
      discover();
    } else if (n % 15 === 0 || (pendingSubs && n % 5 === 0)) {
      if (asyncDiscover) void discoverAsync().catch((e: any) => log(`tarama hatası: ${e.message}`));
      else discover();
    }
    n++;
    readNew();
    if (oc) { try { write(oc.poll()); } catch (e: any) { log(`OpenCode okunamadı: ${e.message}`); } }
    if (cl) { try { write(cl.poll()); } catch (e: any) { log(`Cline okunamadı: ${e.message}`); } }
    // Shared by background ingest, CLI follow, web and tree. Read new events first.
    if (Date.now() - lastReap >= 30000) {
      store.reapStaleTasks();
      lastReap = Date.now();
    }
    return count - before;
  };
  const timer = opts.follow ? setInterval(tick, 1000) : null;
  return { tick, stop: () => { stopped = true; if (timer) clearInterval(timer); oc?.close(); if (!opts.isManaged) (isManaged as { close?: () => void }).close?.(); } };
}

export async function runIngest(args: string[]): Promise<void> {
  const val = (name: string) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
  const sources = (val('--sources') || 'claude,codex,opencode,agy,commandcode,cline').split(',').filter((s) => ['claude', 'codex', 'opencode', 'agy', 'commandcode', 'cline'].includes(s)) as Src[];
  const activeMinutes = Number(val('--active-minutes')) || 30;
  const follow = args.includes('--follow');
  const backfill = args.includes('--backfill');
  const h = startIngest({ sources, activeMinutes, backfill, follow, log: (s) => console.log(s) });
  const n = h.tick();
  if (!follow) { console.log(`${n} olay eklendi (backfill=${backfill}, son ${activeMinutes} dk içinde değişen oturumlar).`); h.stop(); return; }
  console.log(`Dış oturumlar izleniyor (${sources.join(', ')}); Ctrl+C ile çık. Yeni görevler 'observatory chat --follow' ile görünür.`);
}

const INGEST_LOCK = path.join(os.tmpdir(), 'agent_observatory_ingest.lock');

/**
 * MCP sunucusu açıkken elle başlatılan oturumları arka planda izler (OBSERVATORY_NO_INGEST=1 ile kapanır).
 * Birden çok sunucu işlemi çalışsa da yalnızca biri okur: kilit dosyası her saniye yenilenir, 6 sn eskirse devralınır.
 * stdout kullanılmaz (MCP protokolü stdout'tadır).
 */
export function startBackgroundIngest(): (() => void) | null {
  if (process.env.OBSERVATORY_NO_INGEST === '1' || process.env.NODE_ENV === 'test') return null;
  const handle = startIngest({ sources: ['claude', 'codex', 'opencode', 'agy', 'commandcode', 'cline'], activeMinutes: 30, backfill: false, follow: false, asyncDiscover: true });
  const timer = setInterval(() => {
    try {
      const fresh = Date.now() - fs.statSync(INGEST_LOCK).mtimeMs < 6000;
      if (fresh && Number(fs.readFileSync(INGEST_LOCK, 'utf8')) !== process.pid) return; // başka işlem okuyor
    } catch { /* kilit yok: devral */ }
    try { fs.writeFileSync(INGEST_LOCK, String(process.pid)); } catch { return; }
    try { handle.tick(); } catch { /* izleme asla MCP'yi düşürmez */ }
  }, 1000);
  timer.unref();
  return () => {
    clearInterval(timer);
    handle.stop();
    try { if (Number(fs.readFileSync(INGEST_LOCK, 'utf8')) === process.pid) fs.unlinkSync(INGEST_LOCK); } catch { /* yok */ }
  };
}
