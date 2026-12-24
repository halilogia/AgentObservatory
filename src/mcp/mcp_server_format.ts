import path from 'node:path';

export function formatTokens(n: any): string {
  const v = Number(n) || 0;
  return v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(v);
}

export const FILE_KEYS = ['file_path', 'path', 'TargetFile', 'filePath'];
export const WRITE_TOOL_RE = /(edit|write|patch|replace|create)/i;

export function normalizeFilePath(p: string): string {
  const raw = p.trim();
  if (!raw) return '';
  if (path.isAbsolute(raw)) {
    const rel = path.relative(process.cwd(), raw);
    if (rel && !rel.startsWith('..') && !path.isAbsolute(rel)) return rel.replace(/\\/g, '/');
    return path.basename(raw);
  }
  return raw.replace(/\\/g, '/').replace(/^\.\//, '');
}

export function formatTaskReport(summary: any, detailed: boolean = false): string {
  const report: string[] = [];
  const agent = String(summary.agent || 'unknown').toUpperCase();
  report.push(`### Agent Observatory Görev Raporu`);
  report.push(`- **Ajan**: \`${agent}\`${summary.model ? ` (${summary.model})` : ''}`);
  const statusText = summary.status === 'completed' ? 'Başarılı' : summary.status;
  const durationText = `${((Number(summary.durationMs) || 0) / 1000).toFixed(1)}s`;
  report.push(`- **Durum**: ${statusText} · **Süre**: ${durationText}`);
  let ids = `- **Görev ID**: \`${summary.taskId}\``;
  if (summary.sessionId) {
    ids += ` · **Oturum**: \`${summary.sessionId}\``;
  }
  report.push(ids);

  // Çağıran, değişikliği ana klasörde aramasın
  if (/[\\/]\.agent-observatory[\\/]worktrees[\\/]/.test(String(summary.cwd ?? ''))) {
    report.push(`- **Ayrı çalışma kopyası**: \`${summary.cwd}\` (değişiklikler ana klasörde değil; \`accept_worktree\` ile birleştir)`);
  }

  if (summary.usage && summary.usage.totalTokens > 0) {
    const u = summary.usage;
    report.push(`- **Token**: Girdi: ${formatTokens(u.inputTokens)} · Önbellek: ${formatTokens(u.cachedTokens)} · Çıktı: ${formatTokens(u.outputTokens)} · Akıl Yürütme: ${formatTokens(u.reasoningTokens)}`);
  }

  const tools: any[] = Array.isArray(summary.toolsUsed) ? summary.toolsUsed : [];
  if (tools.length > 0) {
    if (detailed) {
      report.push(`\n#### Yürütülen Araçlar / Komutlar:`);
      for (const t of tools) {
        report.push(`- **${t.name}**: \`${JSON.stringify(t.input || {}).slice(0, 100)}\``);
      }
    } else {
      const counts = new Map<string, number>();
      const files = new Set<string>();
      for (const t of tools) {
        const name = String(t.name || 'unknown');
        counts.set(name, (counts.get(name) || 0) + 1);
        if (WRITE_TOOL_RE.test(name) && t.input && typeof t.input === 'object') {
          for (const key of FILE_KEYS) {
            const val = t.input[key];
            if (typeof val === 'string') {
              const norm = normalizeFilePath(val);
              if (norm) files.add(norm);
            }
          }
        }
      }
      const countsSummary = [...counts.entries()].map(([n, c]) => `${n}: ${c}`).join(', ');
      report.push(`- **Araç Çağrıları**: ${tools.length} adet (${countsSummary})`);
      if (files.size > 0) {
        report.push(`- **Değiştirilen Dosyalar**: ${[...files].map(f => `\`${f}\``).join(', ')}`);
      }
    }
  }

  let text: string = summary.assistantText || '';
  if (!detailed && text.length > 3500) {
    const omitted = text.length - 2500;
    text = `${text.slice(0, 1500)}\n\n... [${omitted} karakter atlandı; tamamı için detailed=true kullanın] ...\n\n${text.slice(-1000)}`;
  }
  report.push(`\n#### Yanıt:`);
  report.push(text || '*(Çıktı üretilmedi)*');

  if (summary.status === 'failed' && summary.error) {
    report.push(`\n> [!WARNING]\n> **Hata Detayı**: ${summary.error}`);
  }

  return report.join('\n');
}
