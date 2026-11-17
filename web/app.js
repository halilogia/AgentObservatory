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
    const nav = $('#promptWaypoints');
    if (!nav) return;
    if (!chat || !chat.messages) { nav.hidden = true; nav.replaceChildren(); return; }

    const userPrompts = [];
    chat.messages.forEach((m, i) => {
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

    userPrompts.forEach((item, pIdx) => {
      const btn = el('button', 'p-stop' + (pIdx < 3 ? ' pill' : ''));
      btn.type = 'button';
      btn.setAttribute('aria-label', (pIdx + 1) + '. İstem: ' + item.text.slice(0, 30));
      btn.dataset.pIdx = String(pIdx);

      const mark = el('span', 'p-stop-mark');
      btn.appendChild(mark);

      const tip = el('span', 'p-stop-tip');
      const clean = smartTitle(item.text) || item.text.replace(/\s+/g, ' ').trim();
      const preview = clean.length > 32 ? clean.slice(0, 30) + '…' : clean;
      tip.textContent = (pIdx + 1) + '. ' + preview;
      btn.appendChild(tip);

      btn.onclick = (e) => {
        e.stopPropagation();
        const userElements = $('#thread').querySelectorAll('.msg.user');
        const targetEl = userElements[pIdx];
        if (!targetEl) return;
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        targetEl.classList.remove('prompt-highlight');
        void targetEl.offsetWidth;
        targetEl.classList.add('prompt-highlight');
        setTimeout(() => targetEl.classList.remove('prompt-highlight'), 1300);

        nav.querySelectorAll('.p-stop').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
      };

      nav.appendChild(btn);
    });

    updateActiveWaypoint();
  }

  function updateActiveWaypoint() {
    const nav = $('#promptWaypoints');
    if (!nav || nav.hidden) return;
    const userElements = $('#thread').querySelectorAll('.msg.user');
    if (!userElements.length) return;

    const m = main();
    const viewCenter = m.scrollTop + (m.clientHeight / 2);
    let bestIdx = 0;
    let minDiff = Infinity;

    userElements.forEach((el, idx) => {
      const top = el.offsetTop;
      const diff = Math.abs(top - viewCenter);
      if (diff < minDiff) {
        minDiff = diff;
        bestIdx = idx;
      }
    });

    const buttons = nav.querySelectorAll('.p-stop');
    buttons.forEach((b, idx) => {
      b.classList.toggle('active', idx === bestIdx);
    });
  }
  async function copyText(text, btn) {
    try { await navigator.clipboard.writeText(text); } catch {
      const ta = el('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch { /* yoksay */ } ta.remove();
    }
    if (btn) { const old = btn.textContent; btn.textContent = t('common.copied'); setTimeout(() => { btn.textContent = old; }, 1200); }
  }
  const renderMd = (box, text) => ObsMd.render(document, box, text, { onCopy: copyText, copyLabel: t('common.copy') });

  /** Merge öncesi çakışma ön denetimi: çalışma ağacına dokunmaz. */
  async function checkWorktreeConflicts(task, btn) {
    const repo = task.leaseWorktree || task.cwd;
    if (!repo || !task.leaseBranch) return;
    if (btn) btn.disabled = true;
    try {
      const result = await api('/api/lease/conflicts?repo=' + encodeURIComponent(repo) + '&source=' + encodeURIComponent(task.leaseBranch));
      if (result.clean) window.alert(t('lease.conflictsClean'));
      else window.alert(t('lease.conflicts') + '\n· ' + (result.conflictFiles || []).join('\n· ') + (result.error ? '\n' + result.error : ''));
    } catch (err) {
      window.alert(apiMsg(err));
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  /** İzole worktree dalını test kapısından geçirip ana dala birleştirir; onay kullanıcıdan alınır. */
  async function acceptWorktree(task) {
    const repo = task.leaseWorktree || task.cwd;
    if (!repo || !task.leaseBranch) return;
    const command = window.prompt(t('lease.acceptCommand'), 'npm test');
    if (!command) return;
    if (!window.confirm(t('lease.acceptConfirm', { branch: task.leaseBranch }))) return;
    try {
      const result = await api('/api/lease/accept', { repoPath: repo, sourceBranch: task.leaseBranch, verificationCommand: command, confirm: true });
      window.alert(t('lease.accepted', { branch: task.leaseBranch }) + (result.merged ? '' : ' · ' + (result.error || '')));
    } catch (err) {
      const info = (err && err.info) || {};
      const conflicts = Array.isArray(info.conflictFiles) && info.conflictFiles.length
        ? '\n' + t('lease.conflicts') + '\n· ' + info.conflictFiles.join('\n· ')
        : '';
      window.alert(apiMsg(err) + conflicts);
    }
  }

  function toolKind(name) {
    const n = String(name || '').toLowerCase();
    if (['edit', 'write', 'patch', 'multiedit', 'notebookedit'].includes(n)) return 'diff';
    if (['task', 'tasks', 'subtask'].includes(n)) return 'task';
    if (['bash', 'powershell', 'exec', 'command_execution', 'terminal'].includes(n)) return 'term';
    if (['read', 'glob', 'grep', 'dir', 'list'].includes(n)) return 'read';
    return 'generic';
  }

  function toolSummary(name, input) {
    const o = input && typeof input === 'object' ? input : {};
    const kind = toolKind(name);
    if (kind === 'term') {
      const cmd = o.command ?? o.CommandLine ?? o.cmd ?? '';
      return cmd ? '$ ' + String(cmd).replace(/\s+/g, ' ').slice(0, 140) : name;
    }
    if (kind === 'diff') {
      const fp = o.file_path ?? o.filePath ?? o.path ?? '';
      return fp ? '📄 ' + String(fp).split(/[\\/]/).pop() : name;
    }
    if (kind === 'task') {
      const title = o.title ?? o.description ?? o.prompt ?? '';
      return title ? '📋 ' + String(title).slice(0, 100) : name;
    }
    const v = o.command ?? o.CommandLine ?? o.cmd ?? o.file_path ?? o.filePath ?? o.path ?? o.pattern ?? o.query ?? Object.values(o).find((x) => typeof x === 'string') ?? '';
    return String(v).replace(/\s+/g, ' ').slice(0, 140);
  }
  /** Bildirimler dilden bağımsız saklanır ({key, params} veya ham metin) ve çizilirken çevrilir */
  function noticeFor(d) {
    const kind = d.errorKind;
    if (kind === 'rate_limit') return d.cooldownMs ? { key: 'err.rate_limit_wait', mins: Math.max(1, Math.round(d.cooldownMs / 60000)) } : { key: 'err.rate_limit' };
    if (['auth', 'model_unsupported', 'permission', 'spawn_failed'].includes(kind)) return { key: 'err.' + kind };
    const raw = String(d.error || d.reason || '').split('\n')[0].slice(0, 300);
    return raw ? { text: raw } : { key: 'notice.failed' };
  }
  function noticeText(n) {
    if (n.key) {
      const p = { ...(n.params || {}) };
      if (n.mins) p.wait = n.mins >= 90 ? t('time.hours', { count: Math.round(n.mins / 60) }) : t('time.minutes', { count: n.mins });
      return t(n.key, p);
    }
    return n.text || '';
  }
  function metaText(m) {
    if (typeof m === 'string') return m; // eski kayıtlar
    if (!m) return '';
    return [t('meta.sec', { n: m.sec }), m.tin ? t('meta.in', { n: fmtTok(m.tin) }) : '', m.tout ? t('meta.out', { n: fmtTok(m.tout) }) : ''].filter(Boolean).join(' · ');
  }

  // ---------- sohbet verisi ve geçmiş ----------
  function smartTitle(raw) {
    if (!raw) return '';
    let text = String(raw).trim();

    // 1. Antigravity ve XML sarmalayıcılarını ayıkla
    const userReqMatch = /<USER_REQUEST>([\s\S]*?)<\/USER_REQUEST>/i.exec(text);
    if (userReqMatch) {
      text = userReqMatch[1].trim();
    }
    // XML/HTML etiketlerini (image, metadata, context, instructions vb.) tamamen temizle
    text = text.replace(/<ADDITIONAL_METADATA>[\s\S]*?<\/ADDITIONAL_METADATA>/gi, ' ')
               .replace(/<USER_SETTINGS_CHANGE>[\s\S]*?<\/USER_SETTINGS_CHANGE>/gi, ' ')
               .replace(/<\/?[a-zA-Z0-9_\-]+(?:\s+[^>]*)?>/g, ' ')
               .replace(/\[Image\s*#?\d*\]/gi, ' ')
               .replace(/media_\d+_[a-f0-9]+\.(?:png|jpg|jpeg|webp)/gi, ' ');

    // 2. Parantez içi görev başlıkları: [GÖREV: Başlık] veya [TASK: Title]
    const bracketTask = /^\s*\[(?:GÖREV|TASK|INSTRUCTION)\s*:\s*([^\]]+)\]/i.exec(text);
    if (bracketTask) {
      text = bracketTask[1].trim();
    }

    // 3. Ön ekleri ve sarmalayıcı tırnakları temizle
    text = text.replace(/^["'`#>*_\-\s]+/, '').replace(/["'`\s]+$/, '');
    text = text.replace(/^\s*(?:görev|task|instruction|prompt)\s*:\s*/i, '');
    text = text.replace(/^```[a-z]*\s*/i, '').replace(/```\s*$/i, '');
    text = text.replace(/^echo\s+["']?([^"']+)["']?/i, '$1');
    text = text.replace(/^["'`#>*_\-\s]+/, '').replace(/["'`\s]+$/, '');

    // 4. URL'leri ve Dosya Yollarını Akıllı Yönet
    // Linkleri çıkarınca geriye anlamlı metin kalıyor mu?
    const textWithoutUrls = text.replace(/\[?(?:https?|file):\/\/\/[^\s\])]+\]?/gi, ' ')
                                .replace(/https?:\/\/[^\s]+/gi, ' ')
                                .replace(/\(\s*\)/g, ' ')
                                .replace(/\s+/g, ' ')
                                .trim();

    // Eğer URL dışında en az 2 kelime veya 8 harf açıklama varsa, açıklamayı kullan!
    if (textWithoutUrls.replace(/[^a-zA-Z0-9ğüşıöçĞÜŞİÖÇ]/g, '').length >= 8) {
      text = textWithoutUrls;
    } else if (/^https?:\/\//i.test(text)) {
      // Sadece URL'den ibaretse: Domain ve path'i temiz göster (asla emoji/ikon eklenmez)
      try {
        const u = new URL(text.split(/\s+/)[0]);
        const domain = u.hostname.replace(/^www\./, '');
        const pathname = u.pathname.replace(/\/+$/, '');
        text = (domain + (pathname && pathname !== '/' ? pathname.slice(0, 30) : '')).slice(0, 48);
      } catch (_uErr) {
        text = text.slice(0, 48);
      }
    }

    // Windows / Unix uzun dosya yollarını basename'e dönüştür: C:\...\file.ts -> file.ts
    text = text.replace(/[A-Za-z]:\\(?:[^:*?"<>|\r\n]+\\)+([a-zA-Z0-9_\-.]+\.[a-zA-Z0-9]+)/g, '$1');
    text = text.replace(/(?:\/[a-zA-Z0-9_.\-]+)+\/([a-zA-Z0-9_\-.]+\.[a-zA-Z0-9]+)/g, '$1');

    // 5. Selamlaşma, kibarlık ve dolgu kelimelerini (filler noise) temizle
    const noisePatterns = [
      /^(?:lütfen\s+|acaba\s+|bana\s+|merhaba[,!\s]*|selam[,!\s]*|selamlar[,!\s]*|hey[,!\s]*|hi[,!\s]*|hello[,!\s]*)+/i,
      /^(?:böyle bir video buldum\s+|şöyle bir video buldum\s+|buna bakar mısın\s+|bakar mısın\s+|bişey sorcam\s+|bir şey soracağım\s+|şunu yapar mısın\s+)+/i,
      /^(?:please\s+|can you\s+|could you\s+|help me\s+|how to\s+)+/i
    ];
    let changed = true;
    while (changed) {
      changed = false;
      for (const pat of noisePatterns) {
        if (pat.test(text)) {
          text = text.replace(pat, '').trim();
          changed = true;
        }
      }
    }

    // 6. Tek satıra indir, çoklu boşlukları erit
    text = text.replace(/\r?\n/g, ' ').replace(/\s+/g, ' ').trim();
    text = text.replace(/^[`#>*_\-\s:;,]+/, '').replace(/[`*_\-\s:;,]+$/, '').trim();

    // 7. Noop veya anlamsız kısa girdiler
    if (!text || /^noop$/i.test(text)) {
      return t('history.untitled') || 'Başlıksız oturum';
    }

    // 8. İlk harfi büyük yap
    text = text.charAt(0).toLocaleUpperCase('tr-TR') + text.slice(1);

    // 9. Uzunluk sınırlandırması (kelime bölmeden en fazla ~48 karakter)
    if (text.length > 48) {
      const cut = text.slice(0, 48);
      const lastSpace = cut.lastIndexOf(' ');
      text = (lastSpace > 18 ? cut.slice(0, lastSpace) : cut).trim() + '…';
    }

    return text || String(raw).slice(0, 48);
  }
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
    label.innerHTML = '<span class="crumb-prefix">' + (I18N.language === 'tr' ? 'PROJE' : 'PROJECT') + '</span> ' + p.name;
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
    if (document.querySelector('.dlg')) return;
    const ov = el('div', 'dlg'); const box = el('div', 'dlgbox caps'); box.setAttribute('role', 'dialog');
    const close = () => { ov.remove(); document.removeEventListener('keydown', onKey, true); };
    const onKey = (ev) => { if (ev.key === 'Escape' && document.querySelectorAll('.dlg').length === 1) { ev.stopPropagation(); close(); } };

    if (!p) {
      // Kaynak klasörleri (Image 2 Mimarisi) - Doğrudan OS klasör seçimi
      const head = el('p', 'ctitle', t('proj.sourcesTitle'));
      const list = el('div', 'pcard-list');
      const paths = (st.cfg.projects || []).map((x) => x.path);

      if (paths.length) {
        paths.forEach((pt) => {
          const base = pt.split(/[\\/]/).filter(Boolean).pop() || pt;
          const card = el('div', 'pcard');
          const ico = el('span', 'pcard-ico'); ico.innerHTML = ICON.folder;
          const info = el('div', 'pcard-info');
          info.append(el('div', 'pcard-title', base), el('div', 'pcard-path', pt));
          const act = el('span', 'pcard-action', t('proj.addProject'));
          card.append(ico, info, act);
          card.onclick = () => {
            const r = ObsProjects.save({ id: ObsProjects.newId(), name: base, cwd: pt, instructions: '', created: Date.now(), touched: Date.now() });
            close();
            if (r) selectProject(r.id);
          };
          list.appendChild(card);
        });
      } else {
        list.appendChild(el('div', 'source-empty-hint', t('proj.noSources')));
      }

      // Kaynak klasörü ekleme kartı: "Bu bilgisayara klasör ekle ˅" + [📁+ Ekle]
      // Kaynak klasörü ekleme: sadece [📁+ Ekle] düğmesi
      const scard = el('div', 'source-card');
      const sbtn = el('button', 'btn-source-add');
      sbtn.type = 'button';
      const sico = el('span', 'ico'); sico.innerHTML = ICON.folderPlus;
      const slbl = el('span', '', t('proj.browse'));
      sbtn.append(sico, slbl);

      sbtn.onclick = async () => {
        sbtn.disabled = true;
        try {
          const r = await api('/api/folders/browse', {});
          if (r && r.path) {
            await refreshConfig();
            const pName = r.name || r.path.split(/[\\/]/).filter(Boolean).pop() || r.path;
            const saved = ObsProjects.save({ id: ObsProjects.newId(), name: pName, cwd: r.path, instructions: '', created: Date.now(), touched: Date.now() });
            close();
            if (saved) selectProject(saved.id);
          }
        } catch (err) {
          // yerel dialog kapandı
        } finally {
          sbtn.disabled = false;
        }
      };
      scard.appendChild(sbtn);

      const cancel = el('button', '', t('rewind.cancel'));
      cancel.type = 'button';
      cancel.onclick = close;

      box.append(head, list, scard, cancel);
      document.addEventListener('keydown', onKey, true);
      ov.onclick = (ev) => { if (ev.target === ov) close(); };
      ov.appendChild(box);
      document.body.appendChild(ov);
      return;
    }

    // Mevcut Projeyi Düzenleme (Ad ve Klasör - Talimat Angaryası Yok)
    const name = el('input', 'addin'); name.type = 'text'; name.maxLength = ObsProjects.NAME_MAX; name.placeholder = t('proj.namePh'); name.value = p.name;
    const folder = el('select', 'addin'); const paths = st.cfg.projects.map((x) => x.path); const cur = p.cwd || st.cwd;
    if (cur && !paths.includes(cur)) paths.unshift(cur);
    paths.forEach((pt) => { const o = el('option', '', pt.split(/[\\/]/).filter(Boolean).pop() || pt); o.value = pt; o.title = pt; o.selected = pt === cur; folder.appendChild(o); });
    const err = el('p', 'adderr', '');
    const save = el('button', 'primary', t('proj.save')); save.type = 'button';
    save.onclick = () => {
      const r = ObsProjects.save({ id: p.id, name: name.value, cwd: folder.value, instructions: p.instructions || '', created: p.created, touched: Date.now() });
      if (!r) { err.textContent = t('proj.nameNeeded'); name.focus(); return; }
      close();
      if (st.project === r.id && r.cwd) { st.cwd = r.cwd; saveSettings(); refreshControls(); }
      renderCrumb(); renderHistory();
    };
    const cancel = el('button', '', t('rewind.cancel')); cancel.type = 'button'; cancel.onclick = close;
    const del = el('button', '', t('proj.delete')); del.type = 'button';
    del.onclick = async () => {
      const c = await ask(t('proj.deleteAsk'), [t('proj.delete'), t('rewind.cancel')]); if (c !== 0) return;
      ObsProjects.remove(p.id); if (st.project === p.id) st.project = null; close(); saveSettings(); renderCrumb(); renderHistory();
    };
    box.append(el('p', 'ctitle', t('proj.edit')), el('div', 'hgroup', t('proj.namePh')), name, el('div', 'hgroup', t('proj.folder')), folder, err, save, del, cancel);
    document.addEventListener('keydown', onKey, true);
    ov.onclick = (ev) => { if (ev.target === ov) close(); };
    ov.appendChild(box);
    document.body.appendChild(ov);
    name.focus();
  }

  function chatRow(c, nested) {
    const item = el('div', 'hitem' + (nested ? ' nested' : '') + (chat && chat.id === c.id ? ' on' : ''));
    const title = c.title || t('history.untitled');
    const main1 = el('button', 'hmain'); main1.type = 'button'; main1.title = title;
    const lastBot = [...c.messages].reverse().find((m) => m.r === 'b');
    const dot = el('span', 'dot'); if (lastBot) dot.style.setProperty('--c', lastBot.color);
    const titleSpan = el('span', 't', title);
    main1.append(dot, titleSpan, el('span', 'when', when(c.updated)));
    main1.onclick = () => loadChat(c.id);

    function startRename(ev) {
      if (ev) ev.stopPropagation();
      if (item.classList.contains('renaming')) return;
      item.classList.add('renaming');
      const input = el('input', 'htitle-input');
      input.type = 'text';
      input.value = c.title || '';
      input.maxLength = 64;
      titleSpan.replaceWith(input);
      input.focus();
      input.select();

      let done = false;
      const finish = (save) => {
        if (done) return;
        done = true;
        const val = input.value.trim();
        if (save && val && val !== c.title) {
          c.title = val;
          if (chat && chat.id === c.id) chat.title = val;
          ObsStore.save(c);
        }
        renderHistory();
      };
      input.onkeydown = (ke) => {
        if (ke.key === 'Enter') { ke.preventDefault(); finish(true); }
        else if (ke.key === 'Escape') { ke.preventDefault(); finish(false); }
      };
      input.onblur = () => finish(true);
    }

    titleSpan.ondblclick = (ev) => { ev.stopPropagation(); startRename(ev); };

    const ren = el('button', 'ren'); ren.type = 'button'; ren.setAttribute('aria-label', t('history.rename')); ren.title = t('history.rename'); ren.innerHTML = ICON.pen;
    ren.onclick = (ev) => { ev.stopPropagation(); startRename(ev); };

    const isArc = ObsStore.isArchived ? ObsStore.isArchived(c) : false;
    const arc = el('button', 'arc'); arc.type = 'button';
    const arcLabel = I18N.language === 'tr' ? (isArc ? 'Arşivden çıkar' : 'Arşivle') : (isArc ? 'Unarchive' : 'Archive');
    arc.setAttribute('aria-label', arcLabel); arc.title = arcLabel; arc.innerHTML = isArc ? ICON.unarchive : ICON.archive;
    arc.onclick = (ev) => {
      ev.stopPropagation();
      if (ObsStore.setArchived) ObsStore.setArchived(c.id, !isArc);
      renderHistory();
      refreshArchiveView();
    };

    const del = el('button', 'del'); del.type = 'button'; del.setAttribute('aria-label', t('history.delete')); del.title = t('history.delete'); del.innerHTML = ICON.x;
    del.onclick = (ev) => { ev.stopPropagation(); ObsStore.remove(c.id); if (chat && chat.id === c.id) newChat(); else renderHistory(); refreshArchiveView(); };

    item.append(main1, ren, arc, del);
    return item;
  }
  let libraryActive = false;
  let archiveActive = false;
  let libraryItems = [];
  function termArcSet() {
    try { return new Set(JSON.parse(lsGet('obs-term-arc') || '[]')); } catch { return new Set(); }
  }
  function saveTermArc(set) {
    lsSet('obs-term-arc', JSON.stringify([...set]));
  }
  function isTermArchived(s, now = Date.now(), manualSet = termArcSet()) {
    if (manualSet.has(s.id)) return true;
    if (manualSet.has('!' + s.id)) return false;
    if (s.running) return false;
    const ts = Number(s.end || s.start || 0);
    return ts > 0 && (now - ts > (ObsStore.ARCHIVE_MS || 30 * 86400 * 1000));
  }
  function toggleTermArchived(id) {
    const set = termArcSet();
    const s = termSessions.find((x) => x.id === id);
    const cur = s ? isTermArchived(s, Date.now(), set) : set.has(id);
    set.delete(id); set.delete('!' + id);
    if (!cur) set.add(id);
    else set.add('!' + id);
    saveTermArc(set);
    renderHistory();
    refreshArchiveView();
  }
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
  function openArchiveView() {
    if (st.running) { $('#foot').textContent = t('foot.busy'); return; }
    setOfficeView(false);
    libraryActive = false;
    archiveActive = true;
    chat = null;
    clearThread();
    $('#empty').hidden = true;
    const wrap = el('div', 'lib-wrap');
    const head = el('div', 'lib-head');
    head.appendChild(el('h2', 'lib-title', t('arc.title')));
    wrap.appendChild(head);
    const list = el('div', 'arc-list');
    wrap.appendChild(list);
    $('#thread').appendChild(wrap);
    renderHistory();
    closeNavOnMobile();
    renderArchiveList(list);
  }
  function renderArchiveList(list) {
    if (!list) list = $('#thread .arc-list');
    if (!list) return;
    list.replaceChildren();
    const nowTs = Date.now();
    const chats = ObsStore.list().filter((c) => ObsStore.isArchived(c, nowTs));
    const terms = termGroups(ObsStore.list()).archived;
    if (!chats.length && !terms.length) { list.appendChild(el('div', 'hud-muted', t('arc.empty'))); return; }
    chats.forEach((c) => list.appendChild(chatRow(c, false)));
    terms.forEach((s) => list.appendChild(termRow(s, true)));
  }
  function refreshArchiveView() {
    if (archiveActive) renderArchiveList($('#thread .arc-list'));
  }
  // ---------- WhatsApp Tarzı Direkt Ajan Seçimi (Agent Roster & 1-on-1 DM) ----------
  const SPECIALIST_ROSTER = [
    {
      id: 'pixel-artist',
      name: 'Pixel Artist',
      icon: '🎨',
      badge: 'pxl + pixelfx',
      color: '#a855f7',
      engine: 'agy',
      model: 'gemini-4-argon',
      roleTr: '16x16 Piksel Sanat & Oyun VFX Uzmanı',
      roleEn: '16x16 Pixel Art & Game VFX Specialist',
      instructions:
        'Sen Pixel Artist uzman ajanısın. İki aracın var, işine göre seç.\n\n' +
        '1) STATİK SANAT — pxl.js DSL (`C:\\Users\\Halil Emre\\.gemini\\config\\skills\\pxl-pixel-art\\bin\\pxl.js`): 16x16/32x32 sprite, tile, tileset, sahne, sprite sheet, elle kare animasyonu.\n' +
        '2) HAREKETLİ VFX — pixelfx (repo: `C:\\Users\\Halil Emre\\Desktop\\GitHub\\Public\\pixelfx-custom`; çekirdek komşu `../pixelfx`, 244 hazır efekt, MIT): patlama, büyü, isabet, çevre efekti. Partikül simülasyonu, additive ışık katmanı, seeded determinizm, motora hazır Aseprite çıktısı.\n\n' +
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

  function termRow(s, isArc = false) {
    const item = el('div', 'hitem' + (chat && chat.termId === s.id ? ' on' : ''));
    const b = el('button', 'hmain'); b.type = 'button'; b.title = s.title;
    const dot = el('span', 'dot' + (s.running ? ' live' : '')); const e = engineById(s.agent); dot.style.setProperty('--c', e ? e.color : 'var(--faint)');
    b.append(dot, el('span', 't', smartTitle(s.title) || t('history.untitled')));
    if (s.subsRunning > 0) {
      const bd = el('span', 'subbadge live', ObsSubagents.text('live', I18N.language, { n: s.subsRunning }));
      bd.title = ObsSubagents.text('live', I18N.language, { n: s.subsRunning });
      b.appendChild(bd);
    }
    b.appendChild(el('span', 'when', s.running ? t('term.live') : when(s.end)));
    b.onclick = () => loadTermSession(s);

    const arc = el('button', 'arc'); arc.type = 'button';
    const arcLabel = I18N.language === 'tr' ? (isArc ? 'Arşivden çıkar' : 'Arşivle') : (isArc ? 'Unarchive' : 'Archive');
    arc.setAttribute('aria-label', arcLabel); arc.title = arcLabel; arc.innerHTML = isArc ? ICON.unarchive : ICON.archive;
    arc.onclick = (ev) => {
      ev.stopPropagation();
      toggleTermArchived(s.id);
    };
    item.append(b, arc);
    return item;
  }

  function termGroups(localChats) {
    const known = new Set(localChats.map((c) => c.session && c.session.id).filter(Boolean));
    const all = termSessions.filter((s) => !known.has(s.id));
    const manualSet = termArcSet();
    const nowTs = Date.now();
    return {
      active: all.filter((s) => !isTermArchived(s, nowTs, manualSet)),
      archived: all.filter((s) => isTermArchived(s, nowTs, manualSet))
    };
  }

  function renderTermActive(box, active) {
    if (!active.length) return;
    const only = lsGet('obs-term-live') === '1';
    const list = only ? active.filter((s) => s.running) : active;
    if (list.length) {
      const head = el('div', 'hgroup phead'); head.appendChild(el('span', '', t('term.title')));
      const flt = el('button', 'tfilter' + (only ? ' on' : ''), t('term.liveOnly')); flt.type = 'button'; flt.setAttribute('aria-pressed', String(only));
      flt.onclick = () => { lsSet('obs-term-live', only ? '0' : '1'); renderHistory(); };
      head.appendChild(flt); box.appendChild(head);
      list.slice(0, 30).forEach((s) => box.appendChild(termRow(s, false)));
    }
  }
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
          emptyBox.innerHTML = '<div class="empty-project-pill"><span>' + (I18N.language === 'tr' ? 'Çalışma Alanı' : 'Workspace') + '</span></div>' +
            '<h1 class="empty-project-name">' + p.name + '</h1>' +
            '<p class="empty-project-path">' + p.cwd + '</p>';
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
    const items = tastes.map(t => '<div style="margin-top: 4px;"><strong>[' + (t.category || 'General') + ']</strong> ' + (t.preference || '') + ' <span style="opacity: 0.7; font-size: 11px;">(' + (t.confidence ? t.confidence.toFixed(2) : '') + ')</span></div>').join('');
    box.innerHTML = '<div style="font-weight: 600; color: #c084fc;">🧠 Bu Oturumda Öğrenilen Zevkler (' + tastes.length + '):</div>' + items;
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

  function shortAgentName(def) {
    return String(def.name || def.id || 'Ajan').replace(/ Code$/, '').replace(/ CLI$/, '');
  }
  function agentDefFor(agentId) {
    const actor = office && office.state.actors[agentId];
    if (actor) {
      const provider = agentDefFor(actor.providerId);
      return { ...provider, id: actor.id, actor, name: provider.name + ' #' + actor.id.slice(6),
        role: (actor.parentTaskId ? t('office.subagent') + ' · ' : '') + (actor.sessionId || t('office.pendingSession')) };
    }
    const id = String(agentId || '').toLowerCase();
    return DRAWER_AGENTS.find((d) => d.id === id || (d.aliases || []).includes(id)) ||
      { id: id || '?', dot: '⚪', color: '#8b949e', name: agentId || 'Ajan', role: '', aliases: [id] };
  }
  const agentAliases = (def) => [def.id].concat(def.aliases || []);
  function agentById(id) { return DRAWER_AGENTS.find((d) => d.id === id) || null; }

  function toMs(v) {
    const n = Number(v);
    if (!Number.isFinite(n) || n <= 0) return 0;
    return n < 1e12 ? Math.round(n * 1000) : n;
  }
  function toTools(raw) {
    let rows = raw;
    if (typeof rows === 'string') { try { rows = JSON.parse(rows); } catch { rows = []; } }
    if (!Array.isArray(rows)) return [];
    return rows.map((x, i) => {
      let input = x && x.input;
      if (typeof input === 'string') { try { input = JSON.parse(input); } catch { input = { text: input }; } }
      if (!input || typeof input !== 'object') input = {};
      return {
        id: String((x && (x.id ?? x.toolUseId ?? x.tool_use_id)) ?? i),
        name: String((x && (x.name ?? x.tool)) || 'tool'),
        input,
        at: toMs(x && (x.timestamp ?? x.at)),
        output: String((x && (x.output ?? x.result)) || '')
      };
    }).filter((x) => x.name);
  }
  function normTask(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const cached = taskNormCache.get(raw);
    if (cached) return cached;
    const usage = raw.usage && typeof raw.usage === 'object' ? raw.usage : {};
    const start = toMs(raw.startTime ?? raw.start_time ?? raw.start);
    const end = toMs(raw.endTime ?? raw.end_time ?? raw.end);
    const task = {
      id: String(raw.taskId ?? raw.task_id ?? raw.id ?? ''),
      sessionId: String(raw.sessionId ?? raw.session_id ?? ''),
      agent: String(raw.agent || '').toLowerCase(),
      status: String(raw.status || 'unknown').toLowerCase(),
      prompt: String(raw.prompt || ''),
      model: String(raw.model || ''),
      cwd: String(raw.cwd ?? raw.workingDir ?? raw.working_dir ?? ''),
      leaseId: String(raw.lease_id ?? raw.leaseId ?? ''),
      leaseBranch: String(raw.lease_branch ?? raw.leaseBranch ?? ''),
      leaseWorktree: String(raw.lease_worktree ?? raw.leaseWorktree ?? ''),
      start,
      end,
      duration: Number(raw.durationMs ?? raw.duration_ms ?? 0) || (end && start ? end - start : 0),
      tools: toTools(raw.toolsUsed ?? raw.tools ?? raw.tools_json ?? raw.toolsJson),
      assistantText: String(raw.assistantText ?? raw.assistant_text ?? ''),
      tokensIn: Number(usage.inputTokens ?? usage.input_tokens ?? raw.input_tokens ?? 0) || 0,
      tokensOut: Number(usage.outputTokens ?? usage.output_tokens ?? raw.output_tokens ?? 0) || 0,
      error: String(raw.error || '')
    };
    taskNormCache.set(raw, task);
    return task;
  }
  function hudTaskList() {
    return serverTasks.map(normTask).filter(Boolean).sort((a, b) => {
      const ra = HUD_STATUS_RANK[a.status] ?? 2, rb = HUD_STATUS_RANK[b.status] ?? 2;
      return ra !== rb ? ra - rb : b.start - a.start;
    });
  }
  /** Sunucu görevleri değişmedikçe pahalı taramaları (görev + dosya hareketi) yeniden yapmaz. */
  function hudData() {
    if (hudDataCache.at === serverTasksLastFetch) return hudDataCache;
    const tasks = hudTaskList();
    hudDataCache.at = serverTasksLastFetch;
    hudDataCache.tasks = tasks;
    hudDataCache.moves = collectFileMoves(tasks);
    return hudDataCache;
  }

  function clipText(text, max) {
    const s = String(text || '');
    return s.length > max ? s.slice(0, Math.max(0, max - 1)) + '…' : s;
  }
  function firstLine(text, max) {
    return clipText(String(text || '').split(/\r?\n/).find((l) => l.trim()) || '', max || 160);
  }
  function splitPath(full) {
    const parts = String(full || '').replace(/[\\/]+$/, '').split(/[\\/]/).filter(Boolean);
    const name = parts.pop() || String(full || '');
    return { name, dir: parts.join(' / ') };
  }
  function dirOf(full) {
    const s = String(full || '');
    const i = Math.max(s.lastIndexOf('/'), s.lastIndexOf('\\'));
    return i > 2 ? s.slice(0, i) : '';
  }
  function hudClock(ts) {
    const d = new Date(Number(ts) || Date.now());
    const now = new Date();
    const same = d.toDateString() === now.toDateString();
    const time = d.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    return same ? time : d.toLocaleDateString(locale(), { day: '2-digit', month: 'short' }) + ' ' + time.slice(0, 5);
  }
  function hudWhen(ts) {
    if (!ts) return '—';
    return when(ts);
  }
  function prettyJson(value) {
    try { return clipText(JSON.stringify(value, null, 2), 2400); } catch { return clipText(String(value), 2400); }
  }

  function filePathsOf(tool) {
    const inp = tool && tool.input && typeof tool.input === 'object' ? tool.input : {};
    const out = [];
    const push = (v) => {
      if (typeof v !== 'string') return;
      const s = v.trim();
      if (!s || out.includes(s)) return;
      if (/^(https?|data):/i.test(s)) return;
      out.push(s);
    };
    ['file_path', 'filePath', 'path', 'Path', 'file', 'filename', 'target_file', 'target', 'absolute_path', 'notebook_path', 'uri'].forEach((k) => push(inp[k]));
    if (inp.file && typeof inp.file === 'object') { push(inp.file.path); push(inp.file.file_path); }
    ['files', 'edits', 'patches'].forEach((k) => {
      if (!Array.isArray(inp[k])) return;
      inp[k].forEach((x) => {
        if (typeof x === 'string') push(x);
        else if (x && typeof x === 'object') { push(x.path); push(x.file_path); push(x.filePath); }
      });
    });
    const text = String(inp.patch || inp.diff || '');
    if (text) {
      const re = /^\+\+\+\s+(?:b\/)?(.+)$/gm;
      let m;
      while ((m = re.exec(text))) {
        const p = m[1].trim();
        if (p && p !== '/dev/null') push(p.replace(/^b\//, ''));
      }
    }
    return out;
  }
  function fileActionOf(tool) {
    const n = String((tool && tool.name) || '').toLowerCase();
    if (/write|edit|patch|apply|create|replace|delete|move|mkdir|notebookedit|multiedit|str_replace/.test(n)) return 'write';
    if (/read|cat|view|grep|glob|search|find|list|open|lookup|fetch/.test(n)) return 'read';
    const inp = (tool && tool.input) || {};
    if ('old_string' in inp || 'new_string' in inp || 'content' in inp || 'edits' in inp) return 'write';
    return 'read';
  }
  function collectFileMoves(tasks) {
    const map = new Map();
    (tasks || []).forEach((task) => {
      const def = agentDefFor(task.agent);
      task.tools.forEach((tool) => {
        const at = tool.at || task.start;
        const action = fileActionOf(tool);
        filePathsOf(tool).forEach((p) => {
          const key = action + '\u0000' + p;
          const prev = map.get(key);
          if (prev) {
            prev.count += 1;
            if (at >= prev.at) { prev.at = at; prev.task = task; prev.agent = def; }
          } else {
            map.set(key, { path: p, action, at, task, agent: def, count: 1 });
          }
        });
      });
    });
    return [...map.values()].sort((a, b) => b.at - a.at);
  }
  function taskCwd(task) {
    if (!task) return '';
    const cached = taskCwdCache.get(task);
    if (cached !== undefined) return cached;
    let found = task.cwd || '';
    if (!found) {
      for (let i = task.tools.length - 1; i >= 0; i--) {
        const paths = filePathsOf(task.tools[i]);
        if (paths.length && /[\\/]/.test(paths[0])) { found = dirOf(paths[0]); break; }
      }
    }
    if (!found) {
      const now = Date.now();
      if (now - hudChatsAt > 3000) {
        hudChatsAt = now;
        try { hudChats = ObsStore.list(); } catch { hudChats = []; }
      }
      for (const c of hudChats) {
        if (task.sessionId && c.session && String(c.session.id) === task.sessionId && c.session.cwd) { found = c.session.cwd; break; }
        for (const m of (c.messages || [])) {
          if (!m.cwd) continue;
          if (m.taskId && String(m.taskId) === task.id) { found = m.cwd; break; }
        }
        if (found) break;
      }
    }
    if (!found) {
      const e = st.cfg && engineById(st.engine);
      if (e && agentAliases(agentDefFor(e.id)).includes(task.agent) && st.cwd) found = st.cwd;
    }
    taskCwdCache.set(task, found);
    return found;
  }
  function agentSnapshot(def) {
    const aliases = agentAliases(def);
    const tasks = hudData().tasks.filter((t) => def.actor ? def.actor.taskIds.has(t.id) : aliases.includes(t.agent));
    const ordered = [...tasks].sort((a, b) => b.start - a.start);
    const active = tasks.find((t) => t.status === 'running' || t.status === 'pending') || null;
    const last = active || ordered[0] || null;
    const lastTool = last && last.tools.length ? last.tools[last.tools.length - 1] : null;
    let status = 'idle'; let statusText = 'Boşta';
    if (active) { status = active.status === 'running' ? 'active' : 'queued'; statusText = active.status === 'running' ? 'Çalışıyor' : 'Sırada'; }
    else if (last && last.status === 'failed') { status = 'failed'; statusText = 'Hatalı'; }
    else if (last && last.status === 'cancelled') { status = 'idle'; statusText = 'İptal'; }
    else if (last && last.status === 'completed') { status = 'idle'; statusText = 'Hazır'; }
    const action = lastTool ? humanizeTool(lastTool.name, lastTool.input) : (last && last.prompt ? smartTitle(last.prompt) : 'Henüz kayıt yok');
    return {
      def, tasks, ordered, active, last, lastTool, status, statusText, action,
      cwd: taskCwd(last),
      tin: tasks.reduce((n, t) => n + t.tokensIn, 0),
      tout: tasks.reduce((n, t) => n + t.tokensOut, 0),
      updated: active ? Date.now() : last ? (last.end || last.start) : 0
    };
  }
  function ensureHudAgent() {
    const sim = officeSim();
    if (sim && sim.state.actors[currentHudAgent]) return currentHudAgent;
    currentHudAgent = sim ? (sim.state.order.find((id) => !['idle', 'done', 'failed'].includes(sim.state.actors[id].mode)) || sim.state.order[0] || '') : '';
    currentHudTask = '';
    return currentHudAgent;
  }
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
    if (officeActive) renderDrawer();
  }
  function initHud() {
    document.querySelectorAll('#hudTabs .hud-tab').forEach((b) => { b.onclick = () => switchHudTab(b.dataset.hudTab); });
    const saved = lsGet('obs-hud-tab');
    if (saved && HUD_PANELS[saved]) currentHudTab = saved;
    syncHudTabs();
  }
  function syncHudTabs() {
    document.querySelectorAll('#hudTabs .hud-tab').forEach((b) => {
      const on = b.dataset.hudTab === currentHudTab;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', String(on));
    });
    Object.keys(HUD_PANELS).forEach((k) => {
      const p = $(HUD_PANELS[k]);
      if (!p) return;
      const on = k === currentHudTab;
      p.hidden = !on;
      p.classList.toggle('active', on);
    });
  }

  // ---------- olay / kanca akışı ----------
  function eventHookOf(type) {
    const map = {
      'task.started': 'TaskStarted', 'turn.started': 'TurnStarted',
      'tool.invoked': 'PreToolUse', 'tool.completed': 'PostToolUse',
      'tool.blocked': 'ToolBlocked', 'permission.requested': 'PermissionRequest',
      'permission.resolved': 'PermissionResolved', 'task.completed': 'TaskCompleted',
      'task.failed': 'TaskFailed', 'task.cancelled': 'TaskCancelled'
    };
    return map[type] || type || 'Event';
  }
  function eventToneOf(type, data) {
    if (type === 'task.failed' || type === 'tool.blocked') return 'err';
    if (type === 'tool.completed') return (data && (data.isError || data.error || (data.exitCode !== undefined && Number(data.exitCode) !== 0))) ? 'err' : 'post';
    if (type === 'permission.requested') return 'ask';
    if (type === 'permission.resolved') {
      const denied = data && (data.allowed === false || data.approved === false || /deny|denied|reject|block/i.test(String(data.decision || data.outcome || '')));
      return denied ? 'warn' : 'ok';
    }
    if (type === 'task.completed') return 'ok';
    if (type === 'task.cancelled') return 'warn';
    if (type === 'tool.invoked') return 'pre';
    return 'start';
  }
  function normalizeHudEvent(raw) {
    if (!raw || !raw.type) return null;
    const type = String(raw.type);
    if (type === 'message.delta' || type === 'usage.updated') return null;
    const data = raw.data && typeof raw.data === 'object' ? raw.data : {};
    const agent = String(raw.agent || '').toLowerCase();
    const taskId = String(raw.taskId || '');
    const ts = toMs(raw.timestamp) || Date.now();
    let summary = ''; let meta = '';
    if (type === 'tool.invoked') {
      const name = data.name || data.tool || 'Araç';
      summary = humanizeTool(name, data.input);
      meta = [name, filePathsOf({ name, input: data.input || {} }).map((p) => splitPath(p).name)[0] || ''].filter(Boolean).join(' · ');
    } else if (type === 'tool.completed') {
      const name = data.name || 'Araç';
      const bad = data.isError || data.error || (data.exitCode !== undefined && Number(data.exitCode) !== 0);
      summary = bad ? 'Araç hatası: ' + name : name + ' tamamlandı';
      meta = firstLine(data.output || data.result || data.error || '', 120);
    } else if (type === 'tool.blocked') {
      summary = data.name ? data.name + ' engellendi' : 'Araç engellendi';
      meta = firstLine(data.reason || data.error || '', 120);
    } else if (type === 'task.started') {
      summary = smartTitle(data.prompt || '') || 'Görev başladı';
      meta = [data.model ? String(data.model) : '', data.cwd ? String(data.cwd) : ''].filter(Boolean).join(' · ');
    } else if (type === 'task.completed') {
      summary = 'Görev tamamlandı';
      meta = firstLine(data.result || '', 140) || (data.exitCode !== undefined ? 'Çıkış kodu: ' + data.exitCode : '');
    } else if (type === 'task.failed') {
      summary = 'Görev başarısız';
      meta = firstLine(data.error || data.reason || '', 160);
    } else if (type === 'task.cancelled') {
      summary = 'Görev iptal edildi';
      meta = firstLine(data.reason || '', 120);
    } else if (type === 'permission.requested') {
      summary = humanizeTool(data.tool || 'Onay', data.input) || 'Onay isteniyor';
      meta = firstLine(data.summary || data.command || data.description || '', 120) || 'Onay bekliyor';
    } else if (type === 'permission.resolved') {
      const approved = !(data.allowed === false || data.approved === false || /deny|denied|reject|block/i.test(String(data.decision || data.outcome || '')));
      summary = approved ? 'Onay verildi' : 'Onay reddedildi';
      meta = data.tool ? String(data.tool) : '';
    } else if (type === 'turn.started') {
      summary = 'Yeni tur başladı'; meta = data.model ? String(data.model) : '';
    } else {
      summary = type; meta = '';
    }
    const key = raw.id ? String(raw.id) : [taskId, type, ts, agent, summary].join('|');
    return { key, id: raw.id ? String(raw.id) : '', taskId, agent, type, ts, hook: eventHookOf(type), tone: eventToneOf(type, data), summary, meta, data };
  }
  function pushHudEvent(raw) {
    const ev = normalizeHudEvent(raw);
    if (!ev || hudSeen.has(ev.key)) return;
    hudSeen.add(ev.key);
    hudEvents.unshift(ev);
    if (hudEvents.length > 260) hudEvents.length = 260;
  }
  function synthesizeHudEvents() {
    const rows = [];
    hudTaskList().slice(0, 40).forEach((task) => {
      rows.push({ id: 'syn:start:' + task.id, taskId: task.id, agent: task.agent, type: 'task.started', timestamp: task.start, data: { prompt: task.prompt, model: task.model } });
      task.tools.forEach((tool, i) => rows.push({ id: 'syn:tool:' + task.id + ':' + i, taskId: task.id, agent: task.agent, type: 'tool.invoked', timestamp: tool.at || task.start, data: { name: tool.name, input: tool.input } }));
      if (task.status === 'completed') rows.push({ id: 'syn:end:' + task.id, taskId: task.id, agent: task.agent, type: 'task.completed', timestamp: task.end || task.start, data: {} });
      else if (task.status === 'failed') rows.push({ id: 'syn:err:' + task.id, taskId: task.id, agent: task.agent, type: 'task.failed', timestamp: task.end || task.start, data: { error: task.error } });
      else if (task.status === 'cancelled') rows.push({ id: 'syn:cancel:' + task.id, taskId: task.id, agent: task.agent, type: 'task.cancelled', timestamp: task.end || task.start, data: {} });
    });
    rows.sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0)).forEach(pushHudEvent);
  }
  async function hydrateHudEvents(force) {
    const now = Date.now();
    if (hudHistoryLoading || (!force && now - hudHistoryAt < 15000)) return;
    hudHistoryLoading = true;
    try {
      let last = 0;
      const h = await fetch('/health');
      if (h.ok) {
        try { const j = await h.json(); last = Number(j.lastSeq) || 0; } catch { /* gövde yok */ }
        const since = Math.max(0, last - 700);
        const res = await fetch('/events?since=' + since);
        if (res.ok) {
          const rows = await res.json();
          if (Array.isArray(rows) && rows.length) {
            hudEvents = hudEvents.filter((e) => !e.key.startsWith('syn:'));
            rows.slice(-500).forEach(pushHudEvent);
            const sim = officeSim();
            if (sim) rows.forEach((ev) => { if (sim.state.registry.tasks.has(ev.taskId)) sim.feed(ev); });
          }
        }
      }
      if (!hudEvents.length) synthesizeHudEvents();
      hudHistoryAt = Date.now();
    } catch { /* çevrimdışı: canlı SSE akışı yeterli */ }
    finally { hudHistoryLoading = false; }
    if (officeActive) renderDrawer();
  }
  function ensureTaskDetail(taskId, live) {
    if (!taskId) return null;
    const now = Date.now();
    const cached = hudTaskCache.get(taskId);
    if (cached && (cached.loading || (!live && !cached.error) || now - cached.at < 4000)) return cached;
    const entry = { loading: true, at: now, events: cached ? cached.events : [], error: false };
    hudTaskCache.set(taskId, entry);
    fetch('/tasks/' + encodeURIComponent(taskId))
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!j) throw new Error('task detail');
        hudTaskCache.set(taskId, { loading: false, at: Date.now(), events: Array.isArray(j.events) ? j.events : [], error: false });
        if (officeActive) scheduleDrawer();
      })
      .catch(() => {
        hudTaskCache.set(taskId, { loading: false, at: Date.now(), events: cached ? cached.events : [], error: true });
        if (officeActive) scheduleDrawer();
      });
    return entry;
  }
  function toolResult(task, tool) {
    if (!task || !tool) return { output: '', error: false, waiting: false };
    const detail = hudTaskCache.get(task.id);
    const raw = (detail && detail.events) ? detail.events : [];
    const comps = raw.filter((e) => e && e.type === 'tool.completed');
    let hit = null;
    if (tool.id) hit = comps.find((e) => e.data && String(e.data.toolUseId ?? e.data.id ?? '') === String(tool.id)) || null;
    if (!hit && tool.at) hit = comps.find((e) => toMs(e.timestamp) >= tool.at) || null;
    if (!hit && tool.name) {
      for (let i = comps.length - 1; i >= 0; i--) {
        if (String((comps[i].data || {}).name || '').toLowerCase() === tool.name.toLowerCase()) { hit = comps[i]; break; }
      }
    }
    if (!hit && tool.id) {
      hit = hudEvents.find((e) => e.type === 'tool.completed' && e.taskId === task.id &&
        String((e.data || {}).toolUseId ?? (e.data || {}).id ?? '') === String(tool.id)) || null;
    }
    if (!hit && tool.name) {
      hit = hudEvents.find((e) => e.type === 'tool.completed' && e.taskId === task.id &&
        String((e.data || {}).name || '').toLowerCase() === tool.name.toLowerCase()) || null;
    }
    const d = (hit && hit.data) ? hit.data : {};
    const output = String(d.output ?? d.result ?? tool.output ?? '');
    return {
      output,
      error: !!(d.isError || d.error || (d.exitCode !== undefined && Number(d.exitCode) !== 0)),
      waiting: task.status === 'running' && !hit && !output
    };
  }

  // ---------- HUD çizimi ----------
  function hudEmpty(icon, title, desc) {
    const box = el('div', 'hud-empty');
    box.append(el('div', 'hud-empty-ico', icon), el('div', 'hud-empty-title', title), el('div', 'hud-empty-desc', desc));
    return box;
  }
  function statusChip(status) {
    const map = {
      running: ['running', 'Çalışıyor'], pending: ['queued', 'Sırada'], completed: ['ok', 'Tamamlandı'],
      failed: ['err', 'Hatalı'], cancelled: ['warn', 'İptal'], unknown: ['idle', 'Bilinmiyor']
    };
    const m = map[status] || map.unknown;
    return el('span', 'hud-chip ' + m[0], m[1]);
  }
  function updateHudTabCounts() {
    const data = hudData();
    const running = data.tasks.filter((x) => x.status === 'running' || x.status === 'pending').length;
    const stream = $('#tabStreamCount'); if (stream) stream.textContent = hudEvents.length ? String(Math.min(hudEvents.length, 999)) : '';
    const files = $('#tabFilesCount'); if (files) files.textContent = data.moves.length ? String(data.moves.length) : '';
    const tasks = $('#tabTasksCount'); if (tasks) tasks.textContent = data.tasks.length ? (running ? running + '/' + data.tasks.length : String(data.tasks.length)) : '';
    const autoBadge = $('#tabAutoCount'); if (autoBadge && autoData) autoBadge.textContent = `${autoData.completedCount}/${autoData.total}`;
    const schedBadge = $('#tabScheduleCount'); if (schedBadge) schedBadge.textContent = scheduleTasksData && scheduleTasksData.length ? String(scheduleTasksData.length) : '';
  }
  function renderAgentPills() {
    const box = $('#agentPills'); if (!box) return;
    const sim = officeSim();
    const rows = (sim ? sim.state.order : []).map((id) => { const def = agentDefFor(id); return { def, snap: agentSnapshot(def) }; });
    const sig = rows.map((r) => [r.def.id, r.snap.status, r.snap.statusText, r.snap.action, r.snap.cwd].join('~')).join('|') + '#' + currentHudAgent;
    if (hudSigs.pills === sig && box.childElementCount) return;
    hudSigs.pills = sig;
    const frag = document.createDocumentFragment();
    rows.forEach(({ def, snap }) => {
      const pill = el('button', 'agent-pill ' + snap.status + (currentHudAgent === def.id ? ' on' : ''));
      pill.type = 'button'; pill.dataset.actor = def.id; pill.setAttribute('role', 'tab');
      pill.setAttribute('aria-selected', String(currentHudAgent === def.id));
      pill.style.setProperty('--c', def.color);
      pill.title = def.name + ' · ' + snap.action + (snap.cwd ? '\n' + snap.cwd : '');
      const dot = el('span', 'pill-dot');
      const body = el('span', 'pill-body');
      body.append(el('span', 'pill-name', shortAgentName(def)), el('span', 'pill-action', snap.action || '—'));
      const state = el('span', 'pill-state', snap.status === 'active' ? 'CANLI' : snap.status === 'failed' ? 'HATA' : snap.status === 'queued' ? 'SIRA' : 'BOŞTA');
      pill.append(dot, body, state);
      pill.onclick = () => focusHudAgent(def.id);
      frag.appendChild(pill);
    });
    box.replaceChildren(frag);
  }
  function hudEventRow(ev) {
    const def = agentDefFor(ev.agent);
    const row = el('button', 'hud-event-row tone-' + ev.tone);
    row.type = 'button';
    row.dataset.agent = ev.agent;
    const time = el('span', 'ev-time', hudClock(ev.ts));
    time.title = new Date(ev.ts).toLocaleString(locale());
    const who = el('span', 'ev-agent');
    who.style.setProperty('--c', def.color);
    who.append(el('span', 'ev-dot'), el('span', 'ev-agent-name', shortAgentName(def)));
    const hook = el('span', 'ev-hook ' + ev.tone, ev.hook);
    const body = el('span', 'ev-body');
    body.append(el('span', 'ev-sum', ev.summary || ev.type));
    if (ev.meta) body.append(el('span', 'ev-meta', ev.meta));
    row.append(time, who, hook, body);
    row.title = [def.name, ev.hook, ev.summary, ev.meta].filter(Boolean).join('\n');
    row.onclick = () => focusHudTask(ev.taskId);
    return row;
  }
  function renderHudStream() {
    const panel = $('#hudStream'); if (!panel) return;
    if (!hudHistoryAt && !hudHistoryLoading) hydrateHudEvents();
    if (!hudEvents.length) synthesizeHudEvents();
    const events = selectedActorEvents();
    const sig = [events.length, events[0] ? events[0].key : '', currentHudAgent].join('|');
    if (hudSigs.stream === sig && panel.childElementCount) return;
    hudSigs.stream = sig;
    const keep = panel.scrollTop;
    panel.replaceChildren();
    const head = el('div', 'hud-section-head');
    const left = el('div', 'hud-section-title');
    left.append(el('span', 'hud-live-dot'), document.createTextNode('Canlı kanca akışı'));
    head.append(left, el('span', 'hud-section-note', events.length ? events.length + ' olay · en yeni üstte' : ''));
    panel.appendChild(head);
    if (!events.length) {
      panel.appendChild(hudEmpty('⚡', 'Henüz kanca olayı yok', 'Bir ajan çalıştığında PreToolUse / PostToolUse olayları burada gerçek zamanlı görünür.'));
    } else {
      events.slice(0, 140).forEach((ev) => panel.appendChild(hudEventRow(ev)));
    }
    panel.scrollTop = keep;
  }
  function renderHudDetail() {
    const panel = $('#hudDetail'); if (!panel) return;
    ensureHudAgent();
    const def = agentDefFor(currentHudAgent);
    const snap = agentSnapshot(def);
    const task = snap.tasks.find((task) => task.id === currentHudTask) || snap.active || snap.last;
    const detail = task ? ensureTaskDetail(task.id, task.status === 'running' || task.status === 'pending') : null;
    const sig = [def.id, task ? task.id : '', task ? task.status : '', task ? task.tools.length : 0, task ? task.prompt.length : 0,
      snap.cwd, snap.lastTool ? snap.lastTool.id + '@' + snap.lastTool.at : '', detail ? detail.at : 0, detail && detail.events ? detail.events.length : 0].join('|');
    if (hudSigs.detail === sig && panel.childElementCount) return;
    hudSigs.detail = sig;
    const openIn = panel.querySelector('details.hud-in') ? panel.querySelector('details.hud-in').open : true;
    const openOut = panel.querySelector('details.hud-out') ? panel.querySelector('details.hud-out').open : true;
    const keep = panel.scrollTop;
    panel.replaceChildren();

    const head = el('div', 'hud-agent-head');
    const idBox = el('div', 'hud-agent-id');
    const dot = el('span', 'pill-dot'); dot.style.setProperty('--c', def.color);
    const titleBox = el('div', '');
    titleBox.append(el('div', 'hud-agent-name', def.name), el('div', 'hud-agent-role', def.role || ''));
    idBox.append(dot, titleBox);
    const state = el('span', 'hud-chip ' + snap.status, snap.statusText);
    head.append(idBox, state);
    panel.appendChild(head);

    if (!task) {
      panel.appendChild(hudEmpty('💻', 'Bu ajan için kayıt yok', 'Ajan bir görev çalıştırdığında istem, dizin ve son araç burada görünür.'));
      panel.scrollTop = keep;
      return;
    }

    const promptBlock = el('div', 'hud-block');
    const promptHead = el('div', 'hud-block-head');
    promptHead.append(el('span', 'hud-block-title', task.status === 'running' ? 'Aktif istem' : 'Son istem'), statusChip(task.status));
    promptBlock.appendChild(promptHead);
    promptBlock.appendChild(el('div', 'hud-prompt', clipText(task.prompt || '—', 1600)));
    panel.appendChild(promptBlock);

    const cwdBlock = el('div', 'hud-block');
    const cwdHead = el('div', 'hud-block-head');
    cwdHead.append(el('span', 'hud-block-title', 'Çalışma dizini'));
    cwdBlock.appendChild(cwdHead);
    if (snap.cwd) {
      const cwdBtn = el('button', 'hud-cwd');
      cwdBtn.type = 'button'; cwdBtn.title = snap.cwd + ' · kopyala';
      const cwdText = el('span', 'hud-cwd-text', snap.cwd);
      const cwdHint = el('span', 'hud-copy-hint', 'kopyala');
      cwdBtn.append(el('span', 'hud-cwd-ico', '📂'), cwdText, cwdHint);
      cwdBtn.onclick = () => copyText(snap.cwd, cwdHint);
      cwdBlock.appendChild(cwdBtn);
    } else {
      cwdBlock.appendChild(el('div', 'hud-muted', 'Dizin bilgisi kayıtlı değil.'));
    }
    panel.appendChild(cwdBlock);

    if (task.leaseBranch || task.leaseWorktree) {
      const isoBlock = el('div', 'hud-block');
      const isoHead = el('div', 'hud-block-head');
      isoHead.append(el('span', 'hud-block-title', 'İzole çalışma'));
      isoBlock.appendChild(isoHead);
      if (task.leaseBranch) isoBlock.appendChild(el('div', 'hud-muted', 'Dal: ' + task.leaseBranch));
      if (task.leaseWorktree) {
        const wtBtn = el('button', 'hud-cwd');
        wtBtn.type = 'button'; wtBtn.title = task.leaseWorktree + ' · kopyala';
        const wtHint = el('span', 'hud-copy-hint', 'kopyala');
        wtBtn.append(el('span', 'hud-cwd-ico', '🌿'), el('span', 'hud-cwd-text', task.leaseWorktree), wtHint);
        wtBtn.onclick = () => copyText(task.leaseWorktree, wtHint);
        isoBlock.appendChild(wtBtn);
      }
      if (task.leaseBranch) {
        const acceptBtn = el('button', 'hud-btn', 'Kabul et');
        acceptBtn.type = 'button';
        acceptBtn.onclick = () => acceptWorktree(task);
        isoBlock.appendChild(acceptBtn);

        const checkBtn = el('button', 'hud-btn', t('lease.checkConflicts'));
        checkBtn.type = 'button';
        checkBtn.onclick = () => checkWorktreeConflicts(task, checkBtn);
        isoBlock.appendChild(checkBtn);
      }
      panel.appendChild(isoBlock);
    }

    const toolBlock = el('div', 'hud-block');
    const toolHead = el('div', 'hud-block-head');
    toolHead.append(el('span', 'hud-block-title', 'Son araç'));
    if (snap.lastTool) toolHead.append(el('span', 'hud-chip tool', snap.lastTool.name));
    toolBlock.appendChild(toolHead);
    if (snap.lastTool) {
      const tool = snap.lastTool;
      const res = toolResult(task, tool);
      toolBlock.appendChild(el('div', 'hud-tool-summary', humanizeTool(tool.name, tool.input)));
      const inDet = el('details', 'hud-in'); inDet.open = openIn;
      inDet.appendChild(el('summary', '', 'Girdi'));
      inDet.appendChild(el('pre', 'hud-pre', prettyJson(tool.input || {})));
      const outDet = el('details', 'hud-out'); outDet.open = openOut;
      outDet.appendChild(el('summary', '', res.error ? 'Çıktı · hata' : 'Çıktı'));
      const outText = res.output ? clipText(res.output, 3000) : (res.waiting ? 'Çıktı bekleniyor…' : 'Bu araç için çıktı kaydı yok.');
      outDet.appendChild(el('pre', 'hud-pre' + (res.error ? ' err' : ''), outText));
      toolBlock.append(inDet, outDet);
      if (detail && detail.loading) toolBlock.appendChild(el('div', 'hud-muted', 'Kanca ayrıntıları yükleniyor…'));
      else if (detail && detail.error) toolBlock.appendChild(el('div', 'hud-muted', 'Kanca ayrıntıları yüklenemedi; canlı akış kullanılıyor.'));
    } else {
      toolBlock.appendChild(el('div', 'hud-muted', 'Bu görevde araç çağrısı yok.'));
    }
    panel.appendChild(toolBlock);

    const foot = el('div', 'hud-detail-foot');
    foot.append(
      el('span', '', 'Görev ' + clipText(task.id, 14)),
      el('span', '', task.model || 'model yok'),
      el('span', '', ObsRunCard.dur(task.duration || (task.end && task.start ? task.end - task.start : 0))),
      el('span', '', fmtTok(task.tokensIn) + ' giriş · ' + fmtTok(task.tokensOut) + ' çıkış')
    );
    panel.appendChild(foot);
    if (def.actor && def.actor.sessionId) {
      const sessionButton = el('button', 'hud-cwd', t('office.openSession'));
      sessionButton.type = 'button';
      sessionButton.onclick = () => loadTermSession({ id: def.actor.sessionId, agent: def.actor.providerId, title: task.prompt, start: task.start, model: task.model });
      panel.appendChild(sessionButton);

      // Aynı oturumu terminalde aç: süreç attach değil, motorun kendi oturum devam bayrağı.
      const termButton = el('button', 'hud-cwd', t('office.openTerminal'));
      termButton.type = 'button';
      termButton.title = t('office.openTerminalHint');
      const termLabel = termButton.textContent;
      termButton.onclick = () => {
        termButton.disabled = true;
        api('/api/session/terminal', { sessionId: def.actor.sessionId, agent: def.actor.providerId || '', cwd: def.actor.cwd || '' })
          .then((r) => { termButton.textContent = r.attached ? t('office.openTerminalDone') : t('office.openTerminalShell'); })
          .catch((err) => { termButton.textContent = apiMsg(err); })
          .finally(() => { termButton.disabled = false; setTimeout(() => { termButton.textContent = termLabel; }, 4000); });
      };
      panel.appendChild(termButton);

      // Tarayıcı içi terminal: xterm.js + sunucudaki PTY; aynı oturuma gerçek TTY istemcisi bağlanır.
      const ptyButton = el('button', 'hud-cwd', t('office.openBrowserTerminal'));
      ptyButton.type = 'button';
      ptyButton.title = t('office.openBrowserTerminalHint');
      ptyButton.onclick = () => {
        if (!window.ObsTerminal) return;
        ptyButton.disabled = true;
        window.ObsTerminal.open({
          agent: def.actor.providerId || '',
          sessionId: def.actor.sessionId,
          cwd: def.actor.cwd || '',
          title: def.actor.providerId || 'terminal'
        }).catch((err) => {
          ptyButton.textContent = apiMsg(err);
          setTimeout(() => { ptyButton.textContent = t('office.openBrowserTerminal'); }, 4000);
        }).finally(() => { ptyButton.disabled = false; });
      };
      panel.appendChild(ptyButton);

      const tokenButton = el('button', 'hud-cwd', 'Token Röntgeni');
      tokenButton.type = 'button';
      tokenButton.title = 'Agent Token Observatory: baglam ve budama panelini acar';
      tokenButton.onclick = () => window.open(
        analyzerBase() + '?session=' + encodeURIComponent(def.actor.sessionId),
        '_blank', 'noopener'
      );
      panel.appendChild(tokenButton);
    }
    const consoleBlock = el('div', 'hud-block');
    consoleBlock.appendChild(el('div', 'hud-block-title', t('office.console')));
    const log = el('pre', 'hud-json');
    log.textContent = (detail && detail.events || []).slice(-60).map((event) => {
      const data = event.data || {};
      return event.type + ' ' + clipText(String(data.text || data.output || data.error || data.name || ''), 500);
    }).join('\n');
    consoleBlock.appendChild(log); panel.appendChild(consoleBlock);
    panel.scrollTop = keep;
  }
  function renderHudFiles() {
    const panel = $('#hudFiles'); if (!panel) return;
    const moves = hudData().moves;
    const sig = [moves.length, moves.slice(0, 12).map((m) => m.action + m.path + m.count + m.at).join('|')].join('||');
    if (hudSigs.files === sig && panel.childElementCount) return;
    hudSigs.files = sig;
    const keep = panel.scrollTop;
    panel.replaceChildren();
    const reads = moves.filter((m) => m.action === 'read').length;
    const writes = moves.filter((m) => m.action === 'write').length;
    const head = el('div', 'hud-section-head');
    const left = el('div', 'hud-section-title', 'Dosya hareketleri');
    const stats = el('div', 'hud-file-stats');
    stats.append(el('span', 'file-tag read', '📖 ' + reads + ' okundu'), el('span', 'file-tag write', '✏️ ' + writes + ' düzenlendi'));
    head.append(left, stats);
    panel.appendChild(head);
    if (!moves.length) {
      panel.appendChild(hudEmpty('📁', 'Henüz dosya hareketi yok', 'Ajanlar dosya okuduğunda veya düzenlediğinde yolları burada listelenir.'));
    } else {
      moves.slice(0, 80).forEach((m) => {
        const row = el('button', 'hud-file-row');
        row.type = 'button'; row.title = 'Yolu kopyala: ' + m.path;
        const parts = splitPath(m.path);
        const tag = el('span', 'file-tag ' + m.action, m.action === 'write' ? '✏️ Düzenlendi' : '📖 Okundu');
        const main = el('span', 'file-main');
        main.append(el('span', 'file-name', parts.name), el('span', 'file-path', parts.dir || m.path));
        const who = el('span', 'file-agent');
        const fdot = el('span', 'ev-dot'); fdot.style.setProperty('--c', m.agent.color);
        who.append(fdot, el('span', '', shortAgentName(m.agent)));
        if (m.count > 1) who.appendChild(el('span', 'file-count', '×' + m.count));
        const hint = el('span', 'file-copy', 'kopyala');
        row.append(tag, main, who, hint);
        row.onclick = () => copyText(m.path, hint);
        panel.appendChild(row);
      });
    }
    panel.scrollTop = keep;
  }
  function renderHudTasks() {
    const panel = $('#hudTasks'); if (!panel) return;
    const tasks = hudData().tasks;
    const running = tasks.filter((x) => x.status === 'running' || x.status === 'pending').length;
    const sig = [tasks.length, running, tasks.slice(0, 12).map((t) => t.id + t.status).join('|')].join('||');
    if (hudSigs.tasks === sig && panel.childElementCount) return;
    hudSigs.tasks = sig;
    const keep = panel.scrollTop;
    panel.replaceChildren();
    const head = el('div', 'hud-section-head');
    const left = el('div', 'hud-section-title', 'Görevler ve kararlar');
    const totalTokens = tasks.reduce((n, task) => n + (task.tokensIn || 0) + (task.tokensOut || 0), 0);
    const tokenNote = totalTokens ? ' · ' + fmtTok(totalTokens) + ' token' : '';
    head.append(left, el('span', 'hud-section-note', (running ? running + ' etkin · ' + tasks.length + ' toplam' : tasks.length + ' görev') + tokenNote));
    panel.appendChild(head);
    if (!tasks.length) {
      panel.appendChild(hudEmpty('📋', 'Henüz görev yok', 'Çalıştırılan görevler durum, süre ve araç sayısıyla burada listelenir.'));
    } else {
      tasks.slice(0, 80).forEach((task) => {
        const def = agentDefFor(task.agent);
        const row = el('button', 'hud-task-row status-' + task.status);
        row.type = 'button';
        row.title = task.prompt || task.id;
        const icon = el('span', 'task-ico', task.status === 'running' ? '▶' : task.status === 'completed' ? '✓' : task.status === 'failed' ? '✕' : task.status === 'cancelled' ? '⊘' : '◷');
        const main = el('span', 'task-main');
        main.append(el('span', 'task-title', smartTitle(task.prompt) || 'Başlıksız görev'), el('span', 'task-meta',
          shortAgentName(def) + ' · ' + task.tools.length + ' araç · ' + ObsRunCard.dur(task.duration || (task.end && task.start ? task.end - task.start : 0)) + ' · ' + fmtTok(task.tokensIn + task.tokensOut) + ' token'));
        const right = el('span', 'task-right');
        right.append(statusChip(task.status), el('span', 'task-time', hudWhen(task.end || task.start)));
        row.append(icon, main, right);
        row.onclick = () => focusHudTask(task.id);
        panel.appendChild(row);
      });
    }
    panel.scrollTop = keep;
  }
  let autoData = null;
  async function fetchAutoQueue() {
    try {
      const res = await fetch('/api/autonomous/queue');
      if (res.ok) {
        autoData = await res.json();
        const countEl = $('#tabAutoCount');
        if (countEl && autoData) {
          countEl.textContent = `${autoData.completedCount}/${autoData.total}`;
        }
      }
    } catch (e) {
      console.warn('fetchAutoQueue error', e);
    }
  }
  async function startAutoLoop() {
    try {
      await fetch('/api/autonomous/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Observatory-Token': sessionToken || '' },
        body: JSON.stringify({})
      });
      await fetchAutoQueue();
      renderHudAuto();
    } catch (e) {
      alert('Başlatılamadı: ' + e.message);
    }
  }
  async function stopAutoLoop() {
    try {
      await fetch('/api/autonomous/stop', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Observatory-Token': sessionToken || '' },
        body: JSON.stringify({})
      });
      await fetchAutoQueue();
      renderHudAuto();
    } catch (e) {
      alert('Durdurulamadı: ' + e.message);
    }
  }
  async function renderHudAuto() {
    const panel = $('#hudAuto'); if (!panel) return;
    if (!autoData) await fetchAutoQueue();
    panel.replaceChildren();

    const head = el('div', 'hud-section-head');
    const left = el('div', 'hud-section-title', '🤖 Otonom Görev Döngüsü (Pipeline)');
    const right = el('div', 'hud-auto-controls');

    const refreshBtn = el('button', 'hud-btn', '🔄 Yenile');
    refreshBtn.type = 'button';
    refreshBtn.onclick = async () => { await fetchAutoQueue(); renderHudAuto(); };

    const isRun = autoData && autoData.isRunning;
    const actionBtn = el('button', 'hud-btn ' + (isRun ? 'btn-danger' : 'btn-primary'), isRun ? '⏹ Döngüyü Durdur' : '▶ Döngüyü Başlat');
    actionBtn.type = 'button';
    actionBtn.onclick = async () => { if (isRun) await stopAutoLoop(); else await startAutoLoop(); };

    right.append(refreshBtn, actionBtn);
    head.append(left, right);
    panel.appendChild(head);

    if (!autoData || !autoData.items || !autoData.items.length) {
      panel.appendChild(hudEmpty('🤖', 'Kuyrukta görev yok', 'data/autonomous_queue.json içinde tanımlı kilometre taşı bulunamadı.'));
      return;
    }

    const banner = el('div', 'hud-auto-banner');
    const statusChip = el('span', 'hud-chip ' + (isRun ? 'running' : 'ok'), isRun ? '● ÇALIŞIYOR (DÖNGÜ AKTİF)' : '✔ TAMAMLANDI / BOŞTA');
    const pct = autoData.total > 0 ? Math.round((autoData.completedCount / autoData.total) * 100) : 0;
    const progressText = el('span', 'hud-auto-progress-text', `İlerleme: ${autoData.completedCount}/${autoData.total} (%${pct}) · Proje: ${autoData.projectName}`);
    banner.append(statusChip, progressText);
    panel.appendChild(banner);

    const list = el('div', 'hud-auto-list');
    autoData.items.forEach((item, idx) => {
      const card = el('div', 'hud-auto-card' + (item.completed ? ' completed' : (isRun && idx === autoData.completedCount ? ' active' : ' pending')));
      const cardHead = el('div', 'hud-auto-card-head');
      const badge = el('span', 'hud-auto-badge', item.completed ? '✔ TAMAM' : (isRun && idx === autoData.completedCount ? '▶ ÇALIŞIYOR' : '⏳ BEKLİYOR'));
      const idSpan = el('span', 'hud-auto-id', item.id);
      const titleSpan = el('span', 'hud-auto-title', item.title);
      cardHead.append(badge, idSpan, titleSpan);
      card.appendChild(cardHead);

      const meta = el('div', 'hud-auto-meta');
      if (item.test_script) meta.append(el('span', 'hud-auto-tag', `🧪 Test: ${item.test_script}`));
      if (item.commit_msg) meta.append(el('span', 'hud-auto-tag tag-commit', `📌 Commit: ${item.commit_msg}`));
      if (item.completed_at) meta.append(el('span', 'hud-auto-tag tag-time', `⏱ ${item.completed_at}`));
      card.appendChild(meta);
      list.appendChild(card);
    });
    panel.appendChild(list);

    if (autoData.recentLogs && autoData.recentLogs.length) {
      const logBox = el('div', 'hud-block');
      const logHead = el('div', 'hud-block-head');
      logHead.append(el('span', 'hud-block-title', '📜 Canlı Döngü Logları'));
      logBox.appendChild(logHead);

      const pre = el('pre', 'hud-pre hud-auto-logs', autoData.recentLogs.join('\n'));
      logBox.appendChild(pre);
      panel.appendChild(logBox);
    }
  }

  let scheduleTasksData = [];
  async function fetchScheduledTasks() {
    try {
      const res = await fetch('/api/scheduled/tasks', { headers: { 'x-observatory-token': token } });
      if (res.ok) {
        const d = await res.json();
        scheduleTasksData = d.tasks || [];
        const schedBadge = $('#tabScheduleCount');
        if (schedBadge) schedBadge.textContent = scheduleTasksData.length ? String(scheduleTasksData.length) : '';
      }
    } catch (e) {
      console.warn('fetchScheduledTasks failed:', e);
    }
  }

  let scheduleViewMode = 'calendar'; // 'calendar' | 'list'

  async function renderHudSchedule() {
    const panel = $('#hudSchedule'); if (!panel) return;
    await fetchScheduledTasks();
    panel.replaceChildren();

    const head = el('div', 'hud-section-head');
    const left = el('div', 'hud-section-title', '⏱️ Planlanmış Görevler (Google Schedule & Timeline)');
    const right = el('div', 'hud-section-actions');

    // 3-way Mode Switcher (Google Schedule Week, Today Day-Schedule, Form & List)
    const btnWeek = el('button', `hud-btn${scheduleViewMode === 'schedule-week' ? ' btn-primary' : ''}`, '🗓️ 7-Günlük Schedule');
    btnWeek.type = 'button';
    btnWeek.onclick = () => { scheduleViewMode = 'schedule-week'; renderHudSchedule(); };

    const btnDay = el('button', `hud-btn${scheduleViewMode === 'schedule-day' ? ' btn-primary' : ''}`, '📅 Bugün (Saat Saat)');
    btnDay.type = 'button';
    btnDay.onclick = () => { scheduleViewMode = 'schedule-day'; renderHudSchedule(); };

    const btnList = el('button', `hud-btn${scheduleViewMode === 'list' ? ' btn-primary' : ''}`, '📋 Form & Liste');
    btnList.type = 'button';
    btnList.onclick = () => { scheduleViewMode = 'list'; renderHudSchedule(); };

    const refreshBtn = el('button', 'hud-btn', '🔄');
    refreshBtn.type = 'button';
    refreshBtn.title = 'Yenile';
    refreshBtn.onclick = async () => { await fetchScheduledTasks(); renderHudSchedule(); };

    right.append(btnWeek, btnDay, btnList, refreshBtn);
    head.append(left, right);
    panel.appendChild(head);

    // --- NEXT TASK COUNTDOWN BANNER ---
    const sortedTasks = [...scheduleTasksData].sort((a, b) => new Date(a.nextRunAt).getTime() - new Date(b.nextRunAt).getTime());
    const nextTask = sortedTasks.find(t => new Date(t.nextRunAt).getTime() > Date.now()) || sortedTasks[0];

    if (nextTask) {
      const banner = el('div', 'hud-cal-banner');
      const targetDate = new Date(nextTask.nextRunAt);
      const diffMs = targetDate.getTime() - Date.now();
      const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
      const diffMins = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
      let countdown = '';
      if (diffMs <= 0) countdown = 'TETİKTE / ÇALIŞIYOR';
      else if (diffHours > 24) countdown = `${Math.floor(diffHours / 24)}g ${diffHours % 24}s kaldı`;
      else countdown = `${diffHours}s ${diffMins}dk kaldı`;

      banner.innerHTML = `
        <div style="display:flex;align-items:center;gap:10px;">
          <span style="font-size:18px;">⏳</span>
          <div>
            <div style="font-weight:700;font-size:13px;">
              Sıradaki Otonom Görev: 
              <span class="hud-badge agent-${nextTask.agent}">${nextTask.agent.toUpperCase()}</span>
              ${nextTask.model ? `<span class="hud-badge">${nextTask.model}</span>` : ''}
              ${nextTask.loopUntilRateLimit ? '<span class="hud-badge hud-badge-loop">🔁 LOOP</span>' : ''}
              <strong>${nextTask.title}</strong>
            </div>
            <div style="font-size:11px;color:var(--muted);margin-top:2px;">Hedef: ${targetDate.toLocaleString('tr-TR')} • Dizin: ${nextTask.cwd ? nextTask.cwd.split(/[\\\\/]/).pop() : 'Default'}</div>
          </div>
        </div>
        <div style="font-weight:700;color:var(--accent);font-size:13px;padding:4px 10px;background:var(--sunken);border-radius:6px;border:1px solid var(--border);">
          ⏳ ${countdown}
        </div>
      `;
      panel.appendChild(banner);
    }

    const now = new Date();
    const startHour = 6;  // Timeline starts at 06:00
    const endHour = 24;   // Timeline ends at 24:00 (18 hours total)
    const slotHeight = 52; // 52px per hour
    const totalTimelineHeight = (endHour - startHour) * slotHeight;

    // Helper: calculate top px offset from HH:MM
    const timeToPx = (hour, minute) => {
      const hClamped = Math.max(startHour, Math.min(endHour, hour));
      const m = Math.max(0, Math.min(59, minute));
      return ((hClamped - startHour) * 60 + m) * (slotHeight / 60);
    };

    // Calculate current live time red line position
    const currentHour = now.getHours();
    const currentMin = now.getMinutes();
    const currentFormatted = `${String(currentHour).padStart(2, '0')}:${String(currentMin).padStart(2, '0')}`;
    const nowLineTop = (currentHour >= startHour && currentHour < endHour) ? timeToPx(currentHour, currentMin) : null;

    // --- VIEW 1: GOOGLE SCHEDULE 7-DAY TIMELINE ---
    if (scheduleViewMode === 'schedule-week') {
      const calBox = el('div', 'hud-block');
      const calHead = el('div', 'hud-block-head');
      calHead.appendChild(el('span', 'hud-block-title', '⏱️ 7-Günlük Google Schedule (Haftalık Zaman Çizelgesi & Kırmızı Canlı Çizgi)'));
      
      const newBtn = el('button', 'hud-btn btn-sm btn-primary', '➕ Yeni Görev Planla');
      newBtn.type = 'button';
      newBtn.onclick = () => { scheduleViewMode = 'list'; renderHudSchedule(); };
      calHead.appendChild(newBtn);
      calBox.appendChild(calHead);

      // Determine week days (Monday - Sunday)
      const currentDay = now.getDay();
      const mondayOffset = currentDay === 0 ? -6 : 1 - currentDay;
      const monday = new Date(now);
      monday.setDate(now.getDate() + mondayOffset);
      monday.setHours(0, 0, 0, 0);

      const dayNames = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
      const weekDays = [];
      for (let i = 0; i < 7; i++) {
        const d = new Date(monday);
        d.setDate(monday.getDate() + i);
        const isToday = d.toDateString() === now.toDateString();
        weekDays.push({
          dayIndex: (i + 1) % 7, // 1: Mon, 2: Tue, ..., 0: Sun
          name: dayNames[i],
          dateNum: d.getDate(),
          isToday,
          fullDate: d
        });
      }

      // Sticky Header Row for Days
      const headerRow = el('div', '');
      headerRow.style.display = 'flex';
      headerRow.style.background = 'var(--sunken)';
      headerRow.style.border = '1px solid var(--border)';
      headerRow.style.borderRadius = '8px 8px 0 0';
      headerRow.style.borderBottom = 'none';

      const corner = el('div', '', 'Saat');
      corner.style.width = '65px';
      corner.style.flexShrink = '0';
      corner.style.padding = '8px 6px';
      corner.style.textAlign = 'right';
      corner.style.fontSize = '11px';
      corner.style.fontWeight = '600';
      corner.style.color = 'var(--muted)';
      corner.style.borderRight = '1px solid var(--border)';
      headerRow.appendChild(corner);

      const daysHeader = el('div', '');
      daysHeader.style.flexGrow = '1';
      daysHeader.style.display = 'grid';
      daysHeader.style.gridTemplateColumns = 'repeat(7, 1fr)';

      weekDays.forEach(wd => {
        const dHead = el('div', `hud-cal-day-head${wd.isToday ? ' today' : ''}`);
        dHead.style.borderBottom = 'none';
        dHead.innerHTML = `<div style="font-weight:700;">${wd.name} ${wd.dateNum}</div>${wd.isToday ? '<div style="font-size:9px;color:#ef4444;font-weight:700;">● BUGÜN</div>' : ''}`;
        daysHeader.appendChild(dHead);
      });
      headerRow.appendChild(daysHeader);
      calBox.appendChild(headerRow);

      // Scrollable Timeline Container
      const scrollArea = el('div', 'hud-schedule-scroll');
      scrollArea.style.borderRadius = '0 0 8px 8px';

      const timelineWrap = el('div', '');
      timelineWrap.style.display = 'flex';
      timelineWrap.style.position = 'relative';
      timelineWrap.style.height = `${totalTimelineHeight}px`;

      // 1. Left Time Slots Column (06:00 to 23:00)
      const hoursCol = el('div', '');
      hoursCol.style.width = '65px';
      hoursCol.style.flexShrink = '0';
      hoursCol.style.background = 'var(--sunken)';
      hoursCol.style.borderRight = '1px solid var(--border)';
      hoursCol.style.position = 'relative';

      for (let h = startHour; h < endHour; h++) {
        const hSlot = el('div', 'hud-schedule-timeline-hour');
        hSlot.textContent = `${String(h).padStart(2, '0')}:00`;
        hoursCol.appendChild(hSlot);
      }
      timelineWrap.appendChild(hoursCol);

      // 2. 7 Days Grid Body
      const gridBody = el('div', '');
      gridBody.style.flexGrow = '1';
      gridBody.style.display = 'grid';
      gridBody.style.gridTemplateColumns = 'repeat(7, 1fr)';
      gridBody.style.position = 'relative';
      gridBody.style.backgroundImage = 'linear-gradient(to bottom, var(--border) 1px, transparent 1px)';
      gridBody.style.backgroundSize = `100% ${slotHeight}px`;

      weekDays.forEach(wd => {
        const col = el('div', 'hud-schedule-timeline-day-col');
        col.style.position = 'relative';
        col.style.height = '100%';

        // Draw Live Red Now Line if this column is TODAY
        if (wd.isToday && nowLineTop !== null) {
          const nowLine = el('div', 'hud-cal-now-line');
          nowLine.style.top = `${nowLineTop}px`;
          nowLine.innerHTML = `
            <div class="hud-cal-now-dot"></div>
            <div class="hud-cal-now-pill">${currentFormatted}</div>
          `;
          col.appendChild(nowLine);
        }

        // Render Scheduled Tasks for this day
        const matchedTasks = scheduleTasksData.filter(t => {
          const nextDate = new Date(t.nextRunAt);
          const matchesDay = nextDate.getDay() === wd.dayIndex || (t.scheduleType === 'weekly' && t.weekday === wd.dayIndex) || (t.scheduleType === 'daily');
          return matchesDay;
        });

        matchedTasks.forEach(task => {
          const runDate = new Date(task.nextRunAt);
          const tHour = runDate.getHours();
          const tMin = runDate.getMinutes();
          const topPx = timeToPx(tHour, tMin);
          const evHeight = Math.max(38, Math.min(120, slotHeight * 0.85));

          const ev = el('div', `hud-cal-event-absolute agent-${task.agent}`);
          ev.style.top = `${topPx}px`;
          ev.style.height = `${evHeight}px`;
          const timeStr = `${String(tHour).padStart(2, '0')}:${String(tMin).padStart(2, '0')}`;

          ev.innerHTML = `
            <div style="display:flex;align-items:center;justify-content:space-between;gap:4px;">
              <span><strong>${timeStr}</strong> ${task.agent.toUpperCase()}</span>
              ${task.loopUntilRateLimit ? '<span style="font-size:9px;background:rgba(0,0,0,0.3);padding:1px 3px;border-radius:3px;">🔁</span>' : ''}
            </div>
            <div style="font-size:10px;opacity:0.95;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${task.title}</div>
          `;
          ev.title = `[${task.agent.toUpperCase()}] ${task.title}\nModel: ${task.model || 'Default'}\nPrompt: ${task.prompt}\nKlasör: ${task.cwd}\nDurum: ${task.status}`;

          ev.onclick = (e) => {
            e.stopPropagation();
            const doTrigger = confirm(`"${task.title}" görevini şimdi tetiklemek istiyor musunuz?\n(Ajan: ${task.agent}, Model: ${task.model || 'Default'})`);
            if (doTrigger) {
              fetch('/api/scheduled/trigger', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-observatory-token': token },
                body: JSON.stringify({ id: task.id })
              }).then(() => {
                alert('Görev tetiklendi!');
                setTimeout(() => { fetchScheduledTasks().then(renderHudSchedule); }, 1500);
              });
            }
          };

          col.appendChild(ev);
        });

        gridBody.appendChild(col);
      });

      timelineWrap.appendChild(gridBody);
      scrollArea.appendChild(timelineWrap);
      calBox.appendChild(scrollArea);
      panel.appendChild(calBox);

      // Auto-scroll timeline to current time minus 1 hour
      setTimeout(() => {
        if (nowLineTop !== null && scrollArea) {
          scrollArea.scrollTop = Math.max(0, nowLineTop - slotHeight * 1.5);
        }
      }, 50);
    }

    // --- VIEW 2: GOOGLE SCHEDULE TODAY (GÜNLÜK AKIŞ) ---
    if (scheduleViewMode === 'schedule-day') {
      const dayBox = el('div', 'hud-block');
      const dayHead = el('div', 'hud-block-head');
      const todayFormatted = now.toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
      dayHead.appendChild(el('span', 'hud-block-title', `⏱️ Bugünün Zaman Çizelgesi — ${todayFormatted}`));

      const newBtn = el('button', 'hud-btn btn-sm btn-primary', '➕ Yeni Görev Planla');
      newBtn.type = 'button';
      newBtn.onclick = () => { scheduleViewMode = 'list'; renderHudSchedule(); };
      dayHead.appendChild(newBtn);
      dayBox.appendChild(dayHead);

      const scrollArea = el('div', 'hud-schedule-scroll');
      const timelineWrap = el('div', '');
      timelineWrap.style.display = 'flex';
      timelineWrap.style.position = 'relative';
      timelineWrap.style.height = `${totalTimelineHeight}px`;

      // Left Time Column
      const hoursCol = el('div', '');
      hoursCol.style.width = '75px';
      hoursCol.style.flexShrink = '0';
      hoursCol.style.background = 'var(--sunken)';
      hoursCol.style.borderRight = '1px solid var(--border)';
      for (let h = startHour; h < endHour; h++) {
        const hSlot = el('div', 'hud-schedule-timeline-hour');
        hSlot.style.width = '75px';
        hSlot.textContent = `${String(h).padStart(2, '0')}:00`;
        hoursCol.appendChild(hSlot);
      }
      timelineWrap.appendChild(hoursCol);

      // Single Day Body (Full Width)
      const dayBody = el('div', 'hud-schedule-timeline-single');
      dayBody.style.backgroundImage = 'linear-gradient(to bottom, var(--border) 1px, transparent 1px)';
      dayBody.style.backgroundSize = `100% ${slotHeight}px`;

      // Live Red Line across the entire width of Today
      if (nowLineTop !== null) {
        const nowLine = el('div', 'hud-cal-now-line');
        nowLine.style.top = `${nowLineTop}px`;
        nowLine.innerHTML = `
          <div class="hud-cal-now-dot"></div>
          <div class="hud-cal-now-pill" style="font-size:10px;padding:2px 6px;">● Şu An (${currentFormatted})</div>
        `;
        dayBody.appendChild(nowLine);
      }

      // Filter tasks for Today
      const todayDayIndex = now.getDay();
      const todayTasks = scheduleTasksData.filter(t => {
        const nextDate = new Date(t.nextRunAt);
        return nextDate.getDay() === todayDayIndex || (t.scheduleType === 'weekly' && t.weekday === todayDayIndex) || (t.scheduleType === 'daily');
      });

      todayTasks.forEach(task => {
        const runDate = new Date(task.nextRunAt);
        const tHour = runDate.getHours();
        const tMin = runDate.getMinutes();
        const topPx = timeToPx(tHour, tMin);
        const evHeight = Math.max(46, slotHeight);

        const ev = el('div', `hud-cal-event-absolute agent-${task.agent}`);
        ev.style.top = `${topPx}px`;
        ev.style.height = `${evHeight}px`;
        ev.style.left = '12px';
        ev.style.right = '12px';
        const timeStr = `${String(tHour).padStart(2, '0')}:${String(tMin).padStart(2, '0')}`;

        ev.innerHTML = `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
            <div style="font-size:12px;font-weight:700;">
              ${timeStr} • ${task.agent.toUpperCase()} 
              ${task.model ? `<span style="opacity:0.85;font-weight:normal;">(${task.model})</span>` : ''}
              ${task.loopUntilRateLimit ? '<span class="hud-badge hud-badge-loop" style="margin-left:6px;">🔁 LOOP</span>' : ''}
              — ${task.title}
            </div>
            <button class="hud-btn btn-sm" style="background:rgba(0,0,0,0.3);border:none;color:#fff;cursor:pointer;padding:2px 6px;" title="Şimdi Tetikle">▶ Tetikle</button>
          </div>
          <div style="font-size:11px;opacity:0.9;margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
            Talimat: "${task.prompt}" • Hedef Dizin: ${task.cwd ? task.cwd.split(/[\\\\/]/).pop() : 'Default'}
          </div>
        `;

        ev.onclick = () => {
          const doTrigger = confirm(`"${task.title}" görevini şimdi tetiklemek istiyor musunuz?`);
          if (doTrigger) {
            fetch('/api/scheduled/trigger', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'x-observatory-token': token },
              body: JSON.stringify({ id: task.id })
            }).then(() => {
              alert('Görev tetiklendi!');
              setTimeout(() => { fetchScheduledTasks().then(renderHudSchedule); }, 1500);
            });
          }
        };

        dayBody.appendChild(ev);
      });

      timelineWrap.appendChild(dayBody);
      scrollArea.appendChild(timelineWrap);
      dayBox.appendChild(scrollArea);
      panel.appendChild(dayBox);

      // Auto-scroll timeline to current time minus 1 hour
      setTimeout(() => {
        if (nowLineTop !== null && scrollArea) {
          scrollArea.scrollTop = Math.max(0, nowLineTop - slotHeight * 1.5);
        }
      }, 50);
    }
// --- VIEW 2: FORM & LIST VIEW ---
    if (scheduleViewMode === 'list') {
      // Form to create scheduled task
      const formBox = el('div', 'hud-block');
      const formHead = el('div', 'hud-block-head');
      formHead.appendChild(el('span', 'hud-block-title', '➕ Yeni Planlanmış Görev Oluştur'));
      formBox.appendChild(formHead);

      const formGrid = el('div', 'hud-form-grid');

      // Title
      const titleGroup = el('div', 'hud-form-group');
      titleGroup.appendChild(el('label', 'hud-label', 'Görev Başlığı:'));
      const titleInput = el('input', 'hud-input');
      titleInput.type = 'text';
      titleInput.placeholder = 'Örn: Salı 13:30 Claude Code PixelVFX Refactor';
      titleInput.value = 'Salı 13:30 Claude Code PixelVFX Refactor';
      titleGroup.appendChild(titleInput);
      formGrid.appendChild(titleGroup);

      // Agent dropdown
      const agentGroup = el('div', 'hud-form-group');
      agentGroup.appendChild(el('label', 'hud-label', 'Hedef Ajan:'));
      const agentSelect = el('select', 'hud-select');
      [
        { id: 'claude', name: 'Claude Code (Anthropic)' },
        { id: 'codex', name: 'OpenAI Codex (GPT-6.1)' },
        { id: 'opencode', name: 'OpenCode (DeepSeek v4.1)' },
        { id: 'agy', name: 'Google Antigravity (Gemini 4 Argon)' }
      ].forEach(ag => {
        const opt = el('option', '', ag.name);
        opt.value = ag.id;
        agentSelect.appendChild(opt);
      });
      agentGroup.appendChild(agentSelect);
      formGrid.appendChild(agentGroup);

      // Dynamic Model Selection & Discovery
      const modelGroup = el('div', 'hud-form-group');
      const modelHead = el('div', '', [
        el('label', 'hud-label', 'Model Seçimi (CLI Otomatik Keşif):')
      ]);
      modelHead.style.display = 'flex';
      modelHead.style.justifyContent = 'space-between';
      modelHead.style.alignItems = 'center';

      const modelSelect = el('select', 'hud-select');
      const customModelInput = el('input', 'hud-input');
      customModelInput.type = 'text';
      customModelInput.placeholder = 'Özel model adını yazın (örn: claude-fable-5-2, my-custom-model)...';
      customModelInput.style.display = 'none';

      const updateModelOptions = async (agentId) => {
        modelSelect.replaceChildren();
        const defOpt = el('option', '', 'Varsayılan (Ajan Ayarları)');
        defOpt.value = 'default';
        modelSelect.appendChild(defOpt);

        try {
          const res = await fetch(`/api/models/discovered?agent=${agentId}`, {
            headers: { 'x-observatory-token': token }
          });
          if (res.ok) {
            const data = await res.json();
            const models = data.models || [];
            models.forEach(m => {
              const opt = el('option', '', `${m.name} (${m.source})`);
              opt.value = m.id;
              if (m.id === 'claude-fable-5-2' && agentId === 'claude') opt.selected = true;
              modelSelect.appendChild(opt);
            });
          }
        } catch (e) {
          console.warn('Model keşfi yüklenemedi:', e);
        }

        const customOpt = el('option', '', '➕ Özel / Manuel Model Gir...');
        customOpt.value = '__custom__';
        modelSelect.appendChild(customOpt);
      };

      agentSelect.onchange = () => {
        updateModelOptions(agentSelect.value);
      };
      modelSelect.onchange = () => {
        if (modelSelect.value === '__custom__') {
          customModelInput.style.display = '';
          customModelInput.focus();
        } else {
          customModelInput.style.display = 'none';
        }
      };

      updateModelOptions('claude');

      modelGroup.append(modelHead, modelSelect, customModelInput);
      formGrid.appendChild(modelGroup);

      // Autonomous Loop Until Rate Limit Toggle
      const loopGroup = el('div', 'hud-form-group');
      const loopHead = el('label', 'hud-label', 'Otonom Kota & Döngü Politikası:');
      const loopLabel = el('label', 'hud-checkbox-label');
      loopLabel.style.display = 'flex';
      loopLabel.style.alignItems = 'center';
      loopLabel.style.gap = '8px';
      loopLabel.style.marginTop = '6px';
      loopLabel.style.cursor = 'pointer';

      const loopCheckbox = el('input');
      loopCheckbox.type = 'checkbox';
      loopCheckbox.checked = true;
      const loopText = el('span', '', '🔁 Kotaya Takılana Kadar Döngüde Tut (loopUntilRateLimit)');
      loopText.style.fontWeight = '600';
      loopText.style.color = 'var(--accent)';

      loopLabel.append(loopCheckbox, loopText);
      loopGroup.append(loopHead, loopLabel);
      const loopDesc = el('small', 'hud-help-text', 'Görev tamamlandığında ajanın kota durumu kontrol edilir; kota dolana kadar yeni hedeflere otonom devam eder.');
      loopGroup.appendChild(loopDesc);
      formGrid.appendChild(loopGroup);

      // CWD / Target Project Root
      const cwdGroup = el('div', 'hud-form-group');
      cwdGroup.appendChild(el('label', 'hud-label', 'Hedef Proje Dizini (CWD):'));
      const cwdInput = el('input', 'hud-input');
      cwdInput.type = 'text';
      cwdInput.placeholder = 'C:\\Users\\Halil Emre\\Desktop\\GitHub\\games\\PixelVFX-Arena';
      cwdInput.value = 'C:\\Users\\Halil Emre\\Desktop\\GitHub\\games\\PixelVFX-Arena';
      cwdGroup.appendChild(cwdInput);
      formGrid.appendChild(cwdGroup);

      // Schedule Type
      const typeGroup = el('div', 'hud-form-group');
      typeGroup.appendChild(el('label', 'hud-label', 'Zamanlama Türü:'));
      const typeSelect = el('select', 'hud-select');
      [
        { id: 'weekly', name: 'Haftalık (Her Hafta Belirli Gün & Saat)' },
        { id: 'daily', name: 'Günlük (Her Gün Aynı Saat)' },
        { id: 'once', name: 'Tek Seferlik (Belirli Tarih ve Saat)' }
      ].forEach(st => {
        const opt = el('option', '', st.name);
        opt.value = st.id;
        typeSelect.appendChild(opt);
      });
      typeGroup.appendChild(typeSelect);
      formGrid.appendChild(typeGroup);

      // Weekday dropdown (Pazar..Cumartesi)
      const weekdayGroup = el('div', 'hud-form-group');
      weekdayGroup.appendChild(el('label', 'hud-label', 'Haftanın Günü:'));
      const weekdaySelect = el('select', 'hud-select');
      [
        { id: 1, name: 'Pazartesi' },
        { id: 2, name: 'Salı (Önerilen)' },
        { id: 3, name: 'Çarşamba' },
        { id: 4, name: 'Perşembe' },
        { id: 5, name: 'Cuma' },
        { id: 6, name: 'Cumartesi' },
        { id: 0, name: 'Pazar' }
      ].forEach(wd => {
        const opt = el('option', '', wd.name);
        opt.value = String(wd.id);
        if (wd.id === 2) opt.selected = true; // Salı default
        weekdaySelect.appendChild(opt);
      });
      weekdayGroup.appendChild(weekdaySelect);
      formGrid.appendChild(weekdayGroup);

      // Time of Day
      const timeGroup = el('div', 'hud-form-group');
      timeGroup.appendChild(el('label', 'hud-label', 'Çalışma Saati:'));
      const timeInput = el('input', 'hud-input');
      timeInput.type = 'time';
      timeInput.value = '09:42';
      timeGroup.appendChild(timeInput);
      formGrid.appendChild(timeGroup);

      // Once DateTime Picker
      const datetimeGroup = el('div', 'hud-form-group');
      datetimeGroup.style.display = 'none';
      datetimeGroup.appendChild(el('label', 'hud-label', 'Tarih ve Saat:'));
      const datetimeInput = el('input', 'hud-input');
      datetimeInput.type = 'datetime-local';
      const tomorrow = new Date(Date.now() + 86400000);
      datetimeInput.value = tomorrow.toISOString().slice(0, 16);
      datetimeGroup.appendChild(datetimeInput);
      formGrid.appendChild(datetimeGroup);

      typeSelect.onchange = () => {
        if (typeSelect.value === 'once') {
          datetimeGroup.style.display = '';
          weekdayGroup.style.display = 'none';
          timeGroup.style.display = 'none';
        } else if (typeSelect.value === 'daily') {
          datetimeGroup.style.display = 'none';
          weekdayGroup.style.display = 'none';
          timeGroup.style.display = '';
        } else {
          datetimeGroup.style.display = 'none';
          weekdayGroup.style.display = '';
          timeGroup.style.display = '';
        }
      };

      // Prompt Textarea
      const promptGroup = el('div', 'hud-form-group hud-form-full');
      promptGroup.appendChild(el('label', 'hud-label', 'Görev Talimatı / Prompt:'));
      const promptText = el('textarea', 'hud-textarea');
      promptText.rows = 3;
      promptText.placeholder = 'Ajana verilecek tam talimat (örn: PixelVFX-Arena projesinde boss yapay zekasını test et ve iyileştir)...';
      promptText.value = 'PixelVFX-Arena projesinde dövüş mekaniklerini ve yeni düşman dalgalarını incele, eksik testleri tamamla ve iyileştir.';
      promptGroup.appendChild(promptText);
      formGrid.appendChild(promptGroup);

      // Submit button
      const submitBtn = el('button', 'hud-btn btn-primary hud-btn-large', '📅 Görevi Planla ve Kaydet');
      submitBtn.type = 'button';
      submitBtn.onclick = async () => {
        if (!promptText.value.trim()) {
          alert('Lütfen bir görev talimatı (prompt) girin.');
          return;
        }
        submitBtn.disabled = true;
        submitBtn.textContent = '⏳ Planlanıyor...';

        try {
          const chosenModel = modelSelect.value === '__custom__'
            ? customModelInput.value.trim()
            : (modelSelect.value === 'default' ? '' : modelSelect.value);

          const payload = {
            title: titleInput.value.trim() || 'Planlanmış Görev',
            agent: agentSelect.value,
            model: chosenModel || undefined,
            loopUntilRateLimit: loopCheckbox.checked,
            cwd: cwdInput.value.trim(),
            scheduleType: typeSelect.value,
            weekday: Number(weekdaySelect.value),
            timeOfDay: timeInput.value,
            scheduledTime: datetimeInput.value,
            prompt: promptText.value.trim()
          };

          const res = await fetch('/api/scheduled/create', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-observatory-token': token },
            body: JSON.stringify(payload)
          });

          if (res.ok) {
            await fetchScheduledTasks();
            scheduleViewMode = 'calendar';
            renderHudSchedule();
          } else {
            alert('Görev planlanamadı.');
          }
        } catch (err) {
          alert('Hata: ' + err.message);
        }
      };

      formBox.appendChild(formGrid);
      formBox.appendChild(el('div', 'hud-form-actions', [submitBtn]));
      panel.appendChild(formBox);

      // List of Scheduled Tasks
      const listBox = el('div', 'hud-block');
      const listHead = el('div', 'hud-block-head');
      listHead.appendChild(el('span', 'hud-block-title', `📋 Planlanmış Görevler Listesi (${scheduleTasksData.length})`));
      listBox.appendChild(listHead);

      if (scheduleTasksData.length === 0) {
        const empty = el('div', 'hud-empty', 'Henüz planlanmış bir görev bulunmuyor. Yukarıdaki formu kullanarak yeni bir görev planlayabilirsiniz.');
        listBox.appendChild(empty);
      } else {
        const listEl = el('div', 'hud-schedule-list');
        scheduleTasksData.forEach((task) => {
          const card = el('div', 'hud-schedule-card');
          const cardHead = el('div', 'hud-schedule-card-head');

          const titleDiv = el('div', 'hud-schedule-card-title');
          titleDiv.appendChild(el('span', 'hud-badge agent-' + task.agent, task.agent.toUpperCase()));
          if (task.model) {
            titleDiv.appendChild(el('span', 'hud-badge', task.model));
          }
          if (task.loopUntilRateLimit) {
            titleDiv.appendChild(el('span', 'hud-badge hud-badge-loop', `🔁 LOOP${task.loopCount ? ` #${task.loopCount}` : ''}`));
          }
          titleDiv.appendChild(el('strong', '', ' ' + task.title));

          const targetDate = new Date(task.nextRunAt);
          const diffMs = targetDate.getTime() - Date.now();
          const diffHours = Math.round(diffMs / (1000 * 60 * 60));
          let countdownStr = '';
          if (diffMs <= 0) countdownStr = '⏳ Tetikte / Bekliyor';
          else if (diffHours > 24) countdownStr = `⏳ ${Math.floor(diffHours / 24)} gün ${diffHours % 24} saat kaldı`;
          else countdownStr = `⏳ ${diffHours} saat kaldı`;

          const countdownBadge = el('span', 'hud-schedule-countdown', countdownStr);
          cardHead.append(titleDiv, countdownBadge);
          card.appendChild(cardHead);

          // Schedule Meta
          const meta = el('div', 'hud-schedule-meta');
          let schedDesc = '';
          if (task.scheduleType === 'weekly') {
            const days = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
            schedDesc = `Haftalık ${days[task.weekday ?? 2]} @ ${task.timeOfDay}`;
          } else if (task.scheduleType === 'daily') {
            schedDesc = `Her Gün @ ${task.timeOfDay}`;
          } else {
            schedDesc = `Tek Seferlik: ${task.scheduledTime}`;
          }

          meta.appendChild(el('span', 'hud-auto-tag', `🗓 ${schedDesc}`));
          meta.appendChild(el('span', 'hud-auto-tag', `🎯 Sıradaki: ${targetDate.toLocaleString('tr-TR')}`));
          meta.appendChild(el('span', 'hud-auto-tag', `📁 ${task.cwd ? task.cwd.split(/[\\\\/]/).pop() : 'Default'}`));
          meta.appendChild(el('span', 'hud-auto-tag tag-status-' + task.status.toLowerCase(), `● ${task.status}`));
          if (task.runCount) meta.appendChild(el('span', 'hud-auto-tag', `🔁 ${task.runCount} kez çalıştı`));
          card.appendChild(meta);

          // Prompt Preview
          const promptDiv = el('div', 'hud-schedule-prompt', `"${task.prompt}"`);
          card.appendChild(promptDiv);

          if (task.lastResult) {
            const resBox = el('div', 'hud-schedule-result');
            resBox.appendChild(el('small', '', 'Son Çalışma Çıktısı: '));
            resBox.appendChild(el('code', '', task.lastResult.slice(-300)));
            card.appendChild(resBox);
          }

          // Actions
          const actionsDiv = el('div', 'hud-schedule-actions');
          const triggerNowBtn = el('button', 'hud-btn btn-sm btn-primary', '▶ Hemen Çalıştır (Test Et)');
          triggerNowBtn.type = 'button';
          triggerNowBtn.onclick = async () => {
            if (!confirm(`"${task.title}" görevini şimdi hemen tetiklemek istiyor musunuz?`)) return;
            triggerNowBtn.disabled = true;
            triggerNowBtn.textContent = '⏳ Çalıştırılıyor...';
            await fetch('/api/scheduled/trigger', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'x-observatory-token': token },
              body: JSON.stringify({ id: task.id })
            });
            setTimeout(async () => {
              await fetchScheduledTasks();
              renderHudSchedule();
            }, 1500);
          };

          const deleteBtn = el('button', 'hud-btn btn-sm btn-danger', '❌ Görevi Sil');
          deleteBtn.type = 'button';
          deleteBtn.onclick = async () => {
            if (!confirm(`"${task.title}" görevini silmek istediğinize emin misiniz?`)) return;
            await fetch('/api/scheduled/delete', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'x-observatory-token': token },
              body: JSON.stringify({ id: task.id })
            });
            await fetchScheduledTasks();
            renderHudSchedule();
          };

          actionsDiv.append(triggerNowBtn, deleteBtn);
          card.appendChild(actionsDiv);

          listEl.appendChild(card);
        });
        listBox.appendChild(listEl);
      }

      panel.appendChild(listBox);
    }
  }

  let quotaDataCache = null;
  async function fetchQuotaTelemetry() {
    try {
      const res = await fetch('/api/quota', { headers: { 'x-observatory-token': token } });
      if (res.ok) {
        const d = await res.json();
        quotaDataCache = d.data || null;
        updateTopQuotaBadge();
      }
    } catch (e) {
      console.warn('fetchQuotaTelemetry failed:', e);
    }
  }

  function updateTopQuotaBadge() {
    const btn = $('#quotaTopBtn');
    if (!btn || !quotaDataCache) return;
    const c = quotaDataCache.claude?.usage_percent ?? 0;
    const x = quotaDataCache.codex?.usage_percent_5h ?? 0;
    const a = quotaDataCache.antigravity?.five_hour_percent ?? 0;
    btn.textContent = `📊 Kotalar: 🟣 %${Math.round(c)} 🟢 %${Math.round(x)} 🔵 %${Math.round(a)}`;
  }

  async function renderHudQuota() {
    const panel = $('#hudQuota'); if (!panel) return;
    await fetchQuotaTelemetry();
    panel.replaceChildren();

    const head = el('div', 'hud-block-head');
    head.appendChild(el('div', 'hud-block-title', '📊 Tri-Agent Canlı Kota & Limit İzleyici'));
    const right = el('div', 'hud-actions');
    const refreshBtn = el('button', 'hud-btn', '🔄 Yenile');
    refreshBtn.type = 'button';
    refreshBtn.onclick = async () => { await fetchQuotaTelemetry(); renderHudQuota(); };
    right.appendChild(refreshBtn);
    head.appendChild(right);
    panel.appendChild(head);

    if (!quotaDataCache) {
      const empty = el('div', 'hud-empty', 'Kota telemetri verisi alınamadı.');
      panel.appendChild(empty);
      return;
    }

    const q = quotaDataCache;
    const grid = el('div', 'hud-quota-grid');

    // 1. Claude Code
    const cl = q.claude || {};
    const clCard = el('div', 'hud-quota-card');
    clCard.style.borderLeft = '4px solid #a855f7';
    const clHead = el('div', 'hud-quota-card-head');
    clHead.innerHTML = `<strong>🟣 Claude Code</strong> <span class="hud-badge agent-claude">${cl.status || 'Aktif'}</span>`;
    const clMeta = el('div', 'hud-quota-meta');
    clMeta.innerHTML = `<div>Hesap: <code>${cl.account || 'Bilinmiyor'}</code></div><div>Model: <strong>${cl.model || 'Bilinmiyor'}</strong> (${cl.tier || 'Pro'})</div>`;
    
    const clBarBox = el('div', 'hud-quota-bar-box');
    const clPct = Math.min(100, Math.round(cl.usage_percent || 0));
    clBarBox.innerHTML = `
      <div class="hud-quota-bar-label"><span>5 Saatlik Token Havuzu: <strong>${(cl.tokens_5h || 0).toLocaleString()} / ${(cl.token_limit_5h || 200000).toLocaleString()}</strong></span> <span>%${clPct}</span></div>
      <div class="hud-quota-bar-track"><div class="hud-quota-bar-fill" style="width: ${clPct}%; background: linear-gradient(90deg, #a855f7, #c084fc);"></div></div>
      <div class="hud-quota-reset">⏳ Sıfırlanma: <strong>${cl.countdown_text || '--'}</strong> (Saat: ${cl.reset_clock || '--'})</div>
    `;
    clCard.append(clHead, clMeta, clBarBox);
    grid.appendChild(clCard);

    // 2. OpenAI Codex
    const cx = q.codex || {};
    const cxCard = el('div', 'hud-quota-card');
    cxCard.style.borderLeft = '4px solid #22c55e';
    const cxHead = el('div', 'hud-quota-card-head');
    cxHead.innerHTML = `<strong>🟢 OpenAI Codex</strong> <span class="hud-badge agent-codex">${cx.status || 'Boşta'}</span>`;
    const cxMeta = el('div', 'hud-quota-meta');
    cxMeta.innerHTML = `<div>Model: <strong>${cx.model || 'GPT-6.1 Sol'}</strong> (reasoning: ${cx.reasoning || 'low'})</div><div>Haftalık Tüketim: <strong>${((cx.tokens_7d || 0)/1e6).toFixed(2)}M / ${((cx.token_limit_7d || 4e6)/1e6).toFixed(1)}M</strong></div>`;
    
    const cxBarBox = el('div', 'hud-quota-bar-box');
    const cxPct = Math.min(100, Math.round(cx.usage_percent_5h || 0));
    cxBarBox.innerHTML = `
      <div class="hud-quota-bar-label"><span>5 Saatlik Oturum: <strong>${(cx.tokens_5h || 0).toLocaleString()} / ${(cx.token_limit_5h || 250000).toLocaleString()}</strong></span> <span>%${cxPct}</span></div>
      <div class="hud-quota-bar-track"><div class="hud-quota-bar-fill" style="width: ${cxPct}%; background: linear-gradient(90deg, #22c55e, #4ade80);"></div></div>
      <div class="hud-quota-reset">Durum: <strong>${cx.countdown_text || 'Sıfırlandı / Hazır'}</strong></div>
    `;
    cxCard.append(cxHead, cxMeta, cxBarBox);
    grid.appendChild(cxCard);

    // 3. Google Antigravity (Varsayılan Özet)
    const ag = q.antigravity || {};
    const agCard = el('div', 'hud-quota-card');
    agCard.style.borderLeft = '4px solid #3b82f6';
    const agHead = el('div', 'hud-quota-card-head');
    agHead.innerHTML = `<strong>🔵 Google Antigravity</strong> <span class="hud-badge agent-gemini">${ag.status || 'Aktif'}</span>`;
    const agMeta = el('div', 'hud-quota-meta');
    agMeta.innerHTML = `<div>Hesap: <code>${ag.account || 'Bilinmiyor'}</code></div><div>Model: <strong>${ag.model || 'Gemini 4 Argon'}</strong></div>`;
    
    const agBarBox = el('div', 'hud-quota-bar-box');
    const agPct = Math.min(100, Math.round(ag.five_hour_percent || 0));
    agBarBox.innerHTML = `
      <div class="hud-quota-bar-label"><span>5 Saatlik İstek Kotası: <strong>${ag.requests_5h || 0} / ${ag.step_limit_5h || 1000}</strong></span> <span>%${agPct}</span></div>
      <div class="hud-quota-bar-track"><div class="hud-quota-bar-fill" style="width: ${agPct}%; background: linear-gradient(90deg, #3b82f6, #60a5fa);"></div></div>
      <div class="hud-quota-reset">⏳ Sıfırlanma: <strong>${ag.countdown_text || '--'}</strong> (Günlük RPD: ${ag.requests_today || 0}/${ag.rpd_limit || 2000})</div>
    `;
    agCard.append(agHead, agMeta, agBarBox);
    grid.appendChild(agCard);

    panel.appendChild(grid);

    // --- 4. MULTI-ACCOUNT GOOGLE/GMAIL QUOTA SECTION ---
    const accBox = el('div', 'hud-block');
    accBox.style.marginTop = '16px';
    const accHead = el('div', 'hud-block-head');
    accHead.appendChild(el('span', 'hud-block-title', '🌐 Google / Gmail Çoklu Hesap Yönetimi & Kota Dağılımı'));

    const addToggleBtn = el('button', 'hud-btn btn-sm btn-primary', '➕ Yeni Gmail Hesabı Ekle');
    addToggleBtn.type = 'button';
    accHead.appendChild(addToggleBtn);
    accBox.appendChild(accHead);

    // Inline Add Account Form
    const addForm = el('div', 'hud-form-grid');
    addForm.style.display = 'none';
    addForm.style.background = 'var(--sunken)';
    addForm.style.padding = '12px';
    addForm.style.borderRadius = '8px';
    addForm.style.marginBottom = '12px';
    addForm.style.border = '1px solid var(--border)';

    const emailGroup = el('div', 'hud-form-group');
    emailGroup.appendChild(el('label', 'hud-label', 'Gmail Adresi:'));
    const emailInput = el('input', 'hud-input');
    emailInput.type = 'email';
    emailInput.placeholder = 'ornek.hesap@gmail.com';
    emailGroup.appendChild(emailInput);
    addForm.appendChild(emailGroup);

    const labelGroup = el('div', 'hud-form-group');
    labelGroup.appendChild(el('label', 'hud-label', 'Hesap Etiketi:'));
    const labelInput = el('input', 'hud-input');
    labelInput.type = 'text';
    labelInput.placeholder = 'Örn: Yedek, İkincil, İş Hesabı';
    labelGroup.appendChild(labelInput);
    addForm.appendChild(labelGroup);

    const rpdGroup = el('div', 'hud-form-group');
    rpdGroup.appendChild(el('label', 'hud-label', 'Günlük RPD Limiti:'));
    const rpdInput = el('input', 'hud-input');
    rpdInput.type = 'number';
    rpdInput.value = '2000';
    rpdGroup.appendChild(rpdInput);
    addForm.appendChild(rpdGroup);

    const stepGroup = el('div', 'hud-form-group');
    stepGroup.appendChild(el('label', 'hud-label', '5-Saatlik İstek Limiti:'));
    const stepInput = el('input', 'hud-input');
    stepInput.type = 'number';
    stepInput.value = '1000';
    stepGroup.appendChild(stepInput);
    addForm.appendChild(stepGroup);

    const saveAccBtn = el('button', 'hud-btn btn-primary hud-btn-large', '💾 Hesabı Kaydet ve Bağla');
    saveAccBtn.type = 'button';
    saveAccBtn.onclick = async () => {
      const email = emailInput.value.trim();
      if (!email || !email.includes('@')) {
        alert('Lütfen geçerli bir Gmail adresi girin.');
        return;
      }
      saveAccBtn.disabled = true;
      saveAccBtn.textContent = '⏳ Kaydediliyor...';
      try {
        const res = await fetch('/api/accounts/google/add', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-observatory-token': token },
          body: JSON.stringify({
            email,
            label: labelInput.value.trim() || undefined,
            rpdLimit: Number(rpdInput.value) || 2000,
            stepLimit5h: Number(stepInput.value) || 1000
          })
        });
        if (res.ok) {
          alert('Gmail hesabı başarıyla eklendi!');
          await fetchQuotaTelemetry();
          renderHudQuota();
        } else {
          alert('Hesap eklenemedi.');
        }
      } catch (err) {
        alert('Hata: ' + err.message);
      }
    };

    const formActions = el('div', 'hud-form-actions', [saveAccBtn]);
    addForm.appendChild(formActions);
    accBox.appendChild(addForm);

    addToggleBtn.onclick = () => {
      addForm.style.display = addForm.style.display === 'none' ? 'grid' : 'none';
      if (addForm.style.display !== 'none') emailInput.focus();
    };

    // Render Accounts Grid
    const accountsList = q.antigravity_accounts || [
      {
        email: ag.account || 'sevdalar1998@gmail.com',
        label: 'Varsayılan',
        is_default: true,
        requests_5h: ag.requests_5h || 0,
        step_limit_5h: ag.step_limit_5h || 1000,
        requests_today: ag.requests_today || 0,
        rpd_limit: ag.rpd_limit || 2000,
        countdown_text: ag.countdown_text || 'Hazır',
        reset_clock: ag.reset_clock || '--'
      }
    ];

    const accGrid = el('div', 'hud-quota-grid');
    accountsList.forEach(acc => {
      const card = el('div', 'hud-quota-card');
      card.style.borderLeft = '4px solid #3b82f6';
      
      const cHead = el('div', 'hud-quota-card-head');
      cHead.innerHTML = `
        <div>
          <strong>📧 ${acc.email}</strong>
          ${acc.label ? `<span class="hud-badge">${acc.label}</span>` : ''}
          ${acc.is_default ? '<span class="hud-badge agent-gemini">VARSAYILAN</span>' : ''}
        </div>
      `;

      if (!acc.is_default) {
        const delBtn = el('button', 'hud-btn btn-sm btn-danger', '🗑 Kaldır');
        delBtn.type = 'button';
        delBtn.onclick = async () => {
          if (!confirm(`"${acc.email}" hesabını kaldırmak istediğinize emin misiniz?`)) return;
          await fetch('/api/accounts/google/delete', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-observatory-token': token },
            body: JSON.stringify({ email: acc.email })
          });
          await fetchQuotaTelemetry();
          renderHudQuota();
        };
        cHead.appendChild(delBtn);
      }
      card.appendChild(cHead);

      const fiveHourPct = Math.min(100, Math.round(((acc.requests_5h || 0) / (acc.step_limit_5h || 1000)) * 100));
      const dailyPct = Math.min(100, Math.round(((acc.requests_today || 0) / (acc.rpd_limit || 2000)) * 100));

      const bBox = el('div', 'hud-quota-bar-box');
      bBox.innerHTML = `
        <div class="hud-quota-bar-label"><span>5-Saatlik Kota: <strong>${acc.requests_5h || 0} / ${acc.step_limit_5h || 1000}</strong></span> <span>%${fiveHourPct}</span></div>
        <div class="hud-quota-bar-track"><div class="hud-quota-bar-fill" style="width: ${fiveHourPct}%; background: linear-gradient(90deg, #3b82f6, #60a5fa);"></div></div>
        <div class="hud-quota-bar-label" style="margin-top:8px;"><span>Günlük RPD: <strong>${acc.requests_today || 0} / ${acc.rpd_limit || 2000}</strong></span> <span>%${dailyPct}</span></div>
        <div class="hud-quota-bar-track"><div class="hud-quota-bar-fill" style="width: ${dailyPct}%; background: linear-gradient(90deg, #0ea5e9, #38bdf8);"></div></div>
        <div class="hud-quota-reset" style="margin-top:6px;">⏳ Sıfırlanma: <strong>${acc.countdown_text || 'Hazır'}</strong> (Saat: ${acc.reset_clock || '--'})</div>
      `;
      card.appendChild(bBox);
      accGrid.appendChild(card);
    });

    accBox.appendChild(accGrid);
    panel.appendChild(accBox);
  }

  function renderDrawer() {
    const box = $('#agentCards'); if (!box) return;
    ensureHudAgent();
    renderAgentPills();
    updateHudTabCounts();
    syncHudTabs();
    if (currentHudTab === 'stream') renderHudStream();
    else if (currentHudTab === 'detail') renderHudDetail();
    else if (currentHudTab === 'files') renderHudFiles();
    else if (currentHudTab === 'tasks') renderHudTasks();
    else if (currentHudTab === 'auto') renderHudAuto();
    else if (currentHudTab === 'schedule') renderHudSchedule();
    else if (currentHudTab === 'quota') renderHudQuota();
  }

  function scheduleDrawer() { // SSE olaylarında en çok ~4 yenileme/sn
    if (!officeActive || drawerTimer) return;
    drawerTimer = setTimeout(() => {
      drawerTimer = 0;
      if (officeActive) {
        syncServerTasks().then(() => { if (officeActive) renderDrawer(); });
      }
    }, 250);
  }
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
    if (document.querySelector('.dlg')) return;
    let data; try { data = await api('/api/capabilities?cwd=' + encodeURIComponent(st.cwd)); } catch (err) { $('#foot').textContent = err.info ? apiMsg(err) : err.message; return; }
    let cur = st.engine, q = '';
    const ov = el('div', 'dlg'); const box = el('div', 'dlgbox caps'); box.setAttribute('role', 'dialog');
    const tabs = el('div', 'ctabs'), search = el('input', 'addin'), list = el('div', 'clist');
    search.type = 'text'; search.placeholder = t('caps.search'); search.spellcheck = false;
    const close = () => { ov.remove(); document.removeEventListener('keydown', onKey, true); };
    const onKey = (ev) => { if (ev.key === 'Escape') { ev.stopPropagation(); close(); } };
    function paint() {
      tabs.replaceChildren(); list.replaceChildren();
      st.cfg.engines.forEach((e) => {
        const b = el('button', 'ctab' + (e.id === cur ? ' on' : ''), e.label.replace(/ \(.*\)$/, '')); b.type = 'button'; b.style.setProperty('--c', e.color);
        b.onclick = () => { cur = e.id; paint(); }; tabs.appendChild(b);
      });
      const c = data[cur] || {}; let any = false; const low = q.toLowerCase();
      ['skills', 'agents', 'commands', 'mcp', 'plugins'].forEach((k) => {
        const items = (c[k] || []).filter((i) => !low || i.name.toLowerCase().includes(low) || (i.desc || '').toLowerCase().includes(low));
        if (!items.length) return; any = true;
        list.appendChild(el('div', 'hgroup', t('caps.' + k) + ' · ' + items.length));
        items.forEach((i) => {
          const row = el('div', 'crow'); const head = el('div', 'cname', i.name);
          if (i.scope === 'project') head.appendChild(el('span', 'cbadge', t('caps.project')));
          row.appendChild(head); if (i.desc) row.appendChild(el('div', 'cdesc', i.desc)); list.appendChild(row);
        });
      });
      if (!any) list.appendChild(el('div', 'cnone', t('caps.none')));
    }
    search.oninput = () => { q = search.value.trim(); paint(); };
    const x = el('button', '', t('caps.close')); x.type = 'button'; x.onclick = close;
    ov.onclick = (ev) => { if (ev.target === ov) close(); };
    box.append(el('p', 'ctitle', t('caps.title')), tabs, search, list, x);
    document.addEventListener('keydown', onKey, true); ov.appendChild(box); document.body.appendChild(ov); paint(); search.focus();
  }
  /** Telefondan erişim: QR kod ile tek tıkla eşleşme (Sıfır terminal komutu, sıfır elle kod girme) */
  async function openPhone() {
    if (document.querySelector('.dlg')) return;
    let s; try { s = await api('/api/remote'); } catch (err) { $('#foot').textContent = err.info ? apiMsg(err) : err.message; return; }

    // Remote kapalıysa otomatik aç ve eşleştirme kodu üret
    let pairData = null;
    try {
      if (!s.enabled) { await api('/api/remote', { enabled: true }); s = await api('/api/remote'); }
      pairData = await api('/api/pair/new', {});
      s = await api('/api/remote');
    } catch (err) {
      console.debug('Otomatik remote başlatma hatası:', err);
    }

    const ov = el('div', 'dlg'); const box = el('div', 'dlgbox phone-box'); box.setAttribute('role', 'dialog');
    const body = el('div', 'pbody');
    let pollTimer = setInterval(async () => {
      try {
        const fresh = await api('/api/remote');
        if (fresh.devices.length !== s.devices.length) {
          s = fresh;
          paint();
        }
      } catch (err) {
        console.debug('Uzak cihaz durum sorgusu hatası:', err);
      }
    }, 2000);

    const close = () => { clearInterval(pollTimer); ov.remove(); document.removeEventListener('keydown', onKey, true); };
    const onKey = (ev) => { if (ev.key === 'Escape' && document.querySelectorAll('.dlg').length === 1) { ev.stopPropagation(); close(); } };

    function paint() {
      body.replaceChildren();

      // Açıklama
      body.appendChild(el('p', 'cdesc', t('phone.qrHint')));

      // QR Kod
      const targetUrl = pairData ? pairData.url : (s.url || `http://${s.localIp || '127.0.0.1'}:8788/pair`);
      const qrWrap = el('div', 'pqr-wrap');
      if (typeof window.renderQrSvg === 'function' && targetUrl) {
        const qrEl = el('div', 'pqr-svg');
        qrEl.innerHTML = window.renderQrSvg(targetUrl, 2);
        qrWrap.appendChild(qrEl);
      }
      body.appendChild(qrWrap);

      // Kopyalanabilir doğrudan link
      if (targetUrl) {
        const linkRow = el('div', 'plink-row');
        const linkCode = el('code', 'plink-text', targetUrl);
        const copyB = el('button', 'pcopy-btn', t('phone.copy'));
        copyB.type = 'button';
        copyB.onclick = async () => {
          try {
            await navigator.clipboard.writeText(targetUrl);
            copyB.textContent = t('common.copied');
            setTimeout(() => { copyB.textContent = t('phone.copy'); }, 1500);
          } catch (err) {
            console.warn('Pano kopyalama hatası:', err);
          }
        };
        linkRow.append(linkCode, copyB);
        body.appendChild(linkRow);
      }

      // Canlı Durum Rozeti
      const statusRow = el('div', 'pstatus-row');
      if (s.devices.length > 0) {
        statusRow.innerHTML = '<span class="pdot green"></span><span>' + t('phone.connected', { count: s.devices.length }) + '</span>';
      } else {
        statusRow.innerHTML = '<span class="pdot pulse"></span><span>' + t('phone.waiting') + '</span>';
      }
      body.appendChild(statusRow);

      // Eşleşmiş Cihazlar Listesi
      if (s.devices.length > 0) {
        const devHead = el('div', 'hgroup', t('phone.devices') + ' (' + s.devices.length + ')');
        body.appendChild(devHead);
        s.devices.forEach((d) => {
          const row = el('div', 'crow drow');
          const info = el('div', '');
          info.append(el('div', 'cname', d.name), el('div', 'cdesc', t('phone.last', { when: d.lastSeen ? when(d.lastSeen) : '-' })));
          const wr = el('button', d.write ? 'on' : '', t('phone.write') + ': ' + (d.write ? t('phone.on') : t('phone.off')));
          wr.type = 'button';
          wr.onclick = async () => { await api('/api/devices/write', { id: d.id, write: !d.write }); s = await api('/api/remote'); paint(); };
          const rm = el('button', 'del', t('phone.remove'));
          rm.type = 'button';
          rm.onclick = async () => { await api('/api/devices/remove', { id: d.id }); s = await api('/api/remote'); paint(); };
          row.append(info, wr, rm);
          body.appendChild(row);
        });
      }
    }

    const x = el('button', '', t('caps.close')); x.type = 'button'; x.onclick = close;
    ov.onclick = (ev) => { if (ev.target === ov) close(); };
    box.append(el('p', 'ctitle', t('phone.title')), body, x);
    document.addEventListener('keydown', onKey, true);
    ov.appendChild(box);
    document.body.appendChild(ov);
    paint();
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
  function buildThinking(v, part) {
    const box = el('details', 'thinking-box');
    const sum = el('summary', 'thinking-summary', t('common.thinking') || 'Düşünme süreci');
    const body = el('div', 'thinking-body');
    if (part.v) renderMd(body, part.v);
    box.append(sum, body);
    v.content.appendChild(box);
    return { box, body, part };
  }
  function addThinking(v, txt) {
    if (!txt) return;
    v.curText = null;
    if (!v.curThinking) {
      const part = { k: 'thinking', v: '' };
      v.rec.parts.push(part);
      v.curThinking = buildThinking(v, part);
    }
    v.curThinking.part.v += txt;
    if (!v.raf) v.raf = requestAnimationFrame(() => {
      v.raf = 0;
      if (v.curThinking) renderMd(v.curThinking.body, v.curThinking.part.v);
      scrollDown();
    });
  }
  function addText(v, txt) {
    if (!txt) return;
    v.curThinking = null;
    if (!v.curText) { const part = { k: 'text', v: '' }; v.rec.parts.push(part); v.curText = { part, box: el('div') }; v.content.appendChild(v.curText.box); }
    v.curText.part.v += txt;
    if (!v.raf) v.raf = requestAnimationFrame(() => { v.raf = 0; if (v.curText) renderMd(v.curText.box, v.curText.part.v); scrollDown(); });
  }
  function renderToolOutput(det, part) {
    const out = part.out || '';
    if (!out.trim() && !(part.input && (part.input.old_string || part.input.new_string || part.input.content))) return;
    skinPreview(det, out);
    if (typeof ObsDiff !== 'undefined' && ObsDiff.isDiffLike(part)) {
      const data = ObsDiff.fromToolPart(part);
      if (data && data.lines && data.lines.length) {
        ObsDiff.renderDiff(document, det, data, {
          maxLines: 40,
          moreLabel: t('skin.lines') || 'lines',
          collapseLabel: t('caps.close') || 'Kapat'
        });
        return;
      }
    }
    const kind = part.kind || toolKind(part.name);
    if (kind === 'diff') {
      const box = el('div', 'tool-diff');
      const lines = out.split('\n').slice(0, 60);
      lines.forEach((line) => {
        let cls = 'diff-line';
        if (line.startsWith('+') && !line.startsWith('+++')) cls += ' diff-add';
        else if (line.startsWith('-') && !line.startsWith('---')) cls += ' diff-del';
        box.appendChild(el('div', cls, line));
      });
      det.appendChild(box);
      return;
    }
    const pre = el('pre');
    pre.appendChild(el('code', '', out));
    det.appendChild(pre);
  }
  // CLI görünümü: açıkken bot mesajı, ait olduğu motorun TUI görünümünü (skin) kullanır; kapalıyken standart görünüm
  const skinOn = () => lsGet('obs-skin') === '1';
  function skinPreview(det, out) {
    const msg = det.closest ? det.closest('.msg') : null, sum = det.firstChild;
    if (!msg || !msg.dataset.skin || !sum || sum.querySelector('.sk-res')) return;
    const r = ObsSkins.result(out), box = el('div', 'sk-res');
    r.lines.forEach((l) => box.appendChild(el('div', 'sk-ln', l)));
    if (r.more > 0) box.appendChild(el('div', 'sk-ln sk-more', ObsSkins.moreText(r.more, t('skin.lines'))));
    sum.appendChild(box);
  }
  function refreshSkinBtn() {
    const b = $('#skinBtn'), label = t(skinOn() ? 'skin.off' : 'skin.on');
    b.title = label; b.setAttribute('aria-label', label); b.setAttribute('aria-pressed', String(skinOn())); b.classList.toggle('off', !skinOn());
  }
  function buildTool(v, part, withOut) {
    const det = el('details', 'tool' + (part.kind ? ' tool-' + part.kind : ''));
    const sum = el('summary');
    if (v.skin) { const lb = ObsSkins.label(v.skin, ObsSkins.describe(part.name, part.input, part.summary)); sum.append(el('span', 'tn', lb.name), el('span', 'ts', lb.rest)); }
    else sum.append(el('span', 'tn', part.name), el('span', 'ts', part.summary || ''));
    det.appendChild(sum);
    v.content.appendChild(det);
    if (withOut && (part.out || (part.input && (part.input.old_string || part.input.new_string || part.input.content)))) {
      renderToolOutput(det, part);
    }
    if (part.subs && part.subs.length) [...part.subs].reverse().forEach((s) => det.after(ObsSubagents.build(s, I18N.language, document))); // Task/Agent satırının altına alt ajan blokları
    return det;
  }
  function addTool(v, d) {
    v.curText = null;
    v.curThinking = null;
    const kind = toolKind(d.name);
    const part = { k: 'tool', name: d.name || 'tool', kind, summary: toolSummary(d.name, d.input), out: '', input: d.input };
    v.rec.parts.push(part);
    const step = { kind, name: d.name || 'tool', summary: part.summary, t0: Date.now(), t1: 0, out: '' };
    v.steps.push(step);
    const rec = { part, step, det: buildTool(v, part, false), done: false };
    v.tools.set(d.id || 'n' + v.tools.size, rec);
    v.lastTool = rec;
    renderRunCard();
    scrollDown();
  }
  function toolDone(v, d) {
    const rec = (d.toolUseId && v.tools.get(d.toolUseId)) || v.lastTool;
    if (!rec || rec.done) return;
    rec.done = true;
    const out = String(d.output ?? d.result ?? '').split('\n').slice(0, 60).join('\n').slice(0, 6000);
    rec.part.out = out;
    rec.step.t1 = Date.now(); rec.step.out = out;
    if (v.skin) {
      const sum = rec.det.querySelector('summary');
      if (sum) {
        sum.replaceChildren();
        const lb = ObsSkins.label(v.skin, ObsSkins.describe(rec.part.name, rec.part.input, rec.part.summary));
        sum.append(el('span', 'tn', lb.name), el('span', 'ts', lb.rest));
      }
    }
    renderToolOutput(rec.det, rec.part);
    renderRunCard();
  }
  function addApproval(v, d) {
    if (!v.approvals) v.approvals = new Map();
    const key = d.id || d.tool || 'perm';
    if (v.approvals.has(key)) return;

    v.curText = null;
    v.curThinking = null;
    const card = el('div', 'perm-card');
    const head = el('div', 'perm-head');
    const badge = el('span', 'perm-badge', t('perm.request'));
    const tool = el('span', 'perm-tool', d.tool || 'Bash');
    head.append(badge, tool);

    const descText = d.summary || d.command || d.description || toolSummary(d.tool, d.input);
    const body = el('div', 'perm-body');
    const code = el('code', 'perm-code', descText);
    body.appendChild(code);

    const actions = el('div', 'perm-actions');
    const btnApprove = el('button', 'perm-btn approve', t('perm.approve'));
    btnApprove.type = 'button';
    const btnReject = el('button', 'perm-btn reject', t('perm.reject'));
    btnReject.type = 'button';
    const status = el('span', 'perm-status');

    let settled = false;
    async function resolve(approved) {
      if (settled) return;
      settled = true;
      btnApprove.disabled = true;
      btnReject.disabled = true;
      try {
        await api('/api/approve', { taskId: v.rec.taskId, approved });
        markSettled(approved);
      } catch (err) {
        settled = false;
        btnApprove.disabled = false;
        btnReject.disabled = false;
      }
    }

    function markSettled(approved) {
      settled = true;
      btnApprove.remove();
      btnReject.remove();
      status.className = 'perm-status ' + (approved ? 'approved' : 'rejected');
      status.textContent = approved ? t('perm.approved') : t('perm.rejected');
    }

    btnApprove.onclick = () => resolve(true);
    btnReject.onclick = () => resolve(false);

    actions.append(btnApprove, btnReject, status);
    card.append(head, body, actions);
    v.content.appendChild(card);
    v.approvals.set(key, { card, markSettled });
    scrollDown();
  }
  function onApprovalResolved(v, d) {
    if (!v.approvals) return;
    const key = d.id || d.tool;
    const entry = (key && v.approvals.get(key)) || Array.from(v.approvals.values()).pop();
    if (entry) entry.markSettled(!!d.approved);
  }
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
  const rcDetail = (v) => { try { const p = localStorage.getItem('obs.runDetail'); if (p === null) return !!(v && Date.now() - v.t0 > 1200); return p === '1'; } catch { return true; } };
  const rcSetDetail = (on) => { try { localStorage.setItem('obs.runDetail', on ? '1' : '0'); } catch { /* depolama kapalı */ } };
  const RC_ICON = {
    read: svg('<path d="M9.5 1.5H4.5A1.5 1.5 0 0 0 3 3v10a1.5 1.5 0 0 0 1.5 1.5h7A1.5 1.5 0 0 0 13 13V5z"/><path d="M9.5 1.5V5H13"/>'),
    search: svg('<circle cx="7" cy="7" r="4.2"/><path d="M10.2 10.2L14 14"/>'),
    diff: svg('<path d="M11.5 2.5l2 2L6 12l-2.5.5L4 10z"/><path d="M2 14h5"/>'),
    term: svg('<path d="M3 4l3 3-3 3"/><path d="M8 11h5"/>'),
    task: svg('<path d="M3 4l2 2 3-3"/><path d="M3 11l2 2 3-3"/><path d="M9 5h4M9 12h4"/>'),
    test: svg('<path d="M6 2h4"/><path d="M7 2v4l-3.5 6A1.5 1.5 0 0 0 4.8 14h6.4a1.5 1.5 0 0 0 1.3-2L9 6V2"/><path d="M5 11h6"/>'),
    generic: svg('<circle cx="8" cy="8" r="3"/>'),
  };
  function rcStepIcon(s) {
    const n = String(s.name || '').toLowerCase();
    if (/test|vitest|jest|pytest|unittest/.test(n)) return RC_ICON.test;
    if (/grep|glob|search|find|query/.test(n)) return RC_ICON.search;
    return RC_ICON[s.kind] || RC_ICON.generic;
  }
  function rcStepName(s) {
    let txt = String(s.summary || s.name || '').trim();
    txt = txt.replace(/^[^A-Za-z0-9_$./\\:-]+/, '');
    if (/[\\/]/.test(txt)) {
      const parts = txt.split(/[\\/]+/).filter(Boolean);
      const base = parts.pop() || txt;
      const dir = parts.pop();
      return dir ? dir + '/' + base : base;
    }
    return txt.replace(/^\$\s+/, '');
  }
  function rcStepText(s, running) {
    const name = String(s.name || '').toLowerCase();
    const base = rcStepName(s);
    let verb;
    if (/test|vitest|jest|pytest|unittest/.test(name)) verb = running ? t('rc.verbTesting') : t('rc.verbTested');
    else if (/grep|glob|search|find|query/.test(name)) verb = running ? t('rc.verbSearching') : t('rc.verbSearched');
    else if (s.kind === 'diff') verb = running ? t('rc.verbEditing') : t('rc.verbEdited');
    else if (s.kind === 'term') verb = running ? t('rc.verbRunning') : t('rc.verbRan');
    else if (s.kind === 'task') verb = t('rc.verbTask');
    else if (s.kind === 'read') verb = running ? t('rc.verbReading') : t('rc.verbRead');
    else verb = t('rc.verbTool');
    return base ? verb + ' · ' + base : verb;
  }
  function rcHeadInfo(v) {
    const tr = ObsRunCard.trailing(v.steps);
    if (v.rec && v.rec.subRun) return { kind: 'task', text: ObsSubagents.text('live', I18N.language, { n: v.rec.subRun }), target: '' };
    if (!tr.kind) return { kind: 'generic', text: t('rc.start'), target: '' };
    const last = v.steps[v.steps.length - 1] || {};
    const text = tr.kind === 'read' ? t('rc.read', { count: tr.count }) : t('rc.' + tr.kind);
    const target = tr.kind === 'read' ? '' : rcStepName(last).slice(0, 48);
    return { kind: last.kind || tr.kind, text, target };
  }
  function renderRunCard() {
    const box = $('#runCard'); const v = runView;
    if (!v || v.done) { box.hidden = true; box.replaceChildren(); if (runTimer) { clearInterval(runTimer); runTimer = 0; } return; }
    if (!runTimer) runTimer = setInterval(renderRunCard, 1000);
    const detail = rcDetail(v); const now = Date.now();
    box.hidden = false; box.style.setProperty('--c', v.rec.color || 'var(--accent)'); box.classList.toggle('open', detail);

    const info = rcHeadInfo(v);
    const head = el('button', 'rc-head'); head.type = 'button'; head.title = t('rc.toggle'); head.setAttribute('aria-expanded', String(detail));
    const hLeft = el('div', 'rc-head-left');
    const avatar = el('span', 'rc-avatar');
    avatar.appendChild(el('span', 'rc-avatar-glyph', String(engineLabel(v.rec) || 'A').charAt(0)));
    const act = el('span', 'rc-act'); act.innerHTML = rcStepIcon({ kind: info.kind });
    const lbl = el('span', 'rc-label');
    lbl.appendChild(el('span', 'rc-verb', info.text));
    if (info.target) { const tg = el('span', 'rc-target', info.target); tg.title = info.target; lbl.appendChild(tg); }
    hLeft.append(avatar, act, lbl);

    const hRight = el('div', 'rc-head-right');
    const timer = el('span', 'rc-time', ObsRunCard.clock(now - v.t0));
    hRight.append(timer);

    head.append(hLeft, hRight);
    head.onclick = () => { rcSetDetail(!rcDetail(v)); renderRunCard(); };

    const kids = [head];
    if (detail) {
      const body = el('div', 'rc-body');

      const progBox = el('div', 'rc-progress-bar');
      const progMeta = el('div', 'rc-progress-meta');
      const modelTag = el('span', 'rc-model', v.rec.model || engineLabel(v.rec) || '');
      const stepTxt = el('span', 'rc-step-count', v.steps.length ? t('rc.step', { n: v.steps.length }) : t('rc.start'));
      progMeta.append(modelTag, stepTxt);

      const seg = el('div', 'rc-seg');
      const segCount = Math.max(6, Math.min(12, v.steps.length || 6));
      const doneCount = v.steps.filter((s) => s.t1).length;
      const liveIdx = v.steps.length && !v.steps[v.steps.length - 1].t1 ? v.steps.length - 1 : -1;
      const ratio = (doneCount + (liveIdx >= 0 ? 0.45 : 0)) / Math.max(1, v.steps.length);
      const fillTotal = Math.max(0, Math.min(1, ratio)) * segCount;
      for (let i = 0; i < segCount; i++) {
        const segEl = el('i');
        const fill = Math.max(0, Math.min(1, fillTotal - i));
        const bar = el('b'); bar.style.width = (fill * 100).toFixed(0) + '%';
        segEl.appendChild(bar);
        seg.appendChild(segEl);
      }
      progBox.append(progMeta, seg);
      body.appendChild(progBox);

      const list = el('div', 'rc-list');
      v.steps.slice(-5).forEach((s) => {
        const running = !s.t1;
        const row = el('div', 'rc-step' + (running ? ' run' : ''));
        const ico = el('span', 'rc-ico'); ico.innerHTML = rcStepIcon(s);
        const sum = el('span', 'rc-sum', rcStepText(s, running)); sum.title = String(s.summary || s.name || '');
        const dur = el('span', 'rc-dur', ObsRunCard.dur((s.t1 || now) - s.t0));
        row.append(ico, sum, dur);
        list.appendChild(row);
        if (s.kind === 'term' && s.out) {
          const o = ObsRunCard.outLines(s.out, 3);
          const pre = el('div', 'rc-out');
          o.lines.forEach((l) => pre.appendChild(el('div', '', l)));
          if (o.more) pre.appendChild(el('div', 'rc-more', t('rc.more', { n: o.more })));
          list.appendChild(pre);
        }
      });
      body.appendChild(list);

      const controls = el('div', 'rc-controls');
      if (!v.term) {
        const stopBtn = el('button', 'rc-btn stop');
        stopBtn.type = 'button';
        stopBtn.innerHTML = '<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3.5" y="3.5" width="9" height="9" rx="1.6"/></svg><span>' + t('rc.stop') + '</span>';
        stopBtn.disabled = st.running === 'pending';
        stopBtn.onclick = (e) => { e.stopPropagation(); send(); };
        controls.appendChild(stopBtn);
      }
      const openBtn = el('button', 'rc-open');
      openBtn.type = 'button';
      openBtn.innerHTML = '<span>' + t('rc.open') + '</span><svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3h4v4"/><path d="M13 3L7 9"/><path d="M11 10v3H3V5h3"/></svg>';
      openBtn.onclick = (e) => {
        e.stopPropagation();
        toggleDrawer('hudStream');
      };
      controls.appendChild(openBtn);

      body.appendChild(controls);
      kids.push(body);
    }
    box.replaceChildren(...kids);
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
    const e = engineById(st.engine); const box = $('#think');
    box.hidden = !e.efforts.length; if (!e.efforts.length) return;
    box.style.setProperty('--c', e.color);
    box.tabIndex = 0;
    box.setAttribute('role', 'slider');
    box.setAttribute('aria-label', t('effort.title'));
    box.setAttribute('aria-valuemin', '0');
    box.setAttribute('aria-valuemax', String(e.efforts.length - 1));

    if (box.dataset.engine !== e.id) {
      box.replaceChildren();
      box.dataset.engine = e.id;

      const ico = el('span', 'tb-ico');
      ico.innerHTML = ICON.think;
      box.appendChild(ico);

      const slider = el('div', 'tb-slider');
      const rail = el('div', 'tb-rail');
      const fill = el('div', 'tb-fill');
      rail.appendChild(fill);

      const pips = el('div', 'tb-pips');
      e.efforts.forEach((x, i) => {
        const pip = el('span', 'tb-pip');
        const pct = e.efforts.length > 1 ? (i / (e.efforts.length - 1)) * 100 : 0;
        pip.style.left = pct + '%';
        pips.appendChild(pip);
      });
      rail.appendChild(pips);

      const knob = el('div', 'tb-knob');
      rail.appendChild(knob);
      slider.appendChild(rail);
      box.appendChild(slider);

      const badge = el('span', 'tb-badge');
      box.appendChild(badge);
    }

    const idx = Math.max(0, e.efforts.indexOf(st.effort));
    const total = e.efforts.length;
    const pct = total > 1 ? (idx / (total - 1)) * 100 : 0;

    box.setAttribute('aria-valuenow', String(idx));
    box.setAttribute('aria-valuetext', effortLabel(st.effort));
    box.title = t('effort.title') + ': ' + effortLabel(st.effort);

    const fill = box.querySelector('.tb-fill');
    if (fill) fill.style.width = pct + '%';

    const knob = box.querySelector('.tb-knob');
    if (knob) knob.style.left = pct + '%';

    box.querySelectorAll('.tb-pip').forEach((pip, i) => {
      pip.classList.toggle('active', i <= idx);
      pip.classList.toggle('current', i === idx);
    });

    const badge = box.querySelector('.tb-badge');
    if (badge) badge.textContent = effortLabel(st.effort);

    box.classList.toggle('run', !!st.running);
  }
  let scrubbingThink = false;
  let cachedSliderRect = null;

  function calculateEffortIndex(ratio, currentIdx, total) {
    if (total <= 1) return 0;
    const raw = ratio * (total - 1);
    const candidate = Math.round(raw);
    if (currentIdx >= 0 && currentIdx < total && candidate !== currentIdx) {
      const boundary = (currentIdx + candidate) / 2;
      // histerezis eşiği: kaydırırken adımlar arasında gidip gelmeyi (salınım / jitter) önler
      if (Math.abs(raw - boundary) < 0.14) {
        return currentIdx;
      }
    }
    return Math.min(total - 1, Math.max(0, candidate));
  }

  function scrubEffort(clientX, isInitial = false) {
    const e = engineById(st.engine);
    if (!e || !e.efforts.length) return;
    const box = $('#think');
    const slider = box.querySelector('.tb-slider') || box;
    const rect = cachedSliderRect || slider.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const clampedX = Math.max(0, Math.min(clientX - rect.left, rect.width));
    const ratio = clampedX / rect.width;
    const total = e.efforts.length;
    const curIdx = Math.max(0, e.efforts.indexOf(st.effort));
    const idx = isInitial
      ? Math.min(total - 1, Math.max(0, Math.round(ratio * (total - 1))))
      : calculateEffortIndex(ratio, curIdx, total);
    const targetEffort = e.efforts[idx];
    if (st.effort !== targetEffort) {
      st.effort = targetEffort;
      saveSettings();
      renderThink();
    }
  }

  function initThinkScrub() {
    const box = $('#think');
    box.addEventListener('pointerdown', (ev) => {
      if (ev.button !== 0) return;
      const e = engineById(st.engine);
      if (!e || !e.efforts.length) return;
      scrubbingThink = true;
      box.classList.add('scrubbing');
      const slider = box.querySelector('.tb-slider') || box;
      cachedSliderRect = slider.getBoundingClientRect();
      try { box.setPointerCapture(ev.pointerId); } catch {}
      scrubEffort(ev.clientX, true);
    });
    box.addEventListener('pointermove', (ev) => {
      if (!scrubbingThink) return;
      scrubEffort(ev.clientX, false);
    });
    const stopScrub = (ev) => {
      if (!scrubbingThink) return;
      scrubbingThink = false;
      cachedSliderRect = null;
      box.classList.remove('scrubbing');
      try { box.releasePointerCapture(ev.pointerId); } catch {}
      saveSettings();
    };
    box.addEventListener('pointerup', stopScrub);
    box.addEventListener('pointercancel', stopScrub);
    box.addEventListener('wheel', (ev) => {
      const e = engineById(st.engine);
      if (!e || !e.efforts.length) return;
      ev.preventDefault();
      const dir = ev.deltaY < 0 ? 1 : -1;
      const curIdx = Math.max(0, e.efforts.indexOf(st.effort));
      const nextIdx = Math.min(e.efforts.length - 1, Math.max(0, curIdx + dir));
      if (nextIdx !== curIdx) {
        st.effort = e.efforts[nextIdx];
        saveSettings();
        refreshControls();
      }
    }, { passive: false });
  }
  function thinkKey(ev) {
    const e = engineById(st.engine); const d = ev.key === 'ArrowRight' || ev.key === 'ArrowUp' ? 1 : ev.key === 'ArrowLeft' || ev.key === 'ArrowDown' ? -1 : 0;
    if (!d) return; ev.preventDefault();
    const cur = e.efforts.indexOf(st.effort);
    const i = Math.min(e.efforts.length - 1, Math.max(0, (cur >= 0 ? cur : 0) + d));
    st.effort = e.efforts[i]; saveSettings(); refreshControls(); $('#think').focus();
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
  function placeMenu(menu) {
    const c = $('#composer').getBoundingClientRect();
    const above = c.top - 12, below = innerHeight - c.bottom - 12;
    const up = above >= 320 || above >= below;
    menu.classList.toggle('up', up); menu.classList.toggle('down', !up);
    menu.style.maxHeight = Math.max(160, Math.floor((up ? above : below) - 8)) + 'px';
  }
  function openAttachMenu() {
    const m = $('#attachMenu');
    if (!m.hidden) { m.hidden = true; return; }
    closeMenus();
    m.hidden = false;
    placeMenu(m);
  }
  function closeMenus() { $('#modelMenu').hidden = true; $('#projectMenu').hidden = true; $('#attachMenu').hidden = true; hideSlash(); }
  function pick(engineId, modelId) {
    const e = engineById(engineId); st.engine = engineId; st.model = modelId;
    if (!e.efforts.includes(st.effort)) st.effort = e.efforts.includes('medium') ? 'medium' : e.efforts[0] || '';
    if (!e.write) st.mode = 'read';
    st.team = ''; saveSettings(); refreshControls(); openModelMenu(true);
  }
  function openModelMenu(keep) {
    const menu = $('#modelMenu');
    if (!keep && !menu.hidden) { menu.hidden = true; return; }
    const keepScroll = menu.scrollTop;
    $('#projectMenu').hidden = true; hideSlash(); menu.replaceChildren();
    const ab = el('button', 'item auto'); ab.type = 'button'; ab.setAttribute('role', 'option');
    const ad = el('span', 'dot'); ad.style.setProperty('--c', 'var(--accent)');
    const at = el('span'); at.append(el('div', 't', t('team.auto')), el('div', 's', t('team.autoSub')));
    const ack = el('span', 'check'); if (st.team === 'auto') ack.innerHTML = ICON.check;
    ab.append(ad, at, ack); ab.onclick = () => { st.team = 'auto'; saveSettings(); refreshControls(); openModelMenu(true); }; menu.appendChild(ab);
    // takım başlıkları (renk noktalı): turuncu, mavi, kırmızı, siyah
    const groups = (st.cfg.teams || []).map((tm) => ({ tm, list: st.cfg.engines.filter((x) => x.team === tm.id) })).filter((g) => g.list.length);
    groups.forEach(({ tm, list }) => {
      const th = el('div', 'mgroup team'); const td = el('span', 'dot'); td.style.setProperty('--c', tm.color); th.append(td, document.createTextNode(t(tm.labelKey))); menu.appendChild(th);
      list.forEach((e) => {
      e.models.forEach((m) => {
        const blocked = !e.installed ? t('status.notInstalled') : e.limitedUntil ? t('status.limited') : '';
        const b = el('button', 'item'); b.type = 'button'; b.disabled = !!blocked; b.setAttribute('role', 'option');
        const dot = el('span', 'dot'); dot.style.setProperty('--c', e.color);
        const txt = el('span'); txt.append(el('div', 't', m.label), el('div', 's', t(m.sub)));
        if (blocked) txt.appendChild(el('div', 'b', blocked));
        const ck = el('span', 'check'); if (st.team !== 'auto' && e.id === st.engine && m.id === st.model) ck.innerHTML = ICON.check;
        b.append(dot, txt, ck); b.onclick = () => pick(e.id, m.id); menu.appendChild(b);
      });
      });
    });
    menu.hidden = false; placeMenu(menu); menu.scrollTop = keepScroll;
  }
  function openProjectMenu() {
    const menu = $('#projectMenu');
    if (!menu.hidden) { menu.hidden = true; return; }
    $('#modelMenu').hidden = true; hideSlash(); menu.replaceChildren();
    st.cfg.projects.forEach((p) => {
      const b = el('button', 'item'); b.type = 'button';
      const ic = el('span', 'ico'); ic.innerHTML = ICON.folder;
      const txt = el('span'); txt.append(el('div', 't', p.name), el('div', 's', p.path));
      const ck = el('span', 'check'); if (p.path === st.cwd) ck.innerHTML = ICON.check;
      b.append(ic, txt, ck); b.onclick = () => { st.cwd = p.path; saveSettings(); refreshControls(); closeMenus(); };
      if (p.custom) { // elle eklenen klasör: listeden çıkarılabilir (diskteki klasöre dokunulmaz)
        const x = el('span', 'rm'); x.setAttribute('role', 'button'); x.title = t('project.remove'); x.innerHTML = ICON.x;
        x.onclick = async (ev) => { ev.stopPropagation(); try { await api('/api/folders/remove', { path: p.path }); await refreshConfig(); menu.hidden = true; openProjectMenu(); } catch { /* yoksay */ } };
        b.appendChild(x);
      }
      menu.appendChild(b);
    });
    if (st.cfg.remote) { menu.hidden = false; placeMenu(menu); return; } // klasör ekleme yalnızca yerel sayfada
    const add = el('button', 'item add'); add.type = 'button';
    const ai = el('span', 'ico'); ai.innerHTML = ICON.plus; add.append(ai, el('span', 't', t('project.add')));
    add.onclick = (ev) => {
      ev.stopPropagation();
      const input = el('input', 'addin'); input.type = 'text'; input.spellcheck = false; input.placeholder = t('project.addPlaceholder');
      const err = el('div', 'adderr');
      const row = el('div', 'addrow'); row.append(input, err); add.replaceWith(row); input.focus();
      input.onkeydown = async (e2) => {
        if (e2.key === 'Escape') { e2.stopPropagation(); menu.hidden = true; return; }
        if (e2.key !== 'Enter' || !input.value.trim()) return;
        try {
          const r = await api('/api/folders', { path: input.value.trim() });
          await refreshConfig(); st.cwd = r.path; saveSettings(); refreshControls(); closeMenus();
        } catch (e3) { err.textContent = e3.info ? apiMsg(e3) : String(e3.message || e3); }
      };
    };
    menu.appendChild(add);
    menu.hidden = false; placeMenu(menu);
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
  const cmdName = (c) => t('slashName.' + c.id);
  let slashIdx = 0, slashList = [];
  function hideSlash() { $('#slashMenu').hidden = true; slashList = []; }
  function updateSlash() {
    const v = $('#prompt').value;
    if (!/^\/[^\s]*$/.test(v)) { hideSlash(); return; }
    slashList = COMMANDS.filter((c) => cmdName(c).startsWith(v.toLowerCase()));
    if (!slashList.length) { hideSlash(); return; }
    slashIdx = Math.min(slashIdx, slashList.length - 1);
    const menu = $('#slashMenu'); menu.replaceChildren();
    slashList.forEach((c, i) => {
      const b = el('button', 'item' + (i === slashIdx ? ' sel' : '')); b.type = 'button';
      b.append(el('span', 't', cmdName(c)), el('span', 's', t('slash.' + c.id))); b.onclick = () => runSlash(c); menu.appendChild(b);
    });
    $('#modelMenu').hidden = true; $('#projectMenu').hidden = true; menu.hidden = false; placeMenu(menu);
  }
  function runSlash(c) { $('#prompt').value = ''; autosize(); hideSlash(); c.run(); }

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
    refreshSkinBtn(); refreshCupBtn(); refreshControls(); refreshSend(); refreshTheme(); renderEngineStatus(); renderCrumb(); renderHistory(); closeMenus();
    if (!st.running) renderThread();
  }

  // kahve fincanı: yalnızca Claude sohbetinde görünür; duman = istem önbelleği (prompt cache) hâlâ sıcak
  let cupFrame = 0;
  const cupOn = () => lsGet('obs-cup') !== '0'; // varsayılan: görünür
  function refreshCupBtn() {
    const b = $('#cupBtn'), label = t(cupOn() ? 'cup.hide' : 'cup.show');
    b.title = label; b.setAttribute('aria-label', label); b.setAttribute('aria-pressed', String(cupOn())); b.classList.toggle('off', !cupOn());
  }
  /** önbellek durumu (TAHMİN: son yanıt zamanına göre). Süre ObsCtx.CACHE_TTL_MS'tedir (web/context.js). Claude dışı motorda null. */
  function cacheInfo() {
    const lastBot = chat && [...chat.messages].reverse().find((m) => m.r === 'b');
    if (st.engine !== 'claude' || !lastBot || lastBot.engine !== 'claude') return null;
    const ttl = ObsCtx.CACHE_TTL_MS, now = Date.now(), busy = !!st.running;
    const state = ObsCup.stateOf(chat.updated, now, ttl, busy);
    const left = Math.max(0, Math.ceil((chat.updated + ttl - now) / 1000));
    return { state, busy, time: Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0') };
  }
  // fincan yazı kutusu alt çubuğunda (model rozetinin yanında); yalnızca motor Claude iken, üst çubukta yalnız aç/kapa anahtarı
  function refreshCup() {
    const cv = $('#cup'); const ci = cupOn() ? cacheInfo() : null;
    if (!ci) { cv.hidden = true; return; }
    cv.hidden = false; ObsCup.draw(cv, ci.state, cupFrame++);
    cv.title = ci.busy || ci.state === 'cold' ? '' : t('cup.tip', { time: ci.time });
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
      if (slashList.length && !$('#slashMenu').hidden) {
        if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); slashIdx = (slashIdx + (ev.key === 'ArrowDown' ? 1 : slashList.length - 1)) % slashList.length; updateSlash(); return; }
        if (ev.key === 'Enter' || ev.key === 'Tab') { ev.preventDefault(); runSlash(slashList[slashIdx]); return; }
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
