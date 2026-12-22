// Kopya açan testler bunu içe aktarır: kullanıcının ~/.agent-observatory/worktrees klasörüne artık kalmasın.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'obs-wt-'));
process.env.OBSERVATORY_WORKTREES_ROOT = root;
process.on('exit', () => fs.rmSync(root, { recursive: true, force: true, maxRetries: 3 }));
