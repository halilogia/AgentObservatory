import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { SqliteStore, canonicalRepoPath } from '../core/sqlite_store.ts';
import type { RepoLease } from '../core/sqlite_store.ts';

export type LeaseGateDecision = 'allow' | 'block' | 'warn';

export interface LeaseGateResult {
  decision: LeaseGateDecision;
  repoPath: string;
  reason: string;
  writer: RepoLease | null;
  writerAlive: boolean;
  /** Kapı bir hata yüzünden devre dışı kaldıysa true (fail-open). */
  degraded: boolean;
}

export const HOOK_MARKER = '# observatory-lease-gate';
/**
 * Yalnız gerçek "engelle" kararının çıkış kodu. Kanca başka hiçbir kodu (araç taşınmış,
 * bağımlılık eksik, çökme) ihlal saymaz; aksi halde fail-open kuralı kanca katmanında bozulur.
 */
export const BLOCK_EXIT_CODE = 75;
const HOOKS = ['pre-commit', 'pre-push'] as const;

function defaultDbPath(): string {
  return process.env.OBSERVATORY_DB || path.join(os.homedir(), '.observatory', 'observatory.sqlite');
}

/** Süreç yaşıyor mu? (sinyal göndermeden yalnızca varlık denetimi) */
function isPidAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err: any) {
    // EPERM: süreç var ama başka kullanıcıya ait — yine de canlı say.
    return err?.code === 'EPERM';
  }
}

export function gitRoot(repoPath: string): string {
  try {
    const top = execFileSync('git', ['rev-parse', '--show-toplevel'], {
      cwd: repoPath,
      encoding: 'utf8',
      timeout: 5000,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'ignore']
    }).trim();
    // Windows'ta git ileri eğik çizgi döndürür; lease anahtarı kanonik biçimde tutulur.
    return canonicalRepoPath(top);
  } catch (err: any) {
    throw new Error(`Git deposu değil (${repoPath}): ${err.message}`);
  }
}

/**
 * Commit/push anında repo lease'ini denetler.
 *
 * Kural: aynı repoda Observatory görevi yazıyorsa ve süreci hâlâ yaşıyorsa commit reddedilir.
 * TTL'i dolmuş (quarantined) lease sahiplik devri sayılmaz: süreç ölüyse yalnızca uyarır.
 * Her hata fail-open: kapı asla commit'i kilitleyemez hale gelmez.
 */
export function evaluateLeaseGate(options: {
  repoPath: string;
  store?: SqliteStore;
  env?: NodeJS.ProcessEnv;
  pidAlive?: (pid: number) => boolean;
}): LeaseGateResult {
  const env = options.env || process.env;
  const pidAlive = options.pidAlive || isPidAlive;
  const repoPath = canonicalRepoPath(options.repoPath);

  if (env.OBSERVATORY_LEASE_GATE === 'off') {
    return { decision: 'allow', repoPath, reason: 'Kapı kapalı (OBSERVATORY_LEASE_GATE=off).', writer: null, writerAlive: false, degraded: false };
  }
  if (env.OBSERVATORY_LEASE_BYPASS === '1') {
    return { decision: 'allow', repoPath, reason: 'Açık atlama (OBSERVATORY_LEASE_BYPASS=1).', writer: null, writerAlive: false, degraded: false };
  }

  let store = options.store;
  let ownsStore = false;
  try {
    if (!store) {
      const dbPath = defaultDbPath();
      if (!fs.existsSync(dbPath)) {
        return { decision: 'allow', repoPath, reason: 'Observatory veritabanı yok; kapı atlandı.', writer: null, writerAlive: false, degraded: false };
      }
      store = new SqliteStore(dbPath);
      ownsStore = true;
    }

    const writer = store.getRepoWriterLease(repoPath);
    if (!writer) {
      return { decision: 'allow', repoPath, reason: 'Bu repoda aktif yazma lease yok.', writer: null, writerAlive: false, degraded: false };
    }

    const pid = store.getTaskPid(writer.taskId);
    const alive = pid ? pidAlive(pid) : false;

    // Lease sahibi ajanın kendi commit'i engellenmez: runner sürece kimliği env ile taşır.
    if (env.OBSERVATORY_LEASE_ID === writer.leaseId || env.OBSERVATORY_TASK_ID === writer.taskId) {
      return { decision: 'allow', repoPath, reason: `Lease sahibi süreç (${writer.taskId}); kendi yazımı.`, writer, writerAlive: alive, degraded: false };
    }

    if (writer.status === 'quarantined') {
      return {
        decision: 'warn',
        repoPath,
        reason: `Lease TTL'i doldu (görev ${writer.taskId}, ${writer.agent}). Sahiplik devredilmedi; süreç ${alive ? 'hâlâ yaşıyor' : 'ölü görünüyor'}.`,
        writer,
        writerAlive: alive,
        degraded: false
      };
    }

    if (alive) {
      return {
        decision: 'block',
        repoPath,
        reason: `Bu repoda Observatory görevi yazıyor: ${writer.agent} / ${writer.taskId} (pid ${pid}).`,
        writer,
        writerAlive: true,
        degraded: false
      };
    }

    return {
      decision: 'warn',
      repoPath,
      reason: `Lease kaydı var ama süreç yok (görev ${writer.taskId}). Kayıt temizlenmemiş olabilir.`,
      writer,
      writerAlive: false,
      degraded: false
    };
  } catch (err: any) {
    return {
      decision: 'allow',
      repoPath,
      reason: `Kapı denetlenemedi, izin verildi: ${err.message}`,
      writer: null,
      writerAlive: false,
      degraded: true
    };
  } finally {
    if (ownsStore) {
      try {
        store?.close();
      } catch (closeErr: any) {
        process.stderr.write(`[LeaseGate] Veritabanı kapatılamadı: ${closeErr.message}\n`);
      }
    }
  }
}

