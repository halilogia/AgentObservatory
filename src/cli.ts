import { globalRunner } from './runtime/agent_runner.ts';
import path from 'node:path';
import { globalStore } from './core/event_store.ts';
import { TerminalUI, paint, showSessionPicker, handlePickerKey, inspectTask, resetViewMode } from './ui/tui.ts';

const args = process.argv.slice(2);
const command = args[0] || 'watch';

// `sessions` komutu için raw mode girdi: 1-9 seç, S listeye dön, C canlı akış, Q/Esc çıkış.
function startPickerInput(): void {
  const stdin = process.stdin;
  if (!stdin.isTTY) {
    console.log(paint('gray', '(Etkileşimli giriş için TTY gerekli; çıkılıyor. Tek görev için: observatory inspect <taskId>)'));
    process.exit(0);
  }
  stdin.setRawMode(true);
  stdin.resume();
  const release = (): void => {
    stdin.off('data', onKey);
    try {
      stdin.setRawMode(false);
    } catch {}
    stdin.pause();
  };
  const onKey = (chunk: Buffer | string): void => {
    const key = chunk.toString();
    if (key === '\u0003' || key === 'q' || key === 'Q') {
      release();
      process.exit(0);
    }
    const action = handlePickerKey(key);
    if (action === 'handled') return;
    if (action === 'live' || key === 'c' || key === 'C') {
      release();
      resetViewMode();
      new TerminalUI(globalStore).startWatchMode(300, true);
    } else if (key === 's' || key === 'S') {
      showSessionPicker();
    }
  };
  stdin.on('data', onKey);
}

