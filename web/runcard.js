// Çalışan ajanın durum kartı: kapalıyken tek satır ("12 dosya okunuyor · 0:07"), açıkken adım listesi ve komut çıktısı.
(function (root) {
  'use strict';

  var RC_ICON = {
    generic: '<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="8" cy="8" r="5.5"/></svg>',
    diff: '<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M4 12V4l5 4-5 4z"/></svg>',
    term: '<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M4 5l3 3-3 3M8 11h4"/></svg>',
    read: '<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M3 4h10M3 8h10M3 12h6"/></svg>',
    task: '<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M4 8l3 3 5-6"/></svg>',
    test: '<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M6 3v4l-3 5h10l-3-5V3"/></svg>',
    search: '<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="7" cy="7" r="4.5"/><path d="M10.5 10.5L14 14" stroke-linecap="round"/></svg>'
  };

  /** milisaniye → "m:ss" */
  function clock(ms) {
    var s = Math.max(0, Math.floor(ms / 1000));
    return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2);
  }

  /** adım süresi: 0.4s / 12s / 1:05 */
  function dur(ms) {
    if (ms < 10000) return (Math.max(0, ms) / 1000).toFixed(1) + 's';
    return ms < 60000 ? Math.round(ms / 1000) + 's' : clock(ms);
  }

  /** Son adımların aynı türden kaç tanesi art arda geldiği (ör. 12 okuma). steps: [{kind}] */
  function trailing(steps) {
    if (!steps.length) return { kind: null, count: 0 };
    var kind = steps[steps.length - 1].kind, n = 0;
    for (var i = steps.length - 1; i >= 0 && steps[i].kind === kind; i--) n++;
    return { kind: kind, count: n };
  }

  /** Komut çıktısından ilk `max` dolu satır + kalan sayısı (TUI'deki "… +N satır" ile aynı mantık) */
  function outLines(out, max) {
    var all = String(out || '').split('\n').map(function (l) { return l.replace(/\s+$/, ''); }).filter(function (l) { return l.trim(); });
    return { lines: all.slice(0, max).map(function (l) { return l.length > 160 ? l.slice(0, 159) + '…' : l; }), more: Math.max(0, all.length - max) };
  }

  /** Adım çubuğu: en çok `max` parça; her parça 'done' | 'run'. Son adım sürüyorsa 'run'. */
  function segments(steps, max) {
    var shown = steps.slice(-max);
    return shown.map(function (s) { return s.t1 ? 'done' : 'run'; });
  }

  function rcDetail(v) {
    try {
      var p = root.localStorage ? root.localStorage.getItem('obs.runDetail') : null;
      if (p === null) return Boolean(v && Date.now() - v.t0 > 1200);
      return p === '1';
    } catch (_e) {
      return true;
    }
  }

  function rcSetDetail(on) {
    try {
      if (root.localStorage) root.localStorage.setItem('obs.runDetail', on ? '1' : '0');
    } catch (_e) {}
  }

  function rcStepIcon(s) {
    var n = String(s && s.name ? s.name : '').toLowerCase();
    if (/test|vitest|jest|pytest|unittest/.test(n)) return RC_ICON.test;
    if (/grep|glob|search|find|query/.test(n)) return RC_ICON.search;
    return (s && s.kind && RC_ICON[s.kind]) ? RC_ICON[s.kind] : RC_ICON.generic;
  }

  function rcStepName(s) {
    var txt = String((s && (s.summary || s.name)) || '').trim();
    txt = txt.replace(/^[^A-Za-z0-9_$./\\:-]+/, '');
    if (/[\\/]/.test(txt)) {
      var parts = txt.split(/[\\/]+/).filter(Boolean);
      var base = parts.pop() || txt;
      var dir = parts.pop();
      return dir ? dir + '/' + base : base;
    }
    return txt.replace(/^\$\s+/, '');
  }

  function rcStepText(s, running, t) {
    var name = String((s && s.name) || '').toLowerCase();
    var base = rcStepName(s);
    var verb;
    if (/test|vitest|jest|pytest|unittest/.test(name)) verb = running ? t('rc.verbTesting') : t('rc.verbTested');
    else if (/grep|glob|search|find|query/.test(name)) verb = running ? t('rc.verbSearching') : t('rc.verbSearched');
    else if (s && s.kind === 'diff') verb = running ? t('rc.verbEditing') : t('rc.verbEdited');
    else if (s && s.kind === 'term') verb = running ? t('rc.verbRunning') : t('rc.verbRan');
    else if (s && s.kind === 'task') verb = t('rc.verbTask');
    else if (s && s.kind === 'read') verb = running ? t('rc.verbReading') : t('rc.verbRead');
    else verb = t('rc.verbTool');
    return base ? verb + ' · ' + base : verb;
  }

  function rcHeadInfo(v, t, I18N, ObsSubagents) {
    var tr = trailing(v.steps);
    if (v.rec && v.rec.subRun && ObsSubagents) {
      return { kind: 'task', text: ObsSubagents.text('live', I18N ? I18N.language : 'tr', { n: v.rec.subRun }), target: '' };
    }
    if (!tr.kind) return { kind: 'generic', text: t('rc.start'), target: '' };
    var last = v.steps[v.steps.length - 1] || {};
    var text = tr.kind === 'read' ? t('rc.read', { count: tr.count }) : t('rc.' + tr.kind);
    var target = tr.kind === 'read' ? '' : rcStepName(last).slice(0, 48);
    return { kind: last.kind || tr.kind, text: text, target: target };
  }

  function renderRunCard(opts) {
    var box = opts.box;
    var v = opts.runView;
    var t = opts.t;
    var el = opts.el;
    var I18N = opts.I18N;
    var engineLabel = opts.engineLabel;
    var send = opts.send;
    var toggleDrawer = opts.toggleDrawer;
    var rerender = opts.renderRunCard;

    if (!box) return;
    if (!v || v.done) {
      box.hidden = true;
      box.replaceChildren();
      if (opts.runTimer) {
        clearInterval(opts.runTimer);
        opts.setRunTimer(0);
      }
      return;
    }

    if (!opts.runTimer) {
      opts.setRunTimer(setInterval(rerender, 1000));
    }

    var detail = rcDetail(v);
    var now = Date.now();
    box.hidden = false;
    box.style.setProperty('--c', (v.rec && v.rec.color) || 'var(--accent)');
    box.classList.toggle('open', detail);

    var info = rcHeadInfo(v, t, I18N, root.ObsSubagents);
    var head = el('button', 'rc-head');
    head.type = 'button';
    head.title = t('rc.toggle');
    head.setAttribute('aria-expanded', String(detail));

    var hLeft = el('div', 'rc-head-left');
    var avatar = el('span', 'rc-avatar');
    avatar.appendChild(el('span', 'rc-avatar-glyph', String(engineLabel(v.rec) || 'A').charAt(0)));
    var act = el('span', 'rc-act');
    act.innerHTML = rcStepIcon({ kind: info.kind });
    var lbl = el('span', 'rc-label');
    lbl.appendChild(el('span', 'rc-verb', info.text));
    if (info.target) {
      var tg = el('span', 'rc-target', info.target);
      tg.title = info.target;
      lbl.appendChild(tg);
    }
    hLeft.append(avatar, act, lbl);

    var hRight = el('div', 'rc-head-right');
    var timer = el('span', 'rc-time', clock(now - v.t0));
    hRight.append(timer);

    head.append(hLeft, hRight);
    head.onclick = function () {
      rcSetDetail(!rcDetail(v));
      rerender();
    };

    var kids = [head];
    if (detail) {
      var body = el('div', 'rc-body');

      var progBox = el('div', 'rc-progress-bar');
      var progMeta = el('div', 'rc-progress-meta');
      var modelTag = el('span', 'rc-model', (v.rec && v.rec.model) || engineLabel(v.rec) || '');
      var stepTxt = el('span', 'rc-step-count', v.steps.length ? t('rc.step', { n: v.steps.length }) : t('rc.start'));
      progMeta.append(modelTag, stepTxt);

      var seg = el('div', 'rc-seg');
      var segCount = Math.max(6, Math.min(12, v.steps.length || 6));
      var doneCount = v.steps.filter(function (s) { return s.t1; }).length;
      var liveIdx = v.steps.length && !v.steps[v.steps.length - 1].t1 ? v.steps.length - 1 : -1;
      var ratio = (doneCount + (liveIdx >= 0 ? 0.45 : 0)) / Math.max(1, v.steps.length);
      var fillTotal = Math.max(0, Math.min(1, ratio)) * segCount;
      for (var i = 0; i < segCount; i++) {
        var segEl = el('i');
        var fill = Math.max(0, Math.min(1, fillTotal - i));
        var bar = el('b');
        bar.style.width = (fill * 100).toFixed(0) + '%';
        segEl.appendChild(bar);
        seg.appendChild(segEl);
      }
      progBox.append(progMeta, seg);
      body.appendChild(progBox);

      var list = el('div', 'rc-list');
      v.steps.slice(-5).forEach(function (s) {
        var running = !s.t1;
        var row = el('div', 'rc-step' + (running ? ' run' : ''));
        var ico = el('span', 'rc-ico');
        ico.innerHTML = rcStepIcon(s);
        var sum = el('span', 'rc-sum', rcStepText(s, running, t));
        sum.title = String(s.summary || s.name || '');
        var stepDur = el('span', 'rc-dur', dur((s.t1 || now) - s.t0));
        row.append(ico, sum, stepDur);
        list.appendChild(row);
        if (s.kind === 'term' && s.out) {
          var o = outLines(s.out, 3);
          var pre = el('div', 'rc-out');
          o.lines.forEach(function (l) { pre.appendChild(el('div', '', l)); });
          if (o.more) pre.appendChild(el('div', 'rc-more', t('rc.more', { n: o.more })));
          list.appendChild(pre);
        }
      });
      body.appendChild(list);

      var controls = el('div', 'rc-controls');
      if (!v.term) {
        var stopBtn = el('button', 'rc-btn stop');
        stopBtn.type = 'button';
        stopBtn.innerHTML = '<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3.5" y="3.5" width="9" height="9" rx="1.6"/></svg><span>' + t('rc.stop') + '</span>';
        stopBtn.disabled = opts.st && opts.st.running === 'pending';
        stopBtn.onclick = function (e) {
          e.stopPropagation();
          send();
        };
        controls.appendChild(stopBtn);
      }

      var openBtn = el('button', 'rc-open');
      openBtn.type = 'button';
      openBtn.innerHTML = '<span>' + t('rc.open') + '</span><svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3h4v4"/><path d="M13 3L7 9"/><path d="M11 10v3H3V5h3"/></svg>';
      openBtn.onclick = function (e) {
        e.stopPropagation();
        toggleDrawer('hudStream');
      };
      controls.appendChild(openBtn);

      body.appendChild(controls);
      kids.push(body);
    }

    box.replaceChildren.apply(box, kids);
  }

  root.ObsRunCard = {
    clock: clock,
    dur: dur,
    trailing: trailing,
    outLines: outLines,
    segments: segments,
    rcDetail: rcDetail,
    rcSetDetail: rcSetDetail,
    rcStepIcon: rcStepIcon,
    rcStepName: rcStepName,
    rcStepText: rcStepText,
    rcHeadInfo: rcHeadInfo,
    renderRunCard: renderRunCard
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = root.ObsRunCard;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
