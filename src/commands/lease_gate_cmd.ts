import path from 'node:path';
import { BLOCK_EXIT_CODE, evaluateLeaseGate, installLeaseHooks, gitRoot, defaultHookCommand } from '../runtime/lease_gate.ts';

function flagValue(args: string[], name: string): string | undefined {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : undefined;
}

/**
 * `observatory lease-gate [--hook|--status|--install] [--repo <yol>] [--json]`
 *
 * --hook    : git kancasının çağırdığı mod; ihlalde BLOCK_EXIT_CODE döner (fail-open hatalarda 0).
 * --status  : kararı yazdırır, hiçbir şeyi engellemez.
 * --install : pre-commit + pre-push kancalarını kurar (var olanı yedekleyip zincirler).
 */
export function runLeaseGate(args: string[]): void {
  const repoArg = flagValue(args, '--repo');
  const json = args.includes('--json');
  const mode = args.includes('--install') ? 'install' : args.includes('--status') ? 'status' : 'hook';
  const repoPath = path.resolve(repoArg || process.cwd());

  if (mode === 'install') {
    try {
      const result = installLeaseHooks(repoPath, defaultHookCommand());
      if (json) {
        console.log(JSON.stringify(result, null, 2));
        return;
      }
      console.log(`Repo: ${result.repoPath}`);
      console.log(`Kurulan kancalar: ${result.installed.join(', ') || '(yok)'}`);
      if (result.backedUp.length) console.log(`Yedeklenen kancalar: ${result.backedUp.map((n) => n + '.pre-lease-gate').join(', ')}`);
      if (result.skipped.length) console.log(`Atlananlar: ${result.skipped.join(', ')}`);
      console.log('Atlama: OBSERVATORY_LEASE_BYPASS=1 git commit ...   Kapatma: OBSERVATORY_LEASE_GATE=off');
    } catch (err: any) {
      console.error(`Kanca kurulamadı: ${err.message}`);
      process.exitCode = 1;
    }
    return;
  }

  let root: string;
  try {
    root = gitRoot(repoPath);
  } catch (err: any) {
    // Depo değilse kapı uygulanmaz: commit zaten git tarafından reddedilir.
    if (mode === 'hook') return;
    console.error(err.message);
    process.exitCode = 1;
    return;
  }

  const result = evaluateLeaseGate({ repoPath: root });

  if (json) {
    console.log(JSON.stringify(result, null, 2));
    if (mode === 'hook' && result.decision === 'block') process.exitCode = BLOCK_EXIT_CODE;
    return;
  }

  const label = result.decision === 'block' ? 'ENGELLENDİ' : result.decision === 'warn' ? 'UYARI' : 'SERBEST';
  const line = `[lease-gate] ${label}: ${result.reason}`;
  if (result.decision === 'allow') {
    if (mode === 'status') console.log(line);
    return;
  }
  console.error(line);
  if (result.writer) {
    console.error(`  sahip: ${result.writer.agent} / ${result.writer.taskId} (${result.writer.mode})`);
    console.error(`  worktree: ${result.writer.worktreePath || '-'}`);
  }
  if (result.decision === 'block') {
    console.error('  Bekle ya da bilinçli atla: OBSERVATORY_LEASE_BYPASS=1 git commit ...');
    console.error('  Lease durumu: observatory lease-gate --status');
    if (mode === 'hook') process.exitCode = BLOCK_EXIT_CODE;
  }
}
