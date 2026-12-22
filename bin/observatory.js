#!/usr/bin/env node
// @ts-mandatory: Node'un shebang ile dogrudan calistirdigi giris sarmalayicisi; npm bin hedefi .ts olamaz.

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Git kancası her commit'te çalışır: kapı, CLI'nin tamamını (ve npm bağımlılıklarını) yüklemeden açılır.
const entry = process.argv[2] === 'lease-gate' ? ['commands', 'lease_gate_entry.ts'] : ['cli.ts'];
const cliTs = path.join(__dirname, '..', 'src', ...entry);
const args = ['--disable-warning=ExperimentalWarning', '--experimental-strip-types', cliTs, ...process.argv.slice(2)];

const child = spawn(process.execPath, args, {
  stdio: 'inherit',
  windowsHide: false
});

child.on('exit', (code, signal) => {
  process.exit(code !== null ? code : (signal ? 1 : 0));
});
