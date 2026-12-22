// Sınır: çekirdek (src/) web/ altından hiçbir şeyi import etmez; tek kapı src/commands/web_bridge.ts (dinamik, isteğe bağlı).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const src = path.join(import.meta.dirname, '..', 'src');
const bad = (fs.readdirSync(src, { recursive: true }) as string[])
  .filter((f) => f.endsWith('.ts') && path.basename(f) !== 'web_bridge.ts')
  .filter((f) => /['"`](?:\.\.?\/)+web\//.test(fs.readFileSync(path.join(src, f), 'utf8')));
assert.deepStrictEqual(bad, [], 'çekirdek web/ klasörüne bağlanmamalı');
console.log('web_boundary OK');