async function main(): Promise<void> {
  if (['mcp', 'watch', 'tree', 'daemon', 'web'].includes(command)) {
    (await import('./commands/cleanup.ts')).startAutoCleanup();
  }
  if (command === 'run') {
    const agent = args[1];
    const rest = args.slice(2);
    const take = (flag: string): string | undefined => {
      const i = rest.indexOf(flag);
      if (i < 0) return undefined;
      const value = rest[i + 1];
      if (!value || value.startsWith('--')) {
        rest.splice(i, 1);
        return undefined;
      }
      rest.splice(i, 2);
      return value;
    };
    const cwdFlag = take('--cwd');
    const timeoutFlag = take('--timeout');
    const leaseFlag = take('--lease');
    const modelFlag = take('--model');
    const effortFlag = take('--effort');
    const readOnly = rest.includes('--read-only') && rest.splice(rest.indexOf('--read-only'), 1).length > 0;
    const sep = rest.indexOf('--');
    if (sep >= 0) rest.splice(sep, 1);
    const prompt = rest.join(' ').trim();

    if (!agent || !prompt) {
      console.error(paint('red', 'Kullanım: observatory run <claude|codex|agy|opencode|commandcode|cline|lmstudio> [--cwd <yol>] [--timeout <sn>] [--read-only] [--lease auto|in_place|worktree|read_only|off] -- "<prompt>"'));
      process.exit(1);
    }

    const tui = new TerminalUI(globalStore);
    tui.start();

    try {
      const result = await globalRunner.runTask({
        agent,
        prompt,
        cwd: cwdFlag ? path.resolve(cwdFlag) : process.cwd(),
        timeoutSeconds: Number(timeoutFlag) > 0 ? Number(timeoutFlag) : 300,
        sandbox: readOnly ? 'read-only' : 'workspace-write',
        model: modelFlag,
        effort: effortFlag,
        repoLease: leaseFlag as any
      });
      console.log('\n' + paint('bold', 'Nihai Yanıt:'));
      console.log(result.assistantText || '(Boş)');
      process.exit(result.status === 'completed' ? 0 : 1);
    } catch (err: any) {
      console.error(paint('red', `\nHata: ${err.message}`));
      process.exit(1);
    }
  } else if (command === 'watch') {
    const isHistory = args.includes('--history') || args.includes('--all');
    const tui = new TerminalUI(globalStore);
    tui.startWatchMode(300, !isHistory);
    console.log(paint('gray', isHistory ? 'Tüm geçmiş olaylar ve canlı akış dinleniyor...' : 'Temiz oturum: Sadece yeni gelen canlı olaylar dinleniyor (Geçmiş için --history/--all veya [H] tuşu)...'));
  } else if (command === 'tree') {
    const { runTree } = await import('./ui/tree.ts');
    runTree(args.slice(1));
  } else if (command === 'sessions') {
    const tasks = showSessionPicker();
    if (tasks.length === 0) process.exit(0);
    startPickerInput();
  } else if (command === 'inspect') {
    const taskId = args[1];
    if (!taskId) {
      console.error(paint('red', 'Kullanım: observatory inspect <taskId>'));
      process.exit(1);
    }
    inspectTask(taskId);
    process.exit(0);
  } else if (command === 'wait') {
    const taskId = args[1];
    const timeoutSec = Number(args[2]) || 1800;
    if (!taskId) {
      console.error(paint('red', 'Kullanım: observatory wait <taskId> [timeout_seconds]'));
      process.exit(1);
    }
    const start = Date.now();
    while (true) {
      const summary = globalStore.getTask(taskId);
      if (summary && (summary.status === 'completed' || summary.status === 'failed' || summary.status === 'cancelled')) {
        const dur = summary.durationMs ? ((summary.durationMs / 1000).toFixed(1) + 's') : '0s';
        console.log(`[Observatory] Task ${taskId} ${summary.status} in ${dur} (Ajan: ${summary.agent})`);
        if (summary.error) console.error(paint('red', `Hata: ${summary.error}`));
        if (summary.assistantText) console.log(summary.assistantText.trim());
        process.exit(summary.status === 'completed' ? 0 : 1);
      }
      if ((Date.now() - start) / 1000 > timeoutSec) {
        console.error(paint('red', `[Observatory] Zaman aşımı (${timeoutSec}s): Görev ${taskId} bitmedi.`));
        process.exit(2);
      }
      await new Promise(r => setTimeout(r, 1000));
    }
  } else if (command === 'mcp') {
    const { startMcpServer } = await import('./mcp/mcp_server.ts');
    await startMcpServer();
  } else if (command === 'web') {
    const { runWebCommand } = await import('./commands/web_bridge.ts');
    if (!(await runWebCommand(args.slice(1)))) {
      console.error(paint('yellow', 'Web modülü bulunamadı. Observatory TUI ve çekirdek CLI bağımsız çalışmaya devam ediyor.'));
      process.exit(1);
    }
  } else if (command === 'ingest') {
    const { runIngest } = await import('./ingest/index.ts');
    await runIngest(args.slice(1));
  } else if (command === 'chat' || command === 'repl') {
    const rest = args.slice(1);
    const valueFlags = ['--skin', '--agent', '--model', '--cwd', '--lease', '--timeout', '--effort'];
    const positional = rest.filter((a, i) => !a.startsWith('--') && !valueFlags.includes(rest[i - 1]));
    const wantTranscript = rest.includes('--transcript') || rest.includes('--follow') || positional.length > 0;
    const interactive = !!process.stdin.isTTY && !!process.stdout.isTTY;
    const wantPlain = rest.includes('--plain') || rest.includes('--repl') || command === 'repl';
    if (!wantTranscript && interactive && !wantPlain) {
      const { parseState } = await import('./ui/chat_repl.ts');
      const { runCliTui } = await import('./ui/cli_tui.ts');
      await runCliTui(parseState(rest));
    } else if (interactive || wantPlain) {
      const { runChatRepl } = await import('./ui/chat_repl.ts');
      await runChatRepl(rest.filter((a) => a !== '--repl'));
    } else {
      const { runChat } = await import('./ui/transcript.ts');
      await runChat(rest.filter((a) => a !== '--transcript'));
    }
  } else if (command === 'doctor') {
    const { runDoctor } = await import('./commands/doctor.ts');
    await runDoctor(args.slice(1));
    process.exit(0);
  } else if (command === 'lease-gate') {
    const { runLeaseGate } = await import('./commands/lease_gate_cmd.ts');
    runLeaseGate(args.slice(1));
    process.exit(process.exitCode || 0);
  } else if (command === 'serve') {
    const { startServer } = await import('./commands/serve.ts');
    const pIdx = args.indexOf('--port');
    const port = pIdx >= 0 ? Number(args[pIdx + 1]) : Number(process.env.OBSERVATORY_PORT) || 8787;
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      console.error(paint('red', 'Kullanım: observatory serve [--port <1-65535>]'));
      process.exit(1);
    }
    startServer({ port });
    console.log(paint('gray', `Observatory API: http://127.0.0.1:${port}  (/health, /tasks, /events, /stream)`));
  } else if (command === 'accounts' || command === 'account') {
    const { globalAccountPool } = await import('./core/account_pool.ts');
    const sub = args[1] || 'list';
    const agentArg = args[2] as 'agy' | 'claude' | undefined;
    const nameArg = args[3];
    const labelArg = args[4];
    if (sub === 'list') {
      const list = globalAccountPool.listAccounts(agentArg === 'agy' || agentArg === 'claude' ? agentArg : undefined);
      if (list.length === 0) {
        console.log(paint('yellow', 'Havuzda kayıtlı hesap yok. Kaydetmek için: observatory accounts save agy <ad>'));
        process.exit(0);
      }
      for (const a of list) {
        const activeTag = a.isActive ? paint('green', ' [AKTİF]') : '';
        const statusTag = a.isAvailable ? paint('green', 'uygun') : paint('yellow', `cooldown (${Math.ceil(a.remainingCooldownMs / 60000)} dk)`);
        console.log(`- ${paint('bold', a.agent)} / ${paint('bold', a.name)}${a.label ? ` (${a.label})` : ''}${activeTag} — ${statusTag}`);
      }
      process.exit(0);
    }
    if ((agentArg !== 'agy' && agentArg !== 'claude') || !nameArg) {
      console.error(paint('red', 'Kullanım: observatory accounts <list|save|switch|clear|remove> <agy|claude> <hesap_adı> [etiket]'));
      process.exit(1);
    }
    if (sub === 'save') {
      const saved = globalAccountPool.saveAccount(agentArg, nameArg, labelArg);
      console.log(paint('green', `✔ ${agentArg} hesabı "${saved.name}" havuza kaydedildi ve aktif yapıldı.`));
    } else if (sub === 'switch') {
      const switched = globalAccountPool.switchAccount(agentArg, nameArg);
      console.log(paint('green', `✔ ${agentArg} aktif hesabı "${switched.name}" olarak değiştirildi.`));
    } else if (sub === 'clear') {
      globalAccountPool.clearCooldown(agentArg, nameArg);
      console.log(paint('green', `✔ "${nameArg}" hesabının kota bekleme süresi sıfırlandı.`));
    } else if (sub === 'remove') {
      globalAccountPool.removeAccount(agentArg, nameArg);
      console.log(paint('green', `✔ "${nameArg}" hesabı havuzdan kaldırıldı.`));
    } else {
      console.error(paint('red', 'Kullanım: observatory accounts <list|save|switch|clear|remove> <agy|claude> <hesap_adı> [etiket]'));
      process.exit(1);
    }
    process.exit(0);
  } else if (command === 'daemon' || command === 'scheduler') {
    const { startSchedulerDaemon } = await import('./core/scheduled_tasks.ts');
    console.log(paint('green', '⏱️ Agent Observatory Background Scheduler Daemon started.'));
    console.log(paint('gray', 'Monitoring scheduled tasks every 10s... Press Ctrl+C to stop.'));
    startSchedulerDaemon();
    // Keep process alive indefinitely
    setInterval(() => {}, 60000);
  } else if (command === 'schedule') {
    const { runSchedule } = await import('./commands/schedule.ts');
    process.exit(await runSchedule(args.slice(1)));
  } else if (command === 'cleanup') {
    const { runCleanup } = await import('./commands/cleanup.ts');
    process.exit(runCleanup(args.slice(1)));
  } else if (command === 'fix' || command === 'reconcile') {
    const isDryRun = args.includes('--dry-run');
    const isForce = args.includes('--force');
    const rIdx = args.indexOf('--root');
    const rootArg = rIdx >= 0 ? args[rIdx + 1] : undefined;
    const roots = rootArg ? [path.resolve(rootArg)] : undefined;

    console.log(paint('bold', '🔭 Agent Observatory - Orphan Worktree Reconciler (Auto-Fixer)'));
    console.log(paint('gray', 'Öksüz ve yarım kalan ajan worktree\'leri taranıyor...'));
    if (isDryRun) {
      console.log(paint('yellow', '⚡ [DRY RUN] Herhangi bir disk değişikliği yapılmayacak, yalnızca ön izleme raporlanacak.\n'));
    } else {
      console.log('');
    }

    const { globalWorktreeManager } = await import('./runtime/worktree_manager.ts');
    const summary = globalWorktreeManager.reconcileOrphans({
      roots,
      dryRun: isDryRun,
      autoRescue: true,
      force: isForce
    });

    if (summary.scannedRoots.length > 0) {
      console.log(paint('bold', 'Taranan Dizinler:'));
      for (const r of summary.scannedRoots) {
        console.log(paint('gray', `  📁 ${r}`));
      }
      console.log('');
    }

    if (summary.totalFound === 0) {
      console.log(paint('green', '✔ Hiçbir öksüz worktree bulunamadı. Sistem tertemiz.'));
      process.exit(0);
    }

    console.log(`Bulunan öksüz worktree sayısı: ${paint('bold', String(summary.totalFound))}\n`);

    for (const item of summary.items) {
      const name = path.basename(item.worktreePath);
      if (item.action === 'rescued_and_removed' || item.action === 'dry_run_rescued') {
        const tag = item.action === 'dry_run_rescued' ? paint('yellow', '[KURTARILACAK]') : paint('green', '[KURTARILDI]');
        console.log(`${tag} ${paint('bold', name)}`);
        if (item.repoPath) console.log(`  Repo:        ${paint('cyan', item.repoPath)}`);
        if (item.rescueBranch) console.log(`  Kurtarma Dalı: ${paint('green', item.rescueBranch)}`);
        if (item.rescuedCommitSha) console.log(`  Commit SHA:   ${paint('gray', item.rescuedCommitSha.slice(0, 10))}`);
        console.log(`  Değişiklik:  ${paint('bold', String(item.uncommittedFilesCount))} dosyada yarım kalmış kod güvene alındı ve kilit kaldırıldı.`);
        if (item.uncommittedFiles && item.uncommittedFiles.length > 0) {
          for (const f of item.uncommittedFiles.slice(0, 8)) {
            console.log(paint('gray', `    + ${f}`));
          }
          if (item.uncommittedFiles.length > 8) {
            console.log(paint('gray', `    ... ve ${item.uncommittedFiles.length - 8} dosya daha`));
          }
        }
      } else if (item.action === 'removed_clean' || item.action === 'dry_run_clean') {
        const tag = item.action === 'dry_run_clean' ? paint('yellow', '[TEMİZLENECEK]') : paint('cyan', '[TEMİZLENDİ]');
        console.log(`${tag} ${paint('bold', name)} (temiz/değişiklik yok)`);
        if (item.repoPath) console.log(`  Repo: ${paint('gray', item.repoPath)}`);
        console.log(`  Worktree kilidi ve dizini kaldırıldı.`);
      } else if (item.action === 'purged_dead' || item.action === 'dry_run_dead') {
        const tag = item.action === 'dry_run_dead' ? paint('yellow', '[SİLİNECEK (GEÇERSİZ)]') : paint('gray', '[SİLİNDİ (GEÇERSİZ)]');
        console.log(`${tag} ${paint('bold', name)}`);
        console.log(`  Geçersiz veya silinmiş depoya bağlı öksüz dizin temizlendi.`);
      } else if (item.action === 'skipped_active') {
        console.log(`${paint('yellow', '[ATLANDI (AKTİF)]')} ${paint('bold', name)} - Aktif ajan lease'i var.`);
      } else if (item.action === 'error') {
        console.log(`${paint('red', '[HATA]')} ${paint('bold', name)}: ${item.error}`);
      }
      console.log('');
    }

    console.log(paint('bold', '────────────────────────────────────────────────────────────'));
    console.log(paint('bold', 'Özet:'));
    console.log(`  ✔ Kurtarılan görevler:        ${paint('green', String(summary.rescuedCount))}`);
    console.log(`  ✔ Temizlenen temiz worktree:  ${paint('cyan', String(summary.cleanedCount))}`);
    console.log(`  ✔ Silinen geçersiz worktree:  ${paint('gray', String(summary.deadPurgedCount))}`);
    if (summary.errorsCount > 0) {
      console.log(`  ❌ Hata oluşanlar:            ${paint('red', String(summary.errorsCount))}`);
    }
    console.log(paint('bold', '────────────────────────────────────────────────────────────'));

    process.exit(summary.errorsCount > 0 ? 1 : 0);
  } else {
    console.log(paint('bold', '🔭 Agent Observatory CLI (TypeScript)'));
    console.log('Kullanım:');
    console.log('  node --experimental-strip-types src/cli.ts run <agent> [--cwd <yol>] [--timeout <sn>] [--read-only] [--lease auto|in_place|worktree|read_only|off] -- "<prompt>" - Ajanı çalıştırır (lease + izolasyon dahil)');
    console.log('  node --experimental-strip-types src/cli.ts fix [--dry-run] [--root <yol>] - Öksüz worktree\'leri tespit eder, kodları kurtarır ve temizler (alias: reconcile)');
    console.log('  node --experimental-strip-types src/cli.ts watch                   - Canlı olay akışını izler');
    console.log('  node --experimental-strip-types src/cli.ts tree                    - Ağaç görünümünde görevleri izler');
    console.log('  node --experimental-strip-types src/cli.ts sessions                - Son oturumları listeler, seçileni inceler');
    console.log('  node --experimental-strip-types src/cli.ts inspect <taskId>        - Tek bir görevin tüm olaylarını gösterir');
    console.log('  node --experimental-strip-types src/cli.ts wait <taskId> [sn]      - Görevin tamamlanmasını bekler');
    console.log('  node --experimental-strip-types src/cli.ts mcp                     - Antigravity MCP sunucu modu');
    console.log('  node --experimental-strip-types src/cli.ts web [--port 8788]       - Sohbet arayüzü (model seçici: Claude Code, Codex, OpenCode, agy)');
    console.log('  node --experimental-strip-types src/cli.ts ingest [--follow] [--sources claude,codex,opencode,agy,commandcode,cline] [--backfill] - Elle başlatılan oturumları (Tier 3) olay deposuna ekler');
    console.log('  node --experimental-strip-types src/cli.ts chat                    - İnteraktif REPL (TTY): prompt döngüsü, /agent /model /cwd /lease /sessions');
    console.log('  node --experimental-strip-types src/cli.ts chat <taskId|latest> [--follow] [--skin X] - Oturum dökümünü ajanın CLI görünümünde gösterir (salt okunur)');
    console.log('  node --experimental-strip-types src/cli.ts doctor [--live]        - Kurulu ajanları ve (--live) gerçek yanıtı denetler');
    console.log('  node --experimental-strip-types src/cli.ts serve [--port 8787]     - Olayları HTTP + SSE ile yayınlar');
    console.log('  node --experimental-strip-types src/cli.ts daemon                  - Zamanlanmış görev arka plan zamanlayıcısını başlatır (alias: scheduler)');
    console.log('  node --experimental-strip-types src/cli.ts schedule <list|add|cancel> - Ajana ileri saatte iş verir (Windows Görev Zamanlayıcı ile kalıcı)');
    console.log('  node --experimental-strip-types src/cli.ts cleanup [--days 30] [--apply] - Eski ayrıntı kayıtlarını gösterir, --apply ile siler');
    console.log('  node --experimental-strip-types src/cli.ts accounts <list|save|switch|clear|remove> [agy|claude] [ad] - Çoklu hesap havuzu ve kota failover yönetimi');
    console.log('  node --experimental-strip-types src/cli.ts lease-gate [--status|--install] [--repo <yol>] - Commit/push anında repo lease kapısı (ham ajan çakışmalarını da kapsar)');
  }
}

main();
