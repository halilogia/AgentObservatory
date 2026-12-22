// @ts-mandatory: Araç çıktıları (Diff, Pre, Code), TUI Cilt Önizleme ve Kullanıcı Onay (Approval) kartları modülü.
(function (root) {
  'use strict';

  var $ = function (s) { return typeof document !== 'undefined' ? document.querySelector(s) : null; };
  var el = function (tag, cls, text) {
    if (typeof document === 'undefined') return null;
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) {
      if (Array.isArray(text)) {
        text.forEach(function (child) { if (child) e.appendChild(child); });
      } else {
        e.textContent = text;
      }
    }
    return e;
  };

  function getI18n() {
    return root.ObsI18n || null;
  }

  function t(key, params) {
    var i18n = getI18n();
    return i18n && typeof i18n.t === 'function' ? i18n.t(key, params) : key;
  }

  function lsGet(k) {
    try { return root.localStorage ? root.localStorage.getItem(k) : null; } catch (_e) { return null; }
  }

  var skinOn = function () { return lsGet('obs-skin') === '1'; };

  function renderToolOutput(det, part, options) {
    var opts = options || {};
    var out = (part && part.out) || '';
    if (!out.trim() && !(part && part.input && (part.input.old_string || part.input.new_string || part.input.content))) return;

    skinPreview(det, out);

    if (root.ObsDiff && typeof root.ObsDiff.isDiffLike === 'function' && root.ObsDiff.isDiffLike(part)) {
      var data = root.ObsDiff.fromToolPart(part);
      if (data && data.lines && data.lines.length && typeof document !== 'undefined') {
        root.ObsDiff.renderDiff(document, det, data, {
          maxLines: 40,
          moreLabel: t('skin.lines') || 'lines',
          collapseLabel: t('caps.close') || 'Kapat'
        });
        return;
      }
    }

    var toolKind = opts.toolKind || (root.ObsMarkdown && root.ObsMarkdown.toolKind) || function () { return 'generic'; };
    var kind = (part && part.kind) || toolKind(part && part.name);
    if (kind === 'diff') {
      var box = el('div', 'tool-diff');
      var lines = out.split('\n').slice(0, 60);
      lines.forEach(function (line) {
        var cls = 'diff-line';
        if (line.startsWith('+') && !line.startsWith('+++')) cls += ' diff-add';
        else if (line.startsWith('-') && !line.startsWith('---')) cls += ' diff-del';
        box.appendChild(el('div', cls, line));
      });
      det.appendChild(box);
      return;
    }

    var pre = el('pre');
    pre.appendChild(el('code', '', out));
    det.appendChild(pre);
  }

  function skinPreview(det, out) {
    if (!root.ObsSkins) return;
    var msg = det.closest ? det.closest('.msg') : null;
    var sum = det.firstChild;
    if (!msg || !msg.dataset.skin || !sum || sum.querySelector('.sk-res')) return;
    var r = root.ObsSkins.result(out);
    var box = el('div', 'sk-res');
    r.lines.forEach(function (l) { box.appendChild(el('div', 'sk-ln', l)); });
    if (r.more > 0) {
      box.appendChild(el('div', 'sk-ln sk-more', root.ObsSkins.moreText(r.more, t('skin.lines'))));
    }
    sum.appendChild(box);
  }

  function refreshSkinBtn() {
    var b = $('#skinBtn');
    if (!b) return;
    var label = t(skinOn() ? 'skin.off' : 'skin.on');
    b.title = label;
    b.setAttribute('aria-label', label);
    b.setAttribute('aria-pressed', String(skinOn()));
    b.classList.toggle('off', !skinOn());
  }

  function buildTool(v, part, withOut, options) {
    var det = el('details', 'tool' + (part.kind ? ' tool-' + part.kind : ''));
    var sum = el('summary');
    if (v.skin && root.ObsSkins) {
      var lb = root.ObsSkins.label(v.skin, root.ObsSkins.describe(part.name, part.input, part.summary));
      sum.append(el('span', 'tn', lb.name), el('span', 'ts', lb.rest));
    } else {
      sum.append(el('span', 'tn', part.name), el('span', 'ts', part.summary || ''));
    }
    det.appendChild(sum);
    v.content.appendChild(det);

    if (withOut && (part.out || (part.input && (part.input.old_string || part.input.new_string || part.input.content)))) {
      renderToolOutput(det, part, options);
    }

    if (part.subs && part.subs.length && root.ObsSubagents && typeof document !== 'undefined') {
      var lang = (root.ObsI18n && root.ObsI18n.language) || 'tr';
      part.subs.slice().reverse().forEach(function (s) {
        det.after(root.ObsSubagents.build(s, lang, document));
      });
    }

    return det;
  }

  function addTool(v, d, options) {
    var opts = options || {};
    v.curText = null;
    v.curThinking = null;
    var toolKind = opts.toolKind || (root.ObsMarkdown && root.ObsMarkdown.toolKind) || function () { return 'generic'; };
    var toolSummary = opts.toolSummary || (root.ObsMarkdown && root.ObsMarkdown.toolSummary) || function () { return ''; };
    var kind = toolKind(d.name);
    var part = { k: 'tool', name: d.name || 'tool', kind: kind, summary: toolSummary(d.name, d.input), out: '', input: d.input };
    v.rec.parts.push(part);
    var step = { kind: kind, name: d.name || 'tool', summary: part.summary, t0: Date.now(), t1: 0, out: '' };
    v.steps.push(step);
    var rec = { part: part, step: step, det: buildTool(v, part, false, options), done: false };
    v.tools.set(d.id || ('n' + v.tools.size), rec);
    v.lastTool = rec;
    if (typeof opts.renderRunCard === 'function') opts.renderRunCard();
    if (typeof opts.scrollDown === 'function') opts.scrollDown();
  }

  function toolDone(v, d, options) {
    var rec = (d.toolUseId && v.tools.get(d.toolUseId)) || v.lastTool;
    if (!rec || rec.done) return;
    rec.done = true;
    var out = String(d.output !== undefined ? d.output : (d.result !== undefined ? d.result : '')).split('\n').slice(0, 60).join('\n').slice(0, 6000);
    rec.part.out = out;
    rec.step.t1 = Date.now();
    rec.step.out = out;
    if (v.skin && root.ObsSkins) {
      var sum = rec.det.querySelector('summary');
      if (sum) {
        sum.replaceChildren();
        var lb = root.ObsSkins.label(v.skin, root.ObsSkins.describe(rec.part.name, rec.part.input, rec.part.summary));
        sum.append(el('span', 'tn', lb.name), el('span', 'ts', lb.rest));
      }
    }
    renderToolOutput(rec.det, rec.part, options);
    if (options && typeof options.renderRunCard === 'function') options.renderRunCard();
    if (options && typeof options.scrollDown === 'function') options.scrollDown();
  }

  function addApproval(v, d, options) {
    if (!v.approvals) v.approvals = new Map();
    var key = d.id || d.tool || 'perm';
    if (v.approvals.has(key)) return;

    var opts = options || {};
    var api = opts.api || root.api;
    var toolSummary = opts.toolSummary || (root.ObsMarkdown && root.ObsMarkdown.toolSummary) || function () { return ''; };

    v.curText = null;
    v.curThinking = null;
    var card = el('div', 'perm-card');
    var head = el('div', 'perm-head');
    var badge = el('span', 'perm-badge', t('perm.request'));
    var tool = el('span', 'perm-tool', d.tool || 'Bash');
    head.append(badge, tool);

    var descText = d.summary || d.command || d.description || toolSummary(d.tool, d.input);
    var body = el('div', 'perm-body');
    var code = el('code', 'perm-code', descText);
    body.appendChild(code);

    var actions = el('div', 'perm-actions');
    var btnApprove = el('button', 'perm-btn approve', t('perm.approve'));
    btnApprove.type = 'button';
    var btnReject = el('button', 'perm-btn reject', t('perm.reject'));
    btnReject.type = 'button';
    var status = el('span', 'perm-status');

    var settled = false;
    var resolve = async function (approved) {
      if (settled) return;
      settled = true;
      btnApprove.disabled = true;
      btnReject.disabled = true;
      try {
        if (api) await api('/api/approve', { taskId: (v.rec && v.rec.taskId) || '', approved: approved });
        markSettled(approved);
      } catch (_err) {
        settled = false;
        btnApprove.disabled = false;
        btnReject.disabled = false;
      }
    };

    function markSettled(approved) {
      settled = true;
      btnApprove.remove();
      btnReject.remove();
      status.className = 'perm-status ' + (approved ? 'approved' : 'rejected');
      status.textContent = approved ? t('perm.approved') : t('perm.rejected');
    }

    btnApprove.onclick = function () { resolve(true); };
    btnReject.onclick = function () { resolve(false); };

    actions.append(btnApprove, btnReject, status);
    card.append(head, body, actions);
    v.content.appendChild(card);
    v.approvals.set(key, { card: card, markSettled: markSettled });
    if (opts.scrollDown) opts.scrollDown();
  }

  function onApprovalResolved(v, d) {
    if (!v || !v.approvals) return;
    var key = d.id || d.tool;
    var entry = (key && v.approvals.get(key)) || Array.from(v.approvals.values()).pop();
    if (entry && typeof entry.markSettled === 'function') entry.markSettled(!!d.approved);
  }

  function buildThinking(v, part, options) {
    var box = el('details', 'thinking-box');
    var sum = el('summary', 'thinking-summary', t('common.thinking') || 'Düşünme süreci');
    var body = el('div', 'thinking-body');
    var renderMd = (options && options.renderMd) || (root.ObsMarkdown && root.ObsMarkdown.renderMd);
    if (part && part.v && renderMd) renderMd(body, part.v);
    box.append(sum, body);
    v.content.appendChild(box);
    return { box: box, body: body, part: part };
  }

  function addThinking(v, txt, options) {
    if (!txt) return;
    v.curText = null;
    if (!v.curThinking) {
      var part = { k: 'thinking', v: '' };
      v.rec.parts.push(part);
      v.curThinking = buildThinking(v, part, options);
    }
    v.curThinking.part.v += txt;
    if (!v.raf) {
      v.raf = requestAnimationFrame(function () {
        v.raf = 0;
        if (v.curThinking && options && options.renderMd) options.renderMd(v.curThinking.body, v.curThinking.part.v);
        if (options && options.scrollDown) options.scrollDown();
      });
    }
  }

  function addText(v, txt, options) {
    if (!txt) return;
    v.curThinking = null;
    if (!v.curText) {
      var part = { k: 'text', v: '' };
      v.rec.parts.push(part);
      var box = el('div');
      v.content.appendChild(box);
      v.curText = { box: box, part: part };
    }
    v.curText.part.v += txt;
    if (!v.raf) {
      v.raf = requestAnimationFrame(function () {
        v.raf = 0;
        if (v.curText && options && options.renderMd) options.renderMd(v.curText.box, v.curText.part.v);
        if (options && options.scrollDown) options.scrollDown();
      });
    }
  }

  root.ObsToolViews = {
    renderToolOutput: renderToolOutput,
    skinPreview: skinPreview,
    refreshSkinBtn: refreshSkinBtn,
    buildTool: buildTool,
    addTool: addTool,
    toolDone: toolDone,
    addApproval: addApproval,
    onApprovalResolved: onApprovalResolved,
    markSettled: markSettled,
    buildThinking: buildThinking,
    addThinking: addThinking,
    addText: addText
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = root.ObsToolViews;
  }
})(typeof window !== 'undefined' ? window : globalThis);
