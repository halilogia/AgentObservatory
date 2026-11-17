// @ts-mandatory: İstem Durakları (Prompt Waypoints Minimap & Scroll Navigasyonu) modülü.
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

  function updateActiveWaypoint(mainEl) {
    var nav = $('#promptWaypoints');
    if (!nav || nav.hidden) return;
    var thread = $('#thread');
    if (!thread) return;
    var userElements = thread.querySelectorAll('.msg.user');
    if (!userElements.length) return;

    var m = mainEl || $('#main');
    if (!m) return;
    var viewCenter = m.scrollTop + (m.clientHeight / 2);
    var bestIdx = 0;
    var minDiff = Infinity;

    userElements.forEach(function (elem, idx) {
      var top = elem.offsetTop;
      var diff = Math.abs(top - viewCenter);
      if (diff < minDiff) {
        minDiff = diff;
        bestIdx = idx;
      }
    });

    var buttons = nav.querySelectorAll('.p-stop');
    buttons.forEach(function (b, idx) {
      b.classList.toggle('active', idx === bestIdx);
    });
  }

  function syncPromptWaypoints(chat, smartTitleFn, mainEl) {
    var nav = $('#promptWaypoints');
    if (!nav) return;
    if (!chat || !chat.messages) {
      nav.hidden = true;
      nav.replaceChildren();
      return;
    }

    var userPrompts = [];
    chat.messages.forEach(function (m, i) {
      if (m.r === 'u' && m.text) {
        userPrompts.push({ text: m.text, msgIdx: i });
      }
    });

    if (userPrompts.length < 2) {
      nav.hidden = true;
      nav.replaceChildren();
      return;
    }

    nav.hidden = false;
    nav.replaceChildren();

    var smartTitle = smartTitleFn || function (t) { return t; };

    userPrompts.forEach(function (item, pIdx) {
      var btn = el('button', 'p-stop' + (pIdx < 3 ? ' pill' : ''));
      btn.type = 'button';
      btn.setAttribute('aria-label', (pIdx + 1) + '. İstem: ' + item.text.slice(0, 30));
      btn.dataset.pIdx = String(pIdx);

      var mark = el('span', 'p-stop-mark');
      btn.appendChild(mark);

      var tip = el('span', 'p-stop-tip');
      var clean = smartTitle(item.text) || item.text.replace(/\s+/g, ' ').trim();
      var preview = clean.length > 32 ? clean.slice(0, 30) + '…' : clean;
      tip.textContent = (pIdx + 1) + '. ' + preview;
      btn.appendChild(tip);

      btn.onclick = function (e) {
        e.stopPropagation();
        var thread = $('#thread');
        var userElements = thread ? thread.querySelectorAll('.msg.user') : [];
        var targetEl = userElements[pIdx];
        if (!targetEl) return;
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        targetEl.classList.remove('prompt-highlight');
        void targetEl.offsetWidth;
        targetEl.classList.add('prompt-highlight');
        setTimeout(function () { targetEl.classList.remove('prompt-highlight'); }, 1300);

        nav.querySelectorAll('.p-stop').forEach(function (b) { b.classList.remove('active'); });
        btn.classList.add('active');
      };

      nav.appendChild(btn);
    });

    updateActiveWaypoint(mainEl);
  }

  root.ObsWaypoints = {
    syncPromptWaypoints: syncPromptWaypoints,
    updateActiveWaypoint: updateActiveWaypoint
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = root.ObsWaypoints;
  }
})(typeof window !== 'undefined' ? window : globalThis);
