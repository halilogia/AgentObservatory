import type { DatabaseSync, StatementSync } from 'node:sqlite';

export const TERMINAL_STATUSES = new Set(['completed', 'failed', 'cancelled']);

/** Max bytes kept per string field (tool input/output values, etc.) to prevent WAL bloat. */
export const MAX_FIELD_BYTES = 50 * 1024;
/** Max bytes kept for a whole serialized event payload. */
export const MAX_EVENT_PAYLOAD_BYTES = 64 * 1024;
/** Max bytes accumulated in a task's assistant_text. */
export const MAX_ASSISTANT_TEXT_BYTES = 50 * 1024;

export const TRUNC_MARKER_RE = /\.\.\.\[truncated \d+ bytes\]$/;

export interface SqliteContext {
  readonly db: DatabaseSync;
  prep(sql: string): StatementSync;
  withTransaction<T>(operation: (db: DatabaseSync) => T): T;
  withReadTransaction<T>(operation: (db: DatabaseSync) => T): T;
}

export function truncateText(text: string, maxBytes: number = MAX_FIELD_BYTES): string {
  const total = Buffer.byteLength(text, 'utf8');
  if (total <= maxBytes) return text;
  const kept = Buffer.from(text, 'utf8').subarray(0, maxBytes).toString('utf8');
  const keptBytes = Buffer.byteLength(kept, 'utf8');
  return `${kept}...[truncated ${total - keptBytes} bytes]`;
}

/** Recursively truncates oversized string values inside arbitrary JSON-like data. */
export function boundValue(value: any, maxBytes: number = MAX_FIELD_BYTES, depth: number = 0): any {
  if (typeof value === 'string') return truncateText(value, maxBytes);
  if (value === null || typeof value !== 'object' || depth > 20) return value;
  if (Array.isArray(value)) return value.map((v) => boundValue(v, maxBytes, depth + 1));
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(value)) out[k] = boundValue(v, maxBytes, depth + 1);
  return out;
}

export function boundPayload(data: any): string {
  const json = JSON.stringify(boundValue(data || {}));
  if (Buffer.byteLength(json, 'utf8') <= MAX_EVENT_PAYLOAD_BYTES) return json;
  return JSON.stringify({ _truncated: truncateText(json, MAX_EVENT_PAYLOAD_BYTES) });
}

/** JSON dizisi metninin sonuna öğe ekler; geçerli dizi değilse bozuk kaydı atıp yeni diziyle başlar (eski davranışla aynı). */
export function appendJsonArray(json: string, item: unknown): string {
  const s = json.trim();
  const itemJson = JSON.stringify(item);
  if (s.startsWith('[') && s.endsWith(']')) {
    const inner = s.slice(1, -1).trim();
    return inner ? `[${inner},${itemJson}]` : `[${itemJson}]`;
  }
  return `[${itemJson}]`;
}
