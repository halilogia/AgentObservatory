import test from 'node:test';
import assert from 'node:assert/strict';
import { SqliteStore } from '../src/core/sqlite_store.ts';
import { parsePublishDsl, parsePatchDsl } from '../src/features/intelligent_ui/dsl.ts';
import { publishUI, patchUI, readUI, uiSpecSchema, uiText } from '../src/features/intelligent_ui/index.ts';

test('ui DSL: tüm blok türleri ayrışır ve şema doğrulamasından geçer', () => {
  const spec = parsePublishDsl([
    'title: Aynı sözleşme, farklı yüzeyler',
    'summary: CLI ve Observatory aynı görseli paylaşır',
    'text | Düz metin',
    'card | Özet | Kart gövdesi | success',
    'table | Yüzeyler | Yüzey; Gösterim; Etkileşim',
    'row | CLI; Metin; MCP',
    'row | Observatory; Kart; Form',
    'bar | Süreler | Derleme:12:sn; Test:7:sn',
    'form | Bütçe | adet:Adet:number:req; not:Not:text',
    'calc | product | adet | Toplam | TL',
    'diagram | Akış | CLI; MCP; UI',
    'edge | CLI->MCP: olay',
    'edge | MCP->UI'
  ].join('\n'));

  assert.equal(spec.title, 'Aynı sözleşme, farklı yüzeyler');
  assert.equal(spec.blocks.length, 6);
  assert.deepEqual(spec.blocks.map((b) => b.type), ['text', 'card', 'table', 'bar_chart', 'form', 'diagram']);

  const table = spec.blocks.find((b) => b.type === 'table') as any;
  assert.deepEqual(table.columns, ['Yüzey', 'Gösterim', 'Etkileşim']);
  assert.deepEqual(table.rows, [['CLI', 'Metin', 'MCP'], ['Observatory', 'Kart', 'Form']]);

  const bar = spec.blocks.find((b) => b.type === 'bar_chart') as any;
  assert.equal(bar.items[0].value, 12);
  assert.equal(bar.items[1].unit, 'sn');

  const form = spec.blocks.find((b) => b.type === 'form') as any;
  assert.equal(form.fields[0].required, true);
  assert.equal(form.fields[0].type, 'number');
  assert.deepEqual(form.calculation, { operation: 'product', inputs: ['adet'], label: 'Toplam', unit: 'TL' });

  const diagram = spec.blocks.find((b) => b.type === 'diagram') as any;
  assert.deepEqual(diagram.nodes.map((n: any) => n.id), ['cli', 'mcp', 'ui']);
  assert.deepEqual(diagram.edges, [
    { from: 'cli', to: 'mcp', label: 'olay' },
    { from: 'mcp', to: 'ui' }
  ]);

  const parsed = uiSpecSchema.safeParse(spec);
  assert.equal(parsed.success, true, JSON.stringify(parsed.error?.issues));
  const text = uiText({ id: 'x', revision: 1, agent: 'codex', taskId: 't', sessionId: null, spec: spec as any });
  assert.match(text, /CLI \| Metin \| MCP/);
});

test('ui DSL: hatalı satırlar satır numarasıyla reddedilir', () => {
  assert.throws(() => parsePublishDsl('text | metin'), /title/);
  assert.throws(() => parsePublishDsl('title: x'), /en az bir blok/);
  assert.throws(() => parsePublishDsl('title: x\nhtml | <b>x</b>'), /satır 2: bilinmeyen blok türü/);
  assert.throws(() => parsePublishDsl('title: x\nrow | 1; 2'), /row yalnızca table/);
  assert.throws(() => parsePublishDsl('title: x\ndiagram | d | A; B\nedge | A->C'), /bilinmeyen düğüme/);
  assert.throws(() => parsePublishDsl('title: x\ncalc | sum | a | T'), /calc yalnızca form/);
  assert.throws(() => parsePublishDsl('title: x\nform | f | a:A:text\ncalc | bol | a | T'), /geçersiz hesaplama/);
  assert.throws(() => parsePublishDsl('title: x\ncard | b | g | mor'), /geçersiz tone/);
});

test('ui DSL: yama (add/replace/remove) mevcut blokları korur', () => {
  const store = new SqliteStore(':memory:');
  try {
    const doc = publishUI(store, { id: 'ui-dsl', agent: 'codex', spec: parsePublishDsl('title: T\nsummary: S\ntext | ilk') });
    assert.equal(doc.revision, 1);

    const ops = parsePatchDsl('add table | Tablo | A; B\nrow | 1; 2', doc.spec.blocks.length);
    const added = patchUI(store, { id: doc.id, expectedRevision: 1, ops });
    assert.equal(added.revision, 2);
    assert.equal(added.spec.blocks.length, 2);
    assert.equal(added.spec.blocks[1].type, 'table');
    assert.equal((added.spec.blocks[1] as any).rows.length, 1);

    const tableId = added.spec.blocks[1].id;
    const replaced = patchUI(store, {
      id: doc.id, expectedRevision: 2,
      ops: parsePatchDsl(`replace ${tableId} table | Yeni | X; Y\nrow | 9; 8`, added.spec.blocks.length)
    });
    assert.deepEqual((replaced.spec.blocks[1] as any).columns, ['X', 'Y']);

    const removed = patchUI(store, {
      id: doc.id, expectedRevision: 3,
      ops: parsePatchDsl(`remove ${tableId}`, replaced.spec.blocks.length)
    });
    assert.equal(removed.spec.blocks.length, 1);
    assert.equal(store.withReadTransaction((db) => readUI(db, doc.id))?.revision, 4);
  } finally {
    store.close();
  }
});
