// İnteraktif REPL: opencode tarzı sohbet döngüsü (prompt -> ajan -> canlı akış -> tekrar prompt).
// Kullanım: observatory chat            (TTY'de REPL)
//           observatory chat --agent codex --model gpt-6-astra --effort high
// Slash komutları için /help yazın.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline/promises';
import { globalRunner } from '../runtime/agent_runner.ts';
import { globalStore } from '../core/event_store.ts';
import { globalSqlite } from '../core/sqlite_store.ts';
import { ENGINES, listOpenCodeViaCli, parseOpenCodeModels } from '../commands/web.ts';
import type { EngineDef, ModelDef } from '../commands/web.ts';
import { TranscriptRenderer } from './transcript.ts';
import { shortPath } from './skins.ts';
import type { SkinId } from './skins.ts';
import { inspectTask, paint as ansiPaint } from './tui.ts';
import type { TaskEvent } from '../core/types.ts';

const REPL_AGENTS = ['claude', 'codex', 'agy', 'opencode', 'freebuff', 'commandcode', 'cline'];
export { REPL_AGENTS };
const SKINS: SkinId[] = ['claude', 'codex', 'agy', 'opencode', 'lmstudio', 'generic'];
const LEASE_MODES = ['auto', 'in_place', 'worktree', 'read_only', 'off'];
const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'];
const HISTORY_FILE = path.join(os.homedir(), '.agent-observatory', 'cli_history');
const SLASH = ['/help', '/agent', '/model', '/effort', '/cwd', '/lease', '/new', '/temp', '/gecici', '/sessions', '/inspect', '/quit'];

let useColor = true;
function c(color: Parameters<typeof ansiPaint>[0], text: string): string {
  return useColor ? ansiPaint(color, text) : text;
}

interface ReplState {
  agent: string;
  model: string;
  effort: string;
  cwd: string;
  lease: string;
  sessionId: string | null;
  skin?: SkinId;
  timeoutSeconds: number;
  readOnly: boolean;
  color: boolean;
  ephemeral: boolean;
}

function takeFlag(args: string[], flag: string): string | undefined {
  const i = args.indexOf(flag);
  if (i < 0) return undefined;
  const value = args[i + 1];
  if (value === undefined || value.startsWith('--')) return undefined;
  args.splice(i, 2);
  return value;
}

export function parseState(args: string[]): ReplState {
  const rest = [...args];
  const agent = takeFlag(rest, '--agent') || 'claude';
  const model = takeFlag(rest, '--model') || '';
  const effort = takeFlag(rest, '--effort') || '';
  const cwdFlag = takeFlag(rest, '--cwd');
  const lease = takeFlag(rest, '--lease') || 'auto';
  const skinFlag = takeFlag(rest, '--skin');
  const timeoutFlag = takeFlag(rest, '--timeout');
  const readOnly = rest.includes('--read-only');
  const ephemeral = rest.includes('--temp') || rest.includes('--ephemeral');
  const plain = rest.includes('--plain') || !process.stdout.isTTY || !!process.env.NO_COLOR;
  const skin = skinFlag && SKINS.includes(skinFlag as SkinId) ? (skinFlag as SkinId) : undefined;

  return {
    agent,
    model,
    effort: EFFORTS.includes(effort) ? effort : '',
    cwd: cwdFlag ? path.resolve(cwdFlag) : process.cwd(),
    lease,
    sessionId: null,
    skin,
    timeoutSeconds: Number(timeoutFlag) > 0 ? Number(timeoutFlag) : 1800,
    readOnly,
    color: !plain,
    ephemeral
  };
}

function engineOf(agent: string): EngineDef | undefined {
  return ENGINES.find((e) => e.id === agent);
}

function modelLabel(agent: string, modelId: string): string {
  if (!modelId) return '';
  const found = engineOf(agent)?.models.find((m) => m.id === modelId);
  return found ? found.label : modelId;
}

function shortModel(state: ReplState): string {
  if (!state.model) return '';
  const compact = state.model.split('/').pop() || state.model;
  return compact.length > 16 ? compact.slice(0, 15) + '…' : compact;
}

