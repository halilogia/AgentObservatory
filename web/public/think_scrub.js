// @ts-mandatory: Model düşünme ve akıl yürütme çabası (effort) kaydırıcı/slider kontrolcüsü modülü.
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

  var scrubbingThink = false;
  var cachedSliderRect = null;

  function calculateEffortIndex(ratio, currentIdx, total) {
    if (total <= 1) return 0;
    var raw = ratio * (total - 1);
    var candidate = Math.round(raw);
    if (currentIdx >= 0 && currentIdx < total && candidate !== currentIdx) {
      var boundary = (currentIdx + candidate) / 2;
      // histerezis eşiği: kaydırırken adımlar arasında gidip gelmeyi (salınım / jitter) önler
      if (Math.abs(raw - boundary) < 0.14) {
        return currentIdx;
      }
    }
    return Math.min(total - 1, Math.max(0, candidate));
  }

  function renderThink(ctx) {
    var c = ctx || root._obsCtx || {};
    var st = c.st || root.st;
    var engineById = c.engineById || root.engineById;
    var ICON = c.ICON || root.ICON || {};
    var box = $('#think');
    if (!box || !st || !engineById) return;

    var e = engineById(st.engine);
    if (!e) return;

    box.hidden = !e.efforts.length;
    if (!e.efforts.length) return;

    box.style.setProperty('--c', e.color);
    box.tabIndex = 0;
    box.setAttribute('role', 'slider');
    box.setAttribute('aria-label', t('effort.title'));
    box.setAttribute('aria-valuemin', '0');
    box.setAttribute('aria-valuemax', String(e.efforts.length - 1));

    if (box.dataset.engine !== e.id) {
      box.replaceChildren();
      box.dataset.engine = e.id;

      var ico = el('span', 'tb-ico');
      ico.innerHTML = ICON.think || '💭';
      box.appendChild(ico);

      var slider = el('div', 'tb-slider');
      var rail = el('div', 'tb-rail');
      var fill = el('div', 'tb-fill');
      rail.appendChild(fill);

      var pips = el('div', 'tb-pips');
      e.efforts.forEach(function (x, i) {
        var pip = el('span', 'tb-pip');
        var pct = e.efforts.length > 1 ? (i / (e.efforts.length - 1)) * 100 : 0;
        pip.style.left = pct + '%';
        pips.appendChild(pip);
      });
      rail.appendChild(pips);

      var knob = el('div', 'tb-knob');
      rail.appendChild(knob);
      slider.appendChild(rail);
      box.appendChild(slider);

      var badge = el('span', 'tb-badge');
      box.appendChild(badge);
    }

    var idx = e.efforts.indexOf(st.effort);
    if (idx < 0) {
      idx = 0;
      st.effort = e.efforts[0];
    }

    box.setAttribute('aria-valuenow', String(idx));
    box.setAttribute('aria-valuetext', t('effort.' + st.effort));
    box.title = t('effort.title') + ': ' + t('effort.' + st.effort);

    var curPct = e.efforts.length > 1 ? (idx / (e.efforts.length - 1)) * 100 : 0;
    var curKnob = box.querySelector('.tb-knob');
    if (curKnob) curKnob.style.left = curPct + '%';
    var curFill = box.querySelector('.tb-fill');
    if (curFill) curFill.style.width = curPct + '%';
    var curBadge = box.querySelector('.tb-badge');
    if (curBadge) curBadge.textContent = t('effort.' + st.effort);
  }

  function scrubEffort(clientX, isInitial, ctx) {
    var c = ctx || root._obsCtx || {};
    var st = c.st || root.st;
    var engineById = c.engineById || root.engineById;
    var saveSettings = c.saveSettings || root.saveSettings || function () {};
    var e = engineById ? engineById(st.engine) : null;
    if (!e || !e.efforts.length) return;

    var box = $('#think');
    if (!box) return;
    var slider = box.querySelector('.tb-slider') || box;
    var rect = cachedSliderRect || slider.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;

    var clampedX = Math.max(0, Math.min(clientX - rect.left, rect.width));
    var ratio = clampedX / rect.width;
    var total = e.efforts.length;
    var curIdx = Math.max(0, e.efforts.indexOf(st.effort));
    var idx = isInitial
      ? Math.min(total - 1, Math.max(0, Math.round(ratio * (total - 1))))
      : calculateEffortIndex(ratio, curIdx, total);

    var targetEffort = e.efforts[idx];
    if (st.effort !== targetEffort) {
      st.effort = targetEffort;
      saveSettings();
      renderThink(ctx);
    }
  }

  function initThinkScrub(ctx) {
    var box = $('#think');
    if (!box) return;
    var c = ctx || root._obsCtx || {};
    var st = c.st || root.st;
    var engineById = c.engineById || root.engineById;
    var saveSettings = c.saveSettings || root.saveSettings || function () {};
    var refreshControls = c.refreshControls || root.refreshControls || function () {};

    box.addEventListener('pointerdown', function (ev) {
      if (ev.button !== 0) return;
      var e = engineById ? engineById(st.engine) : null;
      if (!e || !e.efforts.length) return;
      scrubbingThink = true;
      box.classList.add('scrubbing');
      var slider = box.querySelector('.tb-slider') || box;
      cachedSliderRect = slider.getBoundingClientRect();
      try { box.setPointerCapture(ev.pointerId); } catch (_e) {}
      scrubEffort(ev.clientX, true, ctx);
    });

    box.addEventListener('pointermove', function (ev) {
      if (!scrubbingThink) return;
      scrubEffort(ev.clientX, false, ctx);
    });

    var stopScrub = function (ev) {
      if (!scrubbingThink) return;
      scrubbingThink = false;
      cachedSliderRect = null;
      box.classList.remove('scrubbing');
      try { box.releasePointerCapture(ev.pointerId); } catch (_e) {}
      saveSettings();
    };

    box.addEventListener('pointerup', stopScrub);
    box.addEventListener('pointercancel', stopScrub);

    box.addEventListener('wheel', function (ev) {
      var e = engineById ? engineById(st.engine) : null;
      if (!e || !e.efforts.length) return;
      ev.preventDefault();
      var dir = ev.deltaY < 0 ? 1 : -1;
      var curIdx = Math.max(0, e.efforts.indexOf(st.effort));
      var nextIdx = Math.min(e.efforts.length - 1, Math.max(0, curIdx + dir));
      if (nextIdx !== curIdx) {
        st.effort = e.efforts[nextIdx];
        saveSettings();
        refreshControls();
      }
    }, { passive: false });
  }

  function thinkKey(ev, ctx) {
    var c = ctx || root._obsCtx || {};
    var st = c.st || root.st;
    var engineById = c.engineById || root.engineById;
    var saveSettings = c.saveSettings || root.saveSettings || function () {};
    var refreshControls = c.refreshControls || root.refreshControls || function () {};
    var e = engineById ? engineById(st.engine) : null;
    if (!e) return;

    var d = ev.key === 'ArrowRight' || ev.key === 'ArrowUp' ? 1 : (ev.key === 'ArrowLeft' || ev.key === 'ArrowDown' ? -1 : 0);
    if (!d) return;
    ev.preventDefault();
    var cur = e.efforts.indexOf(st.effort);
    var i = Math.min(e.efforts.length - 1, Math.max(0, (cur >= 0 ? cur : 0) + d));
    st.effort = e.efforts[i];
    saveSettings();
    refreshControls();
    var b = $('#think');
    if (b) b.focus();
  }

  root.ObsThinkScrub = {
    renderThink: renderThink,
    initThinkScrub: initThinkScrub,
    thinkKey: thinkKey,
    scrubEffort: scrubEffort,
    calculateEffortIndex: calculateEffortIndex
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = root.ObsThinkScrub;
  }
})(typeof window !== 'undefined' ? window : globalThis);
