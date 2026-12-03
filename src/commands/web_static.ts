// observatory web_static: Statik arayüz dosyaları, MIME türleri ve güvenlik başlıkları (CSP).
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const WEB_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'web');

export const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp'
};

const CSP = "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; frame-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'";

/** Eşleşen statik web dosyasını güvenlik başlıkları ve jeton enjeksiyonu ile sunar. */
export function serveStaticFile(
  method: string,
  url: URL,
  res: http.ServerResponse,
  webDir: string,
  token: string
): boolean {
  if (method !== 'GET') return false;
  const staticFile = url.pathname === '/' ? 'index.html' : /^\/[\w-]+\.(html|js|css|svg|png|ico|webp)$/.test(url.pathname) ? url.pathname.slice(1) : '';
  if (!staticFile || !fs.existsSync(path.join(webDir, staticFile))) return false;

  const ext = path.extname(staticFile).toLowerCase();
  const isBinary = ['.png', '.ico', '.webp'].includes(ext);
  let body: string | Buffer = isBinary ? fs.readFileSync(path.join(webDir, staticFile)) : fs.readFileSync(path.join(webDir, staticFile), 'utf8');
  if (typeof body === 'string' && (staticFile === 'index.html' || staticFile === 'visual.html')) {
    body = body.replace('__OBS_TOKEN__', token);
  }
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'text/plain',
    'Cache-Control': 'no-cache, no-store, must-revalidate',
    'Pragma': 'no-cache',
    'Expires': '0',
    'X-Frame-Options': 'DENY',
    'Content-Security-Policy': CSP
  });
  res.end(body);
  return true;
}
