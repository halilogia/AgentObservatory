// @ts-mandatory: Sohbet Geçmişi, Terminal Oturumları ve Arşiv Görünümü modülü.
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

  function lsSet(k, v) {
    try { if (root.localStorage) root.localStorage.setItem(k, v); } catch (_e) { /* ignore */ }
  }

  function termArcSet() {
    try { return new Set(JSON.parse(lsGet('obs-term-arc') || '[]')); } catch (_e) { return new Set(); }
  }

  function saveTermArc(set) {
    lsSet('obs-term-arc', JSON.stringify(Array.from(set)));
  }

  function isTermArchived(s, now, manualSet) {
    var n = now !== undefined ? now : Date.now();
    var set = manualSet !== undefined ? manualSet : termArcSet();
    if (set.has(s.id)) return true;
    if (set.has('!' + s.id)) return false;
    if (s.running) return false;
    var ts = Number(s.end || s.start || 0);
    var archiveMs = (root.ObsStore && root.ObsStore.ARCHIVE_MS) || (30 * 86400 * 1000);
    return ts > 0 && (n - ts > archiveMs);
  }

  function toggleTermArchived(id, ctx) {
    var set = termArcSet();
    var s = ctx.getTermSessions().find(function (x) { return x.id === id; });
    var cur = s ? isTermArchived(s, Date.now(), set) : set.has(id);
    set.delete(id);
    set.delete('!' + id);
    if (!cur) set.add(id);
    else set.add('!' + id);
    saveTermArc(set);
    if (ctx.renderHistory) ctx.renderHistory();
    refreshArchiveView(ctx);
  }

  function chatRow(c, nested, ctx) {
    var curChat = ctx.getCurrentChat();
    var item = el('div', 'hitem' + (nested ? ' nested' : '') + (curChat && curChat.id === c.id ? ' on' : ''));
    var title = c.title || t('history.untitled');
    var main1 = el('button', 'hmain');
    main1.type = 'button';
    main1.title = title;

    var lastBot = c.messages.slice().reverse().find(function (m) { return m.r === 'b'; });
    var dot = el('span', 'dot');
    if (lastBot && lastBot.color) dot.style.setProperty('--c', lastBot.color);

    var titleSpan = el('span', 't', title);
    main1.append(dot, titleSpan, el('span', 'when', ctx.when(c.updated)));
    main1.onclick = function () { ctx.loadChat(c.id); };

    function startRename(ev) {
      if (ev) ev.stopPropagation();
      if (item.classList.contains('renaming')) return;
      item.classList.add('renaming');
      var input = el('input', 'htitle-input');
      input.type = 'text';
      input.value = c.title || '';
      input.maxLength = 64;
      titleSpan.replaceWith(input);
      input.focus();
      input.select();

      var done = false;
      var finish = function (save) {
        if (done) return;
        done = true;
        var val = input.value.trim();
        if (save && val && val !== c.title) {
          c.title = val;
          var liveChat = ctx.getCurrentChat();
          if (liveChat && liveChat.id === c.id) liveChat.title = val;
          if (root.ObsStore && root.ObsStore.save) root.ObsStore.save(c);
        }
        if (ctx.renderHistory) ctx.renderHistory();
      };

      input.onkeydown = function (ke) {
        if (ke.key === 'Enter') { ke.preventDefault(); finish(true); }
        else if (ke.key === 'Escape') { ke.preventDefault(); finish(false); }
      };
      input.onblur = function () { finish(true); };
    }

    titleSpan.ondblclick = function (ev) { ev.stopPropagation(); startRename(ev); };

    var ren = el('button', 'ren');
    ren.type = 'button';
    ren.setAttribute('aria-label', t('history.rename'));
    ren.title = t('history.rename');
    ren.innerHTML = ctx.ICON.pen;
    ren.onclick = function (ev) { ev.stopPropagation(); startRename(ev); };

    var isArc = root.ObsStore && typeof root.ObsStore.isArchived === 'function' ? root.ObsStore.isArchived(c) : false;
    var arc = el('button', 'arc');
    arc.type = 'button';
    var isTr = (ctx.I18N && ctx.I18N.language === 'tr') || (root.ObsI18n && root.ObsI18n.language === 'tr');
    var arcLabel = isTr ? (isArc ? 'Arşivden çıkar' : 'Arşivle') : (isArc ? 'Unarchive' : 'Archive');
    arc.setAttribute('aria-label', arcLabel);
    arc.title = arcLabel;
    arc.innerHTML = isArc ? ctx.ICON.unarchive : ctx.ICON.archive;
    arc.onclick = function (ev) {
      ev.stopPropagation();
      if (root.ObsStore && root.ObsStore.setArchived) root.ObsStore.setArchived(c.id, !isArc);
      if (ctx.renderHistory) ctx.renderHistory();
      refreshArchiveView(ctx);
    };

    var del = el('button', 'del');
    del.type = 'button';
    del.setAttribute('aria-label', t('history.delete'));
    del.title = t('history.delete');
    del.innerHTML = ctx.ICON.x;
    del.onclick = function (ev) {
      ev.stopPropagation();
      if (root.ObsStore && root.ObsStore.remove) root.ObsStore.remove(c.id);
      var liveChat = ctx.getCurrentChat();
      if (liveChat && liveChat.id === c.id) ctx.newChat();
      else if (ctx.renderHistory) ctx.renderHistory();
      refreshArchiveView(ctx);
    };

    item.append(main1, ren, arc, del);
    return item;
  }

  function termRow(s, isArc, ctx) {
    var curChat = ctx.getCurrentChat();
    var item = el('div', 'hitem' + (curChat && curChat.termId === s.id ? ' on' : ''));
    var b = el('button', 'hmain');
    b.type = 'button';
    b.title = s.title;

    var dot = el('span', 'dot' + (s.running ? ' live' : ''));
    var e = ctx.engineById(s.agent);
    dot.style.setProperty('--c', e ? e.color : 'var(--faint)');

    var smartTitle = (root.ObsMarkdown && root.ObsMarkdown.smartTitle) || function (x) { return x; };
    b.append(dot, el('span', 't', smartTitle(s.title) || t('history.untitled')));

    var lang = (ctx.I18N && ctx.I18N.language) || (root.ObsI18n && root.ObsI18n.language) || 'tr';
    if (s.subsRunning > 0 && root.ObsSubagents) {
      var bd = el('span', 'subbadge live', root.ObsSubagents.text('live', lang, { n: s.subsRunning }));
      bd.title = root.ObsSubagents.text('live', lang, { n: s.subsRunning });
      b.appendChild(bd);
    }

    b.appendChild(el('span', 'when', s.running ? t('term.live') : ctx.when(s.end)));
    b.onclick = function () { ctx.loadTermSession(s); };

    var arc = el('button', 'arc');
    arc.type = 'button';
    var isTr = lang === 'tr';
    var arcLabel = isTr ? (isArc ? 'Arşivden çıkar' : 'Arşivle') : (isArc ? 'Unarchive' : 'Archive');
    arc.setAttribute('aria-label', arcLabel);
    arc.title = arcLabel;
    arc.innerHTML = isArc ? ctx.ICON.unarchive : ctx.ICON.archive;
    arc.onclick = function (ev) {
      ev.stopPropagation();
      toggleTermArchived(s.id, ctx);
    };

    item.append(b, arc);
    return item;
  }

  function termGroups(localChats, termSessions) {
    var known = new Set(localChats.map(function (c) { return c.session && c.session.id; }).filter(Boolean));
    var all = termSessions.filter(function (s) { return !known.has(s.id); });
    var manualSet = termArcSet();
    var nowTs = Date.now();
    return {
      active: all.filter(function (s) { return !isTermArchived(s, nowTs, manualSet); }),
      archived: all.filter(function (s) { return isTermArchived(s, nowTs, manualSet); })
    };
  }

  function renderTermActive(box, active, ctx) {
    if (!active.length) return;
    var only = lsGet('obs-term-live') === '1';
    var list = only ? active.filter(function (s) { return s.running; }) : active;
    if (list.length) {
      var head = el('div', 'hgroup phead');
      head.appendChild(el('span', '', t('term.title')));
      var flt = el('button', 'tfilter' + (only ? ' on' : ''), t('term.liveOnly'));
      flt.type = 'button';
      flt.setAttribute('aria-pressed', String(only));
      flt.onclick = function () {
        lsSet('obs-term-live', only ? '0' : '1');
        if (ctx.renderHistory) ctx.renderHistory();
      };
      head.appendChild(flt);
      box.appendChild(head);
      list.slice(0, 30).forEach(function (s) {
        box.appendChild(termRow(s, false, ctx));
      });
    }
  }

  function openArchiveView(ctx) {
    if (ctx.st.running) {
      var foot = $('#foot');
      if (foot) foot.textContent = t('foot.busy');
      return;
    }
    ctx.setOfficeView(false);
    ctx.setLibraryActive(false);
    ctx.setArchiveActive(true);
    ctx.setCurrentChat(null);
    ctx.clearThread();
    var emptyBox = $('#empty'); if (emptyBox) emptyBox.hidden = true;
    var wrap = el('div', 'lib-wrap');
    var head = el('div', 'lib-head');
    head.appendChild(el('h2', 'lib-title', t('arc.title')));
    wrap.appendChild(head);
    var list = el('div', 'arc-list');
    wrap.appendChild(list);
    var thread = $('#thread');
    if (thread) thread.appendChild(wrap);
    if (ctx.renderHistory) ctx.renderHistory();
    if (ctx.closeNavOnMobile) ctx.closeNavOnMobile();
    renderArchiveList(list, ctx);
  }

  function renderArchiveList(list, ctx) {
    if (!list) list = $('#thread .arc-list');
    if (!list) return;
    list.replaceChildren();
    var nowTs = Date.now();
    var allChats = (root.ObsStore && root.ObsStore.list ? root.ObsStore.list() : []);
    var chats = allChats.filter(function (c) {
      return root.ObsStore && root.ObsStore.isArchived ? root.ObsStore.isArchived(c, nowTs) : false;
    });
    var terms = termGroups(allChats, ctx.getTermSessions()).archived;
    if (!chats.length && !terms.length) {
      list.appendChild(el('div', 'hud-muted', t('arc.empty')));
      return;
    }
    chats.forEach(function (c) { list.appendChild(chatRow(c, false, ctx)); });
    terms.forEach(function (s) { list.appendChild(termRow(s, true, ctx)); });
  }

  function refreshArchiveView(ctx) {
    if (ctx.isArchiveActive && ctx.isArchiveActive()) {
      renderArchiveList($('#thread .arc-list'), ctx);
    }
  }

  root.ObsChatHistory = {
    chatRow: chatRow,
    termRow: termRow,
    termGroups: termGroups,
    renderTermActive: renderTermActive,
    termArcSet: termArcSet,
    saveTermArc: saveTermArc,
    isTermArchived: isTermArchived,
    toggleTermArchived: toggleTermArchived,
    openArchiveView: openArchiveView,
    renderArchiveList: renderArchiveList,
    refreshArchiveView: refreshArchiveView
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = root.ObsChatHistory;
  }
})(typeof window !== 'undefined' ? window : globalThis);
