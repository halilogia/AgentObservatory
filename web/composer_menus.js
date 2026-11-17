// @ts-mandatory: Besteci (Composer) menüleri: Model seçici, Ek menüsü, Slash komutları ve konumlandırma.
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

  var slashIdx = 0;
  var slashList = [];

  function placeMenu(menu) {
    if (!menu) return;
    var comp = $('#composer');
    if (!comp) return;
    var c = comp.getBoundingClientRect();
    var above = c.top - 12;
    var below = window.innerHeight - c.bottom - 12;
    var up = above >= 320 || above >= below;
    menu.classList.toggle('up', up);
    menu.classList.toggle('down', !up);
    menu.style.maxHeight = Math.max(160, Math.floor((up ? above : below) - 8)) + 'px';
  }

  function closeMenus() {
    var mm = $('#modelMenu'); if (mm) mm.hidden = true;
    var pm = $('#projectMenu'); if (pm) pm.hidden = true;
    var am = $('#attachMenu'); if (am) am.hidden = true;
    hideSlash();
  }

  function openAttachMenu() {
    var m = $('#attachMenu');
    if (!m) return;
    if (!m.hidden) { m.hidden = true; return; }
    closeMenus();
    m.hidden = false;
    placeMenu(m);
  }

  function pick(engineId, modelId, ctx) {
    var e = ctx.engineById(engineId);
    ctx.st.engine = engineId;
    ctx.st.model = modelId;
    if (!e.efforts.includes(ctx.st.effort)) {
      ctx.st.effort = e.efforts.includes('medium') ? 'medium' : e.efforts[0] || '';
    }
    if (!e.write) ctx.st.mode = 'read';
    ctx.st.team = '';
    if (ctx.saveSettings) ctx.saveSettings();
    if (ctx.refreshControls) ctx.refreshControls();
    openModelMenu(true, ctx);
  }

  function openModelMenu(keep, ctx) {
    var menu = $('#modelMenu');
    if (!menu) return;
    if (!keep && !menu.hidden) { menu.hidden = true; return; }
    var keepScroll = menu.scrollTop;
    var pm = $('#projectMenu'); if (pm) pm.hidden = true;
    hideSlash();
    menu.replaceChildren();

    var ab = el('button', 'item auto');
    ab.type = 'button';
    ab.setAttribute('role', 'option');
    var ad = el('span', 'dot');
    ad.style.setProperty('--c', 'var(--accent)');
    var at = el('span');
    at.append(el('div', 't', t('team.auto')), el('div', 's', t('team.autoSub')));
    var ack = el('span', 'check');
    if (ctx.st.team === 'auto') ack.innerHTML = ctx.ICON.check;
    ab.append(ad, at, ack);
    ab.onclick = function () {
      ctx.st.team = 'auto';
      if (ctx.saveSettings) ctx.saveSettings();
      if (ctx.refreshControls) ctx.refreshControls();
      openModelMenu(true, ctx);
    };
    menu.appendChild(ab);

    var groups = (ctx.st.cfg.teams || []).map(function (tm) {
      return { tm: tm, list: ctx.st.cfg.engines.filter(function (x) { return x.team === tm.id; }) };
    }).filter(function (g) { return g.list.length; });

    groups.forEach(function (group) {
      var tm = group.tm;
      var list = group.list;
      var th = el('div', 'mgroup team');
      var td = el('span', 'dot');
      td.style.setProperty('--c', tm.color);
      th.append(td, document.createTextNode(t(tm.labelKey)));
      menu.appendChild(th);

      list.forEach(function (e) {
        e.models.forEach(function (m) {
          var blocked = !e.installed ? t('status.notInstalled') : (e.limitedUntil ? t('status.limited') : '');
          var b = el('button', 'item');
          b.type = 'button';
          b.disabled = !!blocked;
          b.setAttribute('role', 'option');
          var dot = el('span', 'dot');
          dot.style.setProperty('--c', e.color);
          var txt = el('span');
          txt.append(el('div', 't', m.label), el('div', 's', t(m.sub)));
          if (blocked) txt.appendChild(el('div', 'b', blocked));
          var ck = el('span', 'check');
          if (ctx.st.team !== 'auto' && e.id === ctx.st.engine && m.id === ctx.st.model) ck.innerHTML = ctx.ICON.check;
          b.append(dot, txt, ck);
          b.onclick = function () { pick(e.id, m.id, ctx); };
          menu.appendChild(b);
        });
      });
    });

    menu.hidden = false;
    placeMenu(menu);
    menu.scrollTop = keepScroll;
  }

  var cmdName = function (c) { return t('slashName.' + c.id); };

  function hideSlash() {
    var sm = $('#slashMenu');
    if (sm) sm.hidden = true;
    slashList = [];
  }

  function updateSlash(commands, onRun) {
    var promptBox = $('#prompt');
    if (!promptBox) return;
    var v = promptBox.value;
    if (!/^\/[^\s]*$/.test(v)) { hideSlash(); return; }
    slashList = commands.filter(function (c) { return cmdName(c).startsWith(v.toLowerCase()); });
    if (!slashList.length) { hideSlash(); return; }
    slashIdx = Math.min(slashIdx, slashList.length - 1);
    var menu = $('#slashMenu');
    if (!menu) return;
    menu.replaceChildren();
    slashList.forEach(function (c, i) {
      var b = el('button', 'item' + (i === slashIdx ? ' sel' : ''));
      b.type = 'button';
      b.append(el('span', 't', cmdName(c)), el('span', 's', t('slash.' + c.id)));
      b.onclick = function () { onRun(c); };
      menu.appendChild(b);
    });
    var mm = $('#modelMenu'); if (mm) mm.hidden = true;
    var pm = $('#projectMenu'); if (pm) pm.hidden = true;
    menu.hidden = false;
    placeMenu(menu);
  }

  function runSlash(c, autosize) {
    var promptBox = $('#prompt');
    if (promptBox) promptBox.value = '';
    if (typeof autosize === 'function') autosize();
    hideSlash();
    if (c && typeof c.run === 'function') c.run();
  }

  root.ObsComposerMenus = {
    placeMenu: placeMenu,
    closeMenus: closeMenus,
    openAttachMenu: openAttachMenu,
    openModelMenu: openModelMenu,
    pick: pick,
    cmdName: cmdName,
    hideSlash: hideSlash,
    updateSlash: updateSlash,
    runSlash: runSlash,
    getSlashList: function () { return slashList; },
    getSlashIdx: function () { return slashIdx; },
    setSlashIdx: function (idx) { slashIdx = idx; }
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = root.ObsComposerMenus;
  }
})(typeof window !== 'undefined' ? window : globalThis);
