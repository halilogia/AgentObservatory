import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import path from 'node:path';
import { validateCwd } from '../core/paths.ts';
import { globalFleetOrchestrator } from '../runtime/fleet_orchestrator.ts';
import { globalWorktreeManager } from '../runtime/worktree_manager.ts';
import { globalRepoLeaseManager } from '../runtime/repo_lease.ts';

/**
 * Registers fleet orchestration, worktree lifecycle, repo lease, and reconciliation tools.
 */
export function registerWorktreeTools(server: McpServer): void {
  // Tool 8: run_fleet
  server.tool(
    'run_fleet',
    'Executes a multi-agent fleet/swarm with Git worktree isolation, DAG task dependencies, and single-writer reconciliation merge.',
    {
      repo_path: z.string().describe('Repository root path where worktrees and agents will operate'),
      tasks: z.array(z.object({
        id: z.string().describe('Unique task identifier (e.g. "task-api", "task-ui")'),
        agent: z.enum(['claude', 'codex', 'agy']).describe('The target CLI agent'),
        prompt: z.string().describe('Task prompt or instruction'),
        depends_on: z.array(z.string()).optional().describe('List of task IDs this task depends on (DAG dependencies)'),
        effort: z.enum(['low', 'medium', 'high', 'xhigh', 'max']).optional().describe('Reasoning effort level'),
        model: z.string().optional().describe('Model override (e.g. sonnet, opus)'),
        timeout_seconds: z.number().optional().default(300).describe('Task timeout in seconds')
      })).describe('List of tasks to execute'),
      isolate_worktrees: z.boolean().optional().default(true).describe('Whether to run each task in an isolated Git worktree (default: true)'),
      auto_integrate: z.boolean().optional().default(true).describe('Whether to merge successful task branches into an integration candidate branch (default: true)'),
      verification_command: z.string().optional().describe('Optional verification command to run on integration branch (e.g. "npm run check")'),
      cleanup_on_success: z.boolean().optional().default(true).describe('Whether to clean up worktrees if all tasks succeed (default: true)'),
      max_concurrency: z.number().optional().default(4).describe('Maximum concurrent worker processes (default: 4)')
    },
    async ({ repo_path, tasks, isolate_worktrees, auto_integrate, verification_command, cleanup_on_success, max_concurrency }) => {
      try {
        const result = await globalFleetOrchestrator.runFleet({
          repoPath: repo_path,
          tasks: tasks.map((t) => ({
            id: t.id,
            agent: t.agent,
            prompt: t.prompt,
            dependsOn: t.depends_on,
            effort: t.effort,
            model: t.model,
            timeoutSeconds: t.timeout_seconds
          })),
          isolateWorktrees: isolate_worktrees,
          autoIntegrate: auto_integrate,
          integrationVerificationCommand: verification_command,
          cleanupWorktreesOnSuccess: cleanup_on_success,
          maxConcurrency: max_concurrency
        });

        const lines = [
          `### 🚀 Fleet Orchestration Raporu (\`${result.fleetId}\`)`,
          `- **Durum**: ${result.status === 'completed' ? '✅ Başarılı' : result.status === 'partial' ? '⚠️ Kısmi Başarılı' : '❌ Başarısız'}`,
          `- **Süre**: ${(result.durationMs / 1000).toFixed(1)}s · **Temel SHA**: \`${result.baseSha.slice(0, 8)}\``
        ];

        if (result.integrationBranch) {
          lines.push(`- **Entegrasyon Dalı**: \`${result.integrationBranch}\` ${result.integrationVerified ? '(✔ Doğrulandı)' : '(Doğrulama Yapılmadı / Başarısız)'}`);
        }

        if (result.conflictFiles && result.conflictFiles.length > 0) {
          lines.push(`\n> [!WARNING]\n> **Birleştirme Çakışmaları**: ${result.conflictFiles.map((f) => `\`${f}\``).join(', ')}`);
        }

        lines.push('\n#### Görev Dağılımı ve Sonuçları:');
        lines.push('| Görev ID | Ajan | Durum | Dal / Worktree | Çıktı / Hata |');
        lines.push('|---|---|---|---|---|');

        for (const [id, exec] of result.tasks.entries()) {
          const statusIcon = exec.status === 'completed' ? '✔' : exec.status === 'failed' ? '❌' : exec.status === 'skipped' ? '⏭' : '⏳';
          const branchInfo = exec.branch ? `\`${exec.branch}\`` : '-';
          const detail = exec.error ? `Hata: ${exec.error.slice(0, 50)}` : (exec.summary ? `Tamamlandı (${(exec.summary.durationMs / 1000).toFixed(1)}s)` : '-');
          lines.push(`| \`${id}\` | ${exec.definition.agent} | ${statusIcon} ${exec.status} | ${branchInfo} | ${detail} |`);
        }

        return { content: [{ type: 'text', text: lines.join('\n') }] };
      } catch (err: any) {
        return {
          isError: true,
          content: [{ type: 'text', text: `❌ Fleet çalıştırma hatası: ${err.message}` }]
        };
      }
    }
  );

  // Tool 9: list_worktrees
  server.tool(
    'list_worktrees',
    'Lists all active Git worktrees in a repository.',
    {
      repo_path: z.string().describe('Repository root path')
    },
    async ({ repo_path }) => {
      try {
        const validated = validateCwd(repo_path);
        const worktrees = globalWorktreeManager.listWorktrees(validated);
        if (worktrees.length === 0) {
          return { content: [{ type: 'text', text: 'Aktif worktree bulunamadı.' }] };
        }

        const lines = [
          `### 🌲 Aktif Git Worktree Listesi (${validated})`,
          '| Dizin | Dal | HEAD SHA | Kilitli |',
          '|---|---|---|---|'
        ];
        for (const wt of worktrees) {
          lines.push(`| \`${wt.worktreePath}\` | \`${wt.branch || '(detached)'}\` | \`${wt.headSha.slice(0, 8)}\` | ${wt.isLocked ? '🔒 Evet' : 'Hayır'} |`);
        }

        return { content: [{ type: 'text', text: lines.join('\n') }] };
      } catch (err: any) {
        return {
          isError: true,
          content: [{ type: 'text', text: `Worktree listeleme hatası: ${err.message}` }]
        };
      }
    }
  );

  // Tool 11: repo_status (lease + worktree görünümü)
  server.tool(
    'repo_status',
    'Shows the repo write lease (single writer), isolated worktree leases and active Git worktrees for a repository.',
    {
      repo_path: z.string().describe('Repository root path')
    },
    async ({ repo_path }) => {
      try {
        const validated = validateCwd(repo_path);
        const status = globalRepoLeaseManager.repoStatus(validated);
        const lines = [
          `### 🧭 Repo Durumu (${status.repoPath})`,
          `- Git deposu: ${status.isGit ? 'evet' : 'hayır'}`,
          `- Yerinde yazma sahibi: ${status.writer ? `\`${status.writer.taskId}\` (${status.writer.agent}, ${status.writer.status})` : 'yok'}`
        ];
        if (status.leases.length) {
          lines.push('', '| Lease | Görev | Ajan | Mod | Durum | Worktree |', '|---|---|---|---|---|---|');
          for (const l of status.leases) {
            lines.push(`| \`${l.leaseId.slice(0, 14)}…\` | \`${l.taskId}\` | ${l.agent} | ${l.mode} | ${l.status} | ${l.worktreePath ? `\`${l.worktreePath}\`` : '-'} |`);
          }
        }
        if (status.worktrees.length) {
          lines.push('', '| Worktree | Dal | HEAD |', '|---|---|---|');
          for (const wt of status.worktrees) {
            lines.push(`| \`${wt.worktreePath}\` | \`${wt.branch || '(detached)'}\` | \`${wt.headSha.slice(0, 8)}\` |`);
          }
        }
        return { content: [{ type: 'text', text: lines.join('\n') }] };
      } catch (err: any) {
        return { isError: true, content: [{ type: 'text', text: `Repo durumu okunamadı: ${err.message}` }] };
      }
    }
  );

  // Tool 12: release_repo_lease (karantinadaki lease'i elle kapat)
  server.tool(
    'release_repo_lease',
    'Releases a repo lease by lease_id. Stale (quarantined) leases are never auto-transferred; this is the explicit human step.',
    {
      lease_id: z.string().describe('Lease ID from repo_status'),
      reason: z.string().optional().describe('Optional release reason')
    },
    async ({ lease_id, reason }) => {
      try {
        const released = globalRepoLeaseManager.releaseStale(lease_id, reason || 'elle kapatıldı');
        if (!released) return { isError: true, content: [{ type: 'text', text: `Lease bulunamadı: ${lease_id}` }] };
        return { content: [{ type: 'text', text: `Lease kapatıldı: \`${released.leaseId}\` (${released.status})` }] };
      } catch (err: any) {
        return { isError: true, content: [{ type: 'text', text: `Lease kapatma hatası: ${err.message}` }] };
      }
    }
  );

  // Tool 13: accept_worktree (test kapısı + açık onay; otomatik merge yok)
  server.tool(
    'accept_worktree',
    'Runs the verification command in a disposable gate worktree and merges the branch only if it passes. Requires confirm=true; never merges automatically.',
    {
      repo_path: z.string().describe('Repository root path'),
      source_branch: z.string().describe('Branch created for the isolated task'),
      target_branch: z.string().optional().describe('Target branch (default: current branch)'),
      verification_command: z.string().describe('Command that must succeed before merging'),
      confirm: z.boolean().describe('Explicit approval to merge into the target branch'),
      timeout_seconds: z.number().optional().default(120).describe('Verification timeout in seconds')
    },
    async ({ repo_path, source_branch, target_branch, verification_command, confirm, timeout_seconds }) => {
      try {
        const root = validateCwd(repo_path);
        if (confirm !== true) {
          return { isError: true, content: [{ type: 'text', text: 'Kabul için confirm=true gerekir; otomatik merge yapılmaz.' }] };
        }
        const result = globalWorktreeManager.acceptBranch({
          repoPath: root,
          sourceBranch: source_branch,
          targetBranch: target_branch,
          verificationCommand: verification_command,
          timeoutMs: (timeout_seconds || 120) * 1000
        });
        const text = result.accepted
          ? `✅ Kabul edildi: \`${source_branch}\` → \`${target_branch || '(mevcut dal)'}\``
          : `❌ Kabul edilmedi: ${result.error || 'bilinmeyen hata'}${result.conflictFiles?.length ? `\nÇakışan dosyalar: ${result.conflictFiles.join(', ')}` : ''}`;
        return { isError: !result.accepted, content: [{ type: 'text', text }], structuredContent: result as unknown as Record<string, unknown> };
      } catch (err: any) {
        return { isError: true, content: [{ type: 'text', text: `Kabul hatası: ${err.message}` }] };
      }
    }
  );

  // Tool 10: cleanup_worktree
  server.tool(
    'cleanup_worktree',
    'Safely removes a Git worktree directory and prunes worktree tracking.',
    {
      repo_path: z.string().describe('Repository root path'),
      worktree_path: z.string().describe('Worktree path to remove'),
      force: z.boolean().optional().default(true).describe('Force remove uncommitted changes (default: true)')
    },
    async ({ repo_path, worktree_path, force }) => {
      try {
        const root = validateCwd(repo_path);
        globalWorktreeManager.removeWorktree(root, worktree_path, force);
        return {
          content: [{ type: 'text', text: `Worktree başarıyla temizlendi: \`${worktree_path}\`` }]
        };
      } catch (err: any) {
        return {
          isError: true,
          content: [{ type: 'text', text: `Worktree temizleme hatası: ${err.message}` }]
        };
      }
    }
  );

  // Tool 10b: reconcile_worktrees (Auto-Fixer: orphan worktree detection, rescue & cleanup)
  server.tool(
    'reconcile_worktrees',
    'Scans for orphaned or abandoned agent worktrees, automatically rescues uncommitted changes to safe rescue branches, removes stale worktree directories, and prunes git tracking.',
    {
      root_path: z.string().optional().describe('Optional repository root or directory containing .observatory-worktrees to scan (defaults to auto-discovering all known project areas)'),
      dry_run: z.boolean().optional().default(false).describe('If true, simulates reconciliation without making commits or deleting directories'),
      auto_rescue: z.boolean().optional().default(true).describe('If true, commits uncommitted changes to a rescue branch before removing worktree (default: true)'),
      force: z.boolean().optional().default(false).describe('If true, force reconciles even if active leases are found')
    },
    async ({ root_path, dry_run, auto_rescue, force }) => {
      try {
        const roots = root_path ? [validateCwd(root_path)] : undefined;
        const summary = globalWorktreeManager.reconcileOrphans({
          roots,
          dryRun: dry_run,
          autoRescue: auto_rescue !== false,
          force
        });

        const lines = [
          `## Worktree Mutabakat Raporu (${dry_run ? 'DRY-RUN' : 'TAMAMLANDI'})`,
          `- Toplam bulunan öksüz worktree: **${summary.totalFound}**`,
          `- Kurtarılan görevler: **${summary.rescuedCount}**`,
          `- Temizlenen temiz worktree: **${summary.cleanedCount}**`,
          `- Silinen geçersiz/ölü worktree: **${summary.deadPurgedCount}**`,
          `- Hata sayısı: **${summary.errorsCount}**`,
          ''
        ];

        if (summary.items.length > 0) {
          lines.push('### Detaylar:');
          for (const it of summary.items) {
            const name = path.basename(it.worktreePath);
            if (it.action === 'rescued_and_removed' || it.action === 'dry_run_rescued') {
              const tag = it.action === 'dry_run_rescued' ? '[KURTARILACAK]' : '[KURTARILDI]';
              lines.push(`- **${tag}** \`${name}\` → Repo: \`${it.repoPath}\` | Kurtarma Dalı: \`${it.rescueBranch}\` (${it.uncommittedFilesCount} dosya güvene alındı)`);
            } else if (it.action === 'removed_clean' || it.action === 'dry_run_clean') {
              const tag = it.action === 'dry_run_clean' ? '[TEMİZLENECEK]' : '[TEMİZLENDİ]';
              lines.push(`- **${tag}** \`${name}\` (temiz worktree kaldırıldı)`);
            } else if (it.action === 'purged_dead' || it.action === 'dry_run_dead') {
              const tag = it.action === 'dry_run_dead' ? '[SİLİNECEK (GEÇERSİZ)]' : '[SİLİNDİ (GEÇERSİZ)]';
              lines.push(`- **${tag}** \`${name}\` (geçersiz/bağsız dizin temizlendi)`);
            } else if (it.action === 'skipped_active') {
              lines.push(`- **[ATLANDI (AKTİF)]** \`${name}\` (aktif lease devam ediyor)`);
            } else if (it.action === 'error') {
              lines.push(`- **[HATA]** \`${name}\`: ${it.error}`);
            }
          }
        } else {
          lines.push('Hiçbir öksüz worktree bulunamadı. Çalışma alanı tertemiz.');
        }

        return {
          content: [{ type: 'text', text: lines.join('\n') }]
        };
      } catch (err: any) {
        return {
          isError: true,
          content: [{ type: 'text', text: `Worktree mutabakat hatası: ${err.message}` }]
        };
      }
    }
  );
}
