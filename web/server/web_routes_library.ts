// observatory web_routes_library: Kitaplık (üretilen görseller, SVG/HTML widget parçacıkları ve dosya sunumu).
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { scanWidgets, renderWidgetSvg } from './library_widgets.ts';
import type { ExtraCtx } from '../../src/commands/serve.ts';
import { insideRoots } from './web_helpers.ts';
import { MIME } from './web_static.ts';

export interface LibraryItem {
  path: string;
  name: string;
  ext: string;
  mtime: number;
  size: number;
  agent: string;
  sessionId: string;
  title: string;
  widgetId?: string;
  kind?: string;
  seq?: number;
}

export interface LibraryContext {
  home?: string;
  roots: string[];
  allowedDir: (dir: string) => boolean;
}

export function createLibraryHandler(ctx: LibraryContext) {
  let libraryCache: { at: number; items: LibraryItem[] } | null = null;

  return function handleLibraryGet(
    url: URL,
    res: http.ServerResponse,
    json: (status: number, body: unknown) => void,
    db: ExtraCtx['db']
  ): boolean {
    if (url.pathname === '/api/library') {
      if (libraryCache && Date.now() - libraryCache.at < 60000) {
        json(200, libraryCache.items);
        return true;
      }
      const rows = db.prepare("SELECT e.task_id, e.session_id, e.agent, e.data, e.timestamp, t.prompt FROM events e LEFT JOIN tasks t ON t.task_id = e.task_id WHERE e.type IN ('tool.invoked', 'tool.completed', 'message.delta') AND (e.data LIKE '%.png%' OR e.data LIKE '%.gif%' OR e.data LIKE '%.svg%' OR e.data LIKE '%.webp%' OR e.data LIKE '%.jpg%') ORDER BY e.timestamp DESC LIMIT 600").all() as any[];
      const seen = new Set<string>();
      const items: LibraryItem[] = [];
      const pathRe = /(?:[A-Za-z]:[\\/][^\s"'`<>|*?]+?\.(?:png|gif|svg|webp|jpg|jpeg)|(?:docs|assets|web|scratch)[\\/][^\s"'`<>|*?]+?\.(?:png|gif|svg|webp|jpg|jpeg))/gi;

      const addFile = (rawPath: string, meta: { agent: string; sessionId: string; title: string; ts: number }) => {
        try {
          const clean = rawPath.replace(/\\+/g, path.sep).replace(/\/+/g, path.sep);
          const abs = path.isAbsolute(clean) ? path.resolve(clean) : path.resolve(process.cwd(), clean);
          const key = abs.toLowerCase();
          if (seen.has(key)) return;
          const base = path.basename(abs).toLowerCase();
          if (base.startsWith('favicon') || base.startsWith('icon-') || base.includes('node_modules')) return;
          if (!fs.existsSync(abs)) return;
          const st = fs.statSync(abs);
          if (!st.isFile() || st.size <= 0 || st.size > 15 * 1024 * 1024) return;
          seen.add(key);
          items.push({
            path: abs,
            name: path.basename(abs),
            ext: path.extname(abs).slice(1).toLowerCase(),
            mtime: meta.ts || st.mtimeMs,
            size: st.size,
            agent: meta.agent || 'agy',
            sessionId: meta.sessionId || '',
            title: (meta.title || path.basename(abs)).slice(0, 80)
          });
        } catch { /* ignore */ }
      };

      for (const r of rows) {
        const text = String(r.data || '');
        let m: RegExpExecArray | null;
        pathRe.lastIndex = 0;
        while ((m = pathRe.exec(text)) !== null) {
          addFile(m[0], { agent: r.agent, sessionId: r.session_id || '', title: r.prompt || '', ts: Number(r.timestamp) || 0 });
          if (items.length >= 60) break;
        }
        if (items.length >= 60) break;
      }

      const extraDirs = [
        path.join(ctx.home || os.homedir(), '.gemini', 'antigravity', 'brain'),
        ctx.home ? path.resolve(ctx.home) : path.resolve(process.cwd())
      ];
      const IMG_RE = /\.(png|gif|svg|webp|jpg|jpeg)$/i;
      const walk = (dir: string, depth: number, cwdTop: boolean) => {
        if (depth > (cwdTop ? 1 : 4)) return;
        let entries: fs.Dirent[] = [];
        try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
        for (const ent of entries) {
          const p = path.join(dir, ent.name);
          if (ent.isFile()) {
            if (IMG_RE.test(ent.name)) addFile(p, { agent: 'agy', sessionId: '', title: ent.name, ts: 0 });
          } else if (ent.isDirectory() && !['node_modules', '.git', '.godot', '.venv', '__pycache__'].includes(ent.name)) {
            if (cwdTop && ent.name !== 'scratch') continue;
            if (path.basename(dir) === '.system_generated' && ['steps', 'messages', 'tasks', 'subagents'].includes(ent.name)) continue;
            walk(p, depth + 1, cwdTop);
          }
        }
      };

      for (const d of extraDirs) {
        if (!fs.existsSync(d)) continue;
        walk(d, 0, d === extraDirs[1]);
      }

      try {
        const perSession = new Map<string, number>();
        for (const w of scanWidgets(path.join(ctx.home || os.homedir(), '.claude')).sort((a, b) => a.ts - b.ts)) {
          const seq = perSession.get(w.sessionId) || 0;
          perSession.set(w.sessionId, seq + 1);
          items.push({ path: '', widgetId: w.id, kind: 'widget', seq, name: w.title + '.' + w.kind, ext: w.kind, mtime: w.ts, size: w.size, agent: 'claude', sessionId: w.sessionId, title: w.title });
        }
      } catch { /* widget taraması kitaplığı bozmaz */ }

      items.sort((a, b) => b.mtime - a.mtime);
      libraryCache = { at: Date.now(), items: items.slice(0, 60) };
      json(200, libraryCache.items);
      return true;
    }

    if (url.pathname === '/api/library/widget') {
      const wid = url.searchParams.get('id') || '';
      const w = /^[\w.:\-]{1,200}$/.test(wid) ? scanWidgets(path.join(ctx.home || os.homedir(), '.claude')).find((x) => x.id === wid) : undefined;
      if (!w) { res.writeHead(404); res.end(); return true; }
      if (w.kind === 'svg') {
        res.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:" });
        res.end(renderWidgetSvg(w.code));
      } else {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; frame-ancestors 'self'" });
        res.end(w.code);
      }
      return true;
    }

    if (url.pathname === '/api/library/file') {
      const raw = url.searchParams.get('path') || '';
      if (!raw) { res.writeHead(400); res.end(); return true; }
      let abs = '';
      try { abs = fs.realpathSync(path.resolve(raw)); } catch { res.writeHead(404); res.end(); return true; }
      const ext = path.extname(abs).toLowerCase();
      if (!['.png', '.gif', '.svg', '.webp', '.jpg', '.jpeg'].includes(ext)) { res.writeHead(403); res.end(); return true; }
      const brainDir = path.join(os.homedir(), '.gemini', 'antigravity', 'brain');
      const tempDir = path.resolve(os.tmpdir());
      const safe = ctx.allowedDir(abs) || insideRoots(abs, [brainDir, tempDir, path.resolve(process.cwd()), ...ctx.roots]);
      if (!safe || !fs.existsSync(abs)) { res.writeHead(404); res.end(); return true; }
      if (ext === '.svg') {
        let svgText = fs.readFileSync(abs, 'utf8');
        svgText = svgText.replace(/@import\s+url\([^)]+\);?/gi, '');
        res.writeHead(200, {
          'Content-Type': 'image/svg+xml',
          'Cache-Control': 'public, max-age=300',
          'X-Content-Type-Options': 'nosniff',
          'Content-Security-Policy': "sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:"
        });
        res.end(svgText);
        return true;
      }
      const buf = fs.readFileSync(abs);
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'public, max-age=300', 'X-Content-Type-Options': 'nosniff' });
      res.end(buf);
      return true;
    }

    return false;
  };
}
