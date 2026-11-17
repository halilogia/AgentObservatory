// @ts-mandatory: Telefon ve Uzak Cihaz Eşleştirme (QR Kodu ve Cihaz Yönetimi) modülü.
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

  async function openPhone(ctx) {
    if (typeof document === 'undefined' || document.querySelector('.dlg')) return;
    var c = ctx || root._obsCtx || {};
    var api = c.api || root.api;
    var apiMsg = c.apiMsg || root.apiMsg || function (e) { return String(e && e.message ? e.message : e); };
    var when = c.when || root.when || function (ts) { return String(ts || ''); };

    var s;
    try {
      s = await api('/api/remote');
    } catch (err) {
      var foot = $('#foot');
      if (foot) foot.textContent = err.info ? apiMsg(err) : err.message;
      return;
    }

    // Remote kapalıysa otomatik aç ve eşleştirme kodu üret
    var pairData = null;
    try {
      if (!s.enabled) {
        await api('/api/remote', { enabled: true });
        s = await api('/api/remote');
      }
      pairData = await api('/api/pair/new', {});
      s = await api('/api/remote');
    } catch (err) {
      console.debug('Otomatik remote başlatma hatası:', err);
    }

    var ov = el('div', 'dlg');
    var box = el('div', 'dlgbox phone-box');
    box.setAttribute('role', 'dialog');
    var body = el('div', 'pbody');

    var pollTimer = setInterval(async function () {
      try {
        var fresh = await api('/api/remote');
        if (fresh && fresh.devices && s && s.devices && fresh.devices.length !== s.devices.length) {
          s = fresh;
          paint();
        }
      } catch (err) {
        console.debug('Uzak cihaz durum sorgusu hatası:', err);
      }
    }, 2000);

    var close = function () {
      clearInterval(pollTimer);
      ov.remove();
      document.removeEventListener('keydown', onKey, true);
    };

    var onKey = function (ev) {
      if (ev.key === 'Escape' && document.querySelectorAll('.dlg').length === 1) {
        ev.stopPropagation();
        close();
      }
    };

    function paint() {
      body.replaceChildren();

      // Açıklama
      body.appendChild(el('p', 'cdesc', t('phone.qrHint')));

      // QR Kod
      var targetUrl = pairData ? pairData.url : (s.url || ('http://' + (s.localIp || '127.0.0.1') + ':8788/pair'));
      var qrWrap = el('div', 'pqr-wrap');
      if (typeof root.renderQrSvg === 'function' && targetUrl) {
        var qrEl = el('div', 'pqr-svg');
        qrEl.innerHTML = root.renderQrSvg(targetUrl, 2);
        qrWrap.appendChild(qrEl);
      }
      body.appendChild(qrWrap);

      // Kopyalanabilir doğrudan link
      if (targetUrl) {
        var linkRow = el('div', 'plink-row');
        var linkCode = el('code', 'plink-text', targetUrl);
        var copyB = el('button', 'pcopy-btn', t('phone.copy'));
        copyB.type = 'button';
        copyB.onclick = async function () {
          try {
            await navigator.clipboard.writeText(targetUrl);
            copyB.textContent = t('common.copied');
            setTimeout(function () { copyB.textContent = t('phone.copy'); }, 1500);
          } catch (err) {
            console.warn('Pano kopyalama hatası:', err);
          }
        };
        linkRow.append(linkCode, copyB);
        body.appendChild(linkRow);
      }

      // Canlı Durum Rozeti
      var statusRow = el('div', 'pstatus-row');
      if (s.devices && s.devices.length > 0) {
        statusRow.innerHTML = '<span class="pdot green"></span><span>' + t('phone.connected', { count: s.devices.length }) + '</span>';
      } else {
        statusRow.innerHTML = '<span class="pdot pulse"></span><span>' + t('phone.waiting') + '</span>';
      }
      body.appendChild(statusRow);

      // Eşleşmiş Cihazlar Listesi
      if (s.devices && s.devices.length > 0) {
        var devHead = el('div', 'hgroup', t('phone.devices') + ' (' + s.devices.length + ')');
        body.appendChild(devHead);
        s.devices.forEach(function (d) {
          var row = el('div', 'crow drow');
          var info = el('div', '');
          info.append(el('div', 'cname', d.name), el('div', 'cdesc', t('phone.last', { when: d.lastSeen ? when(d.lastSeen) : '-' })));
          var wr = el('button', d.write ? 'on' : '', t('phone.write') + ': ' + (d.write ? t('phone.on') : t('phone.off')));
          wr.type = 'button';
          wr.onclick = async function () {
            await api('/api/devices/write', { id: d.id, write: !d.write });
            s = await api('/api/remote');
            paint();
          };
          var rm = el('button', 'del', t('phone.remove'));
          rm.type = 'button';
          rm.onclick = async function () {
            await api('/api/devices/remove', { id: d.id });
            s = await api('/api/remote');
            paint();
          };
          row.append(info, wr, rm);
          body.appendChild(row);
        });
      }
    }

    var x = el('button', '', t('caps.close'));
    x.type = 'button';
    x.onclick = close;
    ov.onclick = function (ev) { if (ev.target === ov) close(); };
    box.append(el('p', 'ctitle', t('phone.title')), body, x);
    document.addEventListener('keydown', onKey, true);
    ov.appendChild(box);
    document.body.appendChild(ov);
    paint();
  }

  root.ObsPhoneRemote = {
    openPhone: openPhone
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = root.ObsPhoneRemote;
  }
})(typeof window !== 'undefined' ? window : globalThis);
