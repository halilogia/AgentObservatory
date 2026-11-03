import { UIError } from './index.ts';

/**
 * Intelligent UI için satır tabanlı kompakt DSL.
 *
 * Amaç: aynı görsel yanıtı JSON şeması yerine kısa metinle üretmek. Model yalnızca veri yazar;
 * doğrulama yine `uiSpecSchema` üzerinden yapılır (blok tipleri, sınırlar, referanslar).
 *
 * Yayın:
 *   title: Başlık
 *   summary: Kısa özet
 *   text  | Serbest metin
 *   card  | Başlık | Gövde | success
 *   table | Başlık | Kolon A; Kolon B
 *   row   | 1; 2
 *   bar   | Başlık | Etiket:42:TL; Diğeri:10
 *   form  | Başlık | ad:Ad Soyad:text:req; yas:Yaş:number
 *   calc  | sum | ad;yas | Toplam | TL
 *   diagram | Başlık | A; B; C
 *   edge  | A->B: etiket
 *
 * Yama:
 *   add     card | Başlık | Gövde
 *   replace b2 text | Yeni metin
 *   remove  b3
 *
 * `\n` gerçek satır sonuna çevrilir; `|` ayırıcıdır, metinde kullanılmaz.
 */

export const DSL_HELP = [
  'title: <başlık>',
  'summary: <özet>',
  'text | metin',
  'card | başlık | metin | neutral|success|warning',
  'table | başlık | KolonA; KolonB',
  'row | değerA; değerB',
  'bar | başlık | Etiket:sayı:birim; Diğeri:sayı',
  'form | başlık | alanId:Etiket:text|number[:req]',
  'calc | sum|product|percentage | alanId;alanId2 | Etiket | birim',
  'diagram | başlık | DüğümA; DüğümB',
  'edge | DüğümA->DüğümB: etiket'
].join('\n');

export interface DslBlock {
  id: string;
  type: 'text' | 'card' | 'table' | 'bar_chart' | 'form' | 'diagram';
  [key: string]: any;
}

export interface ParsedSpec {
  version: 1;
  title: string;
  summary: string;
  blocks: DslBlock[];
}

const TONES = new Set(['neutral', 'success', 'warning']);
const FIELD_TYPES = new Set(['text', 'number']);
const CALC_OPS = new Set(['sum', 'product', 'percentage']);

function unescape(value: string): string {
  return value.replace(/\\n/g, '\n').trim();
}

function parts(line: string): string[] {
  return line.split('|').map((p) => unescape(p));
}

function slug(value: string): string {
  const s = value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  return s || 'n';
}

function splitList(value: string): string[] {
  return value.split(';').map((v) => unescape(v)).filter((v) => v !== '');
}

function fail(lineNo: number, message: string): never {
  throw new UIError(`DSL satır ${lineNo}: ${message}`);
}

