// Tam ekran CLI arayüzü: kare yerleşimi (saf fonksiyonlar) + gerçek TTY'de uçtan uca açılış/palet/çıkış.
import assert from 'node:assert';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildFrame, cursorPosition, filterCommands, tokenizeKeys, wrapText } from '../src/ui/cli_tui.ts';
import type { FrameView } from '../src/ui/cli_tui.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// 1) Sarma: genişlik aşılmaz, uzun kelime bölünür, satır sonu korunur (en az 8 sütun)
assert.deepStrictEqual(wrapText('abc', 10), ['abc']);
assert.deepStrictEqual(wrapText('a b c', 3), ['a b c']);
assert.deepStrictEqual(wrapText('aaa bbb ccc', 8), ['aaa bbb', 'ccc']);
assert.deepStrictEqual(wrapText('abcdefghijkl', 8), ['abcdefgh', 'ijkl']);
assert.deepStrictEqual(wrapText('x\ny', 10), ['x', 'y']);

// 2) Palet: yalnızca slash ön eki, boşluktan sonra kapanır
assert.deepStrictEqual(filterCommands(['/model', '/mcp', '/quit'], '/m'), ['/model', '/mcp']);
assert.deepStrictEqual(filterCommands(['/model'], '/model x'), []);
assert.deepStrictEqual(filterCommands(['/model'], 'selam'), []);

const base = (over: Partial<FrameView> = {}): FrameView => ({
  cols: 100, rows: 30, title: 'Observatory CLI', subtitle: 'Claude Code · Sonnet · ~/proj',
  items: [], input: '', cursor: 0, palette: [], paletteIndex: 0, modal: null,
  statusLeft: 'hazır', statusRight: 'claude/sonnet', hint: 'Enter gönder', color: false, ...over
});

// 3) Kare tam `rows` satır, genişlik `cols`'u aşmıyor
const frame = buildFrame(base());
assert.strictEqual(frame.length, 30);
for (const line of frame) assert.ok(line.length <= 100 + 2, 'satır çok geniş: ' + line.length);
assert.ok(frame[0].includes('Observatory CLI'));
assert.ok(frame.join('\n').includes('Claude Code'));
assert.ok(frame.join('\n').includes('hazır'));
assert.ok(frame[2].startsWith('─'));

// 4) Giriş kutusu ve imleç konumu
const withInput = base({ input: 'merhaba', cursor: 7 });
const frame2 = buildFrame(withInput);
assert.ok(frame2.some((line) => line.includes('> merhaba')), 'giriş kutusu yok');
const pos = cursorPosition(withInput);
assert.ok(pos.row >= 1 && pos.row <= 30, 'imleç satırı kare dışında: ' + pos.row);
assert.strictEqual(pos.col, 3 + 7);

// 4b) Yumuşak satır sarmada imleç sonraki görsel satıra iner
const wrappedInput = base({ cols: 40, rows: 30, input: 'a'.repeat(45), cursor: 45 });
const wrappedPos = cursorPosition(wrappedInput);
const unwrappedInput = base({ cols: 40, rows: 30, input: 'a', cursor: 1 });
const unwrappedPos = cursorPosition(unwrappedInput);
assert.strictEqual(wrappedPos.row, unwrappedPos.row, 'tek satır yerine iki görsel satır beklenirdi');
assert.strictEqual(wrappedPos.col, 3 + 9, 'ikinci görsel satırda sütun konumu yanlış: ' + wrappedPos.col);

// 5) Palet son gövde satırlarına yazılır
const withPalette = base({ input: '/m', cursor: 2, palette: ['/model', '/mcp'], paletteIndex: 1 });
const frame3 = buildFrame(withPalette);
const text3 = frame3.join('\n');
assert.ok(text3.includes('/model') && text3.includes('/mcp'));
assert.ok(text3.includes('› /mcp'), 'seçili palet satırı işaretli değil');

// 6) Modal gövdeyi kaplar
const withModal = base({ modal: { title: 'claude modelleri', options: [{ label: 'Opus', hint: 'opus' }, { label: 'Sonnet', hint: 'sonnet' }], index: 1 } });
const text4 = buildFrame(withModal).join('\n');
assert.ok(text4.includes('claude modelleri'));
assert.ok(text4.includes('› Sonnet'), 'modal seçimi işaretli değil');

// 7) Tuş ayrıştırma: tek pakette gelen metin + Enter ayrı olaylara bölünür
assert.deepStrictEqual(tokenizeKeys('ab\r'), ['a', 'b', '\r']);
assert.deepStrictEqual(tokenizeKeys('\x1b[A\x1b[B'), ['\x1b[A', '\x1b[B']);
assert.deepStrictEqual(tokenizeKeys('\x1b[200~abc\x1b[201~'), ['\x1b[200~abc\x1b[201~']);

// 8) Uçtan uca: gerçek PTY'de açılır, palet görünür, Ctrl+C ile çıkar
const pty = (await import('node-pty')) as any;
const term = (pty.spawn || pty.default.spawn)(process.execPath, ['bin/observatory.js', 'chat'], {
  name: 'xterm-256color', cols: 110, rows: 28, cwd: root,
  env: { ...process.env, NO_COLOR: '1' }
});

let out = '';
term.onData((chunk: string) => { out += chunk; });
const waitFor = async (needle: string, ms: number): Promise<void> => {
  const started = Date.now();
  while (Date.now() - started < ms) {
    if (out.includes(needle)) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error('beklenen çıktı gelmedi: ' + needle + '\n---\n' + out.slice(-400));
};

await waitFor('Observatory CLI', 20000);
assert.ok(out.includes('\x1b[?1049h'), 'alternatif ekran açılmadı');
assert.ok(out.includes('Ctrl+K model'), 'kısayol satırı yok');

term.write('/m');
await waitFor('/model', 8000);
assert.ok(out.includes('model seç'), 'palet açıklaması yok');

const exited = new Promise<number>((resolve) => term.onExit((e: { exitCode: number }) => resolve(e.exitCode)));
term.write('\x03');
const code = await Promise.race([
  exited,
  new Promise<number>((r) => setTimeout(() => r(-999), 8000))
]);
assert.strictEqual(code, 0, 'Ctrl+C ile temiz çıkış olmadı (kod: ' + code + ')');

console.log('cli_tui: 8/8 test gecti');
try { term.kill(); } catch { /* zaten kapalı */ }
process.exit(0);
