// Çekirdekten isteğe bağlı web modülüne (web/) açılan TEK kapı.
// Çekirdek web/ altından hiçbir şeyi doğrudan import etmez; klasör silinse bile CLI, TUI ve MCP çalışır.
import fs from 'node:fs';

const WEB_SERVER = new URL('../../web/server/', import.meta.url);

/** Modül kuruluysa yükler, web/ klasörü yoksa null döner. Modülün kendi hataları gizlenmez. */
async function loadWeb(file: string): Promise<any | null> {
  const url = new URL(file, WEB_SERVER);
  return fs.existsSync(url) ? import(url.href) : null;
}

/** TUI kısayolu: web panelini açar; modül yoksa durumu bildirir, TUI çalışmayı sürdürür. */
export async function openWebPanel(port = 8788, onStatus?: (msg: string) => void): Promise<void> {
  try {
    const mod = await loadWeb('web_opener.ts');
    if (mod) await mod.openWebPanel(port, onStatus);
    else onStatus?.('Web modülü (web/ klasörü) bulunamadı; TUI bağımsız olarak çalışmaya devam ediyor.');
  } catch (err: any) {
    onStatus?.(`Web modülü yüklenemedi: ${err?.message || err}`);
  }
}

/** `observatory web`: modül yoksa false döner. */
export async function runWebCommand(args: string[]): Promise<boolean> {
  const mod = await loadWeb('web.ts');
  if (!mod) return false;
  await mod.runWeb(args);
  return true;
}
