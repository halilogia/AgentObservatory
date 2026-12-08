// Tam ekran CLI arayüzü (opencode tarzı): başlık, kayan akış, giriş kutusu, komut paleti, model seçici.
// Gerçek TTY ister; boru/--plain modunda chat_repl.ts kullanılır. Harici bağımlılık yok (saf ANSI).
import fs from 'node:fs';
import path from 'node:path';
import { globalRunner } from '../runtime/agent_runner.ts';
import { globalStore } from '../core/event_store.ts';
import { globalSqlite } from '../core/sqlite_store.ts';
import { ENGINES, listOpenCodeViaCli, parseOpenCodeModels } from '../commands/web.ts';
import type { ModelDef } from '../commands/web.ts';
import { describeTool, shortPath } from './skins.ts';
import { inspectTask } from './tui.ts';
import type { TaskEvent } from '../core/types.ts';

const C = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m',
  gray: '\x1b[90m',
  white: '\x1b[97m'
};

export type ItemKind = 'user' | 'assistant' | 'tool' | 'result' | 'error' | 'footer' | 'ui' | 'system';

export interface Item {
  kind: ItemKind;
  text: string;
}

export interface PickerOption {
  label: string;
  hint?: string;
}

export interface FrameView {
  cols: number;
  rows: number;
  title: string;
  subtitle: string;
  items: Item[];
  input: string;
  cursor: number;
  palette: string[];
  paletteIndex: number;
  modal: { title: string; options: PickerOption[]; index: number } | null;
  statusLeft: string;
  statusRight: string;
  hint: string;
  color: boolean;
}

/** Metni verilen genişliğe sarar; uzun kelimeleri böler, satır sonlarını korur. */
export function wrapText(text: string, width: number): string[] {
  const limit = Math.max(8, width);
  const out: string[] = [];
  for (const raw of String(text).replace(/\t/g, '  ').split('\n')) {
    if (!raw) {
      out.push('');
      continue;
    }
    let line = '';
    for (const chunk of raw.split(' ')) {
      let word = chunk;
      while (word.length > limit) {
        if (line) {
          out.push(line);
          line = '';
        }
        out.push(word.slice(0, limit));
        word = word.slice(limit);
      }
      if (!line) line = word;
      else if (line.length + 1 + word.length <= limit) line += ' ' + word;
      else {
        out.push(line);
        line = word;
      }
    }
    out.push(line);
  }
  return out;
}

/** Slash komutlarını ön eke göre süzer (palet için). */
export function filterCommands(commands: string[], input: string): string[] {
  const text = input.trim();
  if (!text.startsWith('/') || text.includes(' ')) return [];
  return commands.filter((cmd) => cmd.startsWith(text));
}

const PALETTE: Array<{ cmd: string; desc: string }> = [
  { cmd: '/model', desc: 'model seç' },
  { cmd: '/agent', desc: 'ajan değiştir' },
  { cmd: '/effort', desc: 'düşünme çabası' },
  { cmd: '/new', desc: 'yeni oturum' },
  { cmd: '/sessions', desc: 'son görevler' },
  { cmd: '/cwd', desc: 'çalışma dizini' },
  { cmd: '/lease', desc: 'repo izolasyonu' },
  { cmd: '/inspect', desc: 'görev dökümü' },
  { cmd: '/help', desc: 'tüm komutlar' },
  { cmd: '/quit', desc: 'çıkış' }
];
const COMMANDS = PALETTE.map((p) => p.cmd);

function paint(color: boolean, code: string, text: string): string {
  return color ? code + text + C.reset : text;
}

function pad(text: string, width: number): string {
  if (text.length >= width) return text.slice(0, width);
  return text + ' '.repeat(width - text.length);
}

function ellipsis(text: string, width: number): string {
  if (width <= 1) return '';
  return text.length <= width ? text : text.slice(0, width - 1) + '…';
}

function itemLines(item: Item, width: number): string[] {
  switch (item.kind) {
    case 'user':
      return wrapText(item.text, width - 2).map((line, i) => (i === 0 ? '› ' : '  ') + line);
    case 'tool':
      return wrapText(item.text, width - 4).map((line) => '  · ' + line);
    case 'result':
      return wrapText(item.text, width - 6).map((line) => '    ' + line);
    case 'error':
      return wrapText(item.text, width - 4).map((line) => '  ! ' + line);
    case 'ui':
      return wrapText(item.text, width - 4).map((line) => '  ▸ ' + line);
    case 'footer':
      return wrapText(item.text, width - 2).map((line) => '  ' + line);
    default:
      return wrapText(item.text, width - 2).map((line) => '  ' + line);
  }
}