function promptText(state: ReplState): string {
  const model = shortModel(state);
  const head = state.color
    ? c('cyan', state.agent) + (model ? c('gray', '/' + model) : '')
    : state.agent + (model ? '/' + model : '');
  const dir = state.color ? c('gray', shortPath(state.cwd)) : shortPath(state.cwd);
  return `${head} ${dir} > `;
}

async function modelsFor(agent: string): Promise<ModelDef[]> {
  const engine = engineOf(agent);
  const base = engine ? engine.models : [];
  if (agent !== 'opencode') return base;
  try {
    const live = parseOpenCodeModels(await listOpenCodeViaCli());
    return live.length ? live : base;
  } catch {
    return base;
  }
}

function printNumbered(items: Array<{ label: string; hint?: string }>): void {
  const width = String(items.length).length;
  items.forEach((item, i) => {
    const num = String(i + 1).padStart(width);
    const hint = item.hint ? c('gray', `  ${item.hint}`) : '';
    console.log(`  ${c('gray', num)}  ${item.label}${hint}`);
  });
}

/** Numara veya metin parçasıyla seçim; eşleşme yoksa null. */
function resolveChoice<T>(items: T[], arg: string, key: (item: T) => string): T | null {
  const raw = arg.trim();
  if (!raw) return null;
  const index = Number(raw);
  if (Number.isInteger(index) && index >= 1 && index <= items.length) return items[index - 1];
  const needle = raw.toLowerCase();
  const exact = items.find((item) => key(item).toLowerCase() === needle);
  if (exact) return exact;
  const partial = items.filter((item) => key(item).toLowerCase().includes(needle));
  return partial.length === 1 ? partial[0] : null;
}

function printHelp(state: ReplState): void {
  const row = (cmd: string, desc: string): void => console.log(`  ${cmd.padEnd(22)} ${desc}`);
  console.log(c('bold', '\nKomutlar:'));
  row('/agent [no|ad]', `Ajanı değiştir (şu an: ${state.agent}) — argümansız liste`);
  row('/model [no|ad]', `Model seç (şu an: ${modelLabel(state.agent, state.model) || 'ajan varsayılanı'})`);
  row('/effort [seviye]', `Düşünme çabası: ${EFFORTS.join('|')} (şu an: ${state.effort || 'varsayılan'})`);
  row('/cwd [yol]', `Çalışma dizinini değiştir (şu an: ${shortPath(state.cwd)})`);
  row('/lease [mod]', `Repo izolasyonu: ${LEASE_MODES.join('|')} (şu an: ${state.lease})`);
  row('/new', 'Yeni oturum başlat (sessionId sıfırlanır)');
  row('/temp', `Geçici sohbet modunu aç/kapat (şu an: ${state.ephemeral ? 'açık' : 'kapalı'})`);
  row('/sessions [n]', 'Son görevleri listeler');
  row('/inspect <taskId>', 'Görevin tüm olaylarını gösterir');
  row('/help', 'Bu listeyi gösterir');
  row('/quit', 'Çıkış (Ctrl+C de çalışır)');
  console.log(c('gray', '  Diğer her girdi ajan için prompt olarak gönderilir. Tab ile komut tamamlanır.\n'));
}

async function runTurn(
  state: ReplState,
  prompt: string,
  onStart: (taskId: string) => void,
  onEnd: () => void
): Promise<void> {
  const renderer = new TranscriptRenderer((s) => process.stdout.write(s), { color: state.color, skin: state.skin });
  const promptToSend = state.ephemeral && !prompt.trim().startsWith('@@kayitsiz')
    ? `@@kayitsiz\n${prompt}`
    : prompt;
  let started: ReturnType<typeof globalRunner.startTask>;
  try {
    started = globalRunner.startTask({
      agent: state.agent,
      prompt: promptToSend,
      cwd: state.cwd,
      model: state.model || undefined,
      effort: state.effort || undefined,
      sessionId: state.sessionId,
      timeoutSeconds: state.timeoutSeconds,
      sandbox: state.readOnly ? 'read-only' : 'workspace-write',
      repoLease: state.lease as any,
      ephemeral: state.ephemeral
    });
  } catch (err: any) {
    console.error(c('red', `Hata: ${err.message}`));
    return;
  }

  const channel = `task:${started.taskId}`;
  const onEvent = (ev: TaskEvent): void => renderer.push(ev);
  globalStore.on(channel, onEvent);
  onStart(started.taskId);
  try {
    const summary = await started.promise;
    if (summary.sessionId) state.sessionId = summary.sessionId;
  } catch (err: any) {
    console.error(c('red', `Hata: ${err.message}`));
  } finally {
    globalStore.off(channel, onEvent);
    renderer.end();
    onEnd();
  }
}