function hookScript(observatoryCommand: string): string {
  return [
    '#!/bin/sh',
    HOOK_MARKER,
    '# Observatory repo lease kapısı: aynı repoda başka bir ajan yazarken commit/push engellenir.',
    '# Atlama: OBSERVATORY_LEASE_BYPASS=1 git commit ...   Kapatma: OBSERVATORY_LEASE_GATE=off',
    'hook_dir=$(dirname "$0")',
    'chained="$hook_dir/$(basename "$0").pre-lease-gate"',
    '# Var olan kanca silinmez, önce o çalışır. Windows/MSYS "test -x" güvenilir olmadığı için',
    '# dosya varlığına ve shebang satırına bakılır.',
    'if [ -f "$chained" ]; then',
    '  case "$(head -c 2 "$chained" 2>/dev/null)" in',
    "    '#!') sh \"$chained\" \"$@\" ;;",
    '    *) "$chained" "$@" ;;',
    '  esac',
    '  rc=$?',
    '  if [ "$rc" -ne 0 ]; then exit "$rc"; fi',
    'fi',
    `${observatoryCommand} lease-gate --hook`,
    'rc=$?',
    `if [ "$rc" -eq ${BLOCK_EXIT_CODE} ]; then exit 1; fi`,
    'if [ "$rc" -ne 0 ]; then',
    '  echo "[lease-gate] UYARI: kapı çalıştırılamadı (kod $rc), izin verildi. Onarım: observatory lease-gate --install" >&2',
    'fi',
    'exit 0',
    ''
  ].join('\n');
}

/** Kancanın çağıracağı komut: repo içindeki launcher varsa node ile, yoksa global `observatory`. */
export function defaultHookCommand(): string {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const launcher = path.resolve(here, '..', '..', 'bin', 'observatory.js');
  if (fs.existsSync(launcher)) return `node "${launcher}"`;
  return 'observatory';
}

export interface InstallResult {
  repoPath: string;
  installed: string[];
  backedUp: string[];
  skipped: string[];
}

/**
 * pre-commit ve pre-push kancalarını kurar. Var olan kanca silinmez:
 * `<ad>.pre-lease-gate` olarak yedeklenir ve yeni kanca onu zincirler.
 */
export function installLeaseHooks(repoPath: string, observatoryCommand: string = defaultHookCommand()): InstallResult {
  const root = gitRoot(repoPath);
  // `.git` bir dizin değil dosya olabilir (worktree/submodule): kanca yolu git'ten sorulur.
  const hooksDir = execFileSync('git', ['rev-parse', '--git-path', 'hooks'], {
    cwd: root,
    encoding: 'utf8',
    timeout: 5000,
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'ignore']
  }).trim();
  const resolvedHooks = path.resolve(root, hooksDir);
  fs.mkdirSync(resolvedHooks, { recursive: true });

  const result: InstallResult = { repoPath: root, installed: [], backedUp: [], skipped: [] };
  const script = hookScript(observatoryCommand);

  for (const name of HOOKS) {
    const target = path.join(resolvedHooks, name);
    if (fs.existsSync(target)) {
      const current = fs.readFileSync(target, 'utf8');
      if (current.includes(HOOK_MARKER)) {
        fs.writeFileSync(target, script, { mode: 0o755 });
        result.installed.push(name);
        continue;
      }
      const backup = `${target}.pre-lease-gate`;
      if (fs.existsSync(backup)) {
        // Kullanıcı kancası daha önce yedeklenmiş: üzerine yazma, yalnızca raporla.
        result.skipped.push(`${name} (yedek zaten var: ${path.basename(backup)})`);
        continue;
      }
      fs.renameSync(target, backup);
      result.backedUp.push(name);
    }
    fs.writeFileSync(target, script, { mode: 0o755 });
    try {
      fs.chmodSync(target, 0o755);
    } catch (chmodErr: any) {
      process.stderr.write(`[LeaseGate] chmod uyarısı (${name}): ${chmodErr.message}\n`);
    }
    result.installed.push(name);
  }
  return result;
}
