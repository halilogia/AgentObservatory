// @ts-mandatory: Motor Yetenekleri (Skills, Agents, Commands, MCP, Plugins) İnceleme Paneli modülü.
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

  async function openCaps(ctx) {
    if (typeof document === 'undefined' || document.querySelector('.dlg')) return;
    var c = ctx || root._obsCtx || {};
    var st = c.st || root.st;
    var api = c.api || root.api;
    var apiMsg = c.apiMsg || root.apiMsg || function (e) { return String(e && e.message ? e.message : e); };

    var data;
    try {
      data = await api('/api/capabilities?cwd=' + encodeURIComponent((st && st.cwd) || ''));
    } catch (err) {
      var foot = $('#foot');
      if (foot) foot.textContent = err.info ? apiMsg(err) : err.message;
      return;
    }

    var cur = (st && st.engine) || '';
    var q = '';
    var ov = el('div', 'dlg');
    var box = el('div', 'dlgbox caps');
    box.setAttribute('role', 'dialog');
    var tabs = el('div', 'ctabs');
    var search = el('input', 'addin');
    var list = el('div', 'clist');
    search.type = 'text';
    search.placeholder = t('caps.search');
    search.spellcheck = false;

    var close = function () {
      ov.remove();
      document.removeEventListener('keydown', onKey, true);
    };

    var onKey = function (ev) {
      if (ev.key === 'Escape') {
        ev.stopPropagation();
        close();
      }
    };

    function paint() {
      tabs.replaceChildren();
      list.replaceChildren();
      var engines = (st && st.cfg && st.cfg.engines) || [];
      engines.forEach(function (e) {
        var b = el('button', 'ctab' + (e.id === cur ? ' on' : ''), e.label.replace(/ \(.*\)$/, ''));
        b.type = 'button';
        b.style.setProperty('--c', e.color);
        b.onclick = function () { cur = e.id; paint(); };
        tabs.appendChild(b);
      });

      var cap = (data && data[cur]) || {};
      var any = false;
      var low = q.toLowerCase();

      ['skills', 'agents', 'commands', 'mcp', 'plugins'].forEach(function (k) {
        var items = (cap[k] || []).filter(function (i) {
          return !low || i.name.toLowerCase().includes(low) || (i.desc || '').toLowerCase().includes(low);
        });
        if (!items.length) return;
        any = true;
        list.appendChild(el('div', 'hgroup', t('caps.' + k) + ' · ' + items.length));
        items.forEach(function (i) {
          var row = el('div', 'crow');
          var head = el('div', 'cname', i.name);
          if (i.scope === 'project') head.appendChild(el('span', 'cbadge', t('caps.project')));
          row.appendChild(head);
          if (i.desc) row.appendChild(el('div', 'cdesc', i.desc));
          list.appendChild(row);
        });
      });

      if (!any) list.appendChild(el('div', 'cnone', t('caps.none')));
    }

    search.oninput = function () {
      q = search.value.trim();
      paint();
    };

    var x = el('button', '', t('caps.close'));
    x.type = 'button';
    x.onclick = close;
    ov.onclick = function (ev) { if (ev.target === ov) close(); };
    box.append(el('p', 'ctitle', t('caps.title')), tabs, search, list, x);
    document.addEventListener('keydown', onKey, true);
    ov.appendChild(box);
    document.body.appendChild(ov);
    paint();
    search.focus();
  }

  root.ObsCaps = {
    openCaps: openCaps
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = root.ObsCaps;
  }
})(typeof window !== 'undefined' ? window : globalThis);
