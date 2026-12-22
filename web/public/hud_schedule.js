// @ts-mandatory: Tarayıcıda sıfır-derleme ile çalışan Google Schedule & Timeline HUD modülü.
(function (root) {
  'use strict';

  function getToken() {
    var meta = document.querySelector('meta[name="obs-token"]');
    return (meta && meta.content) || (typeof TOKEN !== 'undefined' ? TOKEN : '');
  }

  var $ = function (s) { return document.querySelector(s); };
  var esc = function (s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  };
  var el = function (tag, cls, text) {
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

  var scheduleTasksData = [];
  var scheduleViewMode = 'schedule-week'; // 'schedule-week' | 'schedule-day' | 'list'

  async function fetchScheduledTasks() {
    try {
      var res = await fetch('/api/scheduled/tasks', { headers: { 'x-observatory-token': getToken() } });
      if (res.ok) {
        var d = await res.json();
        scheduleTasksData = d.tasks || [];
        var schedBadge = $('#tabScheduleCount');
        if (schedBadge) schedBadge.textContent = scheduleTasksData.length ? String(scheduleTasksData.length) : '';
      }
    } catch (e) {
      console.warn('fetchScheduledTasks failed:', e);
    }
    return scheduleTasksData;
  }

  async function renderHudSchedule() {
    var panel = $('#hudSchedule');
    if (!panel) return;
    await fetchScheduledTasks();
    panel.replaceChildren();

    var head = el('div', 'hud-section-head');
    var left = el('div', 'hud-section-title', '⏱️ Planlanmış Görevler (Google Schedule & Timeline)');
    var right = el('div', 'hud-section-actions');

    // 3-way Mode Switcher (Google Schedule Week, Today Day-Schedule, Form & List)
    var btnWeek = el('button', `hud-btn${(scheduleViewMode === 'schedule-week' || scheduleViewMode === 'calendar') ? ' btn-primary' : ''}`, '🗓️ 7-Günlük Schedule');
    btnWeek.type = 'button';
    btnWeek.onclick = function () { scheduleViewMode = 'schedule-week'; renderHudSchedule(); };

    var btnDay = el('button', `hud-btn${scheduleViewMode === 'schedule-day' ? ' btn-primary' : ''}`, '📅 Bugün (Saat Saat)');
    btnDay.type = 'button';
    btnDay.onclick = function () { scheduleViewMode = 'schedule-day'; renderHudSchedule(); };

    var btnList = el('button', `hud-btn${scheduleViewMode === 'list' ? ' btn-primary' : ''}`, '📋 Form & Liste');
    btnList.type = 'button';
    btnList.onclick = function () { scheduleViewMode = 'list'; renderHudSchedule(); };

    var refreshBtn = el('button', 'hud-btn', '🔄');
    refreshBtn.type = 'button';
    refreshBtn.title = 'Yenile';
    refreshBtn.onclick = async function () { await fetchScheduledTasks(); renderHudSchedule(); };

    right.append(btnWeek, btnDay, btnList, refreshBtn);
    head.append(left, right);
    panel.appendChild(head);

    // --- NEXT TASK COUNTDOWN BANNER ---
    var sortedTasks = [...scheduleTasksData].sort(function (a, b) {
      return new Date(a.nextRunAt).getTime() - new Date(b.nextRunAt).getTime();
    });
    var nextTask = sortedTasks.find(function (t) { return new Date(t.nextRunAt).getTime() > Date.now(); }) || sortedTasks[0];

    if (nextTask) {
      var banner = el('div', 'hud-cal-banner');
      var targetDate = new Date(nextTask.nextRunAt);
      var diffMs = targetDate.getTime() - Date.now();
      var diffHours = Math.floor(diffMs / (1000 * 60 * 60));
      var diffMins = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
      var countdown = '';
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

    var now = new Date();
    var startHour = 6;  // Timeline starts at 06:00
    var endHour = 24;   // Timeline ends at 24:00 (18 hours total)
    var slotHeight = 52; // 52px per hour
    var totalTimelineHeight = (endHour - startHour) * slotHeight;

    // Helper: calculate top px offset from HH:MM
    var timeToPx = function (hour, minute) {
      var hClamped = Math.max(startHour, Math.min(endHour, hour));
      var m = Math.max(0, Math.min(59, minute));
      return ((hClamped - startHour) * 60 + m) * (slotHeight / 60);
    };

    // Calculate current live time red line position
    var currentHour = now.getHours();
    var currentMin = now.getMinutes();
    var currentFormatted = `${String(currentHour).padStart(2, '0')}:${String(currentMin).padStart(2, '0')}`;
    var nowLineTop = (currentHour >= startHour && currentHour < endHour) ? timeToPx(currentHour, currentMin) : null;

    // --- VIEW 1: GOOGLE SCHEDULE 7-DAY TIMELINE ---
    if (scheduleViewMode === 'schedule-week' || scheduleViewMode === 'calendar') {
      var calBox = el('div', 'hud-block');
      var calHead = el('div', 'hud-block-head');
      calHead.appendChild(el('span', 'hud-block-title', '⏱️ 7-Günlük Google Schedule (Haftalık Zaman Çizelgesi & Kırmızı Canlı Çizgi)'));
      
      var newBtn = el('button', 'hud-btn btn-sm btn-primary', '➕ Yeni Görev Planla');
      newBtn.type = 'button';
      newBtn.onclick = function () { scheduleViewMode = 'list'; renderHudSchedule(); };
      calHead.appendChild(newBtn);
      calBox.appendChild(calHead);

      // Determine week days (Monday - Sunday)
      var currentDay = now.getDay();
      var mondayOffset = currentDay === 0 ? -6 : 1 - currentDay;
      var monday = new Date(now);
      monday.setDate(now.getDate() + mondayOffset);
      monday.setHours(0, 0, 0, 0);

      var dayNames = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
      var weekDays = [];
      for (var i = 0; i < 7; i++) {
        var d = new Date(monday);
        d.setDate(monday.getDate() + i);
        var isToday = d.toDateString() === now.toDateString();
        weekDays.push({
          dayIndex: (i + 1) % 7, // 1: Mon, 2: Tue, ..., 0: Sun
          name: dayNames[i],
          dateNum: d.getDate(),
          isToday: isToday,
          fullDate: d
        });
      }

      // Sticky Header Row for Days
      var headerRow = el('div', '');
      headerRow.style.display = 'flex';
      headerRow.style.background = 'var(--sunken)';
      headerRow.style.border = '1px solid var(--border)';
      headerRow.style.borderRadius = '8px 8px 0 0';
      headerRow.style.borderBottom = 'none';

      var corner = el('div', '', 'Saat');
      corner.style.width = '65px';
      corner.style.flexShrink = '0';
      corner.style.padding = '8px 6px';
      corner.style.textAlign = 'right';
      corner.style.fontSize = '11px';
      corner.style.fontWeight = '600';
      corner.style.color = 'var(--muted)';
      corner.style.borderRight = '1px solid var(--border)';
      headerRow.appendChild(corner);

      var daysHeader = el('div', '');
      daysHeader.style.flexGrow = '1';
      daysHeader.style.display = 'grid';
      daysHeader.style.gridTemplateColumns = 'repeat(7, 1fr)';

      weekDays.forEach(function (wd) {
        var dHead = el('div', `hud-cal-day-head${wd.isToday ? ' today' : ''}`);
        dHead.style.borderBottom = 'none';
        dHead.innerHTML = `<div style="font-weight:700;">${wd.name} ${wd.dateNum}</div>${wd.isToday ? '<div style="font-size:9px;color:#ef4444;font-weight:700;">● BUGÜN</div>' : ''}`;
        daysHeader.appendChild(dHead);
      });
      headerRow.appendChild(daysHeader);
      calBox.appendChild(headerRow);

      // Scrollable Timeline Container
      var scrollArea = el('div', 'hud-schedule-scroll');
      scrollArea.style.borderRadius = '0 0 8px 8px';

      var timelineWrap = el('div', '');
      timelineWrap.style.display = 'flex';
      timelineWrap.style.position = 'relative';
      timelineWrap.style.height = `${totalTimelineHeight}px`;

      // 1. Left Time Slots Column (06:00 to 23:00)
      var hoursCol = el('div', '');
      hoursCol.style.width = '65px';
      hoursCol.style.flexShrink = '0';
      hoursCol.style.background = 'var(--sunken)';
      hoursCol.style.borderRight = '1px solid var(--border)';
      hoursCol.style.position = 'relative';

      for (var h = startHour; h < endHour; h++) {
        var hSlot = el('div', 'hud-schedule-timeline-hour');
        hSlot.textContent = `${String(h).padStart(2, '0')}:00`;
        hoursCol.appendChild(hSlot);
      }
      timelineWrap.appendChild(hoursCol);

      // 2. 7 Days Grid Body
      var gridBody = el('div', '');
      gridBody.style.flexGrow = '1';
      gridBody.style.display = 'grid';
      gridBody.style.gridTemplateColumns = 'repeat(7, 1fr)';
      gridBody.style.position = 'relative';
      gridBody.style.backgroundImage = 'linear-gradient(to bottom, var(--border) 1px, transparent 1px)';
      gridBody.style.backgroundSize = `100% ${slotHeight}px`;

      weekDays.forEach(function (wd) {
        var col = el('div', 'hud-schedule-timeline-day-col');
        col.style.position = 'relative';
        col.style.height = '100%';

        // Draw Live Red Now Line if this column is TODAY
        if (wd.isToday && nowLineTop !== null) {
          var nowLine = el('div', 'hud-cal-now-line');
          nowLine.style.top = `${nowLineTop}px`;
          nowLine.innerHTML = `
            <div class="hud-cal-now-dot"></div>
            <div class="hud-cal-now-pill">${currentFormatted}</div>
          `;
          col.appendChild(nowLine);
        }

        // Render Scheduled Tasks for this day
        var matchedTasks = scheduleTasksData.filter(function (t) {
          var nextDate = new Date(t.nextRunAt);
          var matchesDay = nextDate.getDay() === wd.dayIndex || (t.scheduleType === 'weekly' && t.weekday === wd.dayIndex) || (t.scheduleType === 'daily');
          return matchesDay;
        });

        matchedTasks.forEach(function (task) {
          var runDate = new Date(task.nextRunAt);
          var tHour = runDate.getHours();
          var tMin = runDate.getMinutes();
          var topPx = timeToPx(tHour, tMin);
          var evHeight = Math.max(38, Math.min(120, slotHeight * 0.85));

          var ev = el('div', `hud-cal-event-absolute agent-${task.agent}`);
          ev.style.top = `${topPx}px`;
          ev.style.height = `${evHeight}px`;
          var timeStr = `${String(tHour).padStart(2, '0')}:${String(tMin).padStart(2, '0')}`;

          ev.innerHTML = `
            <div style="display:flex;align-items:center;justify-content:space-between;gap:4px;">
              <span><strong>${timeStr}</strong> ${esc(String(task.agent || '').toUpperCase())}</span>
              ${task.loopUntilRateLimit ? '<span style="font-size:9px;background:rgba(0,0,0,0.3);padding:1px 3px;border-radius:3px;">🔁</span>' : ''}
            </div>
            <div style="font-size:10px;opacity:0.95;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(task.title)}</div>
          `;
          ev.title = `[${task.agent.toUpperCase()}] ${task.title}\nModel: ${task.model || 'Default'}\nPrompt: ${task.prompt}\nKlasör: ${task.cwd}\nDurum: ${task.status}`;

          ev.onclick = function (e) {
            e.stopPropagation();
            var doTrigger = confirm(`"${task.title}" görevini şimdi tetiklemek istiyor musunuz?\n(Ajan: ${task.agent}, Model: ${task.model || 'Default'})`);
            if (doTrigger) {
              fetch('/api/scheduled/trigger', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-observatory-token': getToken() },
                body: JSON.stringify({ id: task.id })
              }).then(function () {
                alert('Görev tetiklendi!');
                setTimeout(function () { fetchScheduledTasks().then(renderHudSchedule); }, 1500);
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
      setTimeout(function () {
        if (nowLineTop !== null && scrollArea) {
          scrollArea.scrollTop = Math.max(0, nowLineTop - slotHeight * 1.5);
        }
      }, 50);
    }

    // --- VIEW 2: GOOGLE SCHEDULE TODAY (GÜNLÜK AKIŞ) ---
    if (scheduleViewMode === 'schedule-day') {
      var dayBox = el('div', 'hud-block');
      var dayHead = el('div', 'hud-block-head');
      var todayFormatted = now.toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
      dayHead.appendChild(el('span', 'hud-block-title', `⏱️ Bugünün Zaman Çizelgesi — ${todayFormatted}`));

      var newBtnDay = el('button', 'hud-btn btn-sm btn-primary', '➕ Yeni Görev Planla');
      newBtnDay.type = 'button';
      newBtnDay.onclick = function () { scheduleViewMode = 'list'; renderHudSchedule(); };
      dayHead.appendChild(newBtnDay);
      dayBox.appendChild(dayHead);

      var scrollAreaDay = el('div', 'hud-schedule-scroll');
      var timelineWrapDay = el('div', '');
      timelineWrapDay.style.display = 'flex';
      timelineWrapDay.style.position = 'relative';
      timelineWrapDay.style.height = `${totalTimelineHeight}px`;

      // Left Time Column
      var hoursColDay = el('div', '');
      hoursColDay.style.width = '75px';
      hoursColDay.style.flexShrink = '0';
      hoursColDay.style.background = 'var(--sunken)';
      hoursColDay.style.borderRight = '1px solid var(--border)';
      for (var hDay = startHour; hDay < endHour; hDay++) {
        var hSlotDay = el('div', 'hud-schedule-timeline-hour');
        hSlotDay.style.width = '75px';
        hSlotDay.textContent = `${String(hDay).padStart(2, '0')}:00`;
        hoursColDay.appendChild(hSlotDay);
      }
      timelineWrapDay.appendChild(hoursColDay);

      // Single Day Body (Full Width)
      var dayBody = el('div', 'hud-schedule-timeline-single');
      dayBody.style.backgroundImage = 'linear-gradient(to bottom, var(--border) 1px, transparent 1px)';
      dayBody.style.backgroundSize = `100% ${slotHeight}px`;

      // Live Red Line across the entire width of Today
      if (nowLineTop !== null) {
        var nowLineSingle = el('div', 'hud-cal-now-line');
        nowLineSingle.style.top = `${nowLineTop}px`;
        nowLineSingle.innerHTML = `
          <div class="hud-cal-now-dot"></div>
          <div class="hud-cal-now-pill" style="font-size:10px;padding:2px 6px;">● Şu An (${currentFormatted})</div>
        `;
        dayBody.appendChild(nowLineSingle);
      }

      // Filter tasks for Today
      var todayDayIndex = now.getDay();
      var todayTasks = scheduleTasksData.filter(function (t) {
        var nextDate = new Date(t.nextRunAt);
        return nextDate.getDay() === todayDayIndex || (t.scheduleType === 'weekly' && t.weekday === todayDayIndex) || (t.scheduleType === 'daily');
      });

      todayTasks.forEach(function (task) {
        var runDate = new Date(task.nextRunAt);
        var tHour = runDate.getHours();
        var tMin = runDate.getMinutes();
        var topPx = timeToPx(tHour, tMin);
        var evHeight = Math.max(46, slotHeight);

        var ev = el('div', `hud-cal-event-absolute agent-${task.agent}`);
        ev.style.top = `${topPx}px`;
        ev.style.height = `${evHeight}px`;
        ev.style.left = '12px';
        ev.style.right = '12px';
        var timeStr = `${String(tHour).padStart(2, '0')}:${String(tMin).padStart(2, '0')}`;

        ev.innerHTML = `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
            <div style="font-size:12px;font-weight:700;">
              ${timeStr} • ${esc(String(task.agent || '').toUpperCase())} 
              ${task.model ? `<span style="opacity:0.85;font-weight:normal;">(${esc(task.model)})</span>` : ''}
              ${task.loopUntilRateLimit ? '<span class="hud-badge hud-badge-loop" style="margin-left:6px;">🔁 LOOP</span>' : ''}
              — ${esc(task.title)}
            </div>
            <button class="hud-btn btn-sm" style="background:rgba(0,0,0,0.3);border:none;color:#fff;cursor:pointer;padding:2px 6px;" title="Şimdi Tetikle">▶ Tetikle</button>
          </div>
          <div style="font-size:11px;opacity:0.9;margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
            Talimat: "${esc(task.prompt)}" • Hedef Dizin: ${esc(task.cwd ? task.cwd.split(/[\\\\/]/).pop() : 'Default')}
          </div>
        `;

        ev.onclick = function () {
          var doTrigger = confirm(`"${task.title}" görevini şimdi tetiklemek istiyor musunuz?`);
          if (doTrigger) {
            fetch('/api/scheduled/trigger', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'x-observatory-token': getToken() },
              body: JSON.stringify({ id: task.id })
            }).then(function () {
              alert('Görev tetiklendi!');
              setTimeout(function () { fetchScheduledTasks().then(renderHudSchedule); }, 1500);
            });
          }
        };

        dayBody.appendChild(ev);
      });

      timelineWrapDay.appendChild(dayBody);
      scrollAreaDay.appendChild(timelineWrapDay);
      dayBox.appendChild(scrollAreaDay);
      panel.appendChild(dayBox);

      // Auto-scroll timeline to current time minus 1 hour
      setTimeout(function () {
        if (nowLineTop !== null && scrollAreaDay) {
          scrollAreaDay.scrollTop = Math.max(0, nowLineTop - slotHeight * 1.5);
        }
      }, 50);
    }

    // --- VIEW 3: FORM & LIST VIEW ---
    if (scheduleViewMode === 'list') {
      // Form to create scheduled task
      var formBox = el('div', 'hud-block');
      var formHead = el('div', 'hud-block-head');
      formHead.appendChild(el('span', 'hud-block-title', '➕ Yeni Planlanmış Görev Oluştur'));
      formBox.appendChild(formHead);

      var formGrid = el('div', 'hud-form-grid');

      // Title
      var titleGroup = el('div', 'hud-form-group');
      titleGroup.appendChild(el('label', 'hud-label', 'Görev Başlığı:'));
      var titleInput = el('input', 'hud-input');
      titleInput.type = 'text';
      titleInput.placeholder = 'Örn: Salı 13:30 Claude Code PixelVFX Refactor';
      titleInput.value = 'Salı 13:30 Claude Code PixelVFX Refactor';
      titleGroup.appendChild(titleInput);
      formGrid.appendChild(titleGroup);

      // Agent dropdown
      var agentGroup = el('div', 'hud-form-group');
      agentGroup.appendChild(el('label', 'hud-label', 'Hedef Ajan:'));
      var agentSelect = el('select', 'hud-select');
      [
        { id: 'claude', name: 'Claude Code (Anthropic)' },
        { id: 'codex', name: 'OpenAI Codex (GPT-6.1)' },
        { id: 'opencode', name: 'OpenCode (DeepSeek v4.1)' },
        { id: 'agy', name: 'Google Antigravity (Gemini 4 Argon)' }
      ].forEach(function (ag) {
        var opt = el('option', '', ag.name);
        opt.value = ag.id;
        agentSelect.appendChild(opt);
      });
      agentGroup.appendChild(agentSelect);
      formGrid.appendChild(agentGroup);

      // Dynamic Model Selection & Discovery
      var modelGroup = el('div', 'hud-form-group');
      var modelHead = el('div', '', [
        el('label', 'hud-label', 'Model Seçimi (CLI Otomatik Keşif):')
      ]);
      modelHead.style.display = 'flex';
      modelHead.style.justifyContent = 'space-between';
      modelHead.style.alignItems = 'center';

      var modelSelect = el('select', 'hud-select');
      var customModelInput = el('input', 'hud-input');
      customModelInput.type = 'text';
      customModelInput.placeholder = 'Özel model adını yazın (örn: claude-fable-5-2, my-custom-model)...';
      customModelInput.style.display = 'none';

      var updateModelOptions = async function (agentId) {
        modelSelect.replaceChildren();
        var defOpt = el('option', '', 'Varsayılan (Ajan Ayarları)');
        defOpt.value = 'default';
        modelSelect.appendChild(defOpt);

        try {
          var res = await fetch(`/api/models?agent=${agentId}`, {
            headers: { 'x-observatory-token': getToken() }
          });
          if (res.ok) {
            var data = await res.json();
            var models = data.models || [];
            models.forEach(function (m) {
              var opt = el('option', '', `${m.name} (${m.source})`);
              opt.value = m.id;
              if (m.id === 'claude-fable-5-2' && agentId === 'claude') opt.selected = true;
              modelSelect.appendChild(opt);
            });
          }
        } catch (e) {
          console.warn('Model keşfi yüklenemedi:', e);
        }

        var customOpt = el('option', '', '➕ Özel / Manuel Model Gir...');
        customOpt.value = '__custom__';
        modelSelect.appendChild(customOpt);
      };

      agentSelect.onchange = function () {
        updateModelOptions(agentSelect.value);
      };
      modelSelect.onchange = function () {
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
      var loopGroup = el('div', 'hud-form-group');
      var loopHead = el('label', 'hud-label', 'Otonom Kota & Döngü Politikası:');
      var loopLabel = el('label', 'hud-checkbox-label');
      loopLabel.style.display = 'flex';
      loopLabel.style.alignItems = 'center';
      loopLabel.style.gap = '8px';
      loopLabel.style.marginTop = '6px';
      loopLabel.style.cursor = 'pointer';

      var loopCheckbox = el('input');
      loopCheckbox.type = 'checkbox';
      loopCheckbox.checked = true;
      var loopText = el('span', '', '🔁 Kotaya Takılana Kadar Döngüde Tut (loopUntilRateLimit)');
      loopText.style.fontWeight = '600';
      loopText.style.color = 'var(--accent)';

      loopLabel.append(loopCheckbox, loopText);
      loopGroup.append(loopHead, loopLabel);
      var loopDesc = el('small', 'hud-help-text', 'Görev tamamlandığında ajanın kota durumu kontrol edilir; kota dolana kadar yeni hedeflere otonom devam eder.');
      loopGroup.appendChild(loopDesc);
      formGrid.appendChild(loopGroup);

      // CWD / Target Project Root
      var cwdGroup = el('div', 'hud-form-group');
      cwdGroup.appendChild(el('label', 'hud-label', 'Hedef Proje Dizini (CWD):'));
      var cwdInput = el('input', 'hud-input');
      cwdInput.type = 'text';
      cwdInput.placeholder = '/path/to/your/project';
      cwdInput.value = '';
      cwdGroup.appendChild(cwdInput);
      formGrid.appendChild(cwdGroup);

      // Schedule Type
      var typeGroup = el('div', 'hud-form-group');
      typeGroup.appendChild(el('label', 'hud-label', 'Zamanlama Türü:'));
      var typeSelect = el('select', 'hud-select');
      [
        { id: 'weekly', name: 'Haftalık (Her Hafta Belirli Gün & Saat)' },
        { id: 'daily', name: 'Günlük (Her Gün Aynı Saat)' },
        { id: 'once', name: 'Tek Seferlik (Belirli Tarih ve Saat)' }
      ].forEach(function (st) {
        var opt = el('option', '', st.name);
        opt.value = st.id;
        typeSelect.appendChild(opt);
      });
      typeGroup.appendChild(typeSelect);
      formGrid.appendChild(typeGroup);

      // Weekday dropdown (Pazar..Cumartesi)
      var weekdayGroup = el('div', 'hud-form-group');
      weekdayGroup.appendChild(el('label', 'hud-label', 'Haftanın Günü:'));
      var weekdaySelect = el('select', 'hud-select');
      [
        { id: 1, name: 'Pazartesi' },
        { id: 2, name: 'Salı (Önerilen)' },
        { id: 3, name: 'Çarşamba' },
        { id: 4, name: 'Perşembe' },
        { id: 5, name: 'Cuma' },
        { id: 6, name: 'Cumartesi' },
        { id: 0, name: 'Pazar' }
      ].forEach(function (wd) {
        var opt = el('option', '', wd.name);
        opt.value = String(wd.id);
        if (wd.id === 2) opt.selected = true; // Salı default
        weekdaySelect.appendChild(opt);
      });
      weekdayGroup.appendChild(weekdaySelect);
      formGrid.appendChild(weekdayGroup);

      // Time of Day
      var timeGroup = el('div', 'hud-form-group');
      timeGroup.appendChild(el('label', 'hud-label', 'Çalışma Saati:'));
      var timeInput = el('input', 'hud-input');
      timeInput.type = 'time';
      timeInput.value = '09:42';
      timeGroup.appendChild(timeInput);
      formGrid.appendChild(timeGroup);

      // Once DateTime Picker
      var datetimeGroup = el('div', 'hud-form-group');
      datetimeGroup.style.display = 'none';
      datetimeGroup.appendChild(el('label', 'hud-label', 'Tarih ve Saat:'));
      var datetimeInput = el('input', 'hud-input');
      datetimeInput.type = 'datetime-local';
      var tomorrow = new Date(Date.now() + 86400000);
      datetimeInput.value = tomorrow.toISOString().slice(0, 16);
      datetimeGroup.appendChild(datetimeInput);
      formGrid.appendChild(datetimeGroup);

      typeSelect.onchange = function () {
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
      var promptGroup = el('div', 'hud-form-group hud-form-full');
      promptGroup.appendChild(el('label', 'hud-label', 'Görev Talimatı / Prompt:'));
      var promptText = el('textarea', 'hud-textarea');
      promptText.rows = 3;
      promptText.placeholder = 'Ajana verilecek tam talimat (örn: PixelVFX-Arena projesinde boss yapay zekasını test et ve iyileştir)...';
      promptText.value = 'PixelVFX-Arena projesinde dövüş mekaniklerini ve yeni düşman dalgalarını incele, eksik testleri tamamla ve iyileştir.';
      promptGroup.appendChild(promptText);
      formGrid.appendChild(promptGroup);

      // Submit button
      var submitBtn = el('button', 'hud-btn btn-primary hud-btn-large', '📅 Görevi Planla ve Kaydet');
      submitBtn.type = 'button';
      submitBtn.onclick = async function () {
        if (!promptText.value.trim()) {
          alert('Lütfen bir görev talimatı (prompt) girin.');
          return;
        }
        submitBtn.disabled = true;
        submitBtn.textContent = '⏳ Planlanıyor...';

        try {
          var chosenModel = modelSelect.value === '__custom__'
            ? customModelInput.value.trim()
            : (modelSelect.value === 'default' ? '' : modelSelect.value);

          var payload = {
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

          var res = await fetch('/api/scheduled/create', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-observatory-token': getToken() },
            body: JSON.stringify(payload)
          });

          if (res.ok) {
            await fetchScheduledTasks();
            scheduleViewMode = 'schedule-week';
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
      var listBox = el('div', 'hud-block');
      var listHead = el('div', 'hud-block-head');
      listHead.appendChild(el('span', 'hud-block-title', `📋 Planlanmış Görevler Listesi (${scheduleTasksData.length})`));
      listBox.appendChild(listHead);

      if (scheduleTasksData.length === 0) {
        var empty = el('div', 'hud-empty', 'Henüz planlanmış bir görev bulunmuyor. Yukarıdaki formu kullanarak yeni bir görev planlayabilirsiniz.');
        listBox.appendChild(empty);
      } else {
        var listEl = el('div', 'hud-schedule-list');
        scheduleTasksData.forEach(function (task) {
          var card = el('div', 'hud-schedule-card');
          var cardHead = el('div', 'hud-schedule-card-head');

          var titleDiv = el('div', 'hud-schedule-card-title');
          titleDiv.appendChild(el('span', 'hud-badge agent-' + task.agent, task.agent.toUpperCase()));
          if (task.model) {
            titleDiv.appendChild(el('span', 'hud-badge', task.model));
          }
          if (task.loopUntilRateLimit) {
            titleDiv.appendChild(el('span', 'hud-badge hud-badge-loop', `🔁 LOOP${task.loopCount ? ` #${task.loopCount}` : ''}`));
          }
          titleDiv.appendChild(el('strong', '', ' ' + task.title));

          var targetDate = new Date(task.nextRunAt);
          var diffMs = targetDate.getTime() - Date.now();
          var diffHours = Math.round(diffMs / (1000 * 60 * 60));
          var countdownStr = '';
          if (diffMs <= 0) countdownStr = '⏳ Tetikte / Bekliyor';
          else if (diffHours > 24) countdownStr = `⏳ ${Math.floor(diffHours / 24)} gün ${diffHours % 24} saat kaldı`;
          else countdownStr = `⏳ ${diffHours} saat kaldı`;

          var countdownBadge = el('span', 'hud-schedule-countdown', countdownStr);
          cardHead.append(titleDiv, countdownBadge);
          card.appendChild(cardHead);

          // Schedule Meta
          var meta = el('div', 'hud-schedule-meta');
          var schedDesc = '';
          if (task.scheduleType === 'weekly') {
            var days = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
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
          var promptDiv = el('div', 'hud-schedule-prompt', `"${task.prompt}"`);
          card.appendChild(promptDiv);

          if (task.lastResult) {
            var resBox = el('div', 'hud-schedule-result');
            resBox.appendChild(el('small', '', 'Son Çalışma Çıktısı: '));
            resBox.appendChild(el('code', '', task.lastResult.slice(-300)));
            card.appendChild(resBox);
          }

          // Actions
          var actionsDiv = el('div', 'hud-schedule-actions');
          var triggerNowBtn = el('button', 'hud-btn btn-sm btn-primary', '▶ Hemen Çalıştır (Test Et)');
          triggerNowBtn.type = 'button';
          triggerNowBtn.onclick = async function () {
            if (!confirm(`"${task.title}" görevini şimdi hemen tetiklemek istiyor musunuz?`)) return;
            triggerNowBtn.disabled = true;
            triggerNowBtn.textContent = '⏳ Çalıştırılıyor...';
            await fetch('/api/scheduled/trigger', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'x-observatory-token': getToken() },
              body: JSON.stringify({ id: task.id })
            });
            setTimeout(async function () {
              await fetchScheduledTasks();
              renderHudSchedule();
            }, 1500);
          };

          var deleteBtn = el('button', 'hud-btn btn-sm btn-danger', '❌ Görevi Sil');
          deleteBtn.type = 'button';
          deleteBtn.onclick = async function () {
            if (!confirm(`"${task.title}" görevini silmek istediğinize emin misiniz?`)) return;
            await fetch('/api/scheduled/delete', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'x-observatory-token': getToken() },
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

  root.ObsHudSchedule = {
    render: renderHudSchedule,
    fetchTasks: fetchScheduledTasks,
    getTasksData: function () { return scheduleTasksData; },
    setViewMode: function (mode) { scheduleViewMode = mode; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