function colorFor(item: Item, text: string, color: boolean): string {
  if (!color) return text;
  switch (item.kind) {
    case 'user':
      return C.bold + C.cyan + text + C.reset;
    case 'tool':
      return C.gray + text + C.reset;
    case 'result':
      return C.gray + text + C.reset;
    case 'error':
      return C.red + text + C.reset;
    case 'footer':
      return C.dim + text + C.reset;
    case 'ui':
      return C.magenta + text + C.reset;
    case 'system':
      return C.dim + text + C.reset;
    default:
      return text;
  }
}

/** Kareyi tam olarak `rows` satır olacak şekilde üretir (renkli). Saf fonksiyon: test edilebilir. */
export function buildFrame(view: FrameView): string[] {
  const cols = Math.max(40, view.cols);
  const rows = Math.max(12, view.rows);
  const width = cols;
  const inputLines = wrapText(view.input || '', width - 4);
  const shownInput = inputLines.slice(0, 4);
  if (shownInput.length === 0) shownInput.push('');
  const inputHeight = shownInput.length;
  const bodyHeight = Math.max(3, rows - 6 - inputHeight);
  const rule = paint(view.color, C.gray, '─'.repeat(width));

  const header = paint(view.color, C.bold, ' ' + view.title) + paint(view.color, C.gray, '  ' + ellipsis(view.subtitle, Math.max(0, width - 22)));
  const hintLine = paint(view.color, C.gray, pad(' ' + view.hint, width));

  const body: string[] = [];
  if (view.modal) {
    const modal = view.modal;
    body.push(paint(view.color, C.bold, ' ' + modal.title));
    body.push('');
    modal.options.forEach((option, i) => {
      const selected = i === modal.index;
      const marker = selected ? '›' : ' ';
      const label = pad(' ' + marker + ' ' + option.label, width - 2);
      const hint = option.hint ? '  ' + option.hint : '';
      const line = paint(view.color, selected ? C.bold + C.cyan : C.reset, label) + paint(view.color, C.gray, hint);
      body.push(line);
    });
  } else {
    const all: string[] = [];
    for (const item of view.items) {
      for (const line of itemLines(item, width)) all.push(colorFor(item, line, view.color));
    }
    if (!all.length) {
      all.push(paint(view.color, C.dim, '  Prompt yaz ve Enter. / ile komutlar, Ctrl+K model seçici.'));
    }
    // içerik üstten başlar; gövdeyi aşınca sondan takip eder
    const tail = all.length > bodyHeight ? all.slice(-bodyHeight) : all.slice();
    while (tail.length < bodyHeight) tail.push('');
    body.push(...tail);
  }

  while (body.length < bodyHeight) body.push('');
  if (body.length > bodyHeight) body.splice(0, body.length - bodyHeight);

  if (view.palette.length) {
    const rowsForPalette = Math.min(view.palette.length, 6);
    const start = bodyHeight - rowsForPalette;
    for (let i = 0; i < rowsForPalette; i += 1) {
      const cmd = view.palette[i];
      const meta = PALETTE.find((p) => p.cmd === cmd);
      const selected = i === view.paletteIndex;
      const text = pad('  ' + (selected ? '› ' : '  ') + cmd + (meta ? '  ' + meta.desc : ''), width);
      body[start + i] = paint(view.color, selected ? C.bold + C.cyan : C.gray, text);
    }
  }

  const inputBox: string[] = [];
  shownInput.forEach((line, i) => {
    const prefix = i === 0 ? paint(view.color, C.cyan + C.bold, '> ') : '  ';
    inputBox.push(prefix + line);
  });

  const status = paint(view.color, C.gray, pad(' ' + view.statusLeft, width - view.statusRight.length - 1)) +
    paint(view.color, C.dim, view.statusRight + ' ');

  const frame = [header, '', rule, ...body, rule, ...inputBox, status, hintLine];
  while (frame.length < rows) frame.splice(rows - 2, 0, '');
  return frame.slice(0, rows);
}

