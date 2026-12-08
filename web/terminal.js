// @ts-mandatory: Tarayicidan dogrudan servis edilen statik istemci betigi; derleme adimi yok, xterm UMD globalini bekler.
// Tarayıcı içi terminal: xterm.js + WebSocket -> sunucudaki PTY (node-pty/ConPTY).
// Kullanım: ObsTerminal.open({ agent, sessionId, cwd }) — aynı oturuma gerçek TTY istemcisi bağlar.
(function () {
  var TOKEN = (document.querySelector('meta[name="obs-token"]') || {}).content || '';
  var state = null;

  function api(path, body) {
    return fetch(path, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-observatory-token': TOKEN },
      body: JSON.stringify(body || {})
    }).then(function (r) {
      return r.json().then(function (data) {
        if (!r.ok) {
          var err = new Error(data && (data.error || data.code) || ('HTTP ' + r.status));
          err.code = data && data.code;
          throw err;
        }
        return data;
      });
    });
  }

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text) node.textContent = text;
    return node;
  }

  function label(key, fallback) {
    try {
      var i18n = window.ObsI18n;
      if (i18n && typeof i18n.t === 'function') {
        var val = i18n.t(key);
        if (val && val !== key) return val;
      }
    } catch (e) { /* yoksay */ }
    return fallback;
  }

  function ensurePanel() {
    var panel = document.getElementById('obsTerm');
    if (panel) return panel;
    panel = el('section', 'obs-term');
    panel.id = 'obsTerm';
    panel.hidden = true;
    panel.innerHTML =
      '<header class="obs-term-bar">' +
      '<span class="obs-term-dot"></span>' +
      '<span class="obs-term-title"></span>' +
      '<span class="obs-term-meta"></span>' +
      '<button type="button" class="obs-term-btn" data-act="kill"></button>' +
      '<button type="button" class="obs-term-btn" data-act="close">x</button>' +
      '</header>' +
      '<div class="obs-term-body"></div>';
    document.body.appendChild(panel);
    return panel;
  }

  function destroy(kill) {
    if (!state) return;
    var current = state;
    state = null;
    if (kill && current.info && current.info.id) {
      api('/api/terminal/kill', { termId: current.info.id }).catch(function () { /* oturum zaten kapanmış */ });
    }
    try { if (current.ws) current.ws.close(); } catch (e) { /* zaten kapalı */ }
    try { if (current.resizeObserver) current.resizeObserver.disconnect(); } catch (e) { /* desteklenmiyor */ }
    try { if (current.term) current.term.dispose(); } catch (e) { /* zaten atıldı */ }
    if (current.panel) {
      current.panel.hidden = true;
      var body = current.panel.querySelector('.obs-term-body');
      if (body) body.replaceChildren();
    }
  }

  function sendResize(current) {
    if (!current.fit || !current.ws || current.ws.readyState !== 1) return;
    try { current.fit.fit(); } catch (e) { return; }
    current.ws.send(JSON.stringify({ t: 'r', c: current.term.cols, r: current.term.rows }));
  }

  function connect(current) {
    var proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    var url = proto + '//' + location.host + '/api/terminal/ws?termId=' + encodeURIComponent(current.info.id) +
      '&token=' + encodeURIComponent(TOKEN);
    var ws = new WebSocket(url);
    current.ws = ws;
    ws.onopen = function () {
      current.retries = 0;
      current.panel.classList.remove('is-down');
      sendResize(current);
    };
    ws.onmessage = function (ev) {
      var msg;
      try { msg = JSON.parse(ev.data); } catch (e) { return; }
      if (msg.t === 'o' && typeof msg.d === 'string') current.term.write(msg.d);
      else if (msg.t === 'x') {
        current.term.write('\r\n\x1b[2m[terminal kapandi: ' + (msg.r || 'exit') + ' ' + msg.c + ']\x1b[0m\r\n');
        current.panel.classList.add('is-down');
      }
    };
    ws.onclose = function () {
      if (!state || state !== current) return;
      current.panel.classList.add('is-down');
      if (current.retries >= 3) return;
      current.retries += 1;
      setTimeout(function () {
        if (state === current) connect(current);
      }, 800 * current.retries);
    };
  }

  function open(opts) {
    opts = opts || {};
    if (state) destroy(true);
    if (!window.Terminal || !window.FitAddon) {
      return Promise.reject(new Error('xterm yuklenemedi'));
    }
    var panel = ensurePanel();
    var body = panel.querySelector('.obs-term-body');
    body.replaceChildren();
    panel.hidden = false;
    panel.classList.remove('is-down');
    panel.querySelector('.obs-term-title').textContent = opts.title || opts.agent || 'terminal';
    panel.querySelector('.obs-term-meta').textContent = '';
    var killBtn = panel.querySelector('[data-act="kill"]');
    var closeBtn = panel.querySelector('[data-act="close"]');
    killBtn.textContent = label('term.kill', 'durdur');
    killBtn.onclick = function () { destroy(true); };
    closeBtn.onclick = function () { destroy(false); };

    var term = new window.Terminal({
      cursorBlink: true,
      fontFamily: 'ui-monospace, SFMono-Regular, Consolas, monospace',
      fontSize: 13,
      scrollback: 4000,
      theme: { background: '#0b0d10', foreground: '#e6e6e6', cursor: '#7ee787' }
    });
    var fit = new window.FitAddon.FitAddon();
    term.loadAddon(fit);
    term.open(body);
    try { fit.fit(); } catch (e) { /* olcu henuz yok */ }

    var current = { panel: panel, term: term, fit: fit, ws: null, info: null, retries: 0, resizeObserver: null };
    state = current;

    term.onData(function (data) {
      if (current.ws && current.ws.readyState === 1) current.ws.send(JSON.stringify({ t: 'i', d: data }));
    });

    if (window.ResizeObserver) {
      current.resizeObserver = new ResizeObserver(function () {
        try { fit.fit(); } catch (e) { return; }
        sendResize(current);
      });
      current.resizeObserver.observe(body);
    }

    return api('/api/terminal/open', {
      agent: opts.agent || '',
      sessionId: opts.sessionId || '',
      cwd: opts.cwd || '',
      cols: term.cols,
      rows: term.rows
    }).then(function (info) {
      if (state !== current) {
        if (info && info.id) {
          api('/api/terminal/kill', { termId: info.id }).catch(function () { /* oturum zaten kapanmış */ });
        }
        return info;
      }
      current.info = info;
      panel.querySelector('.obs-term-meta').textContent = info.agent + ' · ' + info.cwd;
      connect(current);
      return info;
    }).catch(function (err) {
      if (state === current) destroy(false);
      throw err;
    });
  }

  window.ObsTerminal = { open: open, close: function () { destroy(true); } };
})();
