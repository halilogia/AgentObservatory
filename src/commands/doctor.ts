// observatory doctor [--live]: hangi ajan kurulu, sürümü ne, (--live) gerçekten yanıt veriyor mu?
import fs from 'node:fs';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { resolveBinary } from '../core/paths.ts';
import { classifyFailure } from '../core/failure.ts';

const ENGINES = ['claude', 'codex', 'agy', 'opencode', 'freebuff', 'commandcode', 'cline', 'copilot'] as const;

const NPM_PACKAGES: Partial<Record<(typeof ENGINES)[number], string>> = {
  codex: '@openai/codex',
  claude: '@anthropic-ai/claude-code',
  opencode: 'opencode-ai',
};

async function fetchLatestNpmVersion(pkg: string): Promise<string | null> {
  try {
    const res = await fetch(`https://registry.npmjs.org/${encodeURIComponent(pkg)}/latest`, {
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { version?: string };
    return typeof json.version === 'string' ? json.version : null;
  } catch {
    return null;
  }
}

function isNewerVersion(installedRaw: string, latest: string): boolean {
  const m = installedRaw.match(/(\d+)\.(\d+)\.(\d+)/);
  const l = latest.match(/(\d+)\.(\d+)\.(\d+)/);
  if (!m || !l) return false;
  for (let i = 1; i <= 3; i++) {
    const a = Number(m[i]), b = Number(l[i]);
    if (b > a) return true;
    if (b < a) return false;
  }
  return false;
}

function versionOf(exe: string): string {
  // .cmd/.bat kabuk, .js/.mjs/.cjs dosyaları ise Node ile çalıştırılır
  const viaShell = /\.(cmd|bat)$/i.test(exe);
  const viaNode = /\.(m?js|cjs)$/i.test(exe);
  // kabukta yol boşluk içerebilir: tırnakla
  const r = viaNode
    ? spawnSync(process.execPath, [exe, '--version'], { encoding: 'utf8', timeout: 20000, windowsHide: true })
    : viaShell
      ? spawnSync(`"${exe}" --version`, { encoding: 'utf8', timeout: 20000, shell: true, windowsHide: true })
      : spawnSync(exe, ['--version'], { encoding: 'utf8', timeout: 20000, windowsHide: true });
  if (r.error) return `çalıştırılamadı: ${r.error.message}`;
  return ((r.stdout || '') + (r.stderr || '')).trim().split('\n')[0] || '(sürüm çıktısı yok)';
}

export async function runDoctor(args: string[]): Promise<void> {
  const live = args.includes('--live');
  const checkUpdates =
    args.includes('--updates') ||
    (!args.includes('--no-updates') &&
      process.env.OBSERVATORY_OFFLINE !== '1' &&
      process.env.NODE_ENV !== 'test');
  const rows: string[][] = [['Motor', 'Durum', 'Sürüm / not', 'Yol']];
  const found: string[] = [];

  for (const name of ENGINES) {
    const exe = resolveBinary(name);
    const exists = fs.existsSync(exe);
    if (!exists) {
      rows.push([name, 'YOK', 'bulunamadı (PATH adı kullanılacak)', exe]);
      continue;
    }
    found.push(name);
    rows.push([name, 'VAR', versionOf(exe), exe]);
  }

  if (checkUpdates) {
    await Promise.all(
      found.map(async (name) => {
        const pkg = NPM_PACKAGES[name as (typeof ENGINES)[number]];
        if (!pkg) return;
        const latest = await fetchLatestNpmVersion(pkg);
        if (!latest) return;
        const row = rows.find((r) => r[0] === name)!;
        row[2] = isNewerVersion(row[2], latest)
          ? `${row[2]} | ⬆ yeni: ${latest} (npm i -g ${pkg}@latest)`
          : `${row[2]} | ✓ güncel`;
      })
    );
  }

  if (live) {
    const { globalRunner } = await import('../runtime/agent_runner.ts');
    for (const name of found.filter((n) => ['claude', 'codex', 'agy', 'opencode', 'commandcode', 'cline', 'copilot'].includes(n))) {
      const row = rows.find((r) => r[0] === name)!;
      try {
        const res = await globalRunner.runTask({
          agent: name, prompt: 'Reply with exactly: OK', cwd: os.tmpdir(), timeoutSeconds: 120, sandbox: 'read-only'
        } as any);
        const ok = res.status === 'completed' && /\bOK\b/.test(res.assistantText || '');
        row[1] = ok ? 'ÇALIŞIYOR' : 'HATA';
        if (!ok) row[2] = `${row[2]} | ${res.status}: ${classifyFailure(res.assistantText || '').kind}`;
      } catch (err: any) {
        row[1] = 'HATA';
        row[2] = `${row[2]} | ${classifyFailure(err.message).kind}: ${String(err.message).slice(0, 80)}`;
      }
    }
  }

  const widths = rows[0].map((_, i) => Math.max(...rows.map((r) => r[i].length)));
  for (const r of rows) console.log(r.map((c, i) => c.padEnd(widths[i])).join('  '));
  if (!live) console.log('\nGerçek yanıt denemesi için: observatory doctor --live (kısa bir görev çalıştırır)');

  try {
    const { globalWorktreeManager } = await import('../runtime/worktree_manager.ts');
    const preview = globalWorktreeManager.reconcileOrphans({ dryRun: true });
    if (preview.totalFound > 0) {
      console.log(`\n⚠️  ${preview.totalFound} öksüz/yarım kalmış worktree tespit edildi (${preview.rescuedCount} kurtarılabilir görev).`);
      console.log(`   Düzeltmek ve kodları kurtarmak için: observatory fix`);
    }
  } catch {}
}