/** İmlecin kare içindeki satır/sütununu hesaplar (1 tabanlı, ANSI'siz). */
export function cursorPosition(view: FrameView): { row: number; col: number } {
  const cols = Math.max(40, view.cols);
  const rows = Math.max(12, view.rows);
  const inputHeight = Math.min(4, Math.max(1, wrapText(view.input || '', cols - 4).length));
  const bodyHeight = Math.max(3, rows - 6 - inputHeight);
  const before = view.input.slice(0, view.cursor);
  const lines = wrapText(before, cols - 4);
  const last = lines[lines.length - 1] || '';
  const lineIndex = Math.min(inputHeight - 1, lines.length - 1);
  // kare içinde ilk giriş satırının indeksi: 3 (başlık 2 + kural) + bodyHeight + 1 (kural)
  const inputTop = 4 + bodyHeight;
  return { row: Math.max(1, Math.min(rows, inputTop + lineIndex + 1)), col: Math.min(cols, 3 + last.length) };
}

export interface TuiState {
  agent: string;
  model: string;
  effort: string;
  cwd: string;
  lease: string;
  sessionId: string | null;
  timeoutSeconds: number;
  readOnly: boolean;
}

const HISTORY_FILE = path.join(process.env.USERPROFILE || process.env.HOME || '.', '.agent-observatory', 'cli_history');
const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'];
const LEASE_MODES = ['auto', 'in_place', 'worktree', 'read_only', 'off'];
const SPINNER = ['|', '/', '-', '\\'];

function engineOf(agent: string) {
  return ENGINES.find((e) => e.id === agent);
}

function modelLabel(agent: string, model: string): string {
  if (!model) return engineOf(agent)?.models[0]?.label || 'varsayılan';
  return engineOf(agent)?.models.find((m) => m.id === model)?.label || model;
}

function shortModel(agent: string, model: string): string {
  if (!model) return '';
  return model.split('/').pop() || model;
}

function readHistory(): string[] {
  try {
    return fs.readFileSync(HISTORY_FILE, 'utf8').split(/\r?\n/).filter(Boolean).slice(-200);
  } catch {
    return [];
  }
}

function writeHistory(lines: string[]): void {
  try {
    fs.mkdirSync(path.dirname(HISTORY_FILE), { recursive: true });
    fs.writeFileSync(HISTORY_FILE, lines.slice(-200).join('\n') + '\n');
  } catch {
    // geçmiş yazılamadı: kritik değil
  }
}

async function modelsFor(agent: string): Promise<ModelDef[]> {
  const base = engineOf(agent)?.models || [];
  if (agent !== 'opencode') return base;
  try {
    const live = parseOpenCodeModels(await listOpenCodeViaCli());
    return live.length ? live : base;
  } catch {
    return base;
  }
}