async function handleSlash(state: ReplState, line: string): Promise<boolean> {
  const [rawCmd, ...rest] = line.slice(1).trim().split(/\s+/);
  const cmd = (rawCmd || '').toLowerCase();
  const arg = rest.join(' ');
  switch (cmd) {
    case 'help':
    case '?':
      printHelp(state);
      return true;
    case 'agent': {
      const items = REPL_AGENTS.map((id) => {
        const engine = engineOf(id);
        const label = engine ? engine.label : id.charAt(0).toUpperCase() + id.slice(1);
        return { id, label: id.padEnd(12) + label, hint: engine && !engine.write ? 'yazma kapalı' : '' };
      });
      if (!arg) {
        console.log(c('bold', '\nAjanlar:'));
        printNumbered(items);
        console.log(c('gray', '  /agent 2 veya /agent codex\n'));
        break;
      }
      const picked = resolveChoice(items, arg, (item) => item.id);
      if (!picked) {
        console.error(c('red', `Eşleşme yok: ${arg} (${REPL_AGENTS.join(', ')})`));
        break;
      }
      state.agent = picked.id;
      state.model = '';
      state.effort = '';
      state.sessionId = null;
      console.log(c('gray', `Ajan: ${picked.id} (oturum sıfırlandı, model varsayılana döndü)`));
      break;
    }
    case 'model': {
      const models = await modelsFor(state.agent);
      if (!models.length) {
        console.log(c('yellow', `${state.agent} için model listesi yok; ajan varsayılanı kullanılır.`));
        break;
      }
      if (!arg) {
        console.log(c('bold', `\n${state.agent} modelleri:`));
        printNumbered(models.map((m) => ({ label: m.label.padEnd(28), hint: m.id })));
        console.log(c('gray', '  /model <numara> veya <ad>\n'));
        break;
      }
      const picked = resolveChoice(models, arg, (m) => `${m.id} ${m.label}`);
      if (!picked) {
        console.error(c('red', `Eşleşme yok: ${arg}`));
        break;
      }
      state.model = picked.id;
      console.log(c('gray', `Model: ${picked.label} (${picked.id})`));
      break;
    }
    case 'effort': {
      const engine = engineOf(state.agent);
      const allowed = engine && engine.efforts.length ? engine.efforts : EFFORTS;
      if (!arg) {
        console.log(`Çaba seviyeleri: ${allowed.join(', ')} (şu an: ${state.effort || 'varsayılan'})`);
        break;
      }
      if (arg !== 'default' && !allowed.includes(arg)) {
        console.error(c('red', `Geçersiz seviye: ${arg}. Seçenekler: ${allowed.join(', ')}`));
        break;
      }
      state.effort = arg === 'default' ? '' : arg;
      console.log(c('gray', `Çaba: ${state.effort || 'varsayılan'}`));
      break;
    }
    case 'cwd': {
      const next = arg ? path.resolve(state.cwd, arg) : process.cwd();
      if (!fs.existsSync(next)) {
        console.error(c('red', `Dizin yok: ${next}`));
        break;
      }
      state.cwd = next;
      console.log(c('gray', `Dizin: ${next}`));
      break;
    }
    case 'lease':
      if (!arg) {
        console.log(`Lease modları: ${LEASE_MODES.join(', ')} (şu an: ${state.lease})`);
        break;
      }
      if (!LEASE_MODES.includes(arg)) {
        console.error(c('red', `Geçersiz mod: ${arg}`));
        break;
      }
      state.lease = arg;
      console.log(c('gray', `Lease: ${arg}`));
      break;
    case 'new':
      state.sessionId = null;
      console.log(c('gray', 'Yeni oturum.'));
      break;
    case 'temp':
    case 'gecici':
      state.ephemeral = !state.ephemeral;
      console.log(c('magenta', state.ephemeral ? 'Geçici sohbet açık (oturum kaydedilmez, Obsidian\'a aktarılmaz).' : 'Geçici sohbet kapalı (normal mod).'));
      break;
    case 'sessions': {
      const limit = Number(arg) > 0 ? Number(arg) : 10;
      const tasks = globalSqlite.getRecentTasks(limit);
      if (!tasks.length) {
        console.log(c('yellow', 'Kayıtlı görev yok.'));
        break;
      }
      for (const t of tasks) {
        const when = new Date(t.startTime).toTimeString().split(' ')[0];
        console.log(`- ${c('bold', t.taskId)} ${t.agent} ${t.status} ${when} — ${t.prompt.slice(0, 60)}`);
      }
      break;
    }
    case 'inspect':
      if (!arg) {
        console.error(c('red', 'Kullanım: /inspect <taskId>'));
        break;
      }
      inspectTask(arg);
      break;
    case 'quit':
    case 'exit':
    case 'q':
      return false;
    default:
      console.error(c('red', `Bilinmeyen komut: /${cmd} (/help)`));
  }
  return true;
}

