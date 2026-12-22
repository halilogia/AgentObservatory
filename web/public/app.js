// @ts-mandatory: Tarayıcıda sıfır-derleme (zero-build CSP script-src self) ile doğrudan çalışan ana istemci modülüdür.
(() => {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const TOKEN = document.querySelector('meta[name="obs-token"]').content;
  const I18N = ObsI18n;
  const t = (key, params) => I18N.t(key, params);
  const svg = (d, extra = '') => `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" ${extra}>${d}</svg>`;
  const ICON = {
    chev: svg('<path d="M4 6l4 4 4-4"/>'),
    cup: svg('<path d="M3 7h8v3.5A2.5 2.5 0 0 1 8.5 13h-3A2.5 2.5 0 0 1 3 10.5z"/><path d="M11 8h1.2a1.3 1.3 0 0 1 0 2.6H11"/><path d="M5.5 2.5c-.6.7.6 1.3 0 2M8 2.5c-.6.7.6 1.3 0 2"/>'),
    caps: svg('<path d="M8 2.5l1.3 3.2 3.2 1.3-3.2 1.3L8 11.5 6.7 8.3 3.5 7l3.2-1.3z"/><path d="M12.5 11v3M11 12.5h3"/>'),
    think: svg('<path d="M8 2.5a4 4 0 00-2 7.4V11h4V9.9A4 4 0 008 2.5z"/><path d="M6.5 13.5h3"/>'),
    phone: svg('<rect x="5" y="1.8" width="6" height="12.4" rx="1.6"/><path d="M7.2 12.2h1.6"/>'),
    office: svg('<rect x="3.5" y="2" width="9" height="12" rx="1"/><path d="M6 5h1M9 5h1M6 8h1M9 8h1M7 14v-2.5h2V14"/>'),
    undo: svg('<path d="M6 3.5L3 6.5l3 3"/><path d="M3 6.5h6.5a3.5 3.5 0 010 7H6"/>'),
    check: svg('<path d="M3.5 8.5l3 3 6-7"/>'),
    folder: svg('<path d="M2 4.5A1.5 1.5 0 013.5 3h2.3l1.4 1.5h5.3A1.5 1.5 0 0114 6v5.5a1.5 1.5 0 01-1.5 1.5h-9A1.5 1.5 0 012 11.5z"/>'),
    folderPlus: svg('<path d="M2 4.5A1.5 1.5 0 013.5 3h2.3l1.4 1.5h5.3A1.5 1.5 0 0114 6v5.5a1.5 1.5 0 01-1.5 1.5h-9A1.5 1.5 0 012 11.5z"/><path d="M10 9.5h3M11.5 8v3"/>'),
    lock: svg('<rect x="3.5" y="7" width="9" height="6" rx="1.5"/><path d="M5.5 7V5.5a2.5 2.5 0 015 0V7"/>'),
    pen: svg('<path d="M3 13l.7-2.8L10.9 3a1.2 1.2 0 011.7 0l.4.4a1.2 1.2 0 010 1.7L5.8 12.3z"/>'),
    up: svg('<path d="M8 13V3M3.5 7.5L8 3l4.5 4.5"/>'),
    plus: svg('<path d="M8 3v10M3 8h10"/>'),
    paperclip: svg('<path d="M13.2 7.1l-6.4 6.4a3.5 3.5 0 01-5-5l6.4-6.4a2.4 2.4 0 013.4 3.4L5.2 11.9a1.2 1.2 0 01-1.7-1.7L9.2 4.5"/>'),
    panel: svg('<rect x="2" y="3" width="12" height="10" rx="2"/><path d="M6 3v10"/>'),
    x: svg('<path d="M4 4l8 8M12 4l-8 8"/>'),
    sun: svg('<circle cx="8" cy="8" r="2.8"/><path d="M8 1.8v1.6M8 12.6v1.6M1.8 8h1.6M12.6 8h1.6M3.6 3.6l1.1 1.1M11.3 11.3l1.1 1.1M3.6 12.4l1.1-1.1M11.3 4.7l1.1-1.1"/>'),
    moon: svg('<path d="M13 9.6A5.4 5.4 0 016.4 3 5.4 5.4 0 108 13.4a5.4 5.4 0 005-3.8z"/>'),
    archive: svg('<rect x="2" y="3" width="12" height="3" rx="1"/><path d="M3 6v6.5A1.5 1.5 0 004.5 14h7a1.5 1.5 0 001.5-1.5V6"/><path d="M6.5 9h3"/>'),
    unarchive: svg('<rect x="2" y="3" width="12" height="3" rx="1"/><path d="M3 6v6.5A1.5 1.5 0 004.5 14h7a1.5 1.5 0 001.5-1.5V6"/><path d="M8 11.5V7.5M6.2 9.2L8 7.5l1.8 1.7"/>'),
    library: svg('<rect x="2.5" y="2.5" width="11" height="11" rx="2"/><circle cx="6" cy="6" r="1.1"/><path d="M3.2 12l3.3-3.2 2.2 2.1 2-1.9 2.1 3"/>'),
    glasses: svg('<path d="M2 6h12M4.5 6L3.5 3.5h9L11.5 6"/><circle cx="5" cy="10.5" r="2.5"/><circle cx="11" cy="10.5" r="2.5"/><path d="M7.5 10.5h1"/>'),
    sfxOn: svg('<path d="M2.5 6.2h2.4l3.6-2.9v9.4L4.9 9.8H2.5z"/><path d="M11 5.6a3.5 3.5 0 010 4.8M12.8 3.8a6 6 0 010 8.4"/>'),
    sfxOff: svg('<path d="M2.5 6.2h2.4l3.6-2.9v9.4L4.9 9.8H2.5z"/><path d="M11 6l3 4M14 6l-3 4"/>'),
    stop: '<svg viewBox="0 0 16 16"><rect x="4" y="4" width="8" height="8" rx="1.5" fill="currentColor"/></svg>'
  };
  const st = { cfg: null, engine: 'claude', model: 'sonnet', effort: 'medium', mode: 'write', cwd: '', running: null, project: null, team: '' }; // team: 'auto' = otomatik yönlendirme, '' = elle seçim
  const views = new Map();
  let chat = null;
  let early = [];
  let stick = true;
  const locale = () => (I18N.language === 'tr' ? 'tr-TR' : 'en-US');

  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const engineById = (id) => st.cfg.engines.find((e) => e.id === id);
  const teamById = (id) => ((st.cfg && st.cfg.teams) || []).find((x) => x.id === id);
  const teamOf = (engineId) => { const e = st.cfg && engineById(engineId); return e ? teamById(e.team) : null; };
  const fmtTok = (n) => (n >= 1000 ? (n / 1000).toFixed(n >= 10000 ? 0 : 1) + 'k' : String(n));
  /** Agent Token Observatory kokpiti ayni makinede 8088 portunda kosar. */
  const analyzerBase = () => location.protocol + '//' + location.hostname + ':8088/';
  const lsGet = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch { /* yoksay */ } };
  const saveSettings = () => lsSet('obs-web', JSON.stringify({ engine: st.engine, model: st.model, effort: st.effort, cwd: st.cwd, project: st.project, team: st.team }));

  async function api(path, body) {
    const r = await fetch(path, body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json', 'x-observatory-token': TOKEN }, body: JSON.stringify(body) });
    let j = {}; try { j = await r.json(); } catch { /* gövde yok */ }
    if (!r.ok) throw Object.assign(new Error(j.error || 'HTTP ' + r.status), { info: j });
    return j;
  }
  /** sunucu hata kodunu seçili dile çevirir; kod yoksa sunucu metnini gösterir */
  function apiMsg(err) {
    const i = err.info || {};
    return i.code ? t('api.' + i.code, i.params || {}) : err.message;
  }

  // ---------- kaydırma ve kopyalama ----------
  const main = () => $('#main');
  function scrollDown(force) {
    if (force) stick = true;
    if (!stick) return;
    requestAnimationFrame(() => { main().scrollTop = main().scrollHeight; });
  }
  function onScroll() {
    const m = main();
    stick = m.scrollHeight - m.scrollTop - m.clientHeight < 80;
    $('#jump').hidden = stick || !$('#thread').childElementCount;
    updateActiveWaypoint();
  }

  // ---------- İstem Durakları (Prompt Waypoints Minimap) ----------
  function syncPromptWaypoints() {
    ObsWaypoints.syncPromptWaypoints(chat, smartTitle, main());
  }
  function updateActiveWaypoint() {
    ObsWaypoints.updateActiveWaypoint(main());
  }
  const copyText = (val, btn) => ObsMarkdown.copyText(val, btn);
  const renderMd = (box, text) => ObsMarkdown.renderMd(box, text, { onCopy: copyText, copyLabel: t('common.copy') });

  /** Merge öncesi çakışma ön denetimi: çalışma ağacına dokunmaz. */
  async function checkWorktreeConflicts(task, btn) {
    return ObsWorktreeLease.checkWorktreeConflicts(task, btn, api, apiMsg);
  }

  /** İzole worktree dalını test kapısından geçirip ana dala birleştirir; onay kullanıcıdan alınır. */
  async function acceptWorktree(task) {
    return ObsWorktreeLease.acceptWorktree(task, api, apiMsg);
  }

  const toolKind = (name) => ObsMarkdown.toolKind(name);
  const toolSummary = (name, input) => ObsMarkdown.toolSummary(name, input);
  const noticeFor = (d) => ObsMarkdown.noticeFor(d);
  const noticeText = (n) => ObsMarkdown.noticeText(n);
  const metaText = (m) => ObsMarkdown.metaText(m);
  const smartTitle = (raw) => ObsMarkdown.smartTitle(raw);
  function ensureChat(firstText) {
    if (chat) return;
    chat = { id: ObsStore.newId(), title: smartTitle(firstText), created: Date.now(), updated: Date.now(), session: null, project: st.project || null, messages: [] };
  }
  function persist() { if (chat && chat.messages.length) { if (chat.ephemeral) return; ObsStore.save(chat); renderHistory(); } }
  function when(ts) {
    const m = Math.round((Date.now() - ts) / 60000);
    if (m < 1) return t('time.now'); if (m < 60) return t('time.min', { n: m }); if (m < 1440) return t('time.hour', { n: Math.round(m / 60) });
    return new Date(ts).toLocaleDateString(locale(), { day: 'numeric', month: 'short' });
  }
  // ---------- projeler: ad + klasör + talimatlar; sohbetler `chat.project` ile bağlanır ----------
  const pcol = () => { try { return new Set(JSON.parse(lsGet('obs-pcol') || '[]')); } catch { return new Set(); } };
  const savePcol = (s) => lsSet('obs-pcol', JSON.stringify([...s]));
  function renderCrumb() {
    const p = st.project ? ObsProjects.get(st.project) : null; if (st.project && !p) st.project = null;
    const c = $('#crumb'); c.hidden = !p; if (!p) return;
    const x = el('span', 'ico'); x.innerHTML = ICON.x;
    const label = el('span', 'crumb-content');
    label.append(el('span', 'crumb-prefix', I18N.language === 'tr' ? 'PROJE' : 'PROJECT'), ' ', p.name);
    c.replaceChildren(label, x); c.title = t('proj.leave'); c.setAttribute('aria-label', t('proj.leave') + ': ' + p.name);
  }
  function selectProject(id) {
    if (st.running) { $('#foot').textContent = t('foot.busy'); return; }
    const p = ObsProjects.get(id); if (!p) return;
    st.project = id; ObsProjects.touch(id); if (p.cwd) st.cwd = p.cwd;
    saveSettings(); newChat(); refreshControls(); renderCrumb(); renderHistory(); closeNavOnMobile();
  }
  function leaveProject() {
    st.project = null;
    saveSettings();
    newChat();
    refreshControls();
    renderCrumb();
    renderHistory();
  }
  function openProjectDialog(p) {
    ObsProjectTree.openProjectDialog(p, {
      st, api, apiMsg, t, el, ICON, ObsProjects, selectProject,
      refreshConfig, refreshControls, saveSettings, renderCrumb, renderHistory, closeMenus, ask
    });
  }

  const chatHistoryCtx = () => ({
    getCurrentChat: () => chat,
    setCurrentChat: (c) => { chat = c; },
    getTermSessions: () => termSessions,
    loadChat,
    loadTermSession,
    newChat,
    renderHistory,
    setOfficeView,
    setLibraryActive: (v) => { libraryActive = v; },
    setArchiveActive: (v) => { archiveActive = v; },
    isArchiveActive: () => archiveActive,
    clearThread,
    closeNavOnMobile,
    when,
    engineById,
    ICON,
    I18N,
    st
  });
  function chatRow(c, nested) { return ObsChatHistory.chatRow(c, nested, chatHistoryCtx()); }
  let libraryActive = false;
  let archiveActive = false;
  let libraryItems = [];
  const termArcSet = () => ObsChatHistory.termArcSet();
  const saveTermArc = (set) => ObsChatHistory.saveTermArc(set);
  const isTermArchived = (s, now, set) => ObsChatHistory.isTermArchived(s, now, set);
  function toggleTermArchived(id) { return ObsChatHistory.toggleTermArchived(id, chatHistoryCtx()); }
  async function openLibraryView() {
    if (st.running) { $('#foot').textContent = t('foot.busy'); return; }
    setOfficeView(false);
    libraryActive = true;
    archiveActive = false;
    chat = null;
    clearThread();
    $('#empty').hidden = true;
    const th = $('#thread');
    const wrap = el('div', 'lib-wrap');
    const head = el('div', 'lib-head');
    head.appendChild(el('h2', 'lib-title', I18N.language === 'tr' ? 'Kitaplık' : 'Library'));
    wrap.appendChild(head);
    const grid = el('div', 'lib-grid');
    grid.appendChild(el('div', 'hud-muted', t('lib.loading')));
    wrap.appendChild(grid);
    th.appendChild(wrap);
    renderHistory();
    closeNavOnMobile();
    try {
      const ctl = new AbortController();
      const to = setTimeout(() => ctl.abort(), 15000);
      try {
        const r = await fetch('/api/library', { signal: ctl.signal });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        libraryItems = await r.json();
      } finally { clearTimeout(to); }
    } catch { libraryItems = null; }
    if (!libraryActive) return;
    grid.replaceChildren();
    if (!libraryItems) {
      grid.appendChild(el('div', 'hud-muted', t('lib.error')));
      return;
    }
    if (!libraryItems.length) {
      grid.appendChild(el('div', 'hud-muted', t('lib.empty')));
      return;
    }
    libraryItems.forEach((it, idx) => {
      const card = el('div', 'lib-card');
      const src = libSrc(it);
      const thumbBox = el('div', 'lib-thumb-box');
      if (it.ext === 'html') {
        thumbBox.appendChild(el('span', 'lib-html', 'HTML'));
      } else {
        const img = el('img', 'lib-thumb');
        if (it.name.includes('.px') || it.name.includes('pixel') || it.size < 50000) img.style.imageRendering = 'pixelated';
        img.src = src; img.alt = it.name; img.loading = 'lazy';
        thumbBox.appendChild(img);
      }
      const meta = el('div', 'lib-meta');
      meta.appendChild(el('span', 'lib-name', it.name));
      meta.appendChild(el('span', 'lib-ext', it.ext));
      card.append(thumbBox, meta);
      card.title = it.title + (it.path ? '\n' + it.path : '');
      card.tabIndex = 0;
      card.onclick = () => openLightbox(idx);
      card.onkeydown = (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); openLightbox(idx); } };
      grid.appendChild(card);
    });
  }
  const libSrc = (it) => it.widgetId ? '/api/library/widget?id=' + encodeURIComponent(it.widgetId) : '/api/library/file?path=' + encodeURIComponent(it.path);
  // Kitaplık önizleme penceresi (lightbox): kapat (X / Esc / arka plan), ok tuşlarıyla gezin, orijinali aç, kaynak sohbeti aç
  let lightbox = null;
  function closeLightbox() {
    if (!lightbox) return;
    document.removeEventListener('keydown', lightbox.onKey, true);
    lightbox.root.remove();
    lightbox = null;
  }
  function openLightbox(start) {
    closeLightbox();
    const items = libraryItems || [];
    if (!items.length) return;
    let cur = Math.max(0, Math.min(start, items.length - 1));
    const root = el('div', 'lb-backdrop'); root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true');
    const box = el('div', 'lb-box');
    const top = el('div', 'lb-top');
    const info = el('div', 'lb-info');
    const nameEl = el('span', 'lb-name'); const extEl = el('span', 'lib-ext');
    info.append(nameEl, extEl);
    const actions = el('div', 'lb-actions');
    const srcBtn = el('button', 'lb-btn', t('lib.openSource')); srcBtn.type = 'button';
    const origBtn = el('a', 'lb-btn', t('lib.openOriginal')); origBtn.target = '_blank'; origBtn.rel = 'noopener';
    const closeBtn = el('button', 'lb-btn lb-icon'); closeBtn.type = 'button'; closeBtn.setAttribute('aria-label', t('lib.close')); closeBtn.title = t('lib.close'); closeBtn.innerHTML = ICON.x;
    actions.append(srcBtn, origBtn, closeBtn);
    top.append(info, actions);
    const stage = el('div', 'lb-stage');
    const prev = el('button', 'lb-nav prev'); prev.type = 'button'; prev.setAttribute('aria-label', t('lib.prev')); prev.innerHTML = ICON.chev;
    const next = el('button', 'lb-nav next'); next.type = 'button'; next.setAttribute('aria-label', t('lib.next')); next.innerHTML = ICON.chev;
    const view = el('div', 'lb-view');
    stage.append(prev, view, next);
    box.append(top, stage);
    root.appendChild(box);
    const show = () => {
      const it = items[cur];
      const src = libSrc(it);
      nameEl.textContent = it.name; extEl.textContent = it.ext + ' · ' + (cur + 1) + '/' + items.length;
      origBtn.href = src;
      srcBtn.hidden = !it.sessionId;
      srcBtn.title = it.sessionId ? (it.agent || '') + ' · ' + it.sessionId : '';
      view.replaceChildren();
      if (it.ext === 'html') {
        const fr = el('iframe', 'lb-frame'); fr.setAttribute('sandbox', 'allow-scripts'); fr.src = src; fr.title = it.name;
        view.appendChild(fr);
      } else {
        const img = el('img', 'lb-img'); img.src = src; img.alt = it.name;
        view.appendChild(img);
      }
      prev.hidden = next.hidden = items.length < 2;
    };
    const step = (d) => { cur = (cur + d + items.length) % items.length; show(); };
    prev.onclick = () => step(-1); next.onclick = () => step(1);
    closeBtn.onclick = closeLightbox;
    root.addEventListener('mousedown', (ev) => { if (ev.target === root || ev.target === stage || ev.target === view) closeLightbox(); });
    srcBtn.onclick = () => { const it = items[cur]; closeLightbox(); openSourceChat(it); };
    const onKey = (ev) => {
      if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); closeLightbox(); }
      else if (ev.key === 'ArrowLeft') { ev.preventDefault(); step(-1); }
      else if (ev.key === 'ArrowRight') { ev.preventDefault(); step(1); }
    };
    document.addEventListener('keydown', onKey, true);
    document.body.appendChild(root);
    lightbox = { root, onKey };
    show();
    closeBtn.focus();
  }
  // Görselin üretildiği sohbeti kenar çubuğundan seçilmiş gibi açar; mümkünse ilgili mesaja kaydırır
  async function openSourceChat(it) {
    if (!it || !it.sessionId) return;
    const known = termSessions.find((x) => x.id === it.sessionId);
    const s = known || { id: it.sessionId, agent: it.agent || 'claude', model: '', title: it.title || '', start: it.mtime || 0, end: it.mtime || 0 };
    await loadTermSession(s);
    if (!chat || chat.termId !== it.sessionId) return;
    const ts = Number(it.mtime) || 0;
    const bots = chat.messages.filter((m) => m.r === 'b');
    let k = -1;
    bots.forEach((m, i) => { if (ts && Number(m.t0) <= ts + 1000) k = i; });
    // Satır içi widget ise ilgili show_widget araç satırına, değilse görselin üretildiği mesaja kaydırılır
    const widgetTools = it.widgetId ? [...document.querySelectorAll('#thread .tool')].filter((x) => /show_widget/.test(x.textContent)) : [];
    const target = widgetTools[it.seq || 0] || widgetTools[widgetTools.length - 1] || document.querySelectorAll('#thread .msg.bot')[k >= 0 ? k : 0];
    if (target && (ts || widgetTools.length)) {
      setTimeout(() => {
        target.scrollIntoView({ block: 'center' });
        target.classList.add('lb-flash');
        setTimeout(() => target.classList.remove('lb-flash'), 2400);
      }, 150);
    }
  }
  // Arşiv görünümü: Kitaplık gibi ana panelde açılır (açılır-kapanır menü değil)
  function openArchiveView() { return ObsChatHistory.openArchiveView(chatHistoryCtx()); }
  function renderArchiveList(list) { return ObsChatHistory.renderArchiveList(list, chatHistoryCtx()); }
  function refreshArchiveView() { return ObsChatHistory.refreshArchiveView(chatHistoryCtx()); }
  // ---------- WhatsApp Tarzı Direkt Ajan Seçimi (Agent Roster & 1-on-1 DM) ----------
  const SPECIALIST_ROSTER = [
    {
      id: 'pixel-artist',
      name: 'Pixel Artist',
      icon: '🎨',
      badge: 'pxl + pixelfx',
      color: '#a855f7',
      engine: 'agy',
      model: 'gemini-4-hydrogen',
      roleTr: '16x16 Piksel Sanat & Oyun VFX Uzmanı',
      roleEn: '16x16 Pixel Art & Game VFX Specialist',
      instructions:
        'Sen Pixel Artist uzman ajanısın. İki aracın var, işine göre seç.\n\n' +
        '1) STATİK SANAT — pxl.js DSL (`~/.gemini/config/skills/pxl-pixel-art/bin/pxl.js`): 16x16/32x32 sprite, tile, tileset, sahne, sprite sheet, elle kare animasyonu.\n' +
        '2) HAREKETLİ VFX — pixelfx (repo: `../pixelfx-custom`; çekirdek komşu `../pixelfx`, 244 hazır efekt, MIT): patlama, büyü, isabet, çevre efekti. Partikül simülasyonu, additive ışık katmanı, seeded determinizm, motora hazır Aseprite çıktısı.\n\n' +
        'VFX iş akışı (komutlar `pixelfx-custom` içinden):\n' +
        'node tools/render.mjs <kategori>/<ad> --max 8 --zoom 6   (gözle bak)\n' +
        'node tools/check.mjs <kategori>/<ad>                     (0 fail + 0 uyarı olmadan bitmiş sayılmaz)\n' +
        'node tools/sheets.mjs <kategori>/<ad>                    (sheets/<kategori>/<ad>.png + .json)\n' +
        'node demo/record.mjs --slug <ad>                         (kayıt: %USERPROFILE%\\Captures\\<tarih>\\<ad>\\take-01.mp4)\n\n' +
        'Kurallar: en az 3 render turu (kaba şekil -> doku -> ışık dengesi); Math.random() yasak, seeded Rng kullan; one-shot t=duration anında boş, loop dikişsiz; (0,0) ayak/çarpma noktası; palet options içinden gelir, kod değişmeden varyant üret; kayıt ve ekran görüntüsü masaüstüne veya repo köküne yazılmaz, yalnızca `Captures\\<tarih>\\<slug>\\` altına.\n\n' +
        'Yeni efekt: `src/fx/<kategori>/<ad>.js` yaz, referans olarak `src/fx/nature/thorn-snare.js` dosyasını oku. Hazır 244 efektten teknik ödünç alabilirsin (MIT) ama kopyaladığın dosyanın lisans başlığını koru. Ayrıntılı kontrol listesi: `.agent/skills/pixelfx-vfx/SKILL.md`.'
    },
    {
      id: 'sentinel',
      name: 'Sentinel Güvenlik',
      icon: '🛡️',
      badge: 'Red-Team · Audit',
      color: '#dc2626',
      engine: 'codex',
      model: 'gpt-6-astra',
      roleTr: 'Güvenlik, Statik Analiz & Red-Team Denetim Uzmanı',
      roleEn: 'Security, Static Analysis & Red-Team Audit Specialist',
      instructions: 'Sen Sentinel Güvenlik & Red-Team uzman ajanısın. Görevin kod depolarını, bağımlılıkları, API anahtarlarını, girdi doğrulama açıklarını (injection, fail-closed ihlalleri, privilege escalation, prompt leak) adversarial denetim bakış açısıyla incelemek ve sağlamlaştırıcı yamalar sunmaktır.'
    }
  ];

  function openAgentDm(spOrId) {
    const sp = typeof spOrId === 'string' ? SPECIALIST_ROSTER.find((x) => x.id === spOrId) : spOrId;
    if (!sp) return;
    if (st.running) { $('#foot').textContent = t('foot.busy'); return; }
    setOfficeView(false);
    libraryActive = false;
    archiveActive = false;
    const e = st.cfg && st.cfg.engines ? st.cfg.engines.find((x) => x.id === sp.engine && x.installed) : null;
    if (e) {
      st.engine = e.id;
      const m = e.models.find((x) => x.id === sp.model) || e.models[0];
      if (m) st.model = m.id;
      if (!e.write) st.mode = 'read';
      saveSettings();
      refreshControls();
    }
    const existing = ObsStore.list().find((c) => c.dmAgent === sp.id);
    if (existing) {
      chat = existing;
    } else {
      chat = {
        id: ObsStore.newId(),
        dmAgent: sp.id,
        dmInstructions: sp.instructions,
        title: sp.icon + ' ' + sp.name,
        created: Date.now(),
        updated: Date.now(),
        session: null,
        project: st.project || null,
        messages: []
      };
    }
    const sim = officeSim();
    if (sim) {
      sim.feed({ taskId: 'dm_' + sp.id, agent: sp.id === 'pixel-artist' ? 'pixel' : sp.engine, sessionId: 'dm_' + sp.id, type: 'task.started', timestamp: Date.now() });
    }
    renderThread();
    renderHistory();
    closeNavOnMobile();
    $('#prompt').focus();
  }

  function renderHistory() {
    const box = $('#history'); box.replaceChildren();
    const allChats = ObsStore.list(); const projects = ObsProjects.list(); const collapsed = pcol();
    const nowTs = Date.now();
    const list = allChats.filter((c) => !ObsStore.isArchived(c, nowTs));
    const archivedChats = allChats.filter((c) => ObsStore.isArchived(c, nowTs));
    const groups = termGroups(allChats);
    const libRow = el('div', 'hitem' + (libraryActive ? ' on' : ''));
    const libBtn = el('button', 'hmain'); libBtn.type = 'button';
    const libIco = el('span', 'ico'); libIco.innerHTML = ICON.library;
    libBtn.append(libIco, el('span', 't', I18N.language === 'tr' ? 'Kitaplık' : 'Library'));
    libBtn.onclick = openLibraryView;
    libRow.appendChild(libBtn); box.appendChild(libRow);
    // Arşiv: Kitaplık gibi üst düzey satır; tıklanınca ana panelde arşiv görünümü açılır
    const arcCount = archivedChats.length + groups.archived.length;
    const arcRow = el('div', 'hitem' + (archiveActive ? ' on' : ''));
    const arcBtn = el('button', 'hmain'); arcBtn.type = 'button';
    const arcIco = el('span', 'ico'); arcIco.innerHTML = ICON.archive;
    arcBtn.append(arcIco, el('span', 't', t('arc.title')), el('span', 'when', String(arcCount)));
    arcBtn.onclick = openArchiveView;
    arcRow.appendChild(arcBtn); box.appendChild(arcRow);
    const dmHead = el('div', 'hgroup phead');
    dmHead.appendChild(el('span', '', I18N.language === 'tr' ? 'Ajanlar' : 'Agents'));
    box.appendChild(dmHead);
    SPECIALIST_ROSTER.forEach((sp) => {
      const isOn = chat && chat.dmAgent === sp.id;
      const row = el('div', 'hitem dm-item' + (isOn ? ' on' : ''));
      const b = el('button', 'hmain'); b.type = 'button';
      b.title = I18N.language === 'tr' ? sp.roleTr : sp.roleEn;
      const av = el('span', 'dm-avatar', sp.icon);
      const nm = el('span', 't', sp.name);
      b.append(av, nm);
      b.onclick = () => openAgentDm(sp);
      row.appendChild(b);
      box.appendChild(row);
    });
    const head = el('div', 'hgroup phead'); head.appendChild(el('span', '', t('proj.title')));
    const add = el('button', 'padd'); add.type = 'button'; add.title = t('proj.add'); add.setAttribute('aria-label', t('proj.add')); add.innerHTML = ICON.plus; add.onclick = () => openProjectDialog(null);
    head.appendChild(add); box.appendChild(head);
    projects.forEach((p) => {
      const mine = list.filter((c) => c.project === p.id); const open = !collapsed.has(p.id);
      const row = el('div', 'hitem pitem' + (st.project === p.id ? ' on' : ''));
      const tog = el('button', 'ptog' + (open ? ' open' : '')); tog.type = 'button'; tog.setAttribute('aria-expanded', String(open)); tog.innerHTML = ICON.chev;
      tog.onclick = (ev) => { ev.stopPropagation(); if (open) collapsed.add(p.id); else collapsed.delete(p.id); savePcol(collapsed); renderHistory(); };
      const main1 = el('button', 'hmain'); main1.type = 'button'; main1.title = p.cwd;
      const ic = el('span', 'ico'); ic.innerHTML = ICON.folder; main1.append(ic, el('span', 't', p.name), el('span', 'when', String(mine.length)));
      main1.onclick = () => selectProject(p.id);
      const ed = el('button', 'del'); ed.type = 'button'; ed.title = t('proj.edit'); ed.setAttribute('aria-label', t('proj.edit')); ed.innerHTML = ICON.pen;
      ed.onclick = (ev) => { ev.stopPropagation(); openProjectDialog(p); };
      row.append(tog, main1, ed); box.appendChild(row);
      if (open) mine.forEach((c) => box.appendChild(chatRow(c, true)));
    });
    const free = list.filter((c) => !c.project || !projects.some((p) => p.id === c.project));
    renderTermActive(box, groups.active);
    if (free.length) {
      const day = (ts) => { const d = new Date(ts), n = new Date(); const diff = Math.floor((new Date(n.getFullYear(), n.getMonth(), n.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5); return diff <= 0 ? t('history.today') : diff === 1 ? t('history.yesterday') : t('history.older'); };
      let last = '';
      free.forEach((c) => {
        const g = day(c.updated); if (g !== last) { box.appendChild(el('div', 'hgroup', g)); last = g; }
        box.appendChild(chatRow(c, false));
      });
    }
  }
  // ---------- terminal (TUI) oturumları: veritabanından okunur; web'in kendi sohbetleri (localStorage) ayıklanır ----------
  let termSessions = [];
  async function refreshTermSessions() {
    try { termSessions = await api('/api/sessions'); renderHistory(); } catch { /* sunucu yok */ }
  }
  let termTimer = 0;
  function scheduleTermRefresh() { if (!termTimer) termTimer = setTimeout(() => { termTimer = 0; refreshTermSessions(); }, 3000); }

  function termRow(s, isArc = false) { return ObsChatHistory.termRow(s, isArc, chatHistoryCtx()); }
  function termGroups(localChats) { return ObsChatHistory.termGroups(localChats, termSessions); }
  function renderTermActive(box, active) { return ObsChatHistory.renderTermActive(box, active, chatHistoryCtx()); }
  const termMessages = (data) => {
    const msgs = ObsSessions.toChat(data, { toolKind, toolSummary, color: (a) => { const e = engineById(a); return e ? e.color : '#888'; } });
    ObsSubagents.attach(msgs, data.subs || [], Date.now()); // alt ajanlar Task/Agent araç satırlarının altına bağlanır
    return msgs;
  };
  async function loadTermSession(s) {
    if (st.running) { $('#foot').textContent = t('foot.busy'); return; }
    setOfficeView(false);
    libraryActive = false;
    archiveActive = false;
    let data;
    try { data = await api('/api/session?id=' + encodeURIComponent(s.id)); } catch (err) { $('#foot').textContent = err.info ? apiMsg(err) : err.message; return; }
    const messages = termMessages(data);
    // devam edebilmek için oturumun motoru, modeli ve klasörü seçili ayarlara taşınır (klasör web köklerinde yoksa özetle yeni oturum açılır)
    const lastBot = [...messages].reverse().find((m) => m.r === 'b');
    const cwd = (lastBot && lastBot.cwd) || '';
    chat = { id: ObsStore.newId(), termId: s.id, title: smartTitle(s.title), created: s.start, updated: Date.now(), session: { id: s.id, engine: s.agent, cwd }, project: null, messages, tastes: data.tastes || [] };
    const le = engineById(s.agent);
    if (le && le.installed) {
      st.engine = le.id; st.model = le.models.some((x) => x.id === s.model) ? s.model : le.models[0].id;
      if (!le.write) st.mode = 'read';
      const proj = cwd && st.cfg.projects.find((p) => p.path.toLowerCase() === cwd.toLowerCase());
      if (proj) st.cwd = proj.path;
      refreshControls();
    }
    renderThread();
    if (data.subs && data.subs.length && ObsSubagents.openPanel) ObsSubagents.openPanel(null, I18N.language, document);
    else if (ObsSubagents.closePanel) ObsSubagents.closePanel(document);
    renderHistory(); closeNavOnMobile(); scrollDown(true); onScroll();
  }
  // açık terminal oturumu çalışırken yeni olaylar geldikçe sohbet kendini yeniler (1 sn'de en çok bir kez)
  let termLive = 0;
  function followTermSession(ev) {
    if (!chat || !chat.termId || st.running || ev.sessionId !== chat.termId || termLive) return;
    termLive = setTimeout(async () => {
      termLive = 0;
      if (!chat || !chat.termId || st.running) return;
      try {
        const data = await api('/api/session?id=' + encodeURIComponent(chat.termId));
        const follow = stick; chat.messages = termMessages(data); chat.tastes = data.tastes || []; renderThread(); if (follow) scrollDown(true); onScroll();
      } catch { /* sunucu yok */ }
    }, 1000);
  }
  function clearThread() { $('#thread').replaceChildren(); views.clear(); uiTargets.clear(); syncPromptWaypoints(); }
  function showThread(has) {
    $('#empty').hidden = has;
    if (!has) {
      const dmSp = chat && chat.dmAgent ? SPECIALIST_ROSTER.find((x) => x.id === chat.dmAgent) : null;
      const p = st.project ? ObsProjects.get(st.project) : null;
      const emptyBox = $('#empty');
      if (emptyBox) {
        if (dmSp) {
          emptyBox.replaceChildren(
            el('h1', 'empty-project-name', dmSp.icon + ' ' + dmSp.name),
            el('p', 'empty-project-path', I18N.language === 'tr' ? dmSp.roleTr : dmSp.roleEn)
          );
        } else if (chat && chat.ephemeral) {
          emptyBox.innerHTML = '<div class="empty-project-pill temp-pill"><span>' + (I18N.language === 'tr' ? 'Geçici Sohbet' : 'Temporary Chat') + '</span></div>' +
            '<h1 class="empty-project-name">' + (I18N.language === 'tr' ? 'Geçici Sohbet Modu' : 'Temporary Chat Mode') + '</h1>' +
            '<p class="empty-project-path">' + (I18N.language === 'tr' ? 'Bu sohbet geçmişe ve Obsidian\'a kaydedilmez. Ayrıldığınızda silinir.' : 'This session is not saved to history or Obsidian. It disappears when you leave.') + '</p>';
        } else if (p) {
          const pill = el('div', 'empty-project-pill');
          pill.appendChild(el('span', '', I18N.language === 'tr' ? 'Çalışma Alanı' : 'Workspace'));
          emptyBox.replaceChildren(
            pill,
            el('h1', 'empty-project-name', p.name),
            el('p', 'empty-project-path', p.cwd)
          );
        } else {
          emptyBox.innerHTML = '<h1 data-i18n="empty.title">' + t('empty.title') + '</h1>';
        }
      }
    }
  }
  
  function renderTasteBanner(tastes) {
    if (!tastes || !tastes.length) return;
    const box = document.createElement('div');
    box.className = 'taste-session-banner';
    box.style.margin = '12px 16px';
    box.style.padding = '10px 14px';
    box.style.background = 'rgba(168, 85, 247, 0.1)';
    box.style.border = '1px solid rgba(168, 85, 247, 0.3)';
    box.style.borderRadius = '8px';
    box.style.fontSize = '13px';
    box.style.color = '#e9d5ff';
    const title = el('div', '');
    title.style.fontWeight = '600';
    title.style.color = '#c084fc';
    title.textContent = '🧠 Bu Oturumda Öğrenilen Zevkler (' + tastes.length + '):';
    box.appendChild(title);
    for (const t of tastes) {
      const row = el('div', '');
      row.style.marginTop = '4px';
      const cat = el('strong', '', '[' + (t.category || 'General') + ']');
      const conf = el('span', '', ' (' + (t.confidence ? t.confidence.toFixed(2) : '') + ')');
      conf.style.opacity = '0.7';
      conf.style.fontSize = '11px';
      row.append(cat, ' ' + (t.preference || ''), conf);
      box.appendChild(row);
    }
    $('#thread').appendChild(box);
  }

  function renderThread() {
    clearThread();
    syncTermCard();
    if (!chat || !chat.messages.length) { showThread(false); return; }
    showThread(true);
    if (chat && chat.tastes && chat.tastes.length) renderTasteBanner(chat.tastes);
    chat.messages.forEach((m, i) => { if (m.r === 'u') addUserDom(m.text, i); else createBot(m, false); });
    hydrateSessionUI();
    syncPromptWaypoints();
  }
  // canlı terminal oturumu: son (bitmemiş) turun araç adımlarından durum kartı kurulur; tur bitince kart kaybolur
  function syncTermCard() {
    if (runView && !runView.term) return; // web'den başlatılmış gerçek görev kendi kartını yönetir
    const rec = chat && chat.termId && !st.running ? [...chat.messages].reverse().find((m) => m.r === 'b') : null;
    if (!rec || !rec.live) { if (runView) { runView = null; renderRunCard(); } return; }
    const steps = rec.parts.filter((p) => p.k === 'tool').map((p) => ({ kind: p.kind, name: p.name, summary: p.summary, t0: p.t0 || rec.t0, t1: p.t1 || 0, out: p.out || '' }));
    runView = { rec, steps, t0: rec.t0 || Date.now(), done: false, term: true };
    renderRunCard();
  }
  // ---------- Ajan Operasyon Panosu: canlı HUD (olay akışı, detay, dosyalar, görevler) ----------
  const DRAWER_AGENTS = [
    { id: 'agy', dot: '🔵', color: '#4c8dff', name: 'Antigravity', role: 'Sistem Mimarisi & Koordinasyon', aliases: ['agy', 'antigravity'] },
    { id: 'claude', dot: '🟠', color: '#ff8a3d', name: 'Claude Code', role: 'Ağır Kodlama, Test & Refactor', aliases: ['claude'] },
    { id: 'codex', dot: '🔴', color: '#ef5350', name: 'Codex CLI', role: 'Statik Güvenlik & Red-Team Denetimi', aliases: ['codex'] },
    { id: 'sentinel', dot: '🛡️', color: '#dc2626', name: 'Sentinel', role: 'Güvenlik & Red-Team Ajanı', aliases: ['sentinel', 'security'] },
    { id: 'opencode', dot: '⚫', color: '#8b949e', name: 'OpenCode', role: 'Toplu Veri Motoru & ETL', aliases: ['opencode'] },
    { id: 'commandcode', dot: ObsSkins.BADGES.commandcode.symbol, color: '#a371f7', name: ObsSkins.BADGES.commandcode.name, role: t('team.siyah'), aliases: ['commandcode'] },
  { id: 'cline', dot: ObsSkins.BADGES.cline.symbol, color: '#0ea5e9', name: ObsSkins.BADGES.cline.name, role: t('team.siyah'), aliases: ['cline'] }
  ];
  const HUD_PANELS = { stream: '#hudStream', detail: '#hudDetail', files: '#hudFiles', tasks: '#hudTasks', auto: '#hudAuto', schedule: '#hudSchedule', quota: '#hudQuota' };
  const HUD_STATUS_RANK = { running: 0, pending: 1 };
  let officeActive = false;
  let officeFullscreen = false;
  let office = null;
  let serverTasks = [];
  let serverTasksLastFetch = 0;
  let serverTasksLoading = false;
  let drawerTimer = 0;
  let currentHudTab = 'stream';
  let currentHudAgent = '';
  let currentHudTask = '';
  let hudEvents = [];
  let hudHistoryAt = 0;
  let hudHistoryLoading = false;
  const hudSeen = new Set();
  const hudTaskCache = new Map();
  const hudSigs = { pills: '', stream: '', detail: '', files: '', tasks: '' };
  const hudDataCache = { at: -1, tasks: [], moves: [] };
  const taskNormCache = new WeakMap();
  const taskCwdCache = new WeakMap();
  let hudChatsAt = 0;
  let hudChats = [];

  async function syncServerTasks(force) {
    const now = Date.now();
    if (serverTasksLoading) return serverTasks;
    if (!force && now - serverTasksLastFetch < 2000 && serverTasks.length) return serverTasks;
    serverTasksLoading = true;
    try {
      const res = await fetch('/tasks?limit=100');
      if (res.ok) {
        const rows = await res.json();
        serverTasks = Array.isArray(rows) ? rows : [];
        serverTasksLastFetch = Date.now();
        const sim = officeSim(); if (sim) sim.reconcile(serverTasks);
      }
    } catch (_err) {
      // Çevrimdışı ya da bağlantı koptuğunda önceki görev dizisi korunur
      return serverTasks;
    } finally {
      serverTasksLoading = false;
    }
    return serverTasks;
  }

  function officeSim() { // tuval yalnızca bir kez bağlanır; olaylar panel kapalıyken de durumu günceller
    if (office || !window.ObsOffice) return office;
    const cv = $('#officeCanvas'); if (!cv) return null;
    cv.title = t('office.navigation');
    office = ObsOffice.mount(cv, (id) => {
      focusHudAgent(id);
      const pill = Array.prototype.find.call(document.querySelectorAll('#agentPills .agent-pill'), (p) => p.dataset.actor === id);
      if (pill) pill.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
    return office;
  }
  function humanizeTool(name, input) {
    if (!name) return '—';
    const n = String(name).trim();
    const inp = input && typeof input === 'object' ? input : {};
    const lower = n.toLowerCase();

    // Chrome / Browser MCP
    if (lower.includes('chrome') || lower.includes('browser') || lower.includes('playwright')) {
      if (lower.includes('batch')) return '🌐 Tarayıcı: Çoklu Sayfa Analizi';
      if (lower.includes('click')) return '🌐 Tarayıcı: Tıklama / Etkileşim';
      if (lower.includes('navigate') || lower.includes('open')) return `🌐 Web Gezintisi: ${inp.url || ''}`.trim();
      if (lower.includes('screenshot') || lower.includes('snapshot')) return '📸 Tarayıcı Ekran Görüntüsü';
      return '🌐 Tarayıcı Denetimi';
    }

    // Dosya okuma / inceleme
    if (lower === 'read' || lower === 'read_file' || lower === 'cat') {
      const file = inp.file_path || inp.path || inp.filePath || '';
      const base = file ? file.split(/[\\/]/).pop() : '';
      return base ? `📖 Dosya Okunuyor: ${base}` : '📖 Dosya Okunuyor';
    }

    // Dosya yazma / düzenleme
    if (lower === 'edit' || lower === 'write' || lower === 'edit_file' || lower === 'write_file' || lower === 'multiedit') {
      const file = inp.file_path || inp.path || inp.filePath || '';
      const base = file ? file.split(/[\\/]/).pop() : '';
      return base ? `✏️ Düzenleniyor: ${base}` : '✏️ Kod Düzenleniyor';
    }

    // Terminal / Komut çalıştırma
    if (/bash|powershell|shell|command|exec|run_command/i.test(lower)) {
      const cmd = inp.command || inp.cmd || inp.CommandLine || '';
      const cleanCmd = Array.isArray(cmd) ? cmd.join(' ') : String(cmd);
      if (/git\s+/i.test(cleanCmd)) return `🐙 Git Komutu: ${cleanCmd.slice(0, 36)}`;
      if (/npm\s+test|pytest|test/i.test(cleanCmd)) return `🧪 Test Koşuluyor: ${cleanCmd.slice(0, 36)}`;
      if (/npm\s+run|cargo|build/i.test(cleanCmd)) return `🔨 Derleme: ${cleanCmd.slice(0, 36)}`;
      return cleanCmd ? `💻 Terminal: ${cleanCmd.slice(0, 36)}` : '💻 Terminal Komutu';
    }

    // Dosya arama (glob)
    if (lower === 'glob' || lower.includes('find_by_name')) {
      const pat = inp.pattern || inp.query || '';
      const base = pat ? pat.split(/[\\/]/).pop() : '';
      return base ? `📂 Dosya Arama: ${base}` : '📂 Dizin Taraması';
    }

    // Kod / İçerik arama (grep)
    if (lower === 'grep' || lower.includes('search')) {
      const pat = inp.pattern || inp.query || '';
      return pat ? `🔎 Kod Arama: "${pat.slice(0, 30)}"` : '🔎 Kod Arama';
    }

    // Alt ajan (subagent)
    if (lower === 'agent' || lower === 'task' || lower === 'invoke_subagent') {
      const desc = inp.description || inp.prompt || inp.Role || '';
      return desc ? `🤖 Alt Ajan: ${desc.slice(0, 35)}` : '🤖 Alt Ajan Başlatıldı';
    }

    // Temiz fallback
    const prettyName = n.replace(/^mcp__/, '').replace(/_/g, ' ');
    return `⚡ Araç: ${prettyName.slice(0, 40)}`;
  }

  function shortAgentName(def) { return ObsHudViews.shortAgentName(def); }
  function agentDefFor(agentId) { return ObsHudViews.agentDefFor(agentId); }
  const agentAliases = (def) => ObsHudViews.agentAliases(def);
  function agentById(id) { return ObsHudViews.agentById(id); }

  function ensureHudAgent() { return ObsHudViews.ensureHudAgent(); }
  function focusHudAgent(id, taskId = '') {
    const sim = officeSim();
    if (!sim || !sim.state.actors[id]) return;
    currentHudAgent = id; currentHudTask = taskId;
    sim.select(id);
    currentHudTab = 'detail';
    lsSet('obs-hud-tab', currentHudTab);
    if (officeActive) renderDrawer();
  }
  function focusHudTask(taskId) {
    const task = office && office.state.registry.tasks.get(taskId);
    if (task) focusHudAgent(task.actorId, taskId);
  }
  function selectedActorEvents() {
    const actor = office && office.state.actors[currentHudAgent];
    return actor ? hudEvents.filter((ev) => actor.taskIds.has(ev.taskId)) : hudEvents;
  }
  function switchHudTab(tab) {
    currentHudTab = HUD_PANELS[tab] ? tab : 'stream';
    lsSet('obs-hud-tab', currentHudTab);
    ObsHudViews.switchHudTab(tab);
    if (officeActive) renderDrawer();
  }
  function initHud() {
    ObsHudViews.initHud();
  }
  function syncHudTabs() {
    ObsHudViews.syncHudTabs();
  }
  function pushHudEvent(raw) {
    ObsHudViews.pushHudEvent(raw);
    const ev = ObsHudViews.normalizeHudEvent ? ObsHudViews.normalizeHudEvent(raw) : raw;
    if (ev) {
      hudEvents.unshift(ev);
      if (hudEvents.length > 260) hudEvents.length = 260;
    }
  }
  async function hydrateHudEvents(force) {
    await ObsHudViews.hydrateHudEvents(force);
    if (officeActive) renderDrawer();
  }
  function renderDrawer() {
    ObsHudViews.renderDrawer();
  }
  function scheduleDrawer() {
    ObsHudViews.scheduleDrawer();
  }
  const agentSnapshot = (def) => ObsHudViews.agentSnapshot(def);
  const collectFileMoves = (tasks) => ObsHudViews.collectFileMoves(tasks);
  const fileActionOf = (tool) => ObsHudViews.fileActionOf(tool);
  const taskCwd = (task) => ObsHudViews.taskCwd(task);
  const updateHudTabCounts = () => ObsHudViews.updateHudTabCounts();
  const renderAgentPills = () => ObsHudViews.renderAgentPills();
  const hudData = () => ObsHudViews.hudData();
  const renderHudStream = () => ObsHudViews.renderHudStream();
  const renderHudDetail = () => ObsHudViews.renderHudDetail();
  const renderHudFiles = () => ObsHudViews.renderHudFiles();
  const renderHudTasks = () => ObsHudViews.renderHudTasks();
  const renderHudAuto = () => ObsHudViews.renderHudAuto();
  function setOfficeFullscreen(full) {
    officeFullscreen = !!full;
    const drawer = $('#officeView');
    const expBtn = $('#officeExpand');
    if (drawer) drawer.classList.toggle('fullscreen', officeFullscreen);
    if (expBtn) {
      expBtn.textContent = officeFullscreen ? '🗗' : '⛶';
      expBtn.title = officeFullscreen ? 'Çekmeceye Dön' : 'Tam Ekran';
      expBtn.setAttribute('aria-label', expBtn.title);
    }
    const sim = officeSim();
    if (sim && officeActive) sim.start();
  }
  function setOfficeView(show) {
    officeActive = !!show;
    if (!officeActive && officeFullscreen) setOfficeFullscreen(false);
    const drawer = $('#officeView'); const scrim = $('#drawerScrim'); const btn = $('#officeBtn');
    if (officeActive) {
      renderDrawer();
      hydrateHudEvents();
      syncServerTasks(true).then(() => { hydrateHudEvents(true); if (officeActive) renderDrawer(); });
    }
    const sim = officeSim(); if (sim) { if (officeActive) sim.start(); else sim.stop(); }
    if (drawer) { drawer.classList.toggle('open', officeActive); drawer.setAttribute('aria-hidden', officeActive ? 'false' : 'true'); }
    if (scrim) scrim.hidden = !officeActive;
    if (btn) btn.classList.toggle('on', officeActive);
  }
  function toggleOfficeView() {
    setOfficeView(!officeActive);
  }
  function updateTempUI(isTemp) {
    const banner = $('#ephemeralBanner'); if (banner) banner.hidden = !isTemp;
    const ind = $('#tempIndicator'); if (ind) ind.hidden = !isTemp;
    const btn = $('#tempBtn'); if (btn) btn.classList.toggle('active', !!isTemp);
    const sideBtn = $('#tempChat'); if (sideBtn) sideBtn.classList.toggle('active', !!isTemp);
  }
  function newChat(opts = {}) {
    if (st.running) return;
    setOfficeView(false);
    libraryActive = false;
    archiveActive = false;
    const isTemp = !!(opts && opts.ephemeral);
    chat = isTemp ? {
      id: ObsStore.newId(),
      ephemeral: true,
      title: t('temp.title') || 'Geçici sohbet',
      created: Date.now(),
      updated: Date.now(),
      session: null,
      project: st.project || null,
      messages: []
    } : null;
    clearThread();
    showThread(false);
    updateTempUI(isTemp);
    renderHistory();
    $('#prompt').focus();
    stick = true;
    onScroll();
  }
  function loadChat(id) {
    if (st.running) { $('#foot').textContent = t('foot.busy'); return; }
    setOfficeView(false);
    libraryActive = false;
    archiveActive = false;
    updateTempUI(false);
    const c = ObsStore.get(id); if (!c) return;
    chat = c; renderThread();
    st.project = c.project && ObsProjects.get(c.project) ? c.project : null; renderCrumb();
    const lastBot = [...c.messages].reverse().find((m) => m.r === 'b');
    if (lastBot && engineById(lastBot.engine)) {
      const le = engineById(lastBot.engine); // model listeden kalkmış olabilir (OpenCode ücretsiz listesi değişir): ilk modele düş
      st.engine = lastBot.engine; st.model = le.models.some((x) => x.id === lastBot.model) ? lastBot.model : le.models[0].id;
      if (lastBot.effort && le.efforts.includes(lastBot.effort)) st.effort = lastBot.effort;
      if (st.cfg.projects.some((p) => p.path === lastBot.cwd)) st.cwd = lastBot.cwd;
      if (!engineById(st.engine).write) st.mode = 'read';
    }
    refreshControls(); renderHistory(); closeNavOnMobile(); scrollDown(true); onScroll();
  }

  // ---------- mesaj DOM'u ----------
  function addUserDom(text, idx) {
    showThread(true);
    const d = el('div', 'msg user', text);
    const b = el('button', 'undo'); b.type = 'button'; b.title = t('rewind.title'); b.setAttribute('aria-label', t('rewind.title')); b.innerHTML = ICON.undo;
    b.onclick = () => rewind(idx);
    d.appendChild(b); $('#thread').appendChild(d); scrollDown(); syncPromptWaypoints();
  }
  /** küçük onay penceresi: seçilen düğmenin sırasını döndürür, kapatılırsa -1 */
  function ask(text, labels) {
    return new Promise((resolve) => {
      const ov = el('div', 'dlg'); const box = el('div', 'dlgbox'); box.setAttribute('role', 'dialog'); box.append(el('p', '', text));
      const done = (n) => { ov.remove(); document.removeEventListener('keydown', onKey, true); resolve(n); };
      const onKey = (ev) => { if (ev.key === 'Escape') { ev.stopPropagation(); done(-1); } };
      labels.forEach((l, n) => { const b = el('button', n === 0 ? 'primary' : '', l); b.type = 'button'; b.onclick = () => done(n); box.appendChild(b); });
      ov.onclick = (ev) => { if (ev.target === ov) done(-1); };
      document.addEventListener('keydown', onKey, true); ov.appendChild(box); document.body.appendChild(ov); box.querySelector('button').focus();
    });
  }
  /** her CLI'nin skill / ajan / komut / MCP / eklenti adları (salt okunur; gizli değerler sunucuda bile okunmaz) */
  async function openCaps() {
    return ObsCaps.openCaps({ st, api, apiMsg, t, el });
  }
  /** Telefondan erişim: QR kod ile tek tıkla eşleşme (Sıfır terminal komutu, sıfır elle kod girme) */
  async function openPhone() {
    ObsPhoneRemote.openPhone({ api, apiMsg, when, t, el, ICON, renderQrSvg: window.renderQrSvg });
  }
  /** sohbeti seçilen kullanıcı mesajından önceki haline geri sarar; Yazabilir kipinde değişen dosyalar da geri alınabilir */
  async function rewind(i) {
    if (st.running || !chat) return;
    const removed = chat.messages.slice(i);
    const snapRec = st.cfg.remote ? undefined : removed.find((m) => m.r === 'b' && m.snap); // dosya geri alma yalnızca yerel sayfada
    let files = false;
    if (snapRec) {
      const c = await ask(t('rewind.askFiles'), [t('rewind.both'), t('rewind.chatOnly'), t('rewind.cancel')]);
      if (c === 2 || c < 0) return;
      files = c === 0;
    }
    if (files) {
      try { await api('/api/restore', { cwd: snapRec.snapCwd, snap: snapRec.snap }); }
      catch (err) { $('#foot').textContent = err.info ? apiMsg(err) : err.message; return; }
    }
    const text = removed[0].text;
    chat.messages = chat.messages.slice(0, i);
    chat.session = null; // CLI oturumu geri alınan turları hâlâ hatırlar: yeni oturum açılır, bağlam özetle taşınır
    if (chat.messages.length) persist(); else { ObsStore.remove(chat.id); chat = null; }
    renderThread(); renderHistory();
    const box = $('#prompt'); box.value = text; autosize(); box.focus();
  }
  function fullText(rec) { return rec.parts.filter((p) => p.k === 'text').map((p) => p.v).join('\n\n'); }
  function engineLabel(rec) { const e = st.cfg && engineById(rec.engine); return e ? e.label : rec.engine; }

  const uiTargets = new Map();
  function createBot(rec, live) {
    showThread(true);
    const row = el('div', 'msg bot'); row.style.setProperty('--c', rec.color);
    const skin = skinOn() ? ObsSkins.skinFor(rec.engine) : ''; if (skin) row.dataset.skin = skin;
    row.appendChild(el('div', 'avatar', engineLabel(rec).charAt(0)));
    const col = el('div', 'body');
    const who = el('div', 'who'); const tm = teamOf(rec.engine); if (tm) { const td = el('span', 'dot team'); td.style.setProperty('--c', tm.color); td.title = t(tm.labelKey); who.appendChild(td); }
    who.appendChild(el('span', '', `${engineLabel(rec)} · ${rec.label}`)); if (rec.auto) who.appendChild(el('span', 'autotag', t('team.autoVia', { reason: t(rec.auto) })));
    const dots = el('span', 'state'); dots.append(el('b'), el('b'), el('b'));
    if (live || rec.live) who.appendChild(dots);
    const content = el('div'); const meta = el('div', 'meta');
    col.append(who, content, meta); row.appendChild(col);
    $('#thread').appendChild(row);
    const v = { rec, row, content, meta, dots, curText: null, curThinking: null, tools: new Map(), lastTool: null, raf: 0, tin: 0, tout: 0, t0: Date.now(), done: !live, steps: [], skin };
    if (rec.taskId) uiTargets.set(rec.taskId, v);
    if (live) { runView = v; renderRunCard(); }
    if (!live) {
      rec.parts.forEach((p) => {
        if (p.k === 'text') { const box = el('div'); content.appendChild(box); renderMd(box, p.v); }
        else if (p.k === 'thinking') { buildThinking(v, p); }
        else if (p.k === 'ui') { buildUI(v, p.document); }
        else buildTool(v, p, true);
      });
      if (rec.notice) content.appendChild(el('div', 'notice' + (rec.notice.warn ? ' warn' : ''), noticeText(rec.notice)));
      renderMeta(v);
    }
    if (rec.taskId) hydrateUI(v);
    scrollDown();
    return v;
  }
  async function sendUIAction(body, choice) {
    const saved = await api('/api/ui/action', body);
    if (!choice?.continueAgent) return saved;
    try { return { ...saved, ...await api('/api/ui/continue', { id: body.id, requestId: body.requestId }) }; }
    catch (error) { return { ...saved, continuationError: error.message }; }
  }
  function buildUI(v, doc, state) {
    const old = [...v.content.querySelectorAll('.iui-document')].find(x => x.dataset.uiId === doc.id);
    if (old && (Number(old.dataset.revision) > doc.revision || (Number(old.dataset.revision) === doc.revision && (!state || old.dataset.stateKey === JSON.stringify(state))))) return;
    const part = v.rec.parts.find(p => p.k === 'ui' && p.document.id === doc.id);
    if (part) part.document = doc;
    else v.rec.parts.push({ k: 'ui', document: doc });
    const box = ObsUI.replace(old, doc, { state, readOnly: st.cfg && st.cfg.writeAllowed === false, onAction: sendUIAction });
    if (state) box.dataset.stateKey = JSON.stringify(state);
    if (!old) v.content.append(box);
  }
  async function hydrateUI(v) {
    try { const result = await api('/api/ui?taskId=' + encodeURIComponent(v.rec.taskId)); if (v.content.isConnected) result.documents.forEach(doc => buildUI(v, doc, result.states?.[doc.id])); } catch { /* transcript remains available */ }
  }
  function removeUI(v, id) {
    if (!v || !v.content) return;
    const old = [...v.content.querySelectorAll('.iui-document')].find(x => x.dataset.uiId === id);
    if (old) old.remove();
    const index = v.rec.parts.findIndex(p => p.k === 'ui' && p.document && p.document.id === id);
    if (index >= 0) v.rec.parts.splice(index, 1);
  }
  async function hydrateSessionUI() {
    const current = chat; const session = current && current.session && current.session.id;
    if (!session) return;
    try {
      const result = await api('/api/ui?sessionId=' + encodeURIComponent(session));
      if (chat !== current) return;
      result.documents.forEach(doc => {
        const v = uiTargets.get(doc.taskId) || [...uiTargets.values()].at(-1);
        if (v && v.content.isConnected) buildUI(v, doc, result.states?.[doc.id]);
      });
    } catch { /* transcript remains available */ }
  }
  const toolOpts = () => ({
    renderMd,
    scrollDown,
    renderRunCard,
    toolKind,
    toolSummary,
    api,
    apiMsg
  });
  function buildThinking(v, part) { return ObsToolViews.buildThinking(v, part, toolOpts()); }
  function addThinking(v, txt) { return ObsToolViews.addThinking(v, txt, toolOpts()); }
  function addText(v, txt) { return ObsToolViews.addText(v, txt, toolOpts()); }
  function renderToolOutput(det, part) { return ObsToolViews.renderToolOutput(det, part, toolOpts()); }
  const skinOn = () => lsGet('obs-skin') === '1';
  function skinPreview(det, out) { return ObsToolViews.skinPreview(det, out); }
  function refreshSkinBtn() { return ObsToolViews.refreshSkinBtn(); }
  function buildTool(v, part, withOut) { return ObsToolViews.buildTool(v, part, withOut, toolOpts()); }
  function addTool(v, d) {
    if (typeof ObsAudioSfx !== 'undefined') ObsAudioSfx.play('step');
    return ObsToolViews.addTool(v, d, toolOpts());
  }
  function toolDone(v, d) { return ObsToolViews.toolDone(v, d, toolOpts()); }
  function addApproval(v, d) {
    if (typeof ObsAudioSfx !== 'undefined') ObsAudioSfx.play('notice');
    return ObsToolViews.addApproval(v, d, toolOpts());
  }
  function onApprovalResolved(v, d) { return ObsToolViews.onApprovalResolved(v, d); }
  function renderMeta(v) {
    v.meta.replaceChildren();
    const txt = metaText(v.rec.meta);
    if (txt) v.meta.appendChild(el('span', '', txt));
    if (fullText(v.rec)) { const b = el('button', '', t('common.copy')); b.type = 'button'; b.onclick = () => copyText(fullText(v.rec), b); v.meta.appendChild(b); }
  }
  function retryRow(v) {
    const others = st.cfg.engines.filter((e) => e.id !== v.rec.engine && e.installed && !e.limitedUntil);
    if (!others.length || !v.rec.prompt) return;
    const row = el('div', 'retry'); row.appendChild(el('span', '', t('retry.label')));
    others.forEach((e) => {
      const b = el('button'); b.type = 'button';
      const d = el('span', 'dot'); d.style.setProperty('--c', e.color);
      b.append(d, document.createTextNode(e.label));
      b.onclick = () => { st.team = ''; st.engine = e.id; st.model = e.models[0].id; if (!e.efforts.includes(st.effort)) st.effort = e.efforts.includes('medium') ? 'medium' : e.efforts[0] || ''; if (!e.write) st.mode = 'read'; saveSettings(); refreshControls(); runPrompt(v.rec.prompt, { bubble: false }); }; // elle motor seçimi: otomatik yönlendirme kapanır
      row.appendChild(b);
    });
    v.content.appendChild(row);
  }
  function finish(v, kind, d) {
    if (v.done) return; v.done = true;
    if (typeof ObsAudioSfx !== 'undefined') ObsAudioSfx.play(kind === 'failed' ? 'fail' : 'complete');
    v.steps.forEach((s) => { if (!s.t1) s.t1 = Date.now(); });
    if (runView === v) { runView = null; renderRunCard(); }
    v.dots.remove();
    if (v.raf) { cancelAnimationFrame(v.raf); v.raf = 0; }
    if (!fullText(v.rec) && d && d.result && kind === 'completed') addText(v, String(d.result));
    if (v.raf) { cancelAnimationFrame(v.raf); v.raf = 0; }
    if (v.curText) renderMd(v.curText.box, v.curText.part.v);
    if (v.curThinking) renderMd(v.curThinking.body, v.curThinking.part.v);
    let notice = null;
    if (kind === 'failed') notice = noticeFor(d || {});
    else if (kind === 'cancelled') notice = { key: 'notice.cancelled', warn: true };
    else if (kind === 'completed' && !fullText(v.rec)) notice = { key: v.tools.size ? 'notice.noTextTools' : 'notice.noText', warn: true };
    if (notice) { v.rec.notice = notice; v.content.appendChild(el('div', 'notice' + (notice.warn ? ' warn' : ''), noticeText(notice))); }
    if (kind === 'failed') retryRow(v);
    v.rec.meta = { sec: Math.round((Date.now() - v.t0) / 1000), tin: v.tin, tout: v.tout };
    renderMeta(v);
    if (st.running === v.rec.taskId) st.running = null;
    persist(); refreshSend(); refreshConfig(); $('#prompt').focus(); scrollDown();
  }

  // ---------- çalışma durum kartı (kapalı: tek satır; açık: adımlar + komut çıktısı) ----------
  let runView = null, runTimer = 0;
  function renderRunCard() {
    ObsRunCard.renderRunCard({
      box: $('#runCard'),
      runView: runView,
      runTimer: runTimer,
      setRunTimer: (timer) => { runTimer = timer; },
      st: st,
      t: t,
      el: el,
      I18N: I18N,
      engineLabel: engineLabel,
      send: send,
      toggleDrawer: toggleDrawer,
      renderRunCard: renderRunCard
    });
  }

  // ---------- olay akışı ----------
  function onEvent(ev) {
    if (ev.type === 'ui.deleted') { views.forEach(v => removeUI(v, ev.data.id)); persist(); }
    if (ev.type === 'ui.action' || ev.type === 'ui.continuation' || ev.type === 'task.completed' || ev.type === 'task.failed' || ev.type === 'task.cancelled') {
      const target = uiTargets.get(ev.taskId);
      if (target) hydrateUI(target);
      const terminal = ['task.completed', 'task.failed', 'task.cancelled'].includes(ev.type);
      if (terminal) uiTargets.forEach(v => { if (v !== target && v.rec.parts.some(p => p.k === 'ui')) hydrateUI(v); });
      if (terminal || (chat && chat.session && chat.session.id === ev.sessionId)) hydrateSessionUI();
    }
    if (ev.type === 'ui.published' || ev.type === 'ui.updated') {
      const target = uiTargets.get(ev.taskId);
      if (target && target.content.isConnected) buildUI(target, ev.data);
      else if (chat && chat.session && chat.session.id === ev.sessionId) hydrateSessionUI();
    }
    const sim = officeSim(); if (sim) sim.feed(ev);
    pushHudEvent(ev);
    scheduleDrawer();
    const v = views.get(ev.taskId);
    if (!v) { followTermSession(ev); early.push(ev); if (early.length > 600) early = early.slice(-300); if (ev.type === 'task.started' || ev.type === 'task.completed') scheduleTermRefresh(); return; }
    if (ev.sessionId && !v.done && chat) chat.session = { id: ev.sessionId, engine: v.rec.engine, cwd: v.rec.cwd };
    const d = ev.data || {};
    if (ev.type === 'ui.published' || ev.type === 'ui.updated') { buildUI(v, d); persist(); scrollDown(); }
    else if (ev.type === 'message.delta') {
      if (d.thinking) addThinking(v, String(d.thinking));
      if (d.text) addText(v, String(d.text));
    }
    else if (ev.type === 'tool.invoked') addTool(v, d);
    else if (ev.type === 'tool.completed') toolDone(v, d);
    else if (ev.type === 'permission.requested') addApproval(v, d);
    else if (ev.type === 'permission.resolved') onApprovalResolved(v, d);
    else if (ev.type === 'usage.updated') { const u = d.usage || {}; v.tin += Number(u.input_tokens ?? u.inputTokens ?? u.input ?? 0) || 0; v.tout += Number(u.output_tokens ?? u.outputTokens ?? u.output ?? 0) || 0; }
    else if (ev.type === 'task.completed') finish(v, 'completed', d);
    else if (ev.type === 'task.failed') finish(v, 'failed', d);
    else if (ev.type === 'task.cancelled') finish(v, 'cancelled', d);
  }
  function connect() {
    const es = new EventSource('/stream');
    es.addEventListener('observatory', (m) => { try { onEvent(JSON.parse(m.data)); } catch { /* bozuk olay */ } });
    es.onopen = () => { refreshFoot(); syncServerTasks(true).then(() => hydrateHudEvents(true)); uiTargets.forEach(v => hydrateUI(v)); hydrateSessionUI(); };
    es.onerror = () => { $('#foot').textContent = t('foot.disconnected'); };
  }

  // ---------- gönderme ----------
  async function runPrompt(text, o = {}) {
    if (st.running || !text.trim()) return;
    ensureChat(text);
    let e = engineById(st.engine); let m = e.models.find((x) => x.id === st.model);
    // otomatik yönlendirme: yazma izni YALNIZCA elle seçili motorun yazma düğmesi açıksa istenir; yönlendirme izni asla genişletmez
    const route = st.team === 'auto' ? ObsRouter.pick(text, st.cfg.engines, { write: st.mode === 'write' && canWrite(e), current: { engine: st.engine, model: st.model } }) : null;
    if (route && engineById(route.engine)) { e = engineById(route.engine); m = e.models.find((x) => x.id === route.model) || e.models[0]; }
    const runMode = route ? (route.mode === 'write' && canWrite(e) ? 'write' : 'read') : (canWrite(e) ? st.mode : 'read');
    const runEffort = e.efforts.length ? (e.efforts.includes(st.effort) ? st.effort : e.efforts.includes('medium') ? 'medium' : e.efforts[0]) : '';
    // oturum sürdürülemiyorsa (motor ya da klasör değişti) önceki konuşma özet olarak yeni isteme eklenir
    // terminal oturumu açıksa motor eşleştiğinde AYNI CLI oturumu oturumun kendi klasörüyle sürdürülür (klasör izni sunucuda denetlenir)
    const termResume = !!(chat.termId && chat.session && chat.session.engine === e.id);
    const resume = termResume || (chat.session && chat.session.engine === e.id && chat.session.cwd === st.cwd) ? chat.session.id : undefined;
    const runCwd = termResume && chat.session.cwd ? chat.session.cwd : st.cwd;
    const proj = chat.project ? ObsProjects.get(chat.project) : null;
    const dmSp = chat.dmAgent ? SPECIALIST_ROSTER.find((x) => x.id === chat.dmAgent) : null;
    const combinedInstructions = [dmSp && dmSp.instructions, proj && proj.instructions].filter(Boolean).join('\n\n');
    const sendText = resume ? text : ObsCtx.build(chat.messages, text, { instructions: combinedInstructions || undefined }) || text;
    if (o.bubble !== false) { chat.messages.push({ r: 'u', text }); addUserDom(text); }
    const rec = { r: 'b', engine: e.id, model: m.id, label: m.label, color: e.color, parts: [], notice: null, meta: null, prompt: text, cwd: runCwd, taskId: null, effort: runEffort, auto: route && route.routed ? route.reason : '' };
    chat.messages.push(rec);
    const view = createBot(rec, true);
    st.running = 'pending'; stick = true; refreshSend(); persist();
    try {
      if (runMode === 'write' && !st.cfg.remote) { // dosya geri alma için: görev başlamadan önce klasörün anlık görüntüsü (git deposu değilse yok)
        try { rec.snap = (await api('/api/snapshot', { cwd: runCwd })).snap || null; rec.snapCwd = runCwd; } catch { rec.snap = null; }
      }
      const r = await api('/api/run', { engine: e.id, model: m.id, effort: runEffort || undefined, prompt: sendText, mode: runMode, cwd: runCwd, sessionId: resume, ephemeral: !!(chat && chat.ephemeral) });
      rec.taskId = r.taskId; views.set(r.taskId, view); uiTargets.set(r.taskId, view); hydrateUI(view); st.running = r.taskId;
      if (r.lease && r.lease.mode === 'worktree') {
        rec.notice = { text: t('lease.isolated', { branch: r.lease.branch || 'observatory' }) };
        view.content.appendChild(el('div', 'notice', noticeText(rec.notice)));
      }
      const buffered = early.filter((x) => x.taskId === r.taskId); early = early.filter((x) => x.taskId !== r.taskId);
      buffered.forEach(onEvent); refreshSend();
    } catch (err) {
      view.dots.remove(); view.done = true; st.running = null;
      const i = err.info || {};
      rec.notice = i.code ? { key: 'api.' + i.code, params: i.params || {} } : { text: err.message };
      if (termResume && i.code === 'cwd_forbidden') $('#foot').textContent = t('foot.cwdLocked', { cwd: runCwd }); // oturum sessizce yeni bir oturuma çevrilmez
      view.content.appendChild(el('div', 'notice', noticeText(rec.notice)));
      retryRow(view); persist(); refreshSend(); refreshConfig();
    }
  }
  async function send() {
    setOfficeView(false);
    if (st.running) { const id = st.running; if (id !== 'pending') { try { await api('/api/cancel', { taskId: id }); } catch { /* bitmiş olabilir */ } } return; }
    const box = $('#prompt'); const text = box.value.trim();
    if (!text) return;
    if (typeof ObsAudioSfx !== 'undefined') ObsAudioSfx.play('start');
    box.value = ''; autosize(); hideSlash();
    runPrompt(text);
  }

  // ---------- kontroller ----------
  function autosize() { const b = $('#prompt'); b.style.height = 'auto'; b.style.height = Math.min(b.scrollHeight, 220) + 'px'; refreshSend(); updateSlash(); }
  function refreshSend() {
    const b = $('#send'); const running = !!st.running; $('#think').classList.toggle('run', running);
    b.innerHTML = running ? ICON.stop : ICON.up;
    b.setAttribute('aria-label', running ? t('composer.stop') : t('composer.send'));
    b.disabled = running ? st.running === 'pending' : !$('#prompt').value.trim();
    $('#newChat').disabled = running;
  }
  // normal mod: motor destekliyorsa yazabilir; yapay cihaz izin kısıtlaması yok
  const canWrite = (e) => e.write;
  const shortModel = (m) => m.label.replace(/^Claude /, '');
  const effortLabel = (x) => t('effort.' + x);
  // düşünme çabası: modern yatay hassas kaydırıcı (precision slider), glowing knob, adım noktaları ve çaba etiketi
  function renderThink() {
    ObsThinkScrub.renderThink({ st, engineById, ICON });
  }
  function initThinkScrub() {
    ObsThinkScrub.initThinkScrub({ st, engineById, saveSettings, refreshControls });
  }
  function thinkKey(ev) {
    ObsThinkScrub.thinkKey(ev, { st, engineById, saveSettings, refreshControls });
  }
  function refreshControls() {
    const e = engineById(st.engine); const m = e.models.find((x) => x.id === st.model);
    const auto = st.team === 'auto';
    $('#modelDot').style.setProperty('--c', auto ? 'var(--accent)' : e.color);
    $('#modelLabel').textContent = auto ? t('team.autoShort') : shortModel(m);
    refreshCup();
    // düşünme çabası kendi düğmesinde; çabası olmayan motorda (OpenCode) düğme gizlenir
    renderThink();
    $('#attachIco').innerHTML = ICON.plus;
    $('#attachFilesIco').innerHTML = ICON.paperclip;
    $('#attachFolderIco').innerHTML = ICON.folder;
    document.querySelectorAll('.chev').forEach((c) => { c.innerHTML = ICON.chev; });
    const mb = $('#modeBtn'); const cw = canWrite(e); const write = st.mode === 'write' && cw;
    mb.disabled = !cw; mb.classList.toggle('on', write);
    $('#modeIco').innerHTML = write ? ICON.pen : ICON.lock;
    $('#modeLabel').textContent = write ? t('mode.write') : t('mode.read');
    mb.title = !e.write ? t('mode.noWrite', { engine: e.label }) : !cw ? t('remote.noWrite') : write ? t('mode.writeTitle') : t('mode.readTitle');
    refreshFoot();
  }
  function refreshFoot() {
    $('#foot').textContent = '';
  }
  function renderEngineStatus() {
    const box = $('#engineStatus'); box.replaceChildren();
    // yalnızca sorunlu motor gösterilir (kurulu değil / kota dolu)
    st.cfg.engines.filter((e) => !e.installed || e.limitedUntil).forEach((e) => {
      const c = el('span', 'eng' + (!e.installed || e.limitedUntil ? ' off' : '')); c.style.setProperty('--c', e.color);
      const label = e.limitedUntil ? t('status.limitUntil', { engine: e.label, time: new Date(e.limitedUntil).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' }) }) : !e.installed ? `${e.label} · ${t('status.notInstalled')}` : e.label;
      c.append(el('i'), document.createTextNode(label)); box.appendChild(c);
    });
  }

  // menüler: yer yoksa aşağı açılır, yükseklik sınırlanır ve kaydırılır (taşma yok)
  const composerCtx = () => ({ st, engineById, saveSettings, refreshControls, ICON });
  function placeMenu(menu) { return ObsComposerMenus.placeMenu(menu); }
  function openAttachMenu() { return ObsComposerMenus.openAttachMenu(); }
  function closeMenus() { return ObsComposerMenus.closeMenus(); }
  function pick(engineId, modelId) { return ObsComposerMenus.pick(engineId, modelId, composerCtx()); }
  function openModelMenu(keep) { return ObsComposerMenus.openModelMenu(keep, composerCtx()); }
  function openProjectMenu() {
    ObsProjectTree.openProjectMenu({
      st, api, apiMsg, t, el, ICON, saveSettings, refreshControls, refreshConfig, closeMenus, placeMenu
    });
  }
  function toggleMode() { if (canWrite(engineById(st.engine))) { st.mode = st.mode === 'write' ? 'read' : 'write'; refreshControls(); } }

  // ---------- / komutları (adlar dile göre: /yeni veya /new) ----------
  const COMMANDS = [
    { id: 'model', run: () => openModelMenu() },
    { id: 'new', run: () => newChat() },
    { id: 'temp', run: () => newChat({ ephemeral: !(chat && chat.ephemeral) }) },
    { id: 'folder', run: () => openProjectMenu() },
    { id: 'write', run: () => toggleMode() },
    { id: 'history', run: () => toggleNav() },
    { id: 'copy', run: () => { const b = [...(chat ? chat.messages : [])].reverse().find((m) => m.r === 'b'); if (b) copyText(fullText(b)); } }
  ];
  const cmdName = (c) => ObsComposerMenus.cmdName(c);
  function hideSlash() { return ObsComposerMenus.hideSlash(); }
  function updateSlash() { return ObsComposerMenus.updateSlash(COMMANDS, runSlash); }
  function runSlash(c) { return ObsComposerMenus.runSlash(c, autosize); }

  // ---------- kenar çubuğu, tema, dil ----------
  const narrow = () => window.matchMedia('(max-width: 860px)').matches;
  function toggleNav() {
    const l = $('#layout');
    if (narrow()) l.classList.toggle('nav-open');
    else { l.classList.toggle('nav-closed'); lsSet('obs-nav', l.classList.contains('nav-closed') ? 'closed' : 'open'); }
  }
  function closeNavOnMobile() { $('#layout').classList.remove('nav-open'); }
  function refreshTheme() {
    const dark = ObsTheme.get() === 'dark';
    $('#themeIco').innerHTML = dark ? ICON.sun : ICON.moon;
    const label = dark ? t('theme.toLight') : t('theme.toDark');
    $('#themeBtn').title = label; $('#themeBtn').setAttribute('aria-label', label);
  }
  /** dil değişince arayüzün tamamı yeniden çevrilir */
  function applyLanguage() {
    I18N.applyDom(); document.title = t('app.title');
    $('#phoneBtn').title = t('phone.btn'); $('#phoneBtn').setAttribute('aria-label', t('phone.btn'));
    $('#capsBtn').title = t('caps.btn'); $('#capsBtn').setAttribute('aria-label', t('caps.btn')); $('#langBtn').textContent = t('lang.switchTo'); $('#langBtn').title = t('lang.switchTitle');
    refreshSkinBtn(); refreshCupBtn(); refreshSfxBtn(); refreshControls(); refreshSend(); refreshTheme(); renderEngineStatus(); renderCrumb(); renderHistory(); closeMenus();
    if (!st.running) renderThread();
  }

  // kahve fincanı: yalnızca Claude sohbetinde görünür; duman = istem önbelleği (prompt cache) hâlâ sıcak
  const cupOn = () => ObsCup.cupOn();
  function refreshCupBtn() { ObsCup.refreshCupBtn($('#cupBtn'), t); }
  function refreshCup() { ObsCup.refreshCup($('#cup'), chat, st, ObsCtx.CACHE_TTL_MS, t); }
  function refreshSfxBtn() {
    const btn = $('#sfxBtn');
    const ico = $('#sfxIco');
    if (!btn || !ico) return;
    const on = typeof ObsAudioSfx === 'undefined' ? true : ObsAudioSfx.isEnabled();
    ico.innerHTML = on ? ICON.sfxOn : ICON.sfxOff;
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    const label = I18N.language === 'tr'
      ? (on ? 'Bildirim sesleri: Açık' : 'Bildirim sesleri: Kapalı')
      : (on ? 'Sound notifications: On' : 'Sound notifications: Off');
    btn.title = label;
    btn.setAttribute('aria-label', label);
  }

  async function refreshConfig() { try { st.cfg = await api('/api/config'); renderEngineStatus(); } catch { /* sunucu yok */ } }

  async function init() {
    I18N.init();
    st.cfg = await api('/api/config');
    let saved = {}; try { saved = JSON.parse(lsGet('obs-web') || '{}'); } catch { /* yoksay */ }
    const e0 = st.cfg.engines.find((e) => e.id === saved.engine && e.installed && !e.limitedUntil) || st.cfg.engines.find((e) => e.installed && !e.limitedUntil) || st.cfg.engines[0];
    st.engine = e0.id;
    st.model = e0.models.some((m) => m.id === saved.model) ? saved.model : e0.models[0].id;
    st.effort = e0.efforts.includes(saved.effort) ? saved.effort : e0.efforts.includes('medium') ? 'medium' : e0.efforts[0] || '';
    st.team = saved.team === 'auto' ? 'auto' : '';
    st.project = saved.project && ObsProjects.get(saved.project) ? saved.project : null;
    const activeProj = st.project ? ObsProjects.get(st.project) : null;
    st.cwd = activeProj && activeProj.cwd ? activeProj.cwd : (st.cfg.projects.some((p) => p.path === saved.cwd) ? saved.cwd : '');
    if (!narrow() && lsGet('obs-nav') === 'closed') $('#layout').classList.add('nav-closed');
    $('#capsIco').innerHTML = ICON.caps; $('#capsBtn').onclick = openCaps;
    $('#cupIco').innerHTML = ICON.cup; $('#cupBtn').onclick = () => { lsSet('obs-cup', cupOn() ? '0' : '1'); refreshCupBtn(); refreshCup(); };
    refreshCupBtn();
    const sfxBtn = $('#sfxBtn');
    if (sfxBtn) {
      sfxBtn.onclick = () => {
        if (typeof ObsAudioSfx !== 'undefined') {
          const on = ObsAudioSfx.toggle();
          if (on) ObsAudioSfx.play('click');
        }
        refreshSfxBtn();
      };
    }
    refreshSfxBtn();
    $('#skinIco').innerHTML = ObsSkins.ICON; $('#skinBtn').onclick = () => { lsSet('obs-skin', skinOn() ? '0' : '1'); refreshSkinBtn(); if (!st.running) renderThread(); };
    refreshSkinBtn();
    $('#officeIco').innerHTML = ICON.office;
    $('#phoneIco').innerHTML = ICON.phone; $('#phoneBtn').onclick = openPhone; $('#phoneBtn').hidden = !!st.cfg.remote;
    $('#newIco').innerHTML = ICON.plus;
    const tempIco = $('#tempIco'); if (tempIco) tempIco.innerHTML = ICON.glasses;
    const tempTopIco = $('#tempTopIco'); if (tempTopIco) tempTopIco.innerHTML = ICON.glasses;
    const tempBtnIco = $('#tempBtnIco'); if (tempBtnIco) tempBtnIco.innerHTML = ICON.glasses;
    const ephemIco = $('#ephemeralBannerIco'); if (ephemIco) ephemIco.innerHTML = ICON.glasses;
    $('#sideIco').innerHTML = ICON.panel;
    initHud();
    applyLanguage();
    I18N.on('languageChanged', applyLanguage);
    $('#crumb').onclick = leaveProject; $('#send').onclick = send;
    $('#newChat').onclick = () => newChat({ ephemeral: false });
    const tempChat = $('#tempChat'); if (tempChat) tempChat.onclick = () => newChat({ ephemeral: true });
    const tempBtn = $('#tempBtn'); if (tempBtn) tempBtn.onclick = () => newChat({ ephemeral: !(chat && chat.ephemeral) });
    const officeBtn = $('#officeBtn');
    if (officeBtn) {
      officeBtn.onclick = (ev) => {
        ev.stopPropagation();
        closeMenus();
        toggleOfficeView();
      };
    }
    const dScrim = $('#drawerScrim'); if (dScrim) dScrim.onclick = () => setOfficeView(false);
    document.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape' && officeActive) {
        if (officeFullscreen) setOfficeFullscreen(false);
        else setOfficeView(false);
      }
    });
    const officeExpand = $('#officeExpand');
    if (officeExpand) {
      officeExpand.onclick = (ev) => {
        ev.stopPropagation();
        setOfficeFullscreen(!officeFullscreen);
      };
    }
    const officeClose = $('#officeClose');
    if (officeClose) {
      officeClose.onclick = (ev) => {
        ev.stopPropagation();
        setOfficeView(false);
      };
    }
    $('#sideToggle').onclick = toggleNav; $('#scrim').onclick = closeNavOnMobile;
    $('#langBtn').onclick = () => I18N.changeLanguage(I18N.language === 'tr' ? 'en' : 'tr');
    const tokenBtn = $('#tokenBtn');
    if (tokenBtn) tokenBtn.onclick = () => window.open(analyzerBase(), '_blank', 'noopener');
    const quotaTopBtn = $('#quotaTopBtn');
    if (quotaTopBtn) {
      quotaTopBtn.onclick = () => {
        setOfficeView(true);
        switchHudTab('quota');
      };
    }
    $('#themeBtn').onclick = () => { ObsTheme.set(ObsTheme.get() === 'dark' ? 'light' : 'dark'); refreshTheme(); };
    $('#jump').onclick = () => { scrollDown(true); $('#jump').hidden = true; };
    $('#modelBtn').onclick = (ev) => { ev.stopPropagation(); openModelMenu(); };
    $('#think').addEventListener('keydown', thinkKey);
    initThinkScrub();
    $('#attachBtn').onclick = (ev) => { ev.stopPropagation(); openAttachMenu(); };
    $('#attachFolder').onclick = async (ev) => {
      ev.stopPropagation();
      closeMenus();
      try {
        const r = await api('/api/folders/browse', {});
        if (r && r.path) {
          await refreshConfig();
          const pName = r.name || r.path.split(/[\\/]/).filter(Boolean).pop() || r.path;
          const saved = ObsProjects.save({ id: ObsProjects.newId(), name: pName, cwd: r.path, instructions: '', created: Date.now(), touched: Date.now() });
          if (saved) selectProject(saved.id);
        }
      } catch (err) {
        // diyalog kapandÄ±
      }
    };
    $('#attachFiles').onclick = (ev) => {
      ev.stopPropagation();
      closeMenus();
      $('#filePicker').click();
    };
    $('#filePicker').onchange = (ev) => {
      const files = ev.target.files;
      if (!files || !files.length) return;
      const prompt = $('#prompt');
      Array.from(files).forEach((file) => {
        if (file.size > 2 * 1024 * 1024) {
          const cur = prompt.value;
          prompt.value = cur + (cur ? '\n' : '') + `[${file.name}]`;
          return;
        }
        const reader = new FileReader();
        reader.onload = (e) => {
          const text = e.target.result;
          const cur = prompt.value;
          prompt.value = cur + (cur ? '\n\n' : '') + `\`\`\`${file.name}\n${text}\n\`\`\``;
          autosize();
          prompt.focus();
        };
        reader.readAsText(file);
      });
      ev.target.value = '';
    };
    $('#modeBtn').onclick = toggleMode;
    main().addEventListener('scroll', onScroll, { passive: true });
    $('#prompt').addEventListener('input', autosize);
    $('#prompt').addEventListener('keydown', (ev) => {
      const sList = ObsComposerMenus.getSlashList();
      let sIdx = ObsComposerMenus.getSlashIdx();
      if (sList.length && !$('#slashMenu').hidden) {
        if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
          ev.preventDefault();
          sIdx = (sIdx + (ev.key === 'ArrowDown' ? 1 : sList.length - 1)) % sList.length;
          ObsComposerMenus.setSlashIdx(sIdx);
          updateSlash();
          return;
        }
        if (ev.key === 'Enter' || ev.key === 'Tab') { ev.preventDefault(); runSlash(sList[sIdx]); return; }
      }
      if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) { ev.preventDefault(); send(); }
    });
    document.addEventListener('click', (ev) => { if (!ev.target.closest('.menu')) closeMenus(); });
    document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') closeMenus(); });
    window.addEventListener('resize', () => { ['#modelMenu', '#projectMenu', '#attachMenu', '#slashMenu'].forEach((s) => { if (!$(s).hidden) placeMenu($(s)); }); });
    if (typeof ObsSubagents !== 'undefined' && ObsSubagents.initPanelControls) ObsSubagents.initPanelControls(document);
    try {
      const qs = new URLSearchParams(location.search);
      if (qs.get('demo_office') === '1') {
        setOfficeView(true);
        if (qs.get('full') === '1') setOfficeFullscreen(true);
        const sim = officeSim();
        if (sim) {
          const now = Date.now();
          sim.feed({ type: 'task.started', taskId: 't_agy_1', agent: 'agy', timestamp: now - 12000, data: { sessionId: 'ses_agy', prompt: '3-Way Fusion Office mimarisi denetleniyor' } });
          sim.feed({ type: 'tool.invoked', taskId: 't_agy_1', agent: 'agy', timestamp: now - 8000, data: { toolUseId: 'u1', name: 'edit_file', input: { path: 'web/office_sim.js' } } });
          sim.feed({ type: 'task.started', taskId: 't_pixel_1', agent: 'agy', timestamp: now - 10000, data: { sessionId: 'ses_pxl', parentTaskId: 't_agy_1', prompt: 'Pixel Artist: 16x16 Chibi Cyber-Engineer sprite üretimi' } });
          sim.feed({ type: 'tool.invoked', taskId: 't_pixel_1', agent: 'agy', timestamp: now - 6000, data: { toolUseId: 'u2', name: 'run_command', input: { command: 'node pxl.js build character.px.js' } } });
          sim.feed({ type: 'task.started', taskId: 't_claude_1', agent: 'claude', timestamp: now - 9000, data: { sessionId: 'ses_claude', prompt: 'Subagent Split Panel CSS ve DOM doğrulaması' } });
          sim.feed({ type: 'tool.invoked', taskId: 't_claude_1', agent: 'claude', timestamp: now - 5000, data: { toolUseId: 'u3', name: 'read_file', input: { path: 'web/subagents.js' } } });
          sim.feed({ type: 'task.started', taskId: 't_codex_1', agent: 'codex', timestamp: now - 7000, data: { sessionId: 'ses_codex', prompt: 'CSP ve güvenlik sınırları statik analizi' } });
          sim.feed({ type: 'permission.requested', taskId: 't_codex_1', agent: 'codex', timestamp: now - 3000, data: { tool: 'bash' } });
          sim.select(sim.state.order[0]);
        }
      } else if (qs.get('demo_lib') === '1') {
        openLibraryView();
      } else if (qs.get('demo_dm')) {
        openAgentDm(qs.get('demo_dm'));
      }
    } catch { /* ignore */ }
    setInterval(refreshConfig, 60000);
    refreshTermSessions(); setInterval(refreshTermSessions, 30000);
    fetchQuotaTelemetry(); setInterval(fetchQuotaTelemetry, 30000);
    setInterval(refreshCup, 250);
    connect(); $('#prompt').focus();
  }
  init().catch((err) => { const m = err && err.info ? apiMsg(err) : (err && err.message) || String(err); $('#foot').textContent = t('foot.startFailed', { msg: m }); });
})();
