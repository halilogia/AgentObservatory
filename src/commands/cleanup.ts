// Eski ayrıntı olaylarını siler. Görev özetleri, yanıtlar, token sayıları ve yayınlanan belgeler kalır.
import { DatabaseSync } from 'node:sqlite';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const DETAIL = "type IN ('tool.invoked','tool.completed','message.delta','usage.updated','permission.requested','permission.resolved')";
const OLD = `timestamp < ? AND ${DETAIL} AND task_id NOT IN (SELECT task_id FROM tasks WHERE status = 'running')`;

export function previewCleanup(db: DatabaseSync, before: number): { events: number; bytes: number } {
  const r = db.prepare(`SELECT COUNT(*) AS n, COALESCE(SUM(LENGTH(data)), 0) AS b FROM events WHERE ${OLD}`).get(before) as any;
  return { events: Number(r.n), bytes: Number(r.b) };
}

/** Küçük partilerle siler: bu sırada çalışan ajanların kaydı kilitte beklemesin. */
export function deleteOldEvents(db: DatabaseSync, before: number, batch = 5000): number {
  const del = db.prepare(`DELETE FROM events WHERE rowid IN (SELECT rowid FROM events WHERE ${OLD} LIMIT ${batch})`);
  let total = 0;
  for (;;) {
    const n = Number(del.run(before).changes);
    total += n;
    if (n < batch) return total;
  }
}

const DAY = 86400000;

/** Günde bir kez true döner ve damgayı yeniler; aynı gün açılan diğer oturumlar tekrar temizlemez. */
export function cleanupDue(stamp: string, now = Date.now()): boolean {
  try {
    if (now - fs.statSync(stamp).mtimeMs < DAY) return false;
  } catch {
    // İlk çalıştırma: damga yok
  }
  fs.mkdirSync(path.dirname(stamp), { recursive: true });
  fs.writeFileSync(stamp, new Date(now).toISOString());
  return true;
}

/**
 * 30 günden eski ayrıntıları ayrı süreçte siler, açılışı bekletmez. Dosya küçültülmez (VACUUM açık ekranların
 * olay sırasını bozar); boşalan yer yeni kayıtlarda kullanıldığı için dosya büyümeyi bırakır.
 */
export function startAutoCleanup(): void {
  // Özel veritabanı (testler) kullanıcının kaydı değildir
  if (process.env.OBSERVATORY_DB || process.env.NODE_ENV === 'test') return;
  try {
    if (!cleanupDue(path.join(os.homedir(), '.observatory', 'last_cleanup'))) return;
    const entry = path.resolve(import.meta.dirname, '..', 'cli.ts');
    const child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', '--experimental-strip-types', entry, 'cleanup', '--apply', '--no-shrink'], { detached: true, stdio: 'ignore', windowsHide: true });
    child.on('error', () => undefined);
    child.unref();
  } catch {
    // Temizlik yapılamazsa asıl komut yine çalışmalı
  }
}

export function runCleanup(argv: string[]): number {
  const i = argv.indexOf('--days');
  const days = i >= 0 ? Number(argv[i + 1]) : 30;
  if (!Number.isInteger(days) || days < 1) {
    console.error('Kullanım: observatory cleanup [--days 30] [--apply]');
    return 1;
  }
  const file = process.env.OBSERVATORY_DB || path.join(os.homedir(), '.observatory', 'observatory.sqlite');
  if (!fs.existsSync(file)) {
    console.log('Kayıt dosyası yok, temizlenecek bir şey yok.');
    return 0;
  }
  const mb = (n: number): string => `${Math.round(n / 1e6)} MB`;
  const size = fs.statSync(file).size;
  const before = Date.now() - days * 86400000;
  const db = new DatabaseSync(file);
  try {
    db.exec('PRAGMA busy_timeout = 10000');
    const p = previewCleanup(db, before);
    console.log(`Kayıt dosyası: ${mb(size)}`);
    console.log(`${days} günden eski ayrıntı: ${p.events.toLocaleString('tr-TR')} olay, en az ${mb(p.bytes)}`);
    console.log('Kalacaklar: görev listesi, istekler, son yanıtlar, token sayıları, yayınlanan belgeler.');
    if (!argv.includes('--apply')) {
      console.log('Hiçbir şey silinmedi. Silmek için: observatory cleanup --days ' + days + ' --apply');
      return 0;
    }
    console.log(`Silinen olay: ${deleteOldEvents(db, before).toLocaleString('tr-TR')}`);
    if (argv.includes('--no-shrink')) return 0;
    try {
      db.exec('VACUUM; PRAGMA wal_checkpoint(TRUNCATE);');
      console.log(`Yeni boyut: ${mb(fs.statSync(file).size)}. Açık Observatory pencerelerini ve ajan oturumlarını yeniden başlat.`);
    } catch (err: any) {
      console.log(`Olaylar silindi ama dosya küçültülemedi (${err.message}). Diğer Observatory pencerelerini kapatıp yeniden dene.`);
    }
    return 0;
  } finally {
    db.close();
  }
}
