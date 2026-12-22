// web/app.js: uzman ajan roster'i (SPECIALIST_ROSTER) sozlesmesi — drift korumasi.
// app.js bir tarayici betegi oldugu icin node'da import edilemez; bu yuzden kaydin
// metinsel sozlesmesini dogrulariz: ajan hangi araclari, hangi kalite barajini ve
// hangi cikti kuralini bildigini kaybetmemeli.
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const app = readFileSync(join(HERE, '..', 'public', 'app.js'), 'utf8');

/** Roster kaydinin govdesini id satirindan nesne sonuna kadar cikarir. */
function rosterBlock(id: string): string {
  const start = app.indexOf(`id: '${id}'`);
  assert.ok(start > -1, `roster kaydi bulunmali: ${id}`);
  const end = app.indexOf('\n    },', start);
  return app.slice(start, end > -1 ? end : start + 6000);
}

const px = rosterBlock('pixel-artist');

// 1) statik sanat araci korunmali (pxl)
assert.ok(px.includes('pxl-pixel-art'), 'pixel-artist talimati pxl yolunu korumali');

// 2) VFX araci ve komut zinciri talimatta yazili olmali
const vfxTokens = ['pixelfx-custom', 'tools/render.mjs', 'tools/check.mjs', 'tools/sheets.mjs', 'demo/record.mjs'];
for (const token of vfxTokens) {
  assert.ok(px.includes(token), `pixel-artist talimati su araci anlatmali: ${token}`);
}

// 3) kalite baraji ve kayit hijyeni sozlesmesi
assert.ok(px.includes('0 fail'), 'check.mjs kalite baraji (0 fail + 0 uyari) talimatta yazili olmali');
assert.ok(px.includes('Captures'), 'kayit cikti kurali (Captures) talimatta yazili olmali');

// 4) rozet iki araci da gostermeli
assert.ok(/badge: '[^']*pixelfx[^']*'/.test(px), 'rozet pixelfx yetenegini gostermeli');

// 5) diger uzmanlar bozulmamis olmali
const sentinel = rosterBlock('sentinel');
assert.ok(sentinel.includes('Red-Team') || sentinel.includes('red-team') || sentinel.includes('Red Team'), 'sentinel kaydi korunmali');

console.log('web_specialists: ok');
