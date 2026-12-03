import type { TaskEvent, TaskStatus } from '../core/types.ts';
import { uiText } from '../features/intelligent_ui/index.ts';
import type { UIDocument } from '../features/intelligent_ui/index.ts';

export const COLORS = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m',
  white: '\x1b[37m',
  gray: '\x1b[90m',
  orange: '\x1b[38;5;208m'
};

export function paint(color: keyof typeof COLORS, text: string): string {
  return `${COLORS[color] || ''}${text}${COLORS.reset}`;
}

export function hms(date: Date | number = new Date()): string {
  const d = typeof date === 'number' ? new Date(date) : date;
  return d.toTimeString().split(' ')[0];
}

export const MAX_PENDING_TOOLS = 500;

export type ToolKind = 'read' | 'edit' | 'write' | 'bash' | 'grep' | 'glob' | 'agent' | 'other';

export interface ToolInfo {
  name: string;
  kind: ToolKind;
  target: string;
}

// JSON kaçışlarını okunur hale getirir ve boşlukları sıkıştırır.
export function cleanText(text: unknown): string {
  return String(text ?? '')
    .replace(/\\\\/g, '/')
    .replace(/\\[nrt]/g, ' ')
    .replace(/\\"/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

export function truncate(text: string, max: number): string {
  return text.length > max ? text.slice(0, max - 3) + '...' : text;
}

// Absolute yolları cwd'ye göre rölatifleştirir; proje dışı uzun yolları kısaltır.
export function shortPath(p: unknown): string {
  const norm = String(p ?? '').replace(/\\+/g, '/').replace(/\s+/g, ' ').trim();
  if (!norm) return '';
  const cwd = process.cwd().replace(/\\/g, '/').replace(/\/+$/, '');
  if (norm.toLowerCase() === cwd.toLowerCase()) return '.';
  if (norm.toLowerCase().startsWith(cwd.toLowerCase() + '/')) {
    return truncate(norm.slice(cwd.length + 1), 70);
  }
  const parts = norm.split('/').filter(Boolean);
  if (parts.length > 3) return '.../' + parts.slice(-3).join('/');
  return truncate(norm, 70);
}

export function formatDuration(ms: number): string {
  const sec = Math.max(0, Math.round(ms / 1000));
  if (sec < 60) return `${sec}s`;
  return `${Math.floor(sec / 60)}m${String(sec % 60).padStart(2, '0')}s`;
}

export function statusLabel(status: TaskStatus): string {
  switch (status) {
    case 'completed': return paint('green', '✔ Tamamlandı');
    case 'running':
    case 'pending': return paint('yellow', '▶ Çalışıyor');
    case 'cancelled': return paint('yellow', '⏹ İptal');
    default: return paint('red', '✖ Hata');
  }
}

export function shortId(id: string | null | undefined, len: number): string {
  if (!id) return '-';
  return id.length > len ? id.slice(0, len) + '...' : id;
}

export function clearScreen(): void {
  try {
    process.stdout.write('\x1b[H\x1b[2J');
  } catch {}
}

export const PAGE_SIZE = 7;

// Saf pencereleme: seçili öğeyi görünür tutan en küçük kaydırmayı hesaplar.
export function computeWindow(
  selected: number,
  offset: number,
  total: number,
  pageSize: number = PAGE_SIZE
): { offset: number; end: number; hasAbove: boolean; hasBelow: boolean } {
  let off = Math.max(0, offset);
  if (selected < off) off = selected;
  if (selected >= off + pageSize) off = selected - pageSize + 1;
  off = Math.max(0, Math.min(off, Math.max(0, total - pageSize)));
  const end = Math.min(total, off + pageSize);
  return { offset: off, end, hasAbove: off > 0, hasBelow: end < total };
}

export function describeTool(name: string, input: any): ToolInfo {
  const n = String(name || 'tool');
  const inp = input && typeof input === 'object' ? input : {};
  const file = inp.file_path ?? inp.path ?? inp.filePath ?? inp.notebook_path;
  const lower = n.toLowerCase();
  if (lower === 'read') return { name: n, kind: 'read', target: shortPath(file) };
  if (lower === 'edit' || lower === 'multiedit') return { name: n, kind: 'edit', target: shortPath(file) };
  if (lower === 'write') return { name: n, kind: 'write', target: shortPath(file) };
  if (/bash|powershell|shell|command|exec/.test(lower)) {
    const cmd = inp.command ?? inp.cmd ?? '';
    return { name: n, kind: 'bash', target: truncate(cleanText(Array.isArray(cmd) ? cmd.join(' ') : cmd), 80) };
  }
  if (lower === 'grep') {
    const where = inp.path ? ` (${shortPath(inp.path)})` : '';
    return { name: n, kind: 'grep', target: `"${truncate(cleanText(inp.pattern), 50)}"${where}` };
  }
  if (lower === 'glob') return { name: n, kind: 'glob', target: truncate(cleanText(inp.pattern), 70) };
  if (lower === 'agent' || lower === 'task') {
    const desc = truncate(cleanText(inp.description || inp.prompt), 80);
    const type = inp.subagent_type ? ` (${cleanText(inp.subagent_type)})` : '';
    return { name: n, kind: 'agent', target: desc + type };
  }
  const preview = Object.keys(inp).length ? truncate(cleanText(JSON.stringify(inp)).replace(/[{}"]/g, ''), 70) : '';
  return { name: n, kind: 'other', target: preview };
}

export function formatToolCall(name: string, input: any): string {
  const info = describeTool(name, input);
  switch (info.kind) {
    case 'read': return `${paint('yellow', '📖 OKUYOR')}: ${paint('gray', info.target)}`;
    case 'edit': return `${paint('yellow', '✏️ DÜZENLİYOR')}: ${paint('gray', info.target)}`;
    case 'write': return `${paint('yellow', '📝 YAZIYOR')}: ${paint('gray', info.target)}`;
    case 'bash': return `${paint('yellow', '💻 KOMUT')}: ${paint('gray', info.target)}`;
    case 'grep': return `${paint('yellow', '🔎 KOD ARAMA')}: ${paint('gray', info.target)}`;
    case 'glob': return `${paint('yellow', '📁 DOSYA LİSTELEME')}: ${paint('gray', info.target)}`;
    case 'agent':
      return paint('magenta', `${COLORS.bold}🤖 [ALT AJAN (SUBAGENT) BAŞLATILDI]: ${info.target}`);
    default:
      return `${paint('yellow', '⚡ ARAÇ')} ${paint('bold', info.name)}${info.target ? ': ' + paint('gray', info.target) : ''}`;
  }
}

export function formatToolCompleted(
  info: ToolInfo | undefined,
  output: unknown,
  isError: boolean,
  exitCode?: number
): string {
  const out = truncate(cleanText(output), 80);
  const code = exitCode !== undefined && exitCode !== null ? ` [kod: ${exitCode}]` : '';
  const kind = info?.kind ?? 'other';
  const target = info?.target || '';

  if (kind === 'agent') {
    const summary = out || '(tamamlandı)';
    return isError
      ? `${paint('red', '✖ ALT AJAN HATASI')}: ${paint('gray', summary)}`
      : paint('magenta', `${COLORS.bold}🤖 [ALT AJAN GÖREVİ BİTİRDİ]: ${summary}`);
  }
  if (isError) {
    const label = info ? `${info.name}${target ? ' ' + target : ''}` : 'araç';
    return `${paint('red', '✖ ARAÇ HATASI')} ▶ ${paint('bold', label)}${code}: ${paint('gray', out || '(hata)')}`;
  }

  const done: Record<ToolKind, string> = {
    read: 'OKUNDU', edit: 'DÜZENLENDİ', write: 'YAZILDI', bash: 'KOMUT TAMAMLANDI',
    grep: 'ARAMA BİTTİ', glob: 'LİSTELEME BİTTİ', agent: '', other: 'ARAÇ BİTTİ'
  };
  const label = done[kind];
  if (kind === 'read' || kind === 'edit' || kind === 'write') {
    return `${paint('green', `✔ ${label}`)}: ${paint('bold', target)}`;
  }
  const head = info && kind === 'other' ? `${label} ▶ ${paint('bold', info.name)}` : label;
  const detail = kind === 'bash' || kind === 'other' ? out : target;
  return `${paint('green', `✔ ${head}`)}${code}${detail ? ': ' + paint('gray', detail) : ''}`;
}

interface ActiveMessageState {
  taskId: string;
  agent: string;
  isOpen: boolean;
}
const activeMessage: ActiveMessageState = { taskId: '', agent: '', isOpen: false };

export function closeMessageBlockIfNeeded(): void {
  if (activeMessage.isOpen) {
    console.log(paint('gray', '         └' + '─'.repeat(45)));
    activeMessage.isOpen = false;
  }
}

// Tek bir olayı terminale basar (canlı akış ve oturum incelemesi ortak kullanır).
export function printEvent(evt: TaskEvent, pendingTools: Map<string, ToolInfo>): void {
  const parentId = evt.data?.parentTaskId || evt.parentTaskId;
  const childPrefix = parentId ? paint('yellow', '   └─ ') : '';
  const time = childPrefix + paint('gray', hms(evt.timestamp));
  const agent = paint('cyan', `[${evt.agent.toUpperCase()}]`);

  if (evt.type !== 'message.delta') {
    closeMessageBlockIfNeeded();
  }

  switch (evt.type) {
    case 'ui.published':
    case 'ui.updated':
      console.log(`${time} ${agent} ${uiText(evt.data as UIDocument)}\n         /visual.html?id=${encodeURIComponent(evt.data.id)}`);
      break;
    case 'task.started':
      console.log(`\n${time} ${agent} ${paint('green', '▶ GÖREV BAŞLADI')}: ${paint('bold', evt.data.prompt || '')}`);
      if (evt.sessionId) {
        console.log(`         ${paint('gray', '│')} Oturum ID: ${paint('yellow', evt.sessionId)}`);
      }
      if (evt.data.model) {
        console.log(`         ${paint('gray', '│')} Model: ${evt.data.model}`);
      }
      break;

    case 'tool.invoked': {
      const toolName = evt.data.name || 'tool';
      const toolId = evt.data.id || evt.data.toolUseId;
      if (toolId) {
        pendingTools.set(String(toolId), describeTool(toolName, evt.data.input));
        if (pendingTools.size > MAX_PENDING_TOOLS) {
          const oldest = pendingTools.keys().next().value;
          if (oldest !== undefined) pendingTools.delete(oldest);
        }
      }
      console.log(`${time} ${agent} ${formatToolCall(toolName, evt.data.input)}`);
      break;
    }

    case 'tool.completed': {
      const toolId = evt.data.toolUseId || evt.data.id;
      let info = toolId ? pendingTools.get(String(toolId)) : undefined;
      if (toolId) pendingTools.delete(String(toolId));
      if (!info && evt.data.name) info = describeTool(evt.data.name, {});
      console.log(`${time} ${agent} ${formatToolCompleted(info, evt.data.output, !!evt.data.isError, evt.data.exitCode)}`);
      break;
    }

    case 'message.delta': {
      const delta = evt.data.text || '';
      if (!delta.trim()) break;

      if (!activeMessage.isOpen || activeMessage.taskId !== evt.taskId) {
        closeMessageBlockIfNeeded();
        console.log(`${time} ${agent} ${paint('cyan', '💬 Yanıt:')}`);
        activeMessage.taskId = evt.taskId;
        activeMessage.agent = evt.agent;
        activeMessage.isOpen = true;
      }

      const lines = delta.split('\n');
      for (let i = 0; i < lines.length; i++) {
        const raw = lines[i];
        if (!raw.trim()) {
          console.log(paint('gray', '         │'));
          continue;
        }

        let formatted = raw;
        if (raw.startsWith('#')) {
          formatted = paint('bold', paint('yellow', raw));
        } else if (raw.trim().startsWith('- ') || raw.trim().startsWith('* ')) {
          formatted = paint('white', raw);
        } else if (raw.startsWith('```')) {
          formatted = paint('gray', raw);
        } else {
          formatted = paint('white', raw);
        }

        console.log(`         ${paint('gray', '│')} ${formatted}`);
      }
      break;
    }

    case 'usage.updated': {
      const u = evt.data.usage || {};
      console.log(`${time} ${agent} ${paint('magenta', '📊 TOKEN')}: Girdi: ${u.inputTokens || 0} · Önbellek: ${u.cachedTokens || 0} · Çıktı: ${u.outputTokens || 0}`);
      break;
    }

    case 'task.completed':
      console.log(`${time} ${agent} ${paint('green', '✔ GÖREV TAMAMLANDI')}`);
      console.log(paint('gray', '─'.repeat(80)));
      break;

    case 'task.failed':
      console.log(`${time} ${agent} ${paint('red', '✖ GÖREV BAŞARISIZ')}: ${evt.data.error}`);
      console.log(paint('gray', '─'.repeat(80)));
      break;

    case 'task.cancelled':
      console.log(`${time} ${agent} ${paint('yellow', '⏹ GÖREV İPTAL EDİLDİ')}: ${evt.data.reason}`);
      console.log(paint('gray', '─'.repeat(80)));
      break;
  }
}