/** `title:` / `summary:` başlıklarını ve blok satırlarını ayırır. */
export function parsePublishDsl(source: string): ParsedSpec {
  const lines = String(source || '').split(/\r?\n/);
  let title = '';
  let summary = '';
  const blocks: DslBlock[] = [];
  let seq = 0;
  let last: DslBlock | null = null;

  const nextId = () => `b${++seq}`;

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i].trim();
    if (!raw || raw.startsWith('#')) continue;
    const lineNo = i + 1;

    const header = /^(title|summary)\s*:\s*(.*)$/i.exec(raw);
    if (header) {
      const value = unescape(header[2]);
      if (header[1].toLowerCase() === 'title') title = value;
      else summary = value;
      continue;
    }

    const f = parts(raw);
    const kind = f[0].toLowerCase();

    switch (kind) {
      case 'text': {
        const text = f.slice(1).join('|');
        if (!text) fail(lineNo, 'text bloğu metin istiyor');
        last = { id: nextId(), type: 'text', text };
        blocks.push(last);
        break;
      }
      case 'card': {
        const blockTitle = f[1] || '';
        const text = f[2] || '';
        const tone = f[3] || '';
        if (!text) fail(lineNo, 'card bloğu metin istiyor (card | başlık | metin)');
        if (tone && !TONES.has(tone)) fail(lineNo, `geçersiz tone: ${tone}`);
        last = { id: nextId(), type: 'card', text, ...(blockTitle ? { title: blockTitle } : {}), ...(tone ? { tone } : {}) };
        blocks.push(last);
        break;
      }
      case 'table': {
        const columns = splitList(f[2] || '');
        if (!columns.length) fail(lineNo, 'table bloğu kolon istiyor (table | başlık | A; B)');
        last = { id: nextId(), type: 'table', ...(f[1] ? { title: f[1] } : {}), columns, rows: [] };
        blocks.push(last);
        break;
      }
      case 'row': {
        if (!last || last.type !== 'table') fail(lineNo, 'row yalnızca table bloğundan sonra gelir');
        const values = splitList(f.slice(1).join('|')).map((v) => {
          const n = Number(v);
          return v !== '' && Number.isFinite(n) && /^-?\d+(\.\d+)?$/.test(v) ? n : v;
        });
        last.rows.push(values);
        break;
      }
      case 'bar': {
        const items = splitList(f[2] || '').map((entry) => {
          const [label, value, unit] = entry.split(':').map((v) => unescape(v));
          if (!label) fail(lineNo, 'bar öğesi etiketsiz');
          const n = value === '' || value === undefined || value === '-' ? null : Number(value);
          if (n !== null && !Number.isFinite(n)) fail(lineNo, `bar değeri sayı değil: ${value}`);
          return { label, value: n, ...(unit ? { unit } : {}) };
        });
        if (!items.length) fail(lineNo, 'bar bloğu öğe istiyor (bar | başlık | Etiket:42:TL)');
        last = { id: nextId(), type: 'bar_chart', ...(f[1] ? { title: f[1] } : {}), items };
        blocks.push(last);
        break;
      }
      case 'form': {
        const fields = splitList(f[2] || '').map((entry) => {
          const [fieldId, fieldLabel, fieldType = 'text', required] = entry.split(':').map((v) => unescape(v));
          if (!fieldId || !fieldLabel) fail(lineNo, 'form alanı id:etiket biçiminde olmalı');
          if (!FIELD_TYPES.has(fieldType)) fail(lineNo, `geçersiz alan tipi: ${fieldType}`);
          return { id: fieldId, label: fieldLabel, type: fieldType as 'text' | 'number', ...(required === 'req' ? { required: true } : {}) };
        });
        if (!fields.length) fail(lineNo, 'form bloğu alan istiyor (form | başlık | ad:Etiket:text)');
        last = { id: nextId(), type: 'form', ...(f[1] ? { title: f[1] } : {}), fields };
        blocks.push(last);
        break;
      }
      case 'calc': {
        if (!last || last.type !== 'form') fail(lineNo, 'calc yalnızca form bloğundan sonra gelir');
        const operation = (f[1] || '').toLowerCase();
        if (!CALC_OPS.has(operation)) fail(lineNo, `geçersiz hesaplama: ${f[1]}`);
        const inputs = splitList(f[2] || '');
        const label = f[3] || '';
        if (!inputs.length || !label) fail(lineNo, 'calc biçimi: calc | sum | alan1;alan2 | Etiket | birim');
        last.calculation = { operation, inputs, label, ...(f[4] ? { unit: f[4] } : {}) };
        break;
      }
      case 'diagram': {
        const nodes = splitList(f[2] || '').map((n) => ({ id: slug(n), label: n }));
        if (!nodes.length) fail(lineNo, 'diagram bloğu düğüm istiyor (diagram | başlık | A; B)');
        last = { id: nextId(), type: 'diagram', ...(f[1] ? { title: f[1] } : {}), nodes, edges: [] };
        blocks.push(last);
        break;
      }
      case 'edge': {
        if (!last || last.type !== 'diagram') fail(lineNo, 'edge yalnızca diagram bloğundan sonra gelir');
        const body = f.slice(1).join('|');
        const arrow = /^\s*(.+?)\s*->\s*(.+?)\s*(?::\s*(.*))?$/.exec(body);
        if (!arrow) fail(lineNo, 'edge biçimi: edge | A->B: etiket');
        const from = slug(arrow[1]);
        const to = slug(arrow[2]);
        if (!last.nodes.some((n: any) => n.id === from) || !last.nodes.some((n: any) => n.id === to)) {
          fail(lineNo, `edge bilinmeyen düğüme bağlanıyor: ${arrow[1]} -> ${arrow[2]}`);
        }
        const edgeLabel = arrow[3] ? unescape(arrow[3]) : '';
        last.edges.push({ from, to, ...(edgeLabel ? { label: edgeLabel } : {}) });
        break;
      }
      default:
        fail(lineNo, `bilinmeyen blok türü: ${kind}`);
    }
  }

  if (!title) throw new UIError('DSL: "title: ..." satırı zorunlu');
  if (!blocks.length) throw new UIError('DSL: en az bir blok gerekli');

  return { version: 1, title, summary, blocks };
}

