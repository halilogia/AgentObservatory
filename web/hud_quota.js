// @ts-mandatory: Tarayıcıda sıfır-derleme ile çalışan Tri-Agent & Çoklu Gmail Kota Takip HUD modülü.
(function (root) {
  'use strict';

  function getToken() {
    var meta = document.querySelector('meta[name="obs-token"]');
    return (meta && meta.content) || (typeof TOKEN !== 'undefined' ? TOKEN : '');
  }

  var $ = function (s) { return document.querySelector(s); };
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

  var quotaDataCache = null;

  async function fetchQuotaTelemetry() {
    try {
      var res = await fetch('/api/quota', { headers: { 'x-observatory-token': getToken() } });
      if (res.ok) {
        var d = await res.json();
        quotaDataCache = d.data || null;
        updateTopQuotaBadge();
      }
    } catch (e) {
      console.warn('fetchQuotaTelemetry failed:', e);
    }
    return quotaDataCache;
  }

  function updateTopQuotaBadge() {
    var btn = $('#quotaTopBtn');
    if (!btn || !quotaDataCache) return;
    var c = quotaDataCache.claude?.usage_percent ?? 0;
    var x = quotaDataCache.codex?.usage_percent_5h ?? 0;
    var a = quotaDataCache.antigravity?.five_hour_percent ?? 0;
    btn.textContent = `📊 Kotalar: 🟣 %${Math.round(c)} 🟢 %${Math.round(x)} 🔵 %${Math.round(a)}`;
  }

  async function renderHudQuota() {
    var panel = $('#hudQuota');
    if (!panel) return;
    await fetchQuotaTelemetry();
    panel.replaceChildren();

    var head = el('div', 'hud-block-head');
    head.appendChild(el('div', 'hud-block-title', '📊 Tri-Agent Canlı Kota & Limit İzleyici'));
    var right = el('div', 'hud-actions');
    var refreshBtn = el('button', 'hud-btn', '🔄 Yenile');
    refreshBtn.type = 'button';
    refreshBtn.onclick = async function () { await fetchQuotaTelemetry(); renderHudQuota(); };
    right.appendChild(refreshBtn);
    head.appendChild(right);
    panel.appendChild(head);

    if (!quotaDataCache) {
      var empty = el('div', 'hud-empty', 'Kota telemetri verisi alınamadı.');
      panel.appendChild(empty);
      return;
    }

    var q = quotaDataCache;
    var esc = function (s) {
      return String(s == null ? '' : s)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    };
    var grid = el('div', 'hud-quota-grid');

    // 1. Claude Code
    var cl = q.claude || {};
    var clCard = el('div', 'hud-quota-card');
    clCard.style.borderLeft = '4px solid #a855f7';
    var clHead = el('div', 'hud-quota-card-head');
    clHead.innerHTML = `<strong>🟣 Claude Code</strong> <span class="hud-badge agent-claude">${esc(cl.status || 'Aktif')}</span>`;
    var clMeta = el('div', 'hud-quota-meta');
    clMeta.innerHTML = `<div>Hesap: <code>${esc(cl.account || 'Bilinmiyor')}</code></div><div>Model: <strong>${esc(cl.model || 'Bilinmiyor')}</strong> (${esc(cl.tier || 'Pro')})</div>`;
    
    var clBarBox = el('div', 'hud-quota-bar-box');
    var clPct = Math.min(100, Math.round(cl.usage_percent || 0));
    clBarBox.innerHTML = `
      <div class="hud-quota-bar-label"><span>5 Saatlik Token Havuzu: <strong>${(cl.tokens_5h || 0).toLocaleString()} / ${(cl.token_limit_5h || 200000).toLocaleString()}</strong></span> <span>%${clPct}</span></div>
      <div class="hud-quota-bar-track"><div class="hud-quota-bar-fill" style="width: ${clPct}%; background: linear-gradient(90deg, #a855f7, #c084fc);"></div></div>
      <div class="hud-quota-reset">⏳ Sıfırlanma: <strong>${esc(cl.countdown_text || '--')}</strong> (Saat: ${esc(cl.reset_clock || '--')})</div>
    `;
    clCard.append(clHead, clMeta, clBarBox);
    grid.appendChild(clCard);

    // 2. OpenAI Codex
    var cx = q.codex || {};
    var cxCard = el('div', 'hud-quota-card');
    cxCard.style.borderLeft = '4px solid #22c55e';
    var cxHead = el('div', 'hud-quota-card-head');
    cxHead.innerHTML = `<strong>🟢 OpenAI Codex</strong> <span class="hud-badge agent-codex">${esc(cx.status || 'Boşta')}</span>`;
    var cxMeta = el('div', 'hud-quota-meta');
    cxMeta.innerHTML = `<div>Model: <strong>${esc(cx.model || 'GPT-6.1 Sol')}</strong> (reasoning: ${esc(cx.reasoning || 'low')})</div><div>Haftalık Tüketim: <strong>${((cx.tokens_7d || 0)/1e6).toFixed(2)}M / ${((cx.token_limit_7d || 4e6)/1e6).toFixed(1)}M</strong></div>`;
    
    var cxBarBox = el('div', 'hud-quota-bar-box');
    var cxPct = Math.min(100, Math.round(cx.usage_percent_5h || 0));
    cxBarBox.innerHTML = `
      <div class="hud-quota-bar-label"><span>5 Saatlik Oturum: <strong>${(cx.tokens_5h || 0).toLocaleString()} / ${(cx.token_limit_5h || 250000).toLocaleString()}</strong></span> <span>%${cxPct}</span></div>
      <div class="hud-quota-bar-track"><div class="hud-quota-bar-fill" style="width: ${cxPct}%; background: linear-gradient(90deg, #22c55e, #4ade80);"></div></div>
      <div class="hud-quota-reset">Durum: <strong>${esc(cx.countdown_text || 'Sıfırlandı / Hazır')}</strong></div>
    `;
    cxCard.append(cxHead, cxMeta, cxBarBox);
    grid.appendChild(cxCard);

    // 3. Google Antigravity (Varsayılan Özet)
    var ag = q.antigravity || {};
    var agCard = el('div', 'hud-quota-card');
    agCard.style.borderLeft = '4px solid #3b82f6';
    var agHead = el('div', 'hud-quota-card-head');
    agHead.innerHTML = `<strong>🔵 Google Antigravity</strong> <span class="hud-badge agent-gemini">${esc(ag.status || 'Aktif')}</span>`;
    var agMeta = el('div', 'hud-quota-meta');
    agMeta.innerHTML = `<div>Hesap: <code>${esc(ag.account || 'Bilinmiyor')}</code></div><div>Model: <strong>${esc(ag.model || 'Gemini 4 Argon')}</strong></div>`;
    
    var agBarBox = el('div', 'hud-quota-bar-box');
    var agPct = Math.min(100, Math.round(ag.five_hour_percent || 0));
    agBarBox.innerHTML = `
      <div class="hud-quota-bar-label"><span>5 Saatlik İstek Kotası: <strong>${ag.requests_5h || 0} / ${ag.step_limit_5h || 1000}</strong></span> <span>%${agPct}</span></div>
      <div class="hud-quota-bar-track"><div class="hud-quota-bar-fill" style="width: ${agPct}%; background: linear-gradient(90deg, #3b82f6, #60a5fa);"></div></div>
      <div class="hud-quota-reset">⏳ Sıfırlanma: <strong>${esc(ag.countdown_text || '--')}</strong> (Günlük RPD: ${ag.requests_today || 0}/${ag.rpd_limit || 2000})</div>
    `;
    agCard.append(agHead, agMeta, agBarBox);
    grid.appendChild(agCard);

    panel.appendChild(grid);

    // --- 4. MULTI-ACCOUNT GOOGLE/GMAIL QUOTA SECTION ---
    var accBox = el('div', 'hud-block');
    accBox.style.marginTop = '16px';
    var accHead = el('div', 'hud-block-head');
    accHead.appendChild(el('span', 'hud-block-title', '🌐 Google / Gmail Çoklu Hesap Yönetimi & Kota Dağılımı'));

    var addToggleBtn = el('button', 'hud-btn btn-sm btn-primary', '➕ Yeni Gmail Hesabı Ekle');
    addToggleBtn.type = 'button';
    accHead.appendChild(addToggleBtn);
    accBox.appendChild(accHead);

    // Inline Add Account Form
    var addForm = el('div', 'hud-form-grid');
    addForm.style.display = 'none';
    addForm.style.background = 'var(--sunken)';
    addForm.style.padding = '12px';
    addForm.style.borderRadius = '8px';
    addForm.style.marginBottom = '12px';
    addForm.style.border = '1px solid var(--border)';

    var emailGroup = el('div', 'hud-form-group');
    emailGroup.appendChild(el('label', 'hud-label', 'Gmail Adresi:'));
    var emailInput = el('input', 'hud-input');
    emailInput.type = 'email';
    emailInput.placeholder = 'ornek.hesap@gmail.com';
    emailGroup.appendChild(emailInput);
    addForm.appendChild(emailGroup);

    var labelGroup = el('div', 'hud-form-group');
    labelGroup.appendChild(el('label', 'hud-label', 'Hesap Etiketi:'));
    var labelInput = el('input', 'hud-input');
    labelInput.type = 'text';
    labelInput.placeholder = 'Örn: Yedek, İkincil, İş Hesabı';
    labelGroup.appendChild(labelInput);
    addForm.appendChild(labelGroup);

    var rpdGroup = el('div', 'hud-form-group');
    rpdGroup.appendChild(el('label', 'hud-label', 'Günlük RPD Limiti:'));
    var rpdInput = el('input', 'hud-input');
    rpdInput.type = 'number';
    rpdInput.value = '2000';
    rpdGroup.appendChild(rpdInput);
    addForm.appendChild(rpdGroup);

    var stepGroup = el('div', 'hud-form-group');
    stepGroup.appendChild(el('label', 'hud-label', '5-Saatlik İstek Limiti:'));
    var stepInput = el('input', 'hud-input');
    stepInput.type = 'number';
    stepInput.value = '1000';
    stepGroup.appendChild(stepInput);
    addForm.appendChild(stepGroup);

    var saveAccBtn = el('button', 'hud-btn btn-primary hud-btn-large', '💾 Hesabı Kaydet ve Bağla');
    saveAccBtn.type = 'button';
    saveAccBtn.onclick = async function () {
      var email = emailInput.value.trim();
      if (!email || !email.includes('@')) {
        alert('Lütfen geçerli bir Gmail adresi girin.');
        return;
      }
      saveAccBtn.disabled = true;
      saveAccBtn.textContent = '⏳ Kaydediliyor...';
      try {
        var res = await fetch('/api/accounts/google/add', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-observatory-token': getToken() },
          body: JSON.stringify({
            email: email,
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

    var formActions = el('div', 'hud-form-actions', [saveAccBtn]);
    addForm.appendChild(formActions);
    accBox.appendChild(addForm);

    addToggleBtn.onclick = function () {
      addForm.style.display = addForm.style.display === 'none' ? 'grid' : 'none';
      if (addForm.style.display !== 'none') emailInput.focus();
    };

    // Render Accounts Grid
    var accountsList = q.antigravity_accounts || [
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

    var accGrid = el('div', 'hud-quota-grid');
    accountsList.forEach(function (acc) {
      var card = el('div', 'hud-quota-card');
      card.style.borderLeft = '4px solid #3b82f6';
      
      var cHead = el('div', 'hud-quota-card-head');
      cHead.innerHTML = `
        <div>
          <strong>📧 ${esc(acc.email)}</strong>
          ${acc.label ? `<span class="hud-badge">${esc(acc.label)}</span>` : ''}
          ${acc.is_default ? '<span class="hud-badge agent-gemini">VARSAYILAN</span>' : ''}
        </div>
      `;

      if (!acc.is_default) {
        var delBtn = el('button', 'hud-btn btn-sm btn-danger', '🗑 Kaldır');
        delBtn.type = 'button';
        delBtn.onclick = async function () {
          if (!confirm(`"${acc.email}" hesabını kaldırmak istediğinize emin misiniz?`)) return;
          await fetch('/api/accounts/google/delete', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-observatory-token': getToken() },
            body: JSON.stringify({ email: acc.email })
          });
          await fetchQuotaTelemetry();
          renderHudQuota();
        };
        cHead.appendChild(delBtn);
      }
      card.appendChild(cHead);

      var fiveHourPct = Math.min(100, Math.round(((acc.requests_5h || 0) / (acc.step_limit_5h || 1000)) * 100));
      var dailyPct = Math.min(100, Math.round(((acc.requests_today || 0) / (acc.rpd_limit || 2000)) * 100));

      var bBox = el('div', 'hud-quota-bar-box');
      bBox.innerHTML = `
        <div class="hud-quota-bar-label"><span>5-Saatlik Kota: <strong>${acc.requests_5h || 0} / ${acc.step_limit_5h || 1000}</strong></span> <span>%${fiveHourPct}</span></div>
        <div class="hud-quota-bar-track"><div class="hud-quota-bar-fill" style="width: ${fiveHourPct}%; background: linear-gradient(90deg, #3b82f6, #60a5fa);"></div></div>
        <div class="hud-quota-bar-label" style="margin-top:8px;"><span>Günlük RPD: <strong>${acc.requests_today || 0} / ${acc.rpd_limit || 2000}</strong></span> <span>%${dailyPct}</span></div>
        <div class="hud-quota-bar-track"><div class="hud-quota-bar-fill" style="width: ${dailyPct}%; background: linear-gradient(90deg, #0ea5e9, #38bdf8);"></div></div>
        <div class="hud-quota-reset" style="margin-top:6px;">⏳ Sıfırlanma: <strong>${esc(acc.countdown_text || 'Hazır')}</strong> (Saat: ${esc(acc.reset_clock || '--')})</div>
      `;
      card.appendChild(bBox);
      accGrid.appendChild(card);
    });

    accBox.appendChild(accGrid);
    panel.appendChild(accBox);
  }

  root.ObsHudQuota = {
    render: renderHudQuota,
    fetchTelemetry: fetchQuotaTelemetry,
    updateTopBadge: updateTopQuotaBadge,
    getCache: function () { return quotaDataCache; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