function loadHistory(rl: readline.Interface): void {
  try {
    const lines = fs.readFileSync(HISTORY_FILE, 'utf8').split(/\r?\n/).filter(Boolean).slice(-300);
    if (lines.length) (rl as any).history = lines.slice().reverse();
  } catch {
    // geçmiş yok: ilk çalıştırma
  }
}

function saveHistory(rl: readline.Interface): void {
  try {
    fs.mkdirSync(path.dirname(HISTORY_FILE), { recursive: true });
    const history: string[] = (rl as any).history || [];
    const lines = history.slice(0, 300).reverse().filter((l: string) => l.trim() && !l.startsWith('/quit'));
    fs.writeFileSync(HISTORY_FILE, lines.join('\n') + (lines.length ? '\n' : ''));
  } catch {
    // geçmiş yazılamadı: kritik değil
  }
}

function completer(line: string): [string[], string] {
  if (!line.startsWith('/')) return [[], line];
  const hits = SLASH.filter((cmd) => cmd.startsWith(line));
  return [hits.length ? hits : SLASH, line];
}

export async function runChatRepl(args: string[]): Promise<void> {
  const state = parseState(args);
  if (!REPL_AGENTS.includes(state.agent)) {
    console.error(c('red', `Bilinmeyen ajan: ${state.agent}. Seçenekler: ${REPL_AGENTS.join(', ')}`));
    process.exit(1);
  }
  const interactive = !!process.stdin.isTTY;
  useColor = state.color;

  const engine = engineOf(state.agent);
  console.log(c('bold', '\nObservatory CLI'));
  console.log(
    c('gray', `${engine ? engine.label : state.agent} · ${modelLabel(state.agent, state.model) || (engine?.models[0]?.label ?? 'varsayılan model')}`) +
    c('gray', ` · ${shortPath(state.cwd)} · lease ${state.lease}`)
  );
  console.log(c('gray', '/model ile model, /agent ile ajan, /effort ile çaba. /help tüm komutlar.\n'));
  if (!interactive) console.log(c('gray', '(TTY yok: satır modu. Çıkış için /quit.)'));

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: interactive, completer });
  let active: string | null = null;
  rl.on('SIGINT', () => {
    if (active) {
      globalRunner.cancelTask(active, 'REPL: kullanıcı Ctrl+C');
      process.stdout.write('\n' + c('yellow', '^C görev iptal edildi') + '\n');
      active = null;
    } else {
      rl.close();
    }
  });
  loadHistory(rl);

  rl.setPrompt(promptText(state));
  rl.prompt();
  for await (const line of rl) {
    const trimmed = line.trim();
    if (trimmed) {
      if (trimmed.startsWith('/')) {
        if (!(await handleSlash(state, trimmed))) break;
      } else {
        await runTurn(
          state,
          trimmed,
          (taskId) => { active = taskId; },
          () => { active = null; }
        );
      }
    }
    rl.setPrompt(promptText(state));
    rl.prompt();
  }

  saveHistory(rl);
  rl.close();
  console.log(c('gray', 'Görüşürüz.'));
}