export interface DslPatchOp {
  op: 'add' | 'replace' | 'remove';
  block?: DslBlock;
  blockId?: string;
}

/**
 * Yama DSL'i: `add <blok>`, `replace <blokId> <blok>`, `remove <blokId>`.
 * Blok gövdesi yayın DSL'i ile aynı sözdizimini kullanır.
 */
export function parsePatchDsl(source: string, startSeq = 0): DslPatchOp[] {
  const lines = String(source || '').split(/\r?\n/);
  const chunks: Array<{ op: DslPatchOp['op']; targetId?: string; lines: string[]; lineNo: number }> = [];

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i].trim();
    if (!raw || raw.startsWith('#')) continue;
    const lineNo = i + 1;

    // Devam satırları (row/edge/calc) bir önceki bloğun gövdesine eklenir.
    if (/^(row|edge|calc)\b/i.test(raw)) {
      const last = chunks[chunks.length - 1];
      if (!last || last.op === 'remove') fail(lineNo, `${raw.split('|')[0].trim()} satırı bir blok satırından sonra gelmeli`);
      last.lines.push(raw);
      continue;
    }

    const opMatch = /^(add|replace|remove)\b\s*(.*)$/i.exec(raw);
    if (!opMatch) fail(lineNo, 'yama satırı add|replace|remove ile başlamalı');
    const op = opMatch[1].toLowerCase() as DslPatchOp['op'];
    const rest = opMatch[2];

    if (op === 'remove') {
      const blockId = rest.trim();
      if (!blockId) fail(lineNo, 'remove için blok kimliği gerekli');
      chunks.push({ op, targetId: blockId, lines: [], lineNo });
      continue;
    }

    if (op === 'replace') {
      const idMatch = /^([\w.-]+)\s+(.*)$/.exec(rest);
      if (!idMatch) fail(lineNo, 'replace biçimi: replace <blokId> <blok>');
      chunks.push({ op, targetId: idMatch[1], lines: [idMatch[2]], lineNo });
      continue;
    }

    chunks.push({ op, lines: [rest], lineNo });
  }

  const ops: DslPatchOp[] = [];
  let seq = startSeq;

  for (const chunk of chunks) {
    if (chunk.op === 'remove') {
      ops.push({ op: 'remove', blockId: chunk.targetId });
      continue;
    }

    const blockId = chunk.op === 'add' ? `b${++seq}` : chunk.targetId!;
    const parsed = parsePublishDsl(`title: x\n${chunk.lines.join('\n')}`);
    const block = parsed.blocks[0];
    if (!block) fail(chunk.lineNo, 'blok ayrıştırılamadı');
    if (parsed.blocks.length > 1) fail(chunk.lineNo, 'tek yama satırında tek blok olmalı');
    ops.push({ op: chunk.op, block: { ...block, id: blockId } });
  }

  if (!ops.length) throw new UIError('DSL: en az bir yama işlemi gerekli');
  return ops;
}