/** Girdi parçasını tuş olaylarına ayırır (CSI dizileri, bracketed paste, tek karakterler). */
export function tokenizeKeys(chunk: string): string[] {
  const keys: string[] = [];
  let i = 0;
  while (i < chunk.length) {
    const ch = chunk[i];
    if (ch === '\x1b') {
      if (chunk.startsWith('\x1b[200~', i)) {
        const end = chunk.indexOf('\x1b[201~', i);
        if (end === -1) {
          keys.push(chunk.slice(i));
          i = chunk.length;
        } else {
          keys.push(chunk.slice(i, end + 6));
          i = end + 6;
        }
        continue;
      }
      const csi = /^\x1b\[[0-9;?]*[A-Za-z~]/.exec(chunk.slice(i));
      if (csi) {
        keys.push(csi[0]);
        i += csi[0].length;
        continue;
      }
      if (i + 1 < chunk.length) {
        keys.push(chunk.slice(i, i + 2));
        i += 2;
        continue;
      }
      keys.push('\x1b');
      i += 1;
      continue;
    }
    keys.push(ch);
    i += 1;
  }
  return keys;
}

/** Tam ekran arayüzü çalıştırır; kullanıcı /quit veya Ctrl+C ile çıkar. */
export async function runCliTui(initial: TuiState): Promise<void> {
  const state: TuiState = { ...initial };
  const color = !!process.stdout.isTTY && !process.env.NO_COLOR;
  const stdout = process.stdout;
  const stdin = process.stdin;

  let items: Item[] = [];
  let input = '';
  let cursor = 0;
  let paletteIndex = 0;
  let modal: FrameView['modal'] = null;
  let running = false;
  let runStarted = 0;
  let lastTokensIn = 0;
  let lastTokensOut = 0;
  let lastDuration = 0;
  let activeTask: string | null = null;
  let closed = false;
  let frameTimer: NodeJS.Timeout | null = null;
  let spinnerIndex = 0;
  let history = readHistory();
  let historyIndex = -1;
  let draft = '';
  let notice = '';

  const cols = (): number => stdout.columns || 100;
  const rows = (): number => stdout.rows || 30;

  const view = (): FrameView => {
    const engine = engineOf(state.agent);
    const subtitle = [
      engine ? engine.label : state.agent,
      modelLabel(state.agent, state.model),
      state.effort ? `çaba ${state.effort}` : '',
      shortPath(state.cwd)
    ].filter(Boolean).join(' · ');
    const elapsed = running ? Math.max(0, Math.round((Date.now() - runStarted) / 1000)) : 0;
    const statusLeft = running
      ? `${SPINNER[spinnerIndex % SPINNER.length]} çalışıyor ${elapsed}s · Esc iptal`
      : notice || (lastDuration ? `son tur ${(lastDuration / 1000).toFixed(1)}s · in ${lastTokensIn} / out ${lastTokensOut}` : 'hazır');
    const statusRight = `${state.agent}${state.model ? '/' + shortModel(state.agent, state.model) : ''} · ${state.lease}`;
    const palette = modal ? [] : filterCommands(COMMANDS, input);
    return {
      cols: cols(),
      rows: rows(),
      title: 'Observatory CLI',
      subtitle,
      items,
      input,
      cursor,
      palette,
      paletteIndex: Math.min(paletteIndex, Math.max(0, palette.length - 1)),
      modal,
      statusLeft,
      statusRight,
      hint: 'Enter gönder · Ctrl+J yeni satır · Ctrl+K model · Ctrl+A ajan · Esc iptal · /quit',
      color
    };
  };

  const draw = (): void => {
    if (closed) return;
    const current = view();
    const frame = buildFrame(current);
    const pos = cursorPosition(current);
    // Satır başına mutlak konum + satır sonu temizliği: tam genişlikteki kurallar sarmasın.
    const parts: string[] = ['\x1b[H'];
    frame.forEach((line, i) => {
      parts.push('\x1b[' + (i + 1) + ';1H' + line + '\x1b[K');
    });
    parts.push('\x1b[J');
    parts.push('\x1b[' + pos.row + ';' + pos.col + 'H');
    stdout.write(parts.join(''));
  };

  const schedule = (): void => {
    if (frameTimer) return;
    frameTimer = setTimeout(() => {
      frameTimer = null;
      draw();
    }, 40);
  };

  const pushItem = (kind: ItemKind, text: string): Item => {
    const item: Item = { kind, text };
    items.push(item);
    if (items.length > 600) items = items.slice(-400);
    schedule();
    return item;
  };

  // --- olay akışı ---
  let assistantItem: Item | null = null;
  let toolItems: Item[] = [];
  const onEvent = (ev: TaskEvent): void => {
    if (!activeTask || ev.taskId !== activeTask) return;
    const d = ev.data || {};
    switch (ev.type) {
      case 'message.delta': {
        const text = String(d.text ?? '');
        if (!text) break;
        if (!assistantItem) assistantItem = pushItem('assistant', '');
        assistantItem.text += text;
        schedule();
        break;
      }
      case 'tool.invoked': {
        assistantItem = null;
        const tool = describeTool(String(d.name || ''), d.input);
        const item = pushItem('tool', `${tool.name}  ${tool.summary}`);
        toolItems.push(item);
        break;
      }
      case 'tool.completed': {
        const raw = d.output ?? d.result;
        const text = typeof raw === 'string' ? raw : raw === undefined ? '' : JSON.stringify(raw);
        const lines = text.split('\n').map((l) => l.trimEnd()).filter((l) => l.trim()).slice(0, 3);
        if (lines.length) pushItem('result', lines.join('\n'));
        break;
      }
      case 'usage.updated': {
        const u = d.usage || {};
        lastTokensIn += Number(u.input_tokens ?? u.inputTokens ?? u.input ?? 0) || 0;
        lastTokensOut += Number(u.output_tokens ?? u.outputTokens ?? u.output ?? 0) || 0;
        schedule();
        break;
      }
      case 'ui.published':
      case 'ui.updated':
        pushItem('ui', `Görsel yanıt: ${d.title || d.id}  (/visual.html?id=${d.id})`);
        break;
      case 'task.completed':
      case 'task.failed':
      case 'task.cancelled': {
        assistantItem = null;
        running = false;
        activeTask = null;
        lastDuration = ev.timestamp - runStarted;
        const status = ev.type === 'task.completed' ? 'tamamlandı' : ev.type === 'task.failed' ? 'başarısız' : 'iptal';
        const err = typeof d.error === 'string' ? d.error : d.reason;
        pushItem('footer', `${status} · ${(lastDuration / 1000).toFixed(1)}s · in ${lastTokensIn} / out ${lastTokensOut}${err ? ' · ' + err : ''}`);
        spinnerIndex = 0;
        schedule();
        break;
      }
      default:
        break;
    }
  };
  globalStore.on('event', onEvent);

  const spinnerTimer = setInterval(() => {
    if (!running) return;
    spinnerIndex += 1;
    draw();
  }, 500);
  spinnerTimer.unref?.();

  // --- görev çalıştırma ---
  const submit = async (prompt: string): Promise<void> => {
    if (running) return;
    history.push(prompt);
    writeHistory(history);
    historyIndex = -1;
    pushItem('user', prompt);
    lastTokensIn = 0;
    lastTokensOut = 0;
    running = true;
    runStarted = Date.now();
    notice = '';
    draw();
    try {
      const started = globalRunner.startTask({
        agent: state.agent,
        prompt,
        cwd: state.cwd,
        model: state.model || undefined,
        effort: state.effort || undefined,
        sessionId: state.sessionId,
        timeoutSeconds: state.timeoutSeconds,
        sandbox: state.readOnly ? 'read-only' : 'workspace-write',
        repoLease: state.lease as any
      });
      activeTask = started.taskId;
      const summary = await started.promise;
      if (summary.sessionId) state.sessionId = summary.sessionId;
    } catch (err: any) {
      running = false;
      activeTask = null;
      pushItem('error', String(err?.message || err));
    }
    schedule();
  };

  // --- slash komutlar ---
  const openPicker = async (kind: 'model' | 'agent' | 'effort' | 'lease'): Promise<void> => {
    if (kind === 'model') {
      const models = await modelsFor(state.agent);
      if (!models.length) {
        pushItem('system', `${state.agent} için model listesi yok.`);
        return;
      }
      modal = {
        title: `${state.agent} modelleri`,
        options: models.map((m) => ({ label: m.label, hint: m.id })),
        index: Math.max(0, models.findIndex((m) => m.id === state.model))
      };
    } else if (kind === 'agent') {
      modal = {
        title: 'Ajan',
        options: ENGINES.map((e) => ({ label: e.label, hint: e.id + (e.write ? '' : ' · yazma kapalı') })),
        index: Math.max(0, ENGINES.findIndex((e) => e.id === state.agent))
      };
    } else if (kind === 'effort') {
      const allowed = engineOf(state.agent)?.efforts?.length ? engineOf(state.agent)!.efforts : EFFORTS;
      modal = {
        title: 'Düşünme çabası',
        options: [{ label: 'varsayılan', hint: '' }, ...allowed.map((e) => ({ label: e, hint: '' }))],
        index: state.effort ? allowed.indexOf(state.effort) + 1 : 0
      };
    } else {
      modal = {
        title: 'Repo izolasyonu',
        options: LEASE_MODES.map((m) => ({ label: m, hint: '' })),
        index: Math.max(0, LEASE_MODES.indexOf(state.lease))
      };
    }
    draw();
  };

  const applyModal = async (): Promise<void> => {
    if (!modal) return;
    const chosen = modal.options[modal.index];
    const title = modal.title;
    modal = null;
    if (title.endsWith('modelleri')) {
      const models = await modelsFor(state.agent);
      const found = models.find((m) => m.label === chosen.label && m.id === chosen.hint) || models[modalIndexSafe(chosen.hint, models)];
      if (found) {
        state.model = found.id;
        pushItem('system', `model: ${found.label} (${found.id})`);
      }
    } else if (title === 'Ajan') {
      const engine = ENGINES.find((e) => e.id === chosen.hint?.split(' ')[0]);
      if (engine) {
        state.agent = engine.id;
        state.model = '';
        state.effort = '';
        state.sessionId = null;
        pushItem('system', `ajan: ${engine.label} (oturum sıfırlandı)`);
      }
    } else if (title === 'Düşünme çabası') {
      state.effort = chosen.label === 'varsayılan' ? '' : chosen.label;
      pushItem('system', `çaba: ${state.effort || 'varsayılan'}`);
    } else {
      state.lease = chosen.label;
      pushItem('system', `lease: ${state.lease}`);
    }
    draw();
  };

  const modalIndexSafe = (hint: string | undefined, models: ModelDef[]): number => {
    const i = models.findIndex((m) => m.id === hint);
    return i >= 0 ? i : 0;
  };

  const runSlash = async (line: string): Promise<void> => {
    const [cmd, ...rest] = line.trim().split(/\s+/);
    const arg = rest.join(' ');
    switch (cmd) {
      case '/model':
        await openPicker('model');
        break;
      case '/agent':
        await openPicker('agent');
        break;
      case '/effort':
        await openPicker('effort');
        break;
      case '/lease':
        await openPicker('lease');
        break;
      case '/new':
        state.sessionId = null;
        pushItem('system', 'yeni oturum');
        break;
      case '/cwd': {
        const next = arg ? path.resolve(state.cwd, arg) : state.cwd;
        if (!fs.existsSync(next)) pushItem('error', `dizin yok: ${next}`);
        else {
          state.cwd = next;
          pushItem('system', `dizin: ${next}`);
        }
        break;
      }
      case '/sessions': {
        const tasks = globalSqlite.getRecentTasks(Number(arg) > 0 ? Number(arg) : 10);
        if (!tasks.length) pushItem('system', 'kayıtlı görev yok');
        for (const t of tasks) {
          pushItem('result', `${t.taskId}  ${t.agent}  ${t.status}  ${t.prompt.slice(0, 70)}`);
        }
        break;
      }
      case '/inspect':
        if (!arg) pushItem('error', 'kullanım: /inspect <taskId>');
        else {
          exitScreen();
          inspectTask(arg);
          enterScreen();
        }
        break;
      case '/help':
        pushItem('system', 'Komutlar: ' + COMMANDS.join(' '));
        pushItem('system', 'Ctrl+K model · Ctrl+A ajan · Ctrl+E çaba · Ctrl+J yeni satır · Esc iptal');
        break;
      case '/quit':
        closed = true;
        break;
      default:
        pushItem('error', `bilinmeyen komut: ${cmd}`);
    }
    draw();
  };

  // --- tuş işleme ---
  const insert = (text: string): void => {
    input = input.slice(0, cursor) + text + input.slice(cursor);
    cursor += text.length;
    paletteIndex = 0;
    schedule();
  };

  const onData = (chunk: Buffer | string): void => {
    for (const key of tokenizeKeys(String(chunk))) handleKey(key);
  };

  const handleKey = (key: string): void => {
    if (key === '\x03') {
      if (running && activeTask) {
        globalRunner.cancelTask(activeTask, 'TUI: Ctrl+C');
        pushItem('system', 'iptal istendi');
      } else {
        closed = true;
      }
      return;
    }
    if (modal) {
      if (key === '\x1b[A') modal.index = Math.max(0, modal.index - 1);
      else if (key === '\x1b[B') modal.index = Math.min(modal.options.length - 1, modal.index + 1);
      else if (key === '\r') void applyModal();
      else if (key === '\x1b' || key === 'q') modal = null;
      draw();
      return;
    }
    if (key === '\x1b') {
      if (running && activeTask) {
        globalRunner.cancelTask(activeTask, 'TUI: Esc');
        pushItem('system', 'iptal istendi');
      }
      draw();
      return;
    }
    if (key === '\x0b') { void openPicker('model'); return; }
    if (key === '\x01') { void openPicker('agent'); return; }
    if (key === '\x05') { void openPicker('effort'); return; }
    if (key === '\x0c') { draw(); return; }
    if (key === '\x15') { input = input.slice(cursor); cursor = 0; draw(); return; }
    if (key === '\x17') {
      const left = input.slice(0, cursor).replace(/\S+\s*$/, '');
      input = left + input.slice(cursor);
      cursor = left.length;
      draw();
      return;
    }
    if (key === '\x0a' || key === '\x1b\r') { insert('\n'); return; }
    if (key === '\r') {
      const palette = filterCommands(COMMANDS, input);
      const line = (palette.length ? palette[Math.min(paletteIndex, palette.length - 1)] : input).trim();
      input = '';
      cursor = 0;
      paletteIndex = 0;
      if (!line) { draw(); return; }
      if (line.startsWith('/')) void runSlash(line);
      else void submit(line);
      draw();
      return;
    }
    if (key === '\x7f' || key === '\b') {
      if (cursor > 0) {
        input = input.slice(0, cursor - 1) + input.slice(cursor);
        cursor -= 1;
        paletteIndex = 0;
      }
      draw();
      return;
    }
    if (key === '\x1b[3~') {
      input = input.slice(0, cursor) + input.slice(cursor + 1);
      draw();
      return;
    }
    if (key === '\x1b[A') {
      const palette = filterCommands(COMMANDS, input);
      if (palette.length) {
        paletteIndex = (paletteIndex - 1 + palette.length) % palette.length;
        draw();
        return;
      }
      if (!history.length) return;
      if (historyIndex === -1) draft = input;
      historyIndex = historyIndex === -1 ? history.length - 1 : Math.max(0, historyIndex - 1);
      input = history[historyIndex];
      cursor = input.length;
      draw();
      return;
    }
    if (key === '\x1b[B') {
      const palette = filterCommands(COMMANDS, input);
      if (palette.length) {
        paletteIndex = (paletteIndex + 1) % palette.length;
        draw();
        return;
      }
      if (historyIndex === -1) return;
      historyIndex += 1;
      if (historyIndex >= history.length) {
        historyIndex = -1;
        input = draft;
      } else {
        input = history[historyIndex];
      }
      cursor = input.length;
      draw();
      return;
    }
    if (key === '\x1b[C') { cursor = Math.min(input.length, cursor + 1); draw(); return; }
    if (key === '\x1b[D') { cursor = Math.max(0, cursor - 1); draw(); return; }
    if (key === '\x1b[H' || key === '\x1b[1~') { cursor = 0; draw(); return; }
    if (key === '\x1b[F' || key === '\x1b[4~') { cursor = input.length; draw(); return; }
    if (key === '\t') {
      const palette = filterCommands(COMMANDS, input);
      if (palette.length) {
        input = palette[paletteIndex] + ' ';
        cursor = input.length;
        draw();
      }
      return;
    }
    if (key.startsWith('\x1b[200~')) {
      const text = key.replace('\x1b[200~', '').replace('\x1b[201~', '');
      insert(text.replace(/\r/g, ''));
      return;
    }
    if (key.startsWith('\x1b')) return;
    const printable = key.replace(/[\x00-\x1f\x7f]/g, '');
    if (printable) insert(printable);
  };

  const enterScreen = (): void => {
    stdout.write('\x1b[?1049h\x1b[?25l\x1b[?2004h\x1b[2J\x1b[H');
  };
  const exitScreen = (): void => {
    stdout.write('\x1b[?2004l\x1b[?25h\x1b[?1049l');
  };

  enterScreen();
  stdin.setRawMode?.(true);
  stdin.resume();
  stdin.setEncoding('utf8');
  stdin.on('data', onData);
  const onResize = (): void => draw();
  stdout.on('resize', onResize);

  draw();

  await new Promise<void>((resolve) => {
    const check = setInterval(() => {
      if (closed) {
        clearInterval(check);
        resolve();
      }
    }, 60);
    check.unref?.();
  });

  clearInterval(spinnerTimer);
  if (frameTimer) clearTimeout(frameTimer);
  globalStore.off('event', onEvent);
  stdout.off('resize', onResize);
  stdin.off('data', onData);
  try {
    stdin.setRawMode?.(false);
  } catch {
    // TTY değilse gerek yok
  }
  stdin.pause();
  exitScreen();
  if (activeTask) globalRunner.cancelTask(activeTask, 'TUI kapandı');
}
