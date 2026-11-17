// @ts-mandatory: Tarayıcıda çalışan ve app.js'ten ayrıştırılmış monolit-karşıtı HUD Operasyon Panosu (Stream, Detail, Files, Tasks, Auto) modülü.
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

  function locale() {
    return (root.ObsI18n && typeof root.ObsI18n.current === 'function' ? root.ObsI18n.current() : 'tr');
  }

  function fmtTok(n) {
    var num = Number(n) || 0;
    if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M';
    if (num >= 1000) return (num / 1000).toFixed(1) + 'k';
    return String(num);
  }

  function lsGet(k) {
    try { return root.localStorage ? root.localStorage.getItem(k) : null; } catch (_e) { return null; }
  }

  function lsSet(k, v) {
    try { if (root.localStorage) root.localStorage.setItem(k, v); } catch (_e) {}
  }

  function getToken() {
    var meta = typeof document !== 'undefined' ? document.querySelector('meta[name="obs-token"]') : null;
    return (meta && meta.content) || (typeof root.TOKEN !== 'undefined' ? root.TOKEN : (root.sessionToken || ''));
  }

  // Sabitler ve Ajan Tanımları
  var DRAWER_AGENTS = [
    { id: 'agy', dot: '🔵', color: '#4c8dff', name: 'Antigravity', role: 'Sistem Mimarisi & Koordinasyon', aliases: ['agy', 'antigravity'] },
    { id: 'claude', dot: '🟠', color: '#ff8a3d', name: 'Claude Code', role: 'Ağır Kodlama, Test & Refactor', aliases: ['claude'] },
    { id: 'codex', dot: '🔴', color: '#ef5350', name: 'Codex CLI', role: 'Statik Güvenlik & Red-Team Denetimi', aliases: ['codex'] },
    { id: 'sentinel', dot: '🛡️', color: '#dc2626', name: 'Sentinel', role: 'Güvenlik & Red-Team Ajanı', aliases: ['sentinel', 'security'] },
    { id: 'opencode', dot: '⚫', color: '#8b949e', name: 'OpenCode', role: 'Toplu Veri Motoru & ETL', aliases: ['opencode'] },
    { id: 'commandcode', dot: '🟣', color: '#a371f7', name: 'CommandCode', role: 'Komut & CLI Otomasyonu', aliases: ['commandcode'] },
    { id: 'cline', dot: '🌐', color: '#0ea5e9', name: 'Cline', role: 'Web & API Orkestrasyonu', aliases: ['cline'] }
  ];

  var HUD_PANELS = {
    stream: '#hudStream',
    detail: '#hudDetail',
    files: '#hudFiles',
    tasks: '#hudTasks',
    auto: '#hudAuto',
    schedule: '#hudSchedule',
    quota: '#hudQuota'
  };

  var HUD_STATUS_RANK = { running: 0, pending: 1 };

  // Durum Değişkenleri
  var currentHudTab = 'stream';
  var currentHudAgent = '';
  var currentHudTask = '';
  var hudEvents = [];
  var hudHistoryAt = 0;
  var hudHistoryLoading = false;
  var hudSeen = new Set();
  var hudTaskCache = new Map();
  var hudSigs = { pills: '', stream: '', detail: '', files: '', tasks: '' };
  var hudDataCache = { at: -1, tasks: [], moves: [] };
  var taskNormCache = new WeakMap();
  var taskCwdCache = new WeakMap();
  var hudChatsAt = 0;
  var hudChats = [];
  var drawerTimer = 0;
  var autoData = null;

  var ctx = {
    getOfficeSim: function () { return typeof root.officeSim === 'function' ? root.officeSim() : (root.office || null); },
    isOfficeActive: function () { return typeof root.officeActive !== 'undefined' ? Boolean(root.officeActive) : true; },
    getServerTasks: function () { return Array.isArray(root.serverTasks) ? root.serverTasks : []; },
    getServerTasksLastFetch: function () { return Number(root.serverTasksLastFetch) || 0; },
    syncServerTasks: function (f) { return typeof root.syncServerTasks === 'function' ? root.syncServerTasks(f) : Promise.resolve([]); },
    copyText: function (text, btn) { return root.ObsMarkdown ? root.ObsMarkdown.copyText(text, btn) : (typeof root.copyText === 'function' ? root.copyText(text, btn) : null); },
    smartTitle: function (raw) { return root.ObsMarkdown ? root.ObsMarkdown.smartTitle(raw) : (typeof root.smartTitle === 'function' ? root.smartTitle(raw) : String(raw || '')); },
    humanizeTool: function (n, inp) { return typeof root.humanizeTool === 'function' ? root.humanizeTool(n, inp) : (n || ''); },
    api: function (u, opt) { return typeof root.api === 'function' ? root.api(u, opt) : fetch(u, opt).then(function (r) { return r.json(); }); },
    apiMsg: function (e) { return typeof root.apiMsg === 'function' ? root.apiMsg(e) : String(e && e.message ? e.message : e); },
    checkWorktreeConflicts: function (t, b) { if (typeof root.checkWorktreeConflicts === 'function') root.checkWorktreeConflicts(t, b); },
    acceptWorktree: function (t) { if (typeof root.acceptWorktree === 'function') root.acceptWorktree(t); },
    loadTermSession: function (s) { if (typeof root.loadTermSession === 'function') root.loadTermSession(s); },
    when: function (ts) { return typeof root.when === 'function' ? root.when(ts) : String(ts || ''); }
  };

  function setContext(newCtx) {
    if (newCtx && typeof newCtx === 'object') {
      Object.assign(ctx, newCtx);
    }
  }

  function shortAgentName(def) {
    return String(def.name || def.id || 'Ajan').replace(/ Code$/, '').replace(/ CLI$/, '');
  }

  function agentDefFor(agentId) {
    var sim = ctx.getOfficeSim();
    var actor = sim && sim.state && sim.state.actors ? sim.state.actors[agentId] : null;
    if (actor) {
      var provider = agentDefFor(actor.providerId);
      return Object.assign({}, provider, {
        id: actor.id,
        actor: actor,
        name: provider.name + ' #' + actor.id.slice(6),
        role: (actor.parentTaskId ? t('office.subagent') + ' · ' : '') + (actor.sessionId || t('office.pendingSession'))
      });
    }
    var id = String(agentId || '').toLowerCase();
    return DRAWER_AGENTS.find(function (d) { return d.id === id || (d.aliases || []).includes(id); }) ||
      { id: id || '?', dot: '⚪', color: '#8b949e', name: agentId || 'Ajan', role: '', aliases: [id] };
  }

  function agentAliases(def) {
    return [def.id].concat(def.aliases || []);
  }

  function agentById(id) {
    return DRAWER_AGENTS.find(function (d) { return d.id === id; }) || null;
  }

  function toMs(v) {
    var n = Number(v);
    if (!Number.isFinite(n) || n <= 0) return 0;
    return n < 1e12 ? Math.round(n * 1000) : n;
  }

  function toTools(raw) {
    var rows = raw;
    if (typeof rows === 'string') { try { rows = JSON.parse(rows); } catch (_e) { rows = []; } }
    if (!Array.isArray(rows)) return [];
    return rows.map(function (x, i) {
      var input = x && x.input;
      if (typeof input === 'string') { try { input = JSON.parse(input); } catch (_e) { input = { text: input }; } }
      if (!input || typeof input !== 'object') input = {};
      return {
        id: String((x && (x.id !== undefined ? x.id : (x.toolUseId !== undefined ? x.toolUseId : x.tool_use_id))) !== undefined ? (x.id || x.toolUseId || x.tool_use_id) : i),
        name: String((x && (x.name || x.tool)) || 'tool'),
        input: input,
        at: toMs(x && (x.timestamp || x.at)),
        output: String((x && (x.output || x.result)) || '')
      };
    }).filter(function (x) { return x.name; });
  }

  function normTask(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var cached = taskNormCache.get(raw);
    if (cached) return cached;
    var usage = raw.usage && typeof raw.usage === 'object' ? raw.usage : {};
    var start = toMs(raw.startTime !== undefined ? raw.startTime : (raw.start_time !== undefined ? raw.start_time : raw.start));
    var end = toMs(raw.endTime !== undefined ? raw.endTime : (raw.end_time !== undefined ? raw.end_time : raw.end));
    var task = {
      id: String(raw.taskId !== undefined ? raw.taskId : (raw.task_id !== undefined ? raw.task_id : (raw.id || ''))),
      sessionId: String(raw.sessionId !== undefined ? raw.sessionId : (raw.session_id || '')),
      agent: String(raw.agent || '').toLowerCase(),
      status: String(raw.status || 'unknown').toLowerCase(),
      prompt: String(raw.prompt || ''),
      model: String(raw.model || ''),
      cwd: String(raw.cwd !== undefined ? raw.cwd : (raw.workingDir !== undefined ? raw.workingDir : (raw.working_dir || ''))),
      leaseId: String(raw.lease_id !== undefined ? raw.lease_id : (raw.leaseId || '')),
      leaseBranch: String(raw.lease_branch !== undefined ? raw.lease_branch : (raw.leaseBranch || '')),
      leaseWorktree: String(raw.lease_worktree !== undefined ? raw.lease_worktree : (raw.leaseWorktree || '')),
      start: start,
      end: end,
      duration: Number(raw.durationMs !== undefined ? raw.durationMs : (raw.duration_ms || 0)) || (end && start ? end - start : 0),
      tools: toTools(raw.toolsUsed !== undefined ? raw.toolsUsed : (raw.tools !== undefined ? raw.tools : (raw.tools_json || raw.toolsJson))),
      assistantText: String(raw.assistantText !== undefined ? raw.assistantText : (raw.assistant_text || '')),
      tokensIn: Number(usage.inputTokens !== undefined ? usage.inputTokens : (usage.input_tokens !== undefined ? usage.input_tokens : (raw.input_tokens || 0))) || 0,
      tokensOut: Number(usage.outputTokens !== undefined ? usage.outputTokens : (usage.output_tokens !== undefined ? usage.output_tokens : (raw.output_tokens || 0))) || 0,
      error: String(raw.error || '')
    };
    taskNormCache.set(raw, task);
    return task;
  }

  function hudTaskList() {
    var list = ctx.getServerTasks();
    return list.map(normTask).filter(Boolean).sort(function (a, b) {
      var ra = HUD_STATUS_RANK[a.status] !== undefined ? HUD_STATUS_RANK[a.status] : 2;
      var rb = HUD_STATUS_RANK[b.status] !== undefined ? HUD_STATUS_RANK[b.status] : 2;
      return ra !== rb ? ra - rb : b.start - a.start;
    });
  }

  function hudData() {
    var lastFetch = ctx.getServerTasksLastFetch();
    if (hudDataCache.at === lastFetch) return hudDataCache;
    var tasks = hudTaskList();
    hudDataCache.at = lastFetch;
    hudDataCache.tasks = tasks;
    hudDataCache.moves = collectFileMoves(tasks);
    return hudDataCache;
  }

  function clipText(text, max) {
    var s = String(text || '');
    return s.length > max ? s.slice(0, Math.max(0, max - 1)) + '…' : s;
  }

  function firstLine(text, max) {
    return clipText(String(text || '').split(/\r?\n/).find(function (l) { return l.trim(); }) || '', max || 160);
  }

  function splitPath(full) {
    var parts = String(full || '').replace(/[\\/]+$/, '').split(/[\\/]/).filter(Boolean);
    var name = parts.pop() || String(full || '');
    return { name: name, dir: parts.join(' / ') };
  }

  function dirOf(full) {
    var s = String(full || '');
    var i = Math.max(s.lastIndexOf('/'), s.lastIndexOf('\\'));
    return i > 2 ? s.slice(0, i) : '';
  }

  function hudClock(ts) {
    var d = new Date(Number(ts) || Date.now());
    var now = new Date();
    var same = d.toDateString() === now.toDateString();
    var time = d.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    return same ? time : d.toLocaleDateString(locale(), { day: '2-digit', month: 'short' }) + ' ' + time.slice(0, 5);
  }

  function hudWhen(ts) {
    if (!ts) return '—';
    return ctx.when(ts);
  }

  function prettyJson(value) {
    try { return clipText(JSON.stringify(value, null, 2), 2400); } catch (_e) { return clipText(String(value), 2400); }
  }

  function filePathsOf(tool) {
    var inp = tool && tool.input && typeof tool.input === 'object' ? tool.input : {};
    var out = [];
    var push = function (v) {
      if (typeof v !== 'string') return;
      var s = v.trim();
      if (!s || out.includes(s)) return;
      if (/^(https?|data):/i.test(s)) return;
      out.push(s);
    };
    ['file_path', 'filePath', 'path', 'Path', 'file', 'filename', 'target_file', 'target', 'absolute_path', 'notebook_path', 'uri'].forEach(function (k) { push(inp[k]); });
    if (inp.file && typeof inp.file === 'object') { push(inp.file.path); push(inp.file.file_path); }
    ['files', 'edits', 'patches'].forEach(function (k) {
      if (!Array.isArray(inp[k])) return;
      inp[k].forEach(function (x) {
        if (typeof x === 'string') push(x);
        else if (x && typeof x === 'object') { push(x.path); push(x.file_path); push(x.filePath); }
      });
    });
    var text = String(inp.patch || inp.diff || '');
    if (text) {
      var re = /^\+\+\+\s+(?:b\/)?(.+)$/gm;
      var m;
      while ((m = re.exec(text))) {
        var p = m[1].trim();
        if (p && p !== '/dev/null') push(p.replace(/^b\//, ''));
      }
    }
    return out;
  }

  function fileActionOf(tool) {
    var n = String((tool && tool.name) || '').toLowerCase();
    if (/write|edit|patch|apply|create|replace|delete|move|mkdir|notebookedit|multiedit|str_replace/.test(n)) return 'write';
    if (/read|cat|view|grep|glob|search|find|list|open|lookup|fetch/.test(n)) return 'read';
    var inp = (tool && tool.input) || {};
    if ('old_string' in inp || 'new_string' in inp || 'content' in inp || 'edits' in inp) return 'write';
    return 'read';
  }

  function collectFileMoves(tasks) {
    var map = new Map();
    (tasks || []).forEach(function (task) {
      var def = agentDefFor(task.agent);
      task.tools.forEach(function (tool) {
        var at = tool.at || task.start;
        var action = fileActionOf(tool);
        filePathsOf(tool).forEach(function (p) {
          var key = action + '\u0000' + p;
          var prev = map.get(key);
          if (prev) {
            prev.count += 1;
            if (at >= prev.at) { prev.at = at; prev.task = task; prev.agent = def; }
          } else {
            map.set(key, { path: p, action: action, at: at, task: task, agent: def, count: 1 });
          }
        });
      });
    });
    return Array.from(map.values()).sort(function (a, b) { return b.at - a.at; });
  }

  function taskCwd(task) {
    if (!task) return '';
    var cached = taskCwdCache.get(task);
    if (cached !== undefined) return cached;
    var found = task.cwd || '';
    if (!found) {
      for (var i = task.tools.length - 1; i >= 0; i--) {
        var paths = filePathsOf(task.tools[i]);
        if (paths.length && /[\\/]/.test(paths[0])) { found = dirOf(paths[0]); break; }
      }
    }
    if (!found) {
      var now = Date.now();
      if (now - hudChatsAt > 3000) {
        hudChatsAt = now;
        try { hudChats = root.ObsStore ? root.ObsStore.list() : []; } catch (_e) { hudChats = []; }
      }
      for (var cIdx = 0; cIdx < hudChats.length; cIdx++) {
        var c = hudChats[cIdx];
        if (task.sessionId && c.session && String(c.session.id) === task.sessionId && c.session.cwd) { found = c.session.cwd; break; }
        var msgs = c.messages || [];
        for (var mIdx = 0; mIdx < msgs.length; mIdx++) {
          var m = msgs[mIdx];
          if (!m.cwd) continue;
          if (m.taskId && String(m.taskId) === task.id) { found = m.cwd; break; }
        }
        if (found) break;
      }
    }
    if (!found && root.st && root.st.cfg) {
      var e = typeof root.engineById === 'function' ? root.engineById(root.st.engine) : null;
      if (e && agentAliases(agentDefFor(e.id)).includes(task.agent) && root.st.cwd) found = root.st.cwd;
    }
    taskCwdCache.set(task, found);
    return found;
  }

  function agentSnapshot(def) {
    var aliases = agentAliases(def);
    var tasks = hudData().tasks.filter(function (t) {
      return def.actor ? def.actor.taskIds && def.actor.taskIds.has(t.id) : aliases.includes(t.agent);
    });
    var ordered = tasks.slice().sort(function (a, b) { return b.start - a.start; });
    var active = tasks.find(function (t) { return t.status === 'running' || t.status === 'pending'; }) || null;
    var last = active || ordered[0] || null;
    var lastTool = last && last.tools.length ? last.tools[last.tools.length - 1] : null;
    var status = 'idle';
    var statusText = 'Boşta';
    if (active) {
      status = active.status === 'running' ? 'active' : 'queued';
      statusText = active.status === 'running' ? 'Çalışıyor' : 'Sırada';
    } else if (last && last.status === 'failed') {
      status = 'failed';
      statusText = 'Hatalı';
    } else if (last && last.status === 'cancelled') {
      status = 'idle';
      statusText = 'İptal';
    } else if (last && last.status === 'completed') {
      status = 'idle';
      statusText = 'Hazır';
    }
    var action = lastTool
      ? ctx.humanizeTool(lastTool.name, lastTool.input)
      : (last && last.prompt ? ctx.smartTitle(last.prompt) : 'Henüz kayıt yok');

    return {
      def: def,
      tasks: tasks,
      ordered: ordered,
      active: active,
      last: last,
      lastTool: lastTool,
      status: status,
      statusText: statusText,
      action: action,
      cwd: taskCwd(last),
      tin: tasks.reduce(function (n, t) { return n + t.tokensIn; }, 0),
      tout: tasks.reduce(function (n, t) { return n + t.tokensOut; }, 0),
      updated: active ? Date.now() : (last ? (last.end || last.start) : 0)
    };
  }

  function ensureHudAgent() {
    var sim = ctx.getOfficeSim();
    if (sim && sim.state && sim.state.actors && sim.state.actors[currentHudAgent]) return currentHudAgent;
    currentHudAgent = sim && sim.state && sim.state.order
      ? (sim.state.order.find(function (id) {
          return !['idle', 'done', 'failed'].includes(sim.state.actors[id].mode);
        }) || sim.state.order[0] || '')
      : '';
    currentHudTask = '';
    return currentHudAgent;
  }

  function focusHudAgent(id, taskId) {
    taskId = taskId || '';
    var sim = ctx.getOfficeSim();
    if (!sim || !sim.state || !sim.state.actors || !sim.state.actors[id]) return;
    currentHudAgent = id;
    currentHudTask = taskId;
    if (typeof sim.select === 'function') sim.select(id);
    currentHudTab = 'detail';
    lsSet('obs-hud-tab', currentHudTab);
    if (ctx.isOfficeActive()) renderDrawer();
  }

  function focusHudTask(taskId) {
    var sim = ctx.getOfficeSim();
    var task = sim && sim.state && sim.state.registry && sim.state.registry.tasks
      ? sim.state.registry.tasks.get(taskId)
      : null;
    if (task) focusHudAgent(task.actorId, taskId);
  }

  function selectedActorEvents() {
    var sim = ctx.getOfficeSim();
    var actor = sim && sim.state && sim.state.actors ? sim.state.actors[currentHudAgent] : null;
    return actor && actor.taskIds
      ? hudEvents.filter(function (ev) { return actor.taskIds.has(ev.taskId); })
      : hudEvents;
  }

  function switchHudTab(tab) {
    currentHudTab = HUD_PANELS[tab] ? tab : 'stream';
    lsSet('obs-hud-tab', currentHudTab);
    if (ctx.isOfficeActive()) renderDrawer();
  }

  function initHud() {
    if (typeof document === 'undefined') return;
    document.querySelectorAll('#hudTabs .hud-tab').forEach(function (b) {
      b.onclick = function () { switchHudTab(b.dataset.hudTab); };
    });
    var saved = lsGet('obs-hud-tab');
    if (saved && HUD_PANELS[saved]) currentHudTab = saved;
    syncHudTabs();
  }

  function syncHudTabs() {
    if (typeof document === 'undefined') return;
    document.querySelectorAll('#hudTabs .hud-tab').forEach(function (b) {
      var on = b.dataset.hudTab === currentHudTab;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', String(on));
    });
    Object.keys(HUD_PANELS).forEach(function (k) {
      var p = $(HUD_PANELS[k]);
      if (!p) return;
      var on = k === currentHudTab;
      p.hidden = !on;
      p.classList.toggle('active', on);
    });
  }

  // Olay Kancaları
  function eventHookOf(type) {
    var map = {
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
      var denied = data && (data.allowed === false || data.approved === false || /deny|denied|reject|block/i.test(String(data.decision || data.outcome || '')));
      return denied ? 'warn' : 'ok';
    }
    if (type === 'task.completed') return 'ok';
    if (type === 'task.cancelled') return 'warn';
    if (type === 'tool.invoked') return 'pre';
    return 'start';
  }

  function normalizeHudEvent(raw) {
    if (!raw || !raw.type) return null;
    var type = String(raw.type);
    if (type === 'message.delta' || type === 'usage.updated') return null;
    var data = raw.data && typeof raw.data === 'object' ? raw.data : {};
    var agent = String(raw.agent || '').toLowerCase();
    var taskId = String(raw.taskId || '');
    var ts = toMs(raw.timestamp) || Date.now();
    var summary = '';
    var meta = '';

    if (type === 'tool.invoked') {
      var name = data.name || data.tool || 'Araç';
      summary = ctx.humanizeTool(name, data.input);
      meta = [name, filePathsOf({ name: name, input: data.input || {} }).map(function (p) { return splitPath(p).name; })[0] || ''].filter(Boolean).join(' · ');
    } else if (type === 'tool.completed') {
      var tName = data.name || 'Araç';
      var bad = data.isError || data.error || (data.exitCode !== undefined && Number(data.exitCode) !== 0);
      summary = bad ? 'Araç hatası: ' + tName : tName + ' tamamlandı';
      meta = firstLine(data.output || data.result || data.error || '', 120);
    } else if (type === 'tool.blocked') {
      summary = data.name ? data.name + ' engellendi' : 'Araç engellendi';
      meta = firstLine(data.reason || data.error || '', 120);
    } else if (type === 'task.started') {
      summary = ctx.smartTitle(data.prompt || '') || 'Görev başladı';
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
      summary = ctx.humanizeTool(data.tool || 'Onay', data.input) || 'Onay isteniyor';
      meta = firstLine(data.summary || data.command || data.description || '', 120) || 'Onay bekliyor';
    } else if (type === 'permission.resolved') {
      var approved = !(data.allowed === false || data.approved === false || /deny|denied|reject|block/i.test(String(data.decision || data.outcome || '')));
      summary = approved ? 'Onay verildi' : 'Onay reddedildi';
      meta = data.tool ? String(data.tool) : '';
    } else if (type === 'turn.started') {
      summary = 'Yeni tur başladı';
      meta = data.model ? String(data.model) : '';
    } else {
      summary = type;
      meta = '';
    }

    var key = raw.id ? String(raw.id) : [taskId, type, ts, agent, summary].join('|');
    return {
      key: key,
      id: raw.id ? String(raw.id) : '',
      taskId: taskId,
      agent: agent,
      type: type,
      hook: eventHookOf(type),
      tone: eventToneOf(type, data),
      ts: ts,
      data: data,
      summary: summary,
      meta: meta
    };
  }

  function pushHudEvent(raw) {
    var ev = normalizeHudEvent(raw);
    if (!ev) return;
    if (hudSeen.has(ev.key)) return;
    hudSeen.add(ev.key);
    hudEvents.unshift(ev);
    if (hudEvents.length > 260) hudEvents.length = 260;
  }

  function synthesizeHudEvents() {
    var tasks = hudTaskList();
    var rows = [];
    tasks.slice(0, 15).forEach(function (t) {
      if (t.start) rows.push({ id: 'syn:start:' + t.id, type: 'task.started', taskId: t.id, agent: t.agent, timestamp: t.start, data: { prompt: t.prompt, model: t.model, cwd: t.cwd } });
      t.tools.forEach(function (tool) {
        rows.push({ id: 'syn:tool:' + t.id + ':' + tool.id, type: 'tool.invoked', taskId: t.id, agent: t.agent, timestamp: tool.at || t.start, data: { name: tool.name, input: tool.input } });
        if (tool.output) rows.push({ id: 'syn:done:' + t.id + ':' + tool.id, type: 'tool.completed', taskId: t.id, agent: t.agent, timestamp: tool.at || t.start, data: { name: tool.name, output: tool.output } });
      });
      if (t.status === 'completed' && t.end) rows.push({ id: 'syn:end:' + t.id, type: 'task.completed', taskId: t.id, agent: t.agent, timestamp: t.end, data: { result: t.assistantText } });
      else if (t.status === 'failed' && t.end) rows.push({ id: 'syn:fail:' + t.id, type: 'task.failed', taskId: t.id, agent: t.agent, timestamp: t.end, data: { error: t.error } });
    });
    rows.sort(function (a, b) { return (a.timestamp || 0) - (b.timestamp || 0); }).forEach(pushHudEvent);
  }

  async function hydrateHudEvents(force) {
    var now = Date.now();
    if (!force && (hudHistoryLoading || now - hudHistoryAt < 5000)) return;
    hudHistoryLoading = true;
    try {
      var h = await fetch('/events/head');
      var last = 0;
      if (h.ok) {
        try { var j = await h.json(); last = Number(j.lastSeq) || 0; } catch (_e) { /* gövde yok */ }
        var since = Math.max(0, last - 700);
        var res = await fetch('/events?since=' + since);
        if (res.ok) {
          var rows = await res.json();
          if (Array.isArray(rows) && rows.length) {
            hudEvents = hudEvents.filter(function (e) { return !e.key.startsWith('syn:'); });
            rows.slice(-500).forEach(pushHudEvent);
            var sim = ctx.getOfficeSim();
            if (sim && sim.state && sim.state.registry) {
              rows.forEach(function (ev) {
                if (sim.state.registry.tasks.has(ev.taskId)) sim.feed(ev);
              });
            }
          }
        }
      }
      if (!hudEvents.length) synthesizeHudEvents();
      hudHistoryAt = Date.now();
    } catch (_err) {
      /* çevrimdışı */
    } finally {
      hudHistoryLoading = false;
    }
    if (ctx.isOfficeActive()) renderDrawer();
  }

  function ensureTaskDetail(taskId, live) {
    if (!taskId) return null;
    var now = Date.now();
    var cached = hudTaskCache.get(taskId);
    if (cached && (cached.loading || (!live && !cached.error) || now - cached.at < 4000)) return cached;
    var entry = { loading: true, at: now, events: cached ? cached.events : [], error: false };
    hudTaskCache.set(taskId, entry);
    fetch('/tasks/' + encodeURIComponent(taskId))
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        if (!j) throw new Error('task detail');
        hudTaskCache.set(taskId, { loading: false, at: Date.now(), events: Array.isArray(j.events) ? j.events : [], error: false });
        if (ctx.isOfficeActive()) scheduleDrawer();
      })
      .catch(function () {
        hudTaskCache.set(taskId, { loading: false, at: Date.now(), events: cached ? cached.events : [], error: true });
        if (ctx.isOfficeActive()) scheduleDrawer();
      });
    return entry;
  }

  function toolResult(task, tool) {
    if (!task || !tool) return { output: '', error: false, waiting: false };
    var detail = hudTaskCache.get(task.id);
    var raw = (detail && detail.events) ? detail.events : [];
    var comps = raw.filter(function (e) { return e && e.type === 'tool.completed'; });
    var hit = null;
    if (tool.id) hit = comps.find(function (e) { return e.data && String(e.data.toolUseId !== undefined ? e.data.toolUseId : e.data.id) === String(tool.id); }) || null;
    if (!hit && tool.at) hit = comps.find(function (e) { return toMs(e.timestamp) >= tool.at; }) || null;
    if (!hit && tool.name) {
      for (var i = comps.length - 1; i >= 0; i--) {
        if (String((comps[i].data || {}).name || '').toLowerCase() === tool.name.toLowerCase()) { hit = comps[i]; break; }
      }
    }
    if (!hit && tool.id) {
      hit = hudEvents.find(function (e) {
        return e.type === 'tool.completed' && e.taskId === task.id &&
          String((e.data || {}).toolUseId !== undefined ? (e.data || {}).toolUseId : (e.data || {}).id) === String(tool.id);
      }) || null;
    }
    if (!hit && tool.name) {
      hit = hudEvents.find(function (e) {
        return e.type === 'tool.completed' && e.taskId === task.id &&
          String((e.data || {}).name || '').toLowerCase() === tool.name.toLowerCase();
      }) || null;
    }
    var d = (hit && hit.data) ? hit.data : {};
    var output = String(d.output !== undefined ? d.output : (d.result !== undefined ? d.result : (tool.output || '')));
    return {
      output: output,
      error: Boolean(d.isError || d.error || (d.exitCode !== undefined && Number(d.exitCode) !== 0)),
      waiting: task.status === 'running' && !hit && !output
    };
  }

  function hudEmpty(icon, title, desc) {
    var box = el('div', 'hud-empty');
    box.append(el('div', 'hud-empty-ico', icon), el('div', 'hud-empty-title', title), el('div', 'hud-empty-desc', desc));
    return box;
  }

  function statusChip(status) {
    var map = {
      running: ['running', 'Çalışıyor'],
      pending: ['queued', 'Sırada'],
      completed: ['ok', 'Tamamlandı'],
      failed: ['err', 'Hatalı'],
      cancelled: ['warn', 'İptal'],
      unknown: ['idle', 'Bilinmiyor']
    };
    var m = map[status] || map.unknown;
    return el('span', 'hud-chip ' + m[0], m[1]);
  }

  function updateHudTabCounts() {
    var data = hudData();
    var running = data.tasks.filter(function (x) { return x.status === 'running' || x.status === 'pending'; }).length;
    var stream = $('#tabStreamCount');
    if (stream) stream.textContent = hudEvents.length ? String(Math.min(hudEvents.length, 999)) : '';
    var files = $('#tabFilesCount');
    if (files) files.textContent = data.moves.length ? String(data.moves.length) : '';
    var tasks = $('#tabTasksCount');
    if (tasks) tasks.textContent = data.tasks.length ? (running ? running + '/' + data.tasks.length : String(data.tasks.length)) : '';
    var autoBadge = $('#tabAutoCount');
    if (autoBadge && autoData) autoBadge.textContent = String(autoData.completedCount) + '/' + String(autoData.total);
    var schedTasks = (root.ObsHudSchedule && root.ObsHudSchedule.getTasksData()) || [];
    var schedBadge = $('#tabScheduleCount');
    if (schedBadge) schedBadge.textContent = schedTasks.length ? String(schedTasks.length) : '';
  }

  function renderAgentPills() {
    var box = $('#agentPills');
    if (!box) return;
    var sim = ctx.getOfficeSim();
    var rows = (sim && sim.state && sim.state.order ? sim.state.order : []).map(function (id) {
      var def = agentDefFor(id);
      return { def: def, snap: agentSnapshot(def) };
    });
    var sig = rows.map(function (r) {
      return [r.def.id, r.snap.status, r.snap.statusText, r.snap.action, r.snap.cwd].join('~');
    }).join('|') + '#' + currentHudAgent;
    if (hudSigs.pills === sig && box.childElementCount) return;
    hudSigs.pills = sig;
    var frag = document.createDocumentFragment();
    rows.forEach(function (pair) {
      var def = pair.def;
      var snap = pair.snap;
      var pill = el('button', 'agent-pill ' + snap.status + (currentHudAgent === def.id ? ' on' : ''));
      pill.type = 'button';
      pill.dataset.actor = def.id;
      pill.setAttribute('role', 'tab');
      pill.setAttribute('aria-selected', String(currentHudAgent === def.id));
      pill.style.setProperty('--c', def.color);
      pill.title = def.name + ' · ' + snap.action + (snap.cwd ? '\n' + snap.cwd : '');
      var dot = el('span', 'pill-dot');
      var body = el('span', 'pill-body');
      body.append(el('span', 'pill-name', shortAgentName(def)), el('span', 'pill-action', snap.action || '—'));
      var state = el('span', 'pill-state', snap.status === 'active' ? 'CANLI' : (snap.status === 'failed' ? 'HATA' : (snap.status === 'queued' ? 'SIRA' : 'BOŞTA')));
      pill.append(dot, body, state);
      pill.onclick = function () { focusHudAgent(def.id); };
      frag.appendChild(pill);
    });
    box.replaceChildren(frag);
  }

  function hudEventRow(ev) {
    var def = agentDefFor(ev.agent);
    var row = el('button', 'hud-event-row tone-' + ev.tone);
    row.type = 'button';
    row.dataset.agent = ev.agent;
    var time = el('span', 'ev-time', hudClock(ev.ts));
    time.title = new Date(ev.ts).toLocaleString(locale());
    var who = el('span', 'ev-agent');
    who.style.setProperty('--c', def.color);
    who.append(el('span', 'ev-dot'), el('span', 'ev-agent-name', shortAgentName(def)));
    var hook = el('span', 'ev-hook ' + ev.tone, ev.hook);
    var body = el('span', 'ev-body');
    body.append(el('span', 'ev-sum', ev.summary || ev.type));
    if (ev.meta) body.append(el('span', 'ev-meta', ev.meta));
    row.append(time, who, hook, body);
    row.title = [def.name, ev.hook, ev.summary, ev.meta].filter(Boolean).join('\n');
    row.onclick = function () { focusHudTask(ev.taskId); };
    return row;
  }

  function renderHudStream() {
    var panel = $('#hudStream');
    if (!panel) return;
    if (!hudHistoryAt && !hudHistoryLoading) hydrateHudEvents();
    if (!hudEvents.length) synthesizeHudEvents();
    var events = selectedActorEvents();
    var sig = [events.length, events[0] ? events[0].key : '', currentHudAgent].join('|');
    if (hudSigs.stream === sig && panel.childElementCount) return;
    hudSigs.stream = sig;
    var keep = panel.scrollTop;
    panel.replaceChildren();
    var head = el('div', 'hud-section-head');
    var left = el('div', 'hud-section-title');
    left.append(el('span', 'hud-live-dot'), document.createTextNode('Canlı kanca akışı'));
    head.append(left, el('span', 'hud-section-note', events.length ? events.length + ' olay · en yeni üstte' : ''));
    panel.appendChild(head);
    if (!events.length) {
      panel.appendChild(hudEmpty('⚡', 'Henüz kanca olayı yok', 'Bir ajan çalıştığında PreToolUse / PostToolUse olayları burada gerçek zamanlı görünür.'));
    } else {
      events.slice(0, 140).forEach(function (ev) { panel.appendChild(hudEventRow(ev)); });
    }
    panel.scrollTop = keep;
  }

  function renderHudDetail() {
    var panel = $('#hudDetail');
    if (!panel) return;
    ensureHudAgent();
    var def = agentDefFor(currentHudAgent);
    var snap = agentSnapshot(def);
    var task = snap.tasks.find(function (t) { return t.id === currentHudTask; }) || snap.active || snap.last;
    var detail = task ? ensureTaskDetail(task.id, task.status === 'running' || task.status === 'pending') : null;
    var sig = [def.id, task ? task.id : '', task ? task.status : '', task ? task.tools.length : 0, task ? task.prompt.length : 0,
      snap.cwd, snap.lastTool ? snap.lastTool.id + '@' + snap.lastTool.at : '', detail ? detail.at : 0, detail && detail.events ? detail.events.length : 0].join('|');
    if (hudSigs.detail === sig && panel.childElementCount) return;
    hudSigs.detail = sig;
    var openIn = panel.querySelector('details.hud-in') ? panel.querySelector('details.hud-in').open : true;
    var openOut = panel.querySelector('details.hud-out') ? panel.querySelector('details.hud-out').open : true;
    var keep = panel.scrollTop;
    panel.replaceChildren();

    var head = el('div', 'hud-agent-head');
    var idBox = el('div', 'hud-agent-id');
    var dot = el('span', 'pill-dot');
    dot.style.setProperty('--c', def.color);
    var titleBox = el('div', '');
    titleBox.append(el('div', 'hud-agent-name', def.name), el('div', 'hud-agent-role', def.role || ''));
    idBox.append(dot, titleBox);
    var state = el('span', 'hud-chip ' + snap.status, snap.statusText);
    head.append(idBox, state);
    panel.appendChild(head);

    if (!task) {
      panel.appendChild(hudEmpty('💻', 'Bu ajan için kayıt yok', 'Ajan bir görev çalıştırdığında istem, dizin ve son araç burada görünür.'));
      panel.scrollTop = keep;
      return;
    }

    var promptBlock = el('div', 'hud-block');
    var promptHead = el('div', 'hud-block-head');
    promptHead.append(el('span', 'hud-block-title', task.status === 'running' ? 'Aktif istem' : 'Son istem'), statusChip(task.status));
    promptBlock.appendChild(promptHead);
    promptBlock.appendChild(el('div', 'hud-prompt', clipText(task.prompt || '—', 1600)));
    panel.appendChild(promptBlock);

    var cwdBlock = el('div', 'hud-block');
    var cwdHead = el('div', 'hud-block-head');
    cwdHead.append(el('span', 'hud-block-title', 'Çalışma dizini'));
    cwdBlock.appendChild(cwdHead);
    if (snap.cwd) {
      var cwdBtn = el('button', 'hud-cwd');
      cwdBtn.type = 'button';
      cwdBtn.title = snap.cwd + ' · kopyala';
      var cwdText = el('span', 'hud-cwd-text', snap.cwd);
      var cwdHint = el('span', 'hud-copy-hint', 'kopyala');
      cwdBtn.append(el('span', 'hud-cwd-ico', '📂'), cwdText, cwdHint);
      cwdBtn.onclick = function () { ctx.copyText(snap.cwd, cwdHint); };
      cwdBlock.appendChild(cwdBtn);
    } else {
      cwdBlock.appendChild(el('div', 'hud-muted', 'Dizin bilgisi kayıtlı değil.'));
    }
    panel.appendChild(cwdBlock);

    if (task.leaseBranch || task.leaseWorktree) {
      var isoBlock = el('div', 'hud-block');
      var isoHead = el('div', 'hud-block-head');
      isoHead.append(el('span', 'hud-block-title', 'İzole çalışma'));
      isoBlock.appendChild(isoHead);
      if (task.leaseBranch) isoBlock.appendChild(el('div', 'hud-muted', 'Dal: ' + task.leaseBranch));
      if (task.leaseWorktree) {
        var wtBtn = el('button', 'hud-cwd');
        wtBtn.type = 'button';
        wtBtn.title = task.leaseWorktree + ' · kopyala';
        var wtHint = el('span', 'hud-copy-hint', 'kopyala');
        wtBtn.append(el('span', 'hud-cwd-ico', '🌿'), el('span', 'hud-cwd-text', task.leaseWorktree), wtHint);
        wtBtn.onclick = function () { ctx.copyText(task.leaseWorktree, wtHint); };
        isoBlock.appendChild(wtBtn);
      }
      if (task.leaseBranch) {
        var acceptBtn = el('button', 'hud-btn', 'Kabul et');
        acceptBtn.type = 'button';
        acceptBtn.onclick = function () { ctx.acceptWorktree(task); };
        isoBlock.appendChild(acceptBtn);

        var checkBtn = el('button', 'hud-btn', t('lease.checkConflicts'));
        checkBtn.type = 'button';
        checkBtn.onclick = function () { ctx.checkWorktreeConflicts(task, checkBtn); };
        isoBlock.appendChild(checkBtn);
      }
      panel.appendChild(isoBlock);
    }

    var toolBlock = el('div', 'hud-block');
    var toolHead = el('div', 'hud-block-head');
    toolHead.append(el('span', 'hud-block-title', 'Son araç'));
    if (snap.lastTool) toolHead.append(el('span', 'hud-chip tool', snap.lastTool.name));
    toolBlock.appendChild(toolHead);
    if (snap.lastTool) {
      var tool = snap.lastTool;
      var res = toolResult(task, tool);
      toolBlock.appendChild(el('div', 'hud-tool-summary', ctx.humanizeTool(tool.name, tool.input)));
      var inDet = el('details', 'hud-in'); inDet.open = openIn;
      inDet.appendChild(el('summary', '', 'Girdi'));
      inDet.appendChild(el('pre', 'hud-pre', prettyJson(tool.input || {})));
      var outDet = el('details', 'hud-out'); outDet.open = openOut;
      outDet.appendChild(el('summary', '', res.error ? 'Çıktı · hata' : 'Çıktı'));
      var outText = res.output ? clipText(res.output, 3000) : (res.waiting ? 'Çıktı bekleniyor…' : 'Bu araç için çıktı kaydı yok.');
      outDet.appendChild(el('pre', 'hud-pre' + (res.error ? ' err' : ''), outText));
      toolBlock.append(inDet, outDet);
      if (detail && detail.loading) toolBlock.appendChild(el('div', 'hud-muted', 'Kanca ayrıntıları yükleniyor…'));
      else if (detail && detail.error) toolBlock.appendChild(el('div', 'hud-muted', 'Kanca ayrıntıları yüklenemedi; canlı akış kullanılıyor.'));
    } else {
      toolBlock.appendChild(el('div', 'hud-muted', 'Bu görevde araç çağrısı yok.'));
    }
    panel.appendChild(toolBlock);

    var durStr = root.ObsRunCard ? root.ObsRunCard.dur(task.duration || (task.end && task.start ? task.end - task.start : 0)) : String(task.duration || 0);
    var foot = el('div', 'hud-detail-foot');
    foot.append(
      el('span', '', 'Görev ' + clipText(task.id, 14)),
      el('span', '', task.model || 'model yok'),
      el('span', '', durStr),
      el('span', '', fmtTok(task.tokensIn) + ' giriş · ' + fmtTok(task.tokensOut) + ' çıkış')
    );
    panel.appendChild(foot);

    if (def.actor && def.actor.sessionId) {
      var sessionButton = el('button', 'hud-cwd', t('office.openSession'));
      sessionButton.type = 'button';
      sessionButton.onclick = function () {
        ctx.loadTermSession({ id: def.actor.sessionId, agent: def.actor.providerId, title: task.prompt, start: task.start, model: task.model });
      };
      panel.appendChild(sessionButton);

      var termButton = el('button', 'hud-cwd', t('office.openTerminal'));
      termButton.type = 'button';
      termButton.title = t('office.openTerminalHint');
      var termLabel = termButton.textContent;
      termButton.onclick = function () {
        termButton.disabled = true;
        ctx.api('/api/session/terminal', { sessionId: def.actor.sessionId, agent: def.actor.providerId || '', cwd: def.actor.cwd || '' })
          .then(function (r) { termButton.textContent = r.attached ? t('office.openTerminalDone') : t('office.openTerminalShell'); })
          .catch(function (err) { termButton.textContent = ctx.apiMsg(err); })
          .finally(function () { termButton.disabled = false; setTimeout(function () { termButton.textContent = termLabel; }, 4000); });
      };
      panel.appendChild(termButton);

      var ptyButton = el('button', 'hud-cwd', t('office.openBrowserTerminal'));
      ptyButton.type = 'button';
      ptyButton.title = t('office.openBrowserTerminalHint');
      ptyButton.onclick = function () {
        if (!root.ObsTerminal) return;
        ptyButton.disabled = true;
        root.ObsTerminal.open({
          agent: def.actor.providerId || '',
          sessionId: def.actor.sessionId,
          cwd: def.actor.cwd || '',
          title: def.actor.providerId || 'terminal'
        }).catch(function (err) {
          ptyButton.textContent = ctx.apiMsg(err);
          setTimeout(function () { ptyButton.textContent = t('office.openBrowserTerminal'); }, 4000);
        }).finally(function () { ptyButton.disabled = false; });
      };
      panel.appendChild(ptyButton);
    }

    var consoleBlock = el('div', 'hud-block');
    consoleBlock.appendChild(el('div', 'hud-block-title', t('office.console')));
    var log = el('pre', 'hud-json');
    log.textContent = (detail && detail.events || []).slice(-60).map(function (event) {
      var data = event.data || {};
      return event.type + ' ' + clipText(String(data.text || data.output || data.error || data.name || ''), 500);
    }).join('\n');
    consoleBlock.appendChild(log);
    panel.appendChild(consoleBlock);
    panel.scrollTop = keep;
  }

  function renderHudFiles() {
    var panel = $('#hudFiles');
    if (!panel) return;
    var moves = hudData().moves;
    var sig = [moves.length, moves.slice(0, 12).map(function (m) { return m.action + m.path + m.count + m.at; }).join('|')].join('||');
    if (hudSigs.files === sig && panel.childElementCount) return;
    hudSigs.files = sig;
    var keep = panel.scrollTop;
    panel.replaceChildren();
    var reads = moves.filter(function (m) { return m.action === 'read'; }).length;
    var writes = moves.filter(function (m) { return m.action === 'write'; }).length;
    var head = el('div', 'hud-section-head');
    var left = el('div', 'hud-section-title', 'Dosya hareketleri');
    var stats = el('div', 'hud-file-stats');
    stats.append(el('span', 'file-tag read', '📖 ' + reads + ' okundu'), el('span', 'file-tag write', '✏️ ' + writes + ' düzenlendi'));
    head.append(left, stats);
    panel.appendChild(head);
    if (!moves.length) {
      panel.appendChild(hudEmpty('📁', 'Henüz dosya hareketi yok', 'Ajanlar dosya okuduğunda veya düzenlediğinde yolları burada listelenir.'));
    } else {
      moves.slice(0, 80).forEach(function (m) {
        var row = el('button', 'hud-file-row');
        row.type = 'button';
        row.title = 'Yolu kopyala: ' + m.path;
        var parts = splitPath(m.path);
        var tag = el('span', 'file-tag ' + m.action, m.action === 'write' ? '✏️ Düzenlendi' : '📖 Okundu');
        var main = el('span', 'file-main');
        main.append(el('span', 'file-name', parts.name), el('span', 'file-path', parts.dir || m.path));
        var who = el('span', 'file-agent');
        var fdot = el('span', 'ev-dot');
        fdot.style.setProperty('--c', m.agent.color);
        who.append(fdot, el('span', '', shortAgentName(m.agent)));
        if (m.count > 1) who.appendChild(el('span', 'file-count', '×' + m.count));
        var hint = el('span', 'file-copy', 'kopyala');
        row.append(tag, main, who, hint);
        row.onclick = function () { ctx.copyText(m.path, hint); };
        panel.appendChild(row);
      });
    }
    panel.scrollTop = keep;
  }

  function renderHudTasks() {
    var panel = $('#hudTasks');
    if (!panel) return;
    var tasks = hudData().tasks;
    var running = tasks.filter(function (x) { return x.status === 'running' || x.status === 'pending'; }).length;
    var sig = [tasks.length, running, tasks.slice(0, 12).map(function (t) { return t.id + t.status; }).join('|')].join('||');
    if (hudSigs.tasks === sig && panel.childElementCount) return;
    hudSigs.tasks = sig;
    var keep = panel.scrollTop;
    panel.replaceChildren();
    var head = el('div', 'hud-section-head');
    var left = el('div', 'hud-section-title', 'Görevler ve kararlar');
    var totalTokens = tasks.reduce(function (n, task) { return n + (task.tokensIn || 0) + (task.tokensOut || 0); }, 0);
    var tokenNote = totalTokens ? ' · ' + fmtTok(totalTokens) + ' token' : '';
    head.append(left, el('span', 'hud-section-note', (running ? running + ' etkin · ' + tasks.length + ' toplam' : tasks.length + ' görev') + tokenNote));
    panel.appendChild(head);
    if (!tasks.length) {
      panel.appendChild(hudEmpty('📋', 'Henüz görev yok', 'Çalıştırılan görevler durum, süre ve araç sayısıyla burada listelenir.'));
    } else {
      tasks.slice(0, 80).forEach(function (task) {
        var def = agentDefFor(task.agent);
        var row = el('button', 'hud-task-row status-' + task.status);
        row.type = 'button';
        row.title = task.prompt || task.id;
        var icon = el('span', 'task-ico', task.status === 'running' ? '▶' : (task.status === 'completed' ? '✓' : (task.status === 'failed' ? '✕' : (task.status === 'cancelled' ? '⊘' : '◷'))));
        var main = el('span', 'task-main');
        var dStr = root.ObsRunCard ? root.ObsRunCard.dur(task.duration || (task.end && task.start ? task.end - task.start : 0)) : String(task.duration || 0);
        main.append(
          el('span', 'task-title', ctx.smartTitle(task.prompt) || 'Başlıksız görev'),
          el('span', 'task-meta', shortAgentName(def) + ' · ' + task.tools.length + ' araç · ' + dStr + ' · ' + fmtTok(task.tokensIn + task.tokensOut) + ' token')
        );
        var right = el('span', 'task-right');
        right.append(statusChip(task.status), el('span', 'task-time', hudWhen(task.end || task.start)));
        row.append(icon, main, right);
        row.onclick = function () { focusHudTask(task.id); };
        panel.appendChild(row);
      });
    }
    panel.scrollTop = keep;
  }

  async function fetchAutoQueue() {
    try {
      var res = await fetch('/api/autonomous/queue');
      if (res.ok) {
        autoData = await res.json();
        var countEl = $('#tabAutoCount');
        if (countEl && autoData) {
          countEl.textContent = String(autoData.completedCount) + '/' + String(autoData.total);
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
        headers: { 'Content-Type': 'application/json', 'X-Observatory-Token': getToken() },
        body: JSON.stringify({})
      });
      await fetchAutoQueue();
      renderHudAuto();
    } catch (e) {
      alert('Başlatılamadı: ' + (e && e.message ? e.message : e));
    }
  }

  async function stopAutoLoop() {
    try {
      await fetch('/api/autonomous/stop', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Observatory-Token': getToken() },
        body: JSON.stringify({})
      });
      await fetchAutoQueue();
      renderHudAuto();
    } catch (e) {
      alert('Durdurulamadı: ' + (e && e.message ? e.message : e));
    }
  }

  async function renderHudAuto() {
    var panel = $('#hudAuto');
    if (!panel) return;
    if (!autoData) await fetchAutoQueue();
    panel.replaceChildren();

    var head = el('div', 'hud-section-head');
    var left = el('div', 'hud-section-title', '🤖 Otonom Görev Döngüsü (Pipeline)');
    var right = el('div', 'hud-auto-controls');

    var refreshBtn = el('button', 'hud-btn', '🔄 Yenile');
    refreshBtn.onclick = async function () {
      refreshBtn.disabled = true;
      await fetchAutoQueue();
      renderHudAuto();
    };

    var isRun = autoData && autoData.isRunning;
    var toggleBtn = el('button', 'hud-btn ' + (isRun ? 'btn-danger' : 'btn-primary'), isRun ? '⏹ Durdur' : '▶ Başlat');
    toggleBtn.onclick = function () {
      if (isRun) stopAutoLoop();
      else startAutoLoop();
    };

    right.append(refreshBtn, toggleBtn);
    head.append(left, right);
    panel.appendChild(head);

    if (!autoData || !autoData.items || !autoData.items.length) {
      panel.appendChild(hudEmpty('🤖', 'Otonom döngü boş', 'Mevcut projede tanımlı otonom görev bulunmuyor.'));
      return;
    }

    var banner = el('div', 'hud-auto-banner ' + (isRun ? 'running' : 'idle'));
    var chip = el('span', 'hud-chip ' + (isRun ? 'running' : 'idle'), isRun ? '⚡ DÖNGÜ AKTİF' : '💤 BEKLEMEDE');
    var pct = autoData.total > 0 ? Math.round((autoData.completedCount / autoData.total) * 100) : 0;
    var progressText = el('span', 'hud-auto-progress-text', 'İlerleme: ' + autoData.completedCount + '/' + autoData.total + ' (%' + pct + ') · Proje: ' + autoData.projectName);
    banner.append(chip, progressText);
    panel.appendChild(banner);

    var list = el('div', 'hud-auto-list');
    autoData.items.forEach(function (item, idx) {
      var card = el('div', 'hud-auto-card' + (item.completed ? ' completed' : (isRun && idx === autoData.completedCount ? ' active' : ' pending')));
      var cardHead = el('div', 'hud-auto-card-head');
      var badge = el('span', 'hud-auto-badge', item.completed ? '✔ TAMAM' : (isRun && idx === autoData.completedCount ? '▶ ÇALIŞIYOR' : '⏳ BEKLİYOR'));
      var idSpan = el('span', 'hud-auto-id', item.id);
      var titleSpan = el('span', 'hud-auto-title', item.title);
      cardHead.append(badge, idSpan, titleSpan);
      card.appendChild(cardHead);

      var meta = el('div', 'hud-auto-meta');
      if (item.test_script) meta.append(el('span', 'hud-auto-tag', '🧪 Test: ' + item.test_script));
      if (item.commit_msg) meta.append(el('span', 'hud-auto-tag tag-commit', '📌 Commit: ' + item.commit_msg));
      if (item.completed_at) meta.append(el('span', 'hud-auto-tag tag-time', '⏱ ' + item.completed_at));
      card.appendChild(meta);
      list.appendChild(card);
    });
    panel.appendChild(list);

    if (autoData.recentLogs && autoData.recentLogs.length) {
      var logBox = el('div', 'hud-block');
      var logHead = el('div', 'hud-block-head');
      logHead.append(el('span', 'hud-block-title', '📜 Canlı Döngü Logları'));
      logBox.appendChild(logHead);

      var pre = el('pre', 'hud-pre hud-auto-logs', autoData.recentLogs.join('\n'));
      logBox.appendChild(pre);
      panel.appendChild(logBox);
    }
  }

  function renderDrawer() {
    var box = $('#agentCards');
    if (!box) return;
    ensureHudAgent();
    renderAgentPills();
    updateHudTabCounts();
    syncHudTabs();

    if (currentHudTab === 'stream') renderHudStream();
    else if (currentHudTab === 'detail') renderHudDetail();
    else if (currentHudTab === 'files') renderHudFiles();
    else if (currentHudTab === 'tasks') renderHudTasks();
    else if (currentHudTab === 'auto') renderHudAuto();
    else if (currentHudTab === 'schedule' && root.ObsHudSchedule) root.ObsHudSchedule.render();
    else if (currentHudTab === 'quota' && root.ObsHudQuota) root.ObsHudQuota.render();
  }

  function scheduleDrawer() {
    if (!ctx.isOfficeActive() || drawerTimer) return;
    drawerTimer = setTimeout(function () {
      drawerTimer = 0;
      if (ctx.isOfficeActive()) {
        ctx.syncServerTasks().then(function () {
          if (ctx.isOfficeActive()) renderDrawer();
        });
      }
    }, 250);
  }

  root.ObsHudViews = {
    render: renderDrawer,
    renderDrawer: renderDrawer,
    scheduleDrawer: scheduleDrawer,
    renderHudStream: renderHudStream,
    renderHudDetail: renderHudDetail,
    renderHudFiles: renderHudFiles,
    renderHudTasks: renderHudTasks,
    renderHudAuto: renderHudAuto,
    renderAgentPills: renderAgentPills,
    updateHudTabCounts: updateHudTabCounts,
    collectFileMoves: collectFileMoves,
    fileActionOf: fileActionOf,
    taskCwd: taskCwd,
    agentSnapshot: agentSnapshot,
    agentDefFor: agentDefFor,
    shortAgentName: shortAgentName,
    agentAliases: agentAliases,
    agentById: agentById,
    ensureHudAgent: ensureHudAgent,
    focusHudAgent: focusHudAgent,
    focusHudTask: focusHudTask,
    selectedActorEvents: selectedActorEvents,
    switchHudTab: switchHudTab,
    initHud: initHud,
    syncHudTabs: syncHudTabs,
    pushHudEvent: pushHudEvent,
    hydrateHudEvents: hydrateHudEvents,
    synthesizeHudEvents: synthesizeHudEvents,
    hudData: hudData,
    hudTaskList: hudTaskList,
    normTask: normTask,
    toMs: toMs,
    toTools: toTools,
    filePathsOf: filePathsOf,
    fetchAutoQueue: fetchAutoQueue,
    startAutoLoop: startAutoLoop,
    stopAutoLoop: stopAutoLoop,
    setContext: setContext,
    DRAWER_AGENTS: DRAWER_AGENTS,
    HUD_PANELS: HUD_PANELS
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = root.ObsHudViews;
  }
})(typeof window !== 'undefined' ? window : globalThis);
