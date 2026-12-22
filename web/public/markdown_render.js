// @ts-mandatory: Markdown ayrıştırma, syntax highlighting renklendirme, kod kopyalama ve metin formatlayıcı modülü.
(function (root) {
  'use strict';

  function getI18n() {
    return root.ObsI18n || null;
  }

  function t(key, params) {
    var i18n = getI18n();
    return i18n && typeof i18n.t === 'function' ? i18n.t(key, params) : key;
  }

  function fmtTok(n) {
    var num = Number(n) || 0;
    if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M';
    if (num >= 1000) return (num / 1000).toFixed(1) + 'k';
    return String(num);
  }

  /**
   * Panoya metin kopyalar ve butona geçici "Kopyalandı" geri bildirimi verir.
   */
  async function copyText(text, btn) {
    try {
      if (root.navigator && root.navigator.clipboard && root.navigator.clipboard.writeText) {
        await root.navigator.clipboard.writeText(text);
      } else {
        throw new Error('No clipboard API');
      }
    } catch (_e) {
      if (typeof document !== 'undefined') {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); } catch (_err) { /* yoksay */ }
        ta.remove();
      }
    }
    if (btn) {
      var old = btn.textContent;
      btn.textContent = t('common.copied') || 'Kopyalandı';
      setTimeout(function () { btn.textContent = old; }, 1200);
    }
  }

  /**
   * Basit ve güvenli sözdizim renklendirici (Syntax Highlighting)
   */
  function highlightCode(code, lang) {
    var l = String(lang || '').toLowerCase();
    var lines = String(code || '').split('\n');
    var frag = document.createDocumentFragment();

    lines.forEach(function (line, idx) {
      if (idx > 0) frag.appendChild(document.createTextNode('\n'));

      // Diff renklendirmesi
      if (l === 'diff' || l === 'patch') {
        var span = document.createElement('span');
        if (line.startsWith('+') && !line.startsWith('+++')) {
          span.className = 'hl-diff-add';
        } else if (line.startsWith('-') && !line.startsWith('---')) {
          span.className = 'hl-diff-del';
        } else if (line.startsWith('@@')) {
          span.className = 'hl-diff-info';
        }
        span.textContent = line;
        frag.appendChild(span);
        return;
      }

      // Genel anahtar kelime renklendirmesi
      var spanLine = document.createElement('span');
      spanLine.className = 'hl-line';

      // Yorum satırı kontrolü
      var trimmed = line.trim();
      if (trimmed.startsWith('//') || trimmed.startsWith('#') || trimmed.startsWith('--')) {
        var commSpan = document.createElement('span');
        commSpan.className = 'hl-comment';
        commSpan.textContent = line;
        frag.appendChild(commSpan);
        return;
      }

      spanLine.textContent = line;
      frag.appendChild(spanLine);
    });

    return frag;
  }

  /**
   * Markdown metnini DOM kutusu içine çizer ve kod bloklarına kopyalama butonu ekler
   */
  function renderMd(box, text, options) {
    if (!box) return;
    var opts = options || {};
    var onCopy = opts.onCopy || copyText;
    var copyLabel = opts.copyLabel || (t('common.copy') || 'Kopyala');

    if (root.ObsMd && typeof root.ObsMd.render === 'function' && typeof document !== 'undefined') {
      root.ObsMd.render(document, box, text, { onCopy: onCopy, copyLabel: copyLabel });
    } else {
      box.textContent = String(text || '');
    }
  }

  /**
   * Araç adını sınıflandırır: diff | task | term | read | generic
   */
  function toolKind(name) {
    var n = String(name || '').toLowerCase();
    if (['edit', 'write', 'patch', 'multiedit', 'notebookedit'].includes(n)) return 'diff';
    if (['task', 'tasks', 'subtask'].includes(n)) return 'task';
    if (['bash', 'powershell', 'exec', 'command_execution', 'terminal'].includes(n)) return 'term';
    if (['read', 'glob', 'grep', 'dir', 'list'].includes(n)) return 'read';
    return 'generic';
  }

  /**
   * Araç girdisinden okunabilir tek satırlık özet üretir
   */
  function toolSummary(name, input) {
    var o = input && typeof input === 'object' ? input : {};
    var kind = toolKind(name);
    if (kind === 'term') {
      var cmd = o.command !== undefined ? o.command : (o.CommandLine !== undefined ? o.CommandLine : (o.cmd || ''));
      return cmd ? '$ ' + String(cmd).replace(/\s+/g, ' ').slice(0, 140) : name;
    }
    if (kind === 'diff') {
      var fp = o.file_path !== undefined ? o.file_path : (o.filePath !== undefined ? o.filePath : (o.path || ''));
      return fp ? '📄 ' + String(fp).split(/[\\/]/).pop() : name;
    }
    if (kind === 'task') {
      var title = o.title !== undefined ? o.title : (o.description !== undefined ? o.description : (o.prompt || ''));
      return title ? '📋 ' + String(title).slice(0, 100) : name;
    }
    var v = o.command || o.CommandLine || o.cmd || o.file_path || o.filePath || o.path || o.pattern || o.query ||
      Object.values(o).find(function (x) { return typeof x === 'string'; }) || '';
    return String(v).replace(/\s+/g, ' ').slice(0, 140);
  }

  /**
   * Hataları dilden bağımsız saklanabilir bildirim nesnesine ({key, params} veya {text}) dönüştürür
   */
  function noticeFor(d) {
    if (!d || typeof d !== 'object') return { key: 'notice.failed' };
    var kind = d.errorKind;
    if (kind === 'rate_limit') {
      return d.cooldownMs
        ? { key: 'err.rate_limit_wait', mins: Math.max(1, Math.round(d.cooldownMs / 60000)) }
        : { key: 'err.rate_limit' };
    }
    if (['auth', 'model_unsupported', 'permission', 'spawn_failed'].includes(kind)) {
      return { key: 'err.' + kind };
    }
    var raw = String(d.error || d.reason || '').split('\n')[0].slice(0, 300);
    return raw ? { text: raw } : { key: 'notice.failed' };
  }

  /**
   * Bildirim nesnesini kullanıcının diline çevirir
   */
  function noticeText(n) {
    if (!n) return '';
    if (n.key) {
      var p = Object.assign({}, n.params || {});
      if (n.mins) {
        p.wait = n.mins >= 90
          ? t('time.hours', { count: Math.round(n.mins / 60) })
          : t('time.minutes', { count: n.mins });
      }
      return t(n.key, p);
    }
    return n.text || '';
  }

  /**
   * Süre ve token metadata metnini biçimlendirir
   */
  function metaText(m) {
    if (typeof m === 'string') return m;
    if (!m) return '';
    return [
      t('meta.sec', { n: m.sec }),
      m.tin ? t('meta.in', { n: fmtTok(m.tin) }) : '',
      m.tout ? t('meta.out', { n: fmtTok(m.tout) }) : ''
    ].filter(Boolean).join(' · ');
  }

  /**
   * Ham istem veya görev metninden temiz, akıllı oturum başlığı üretir
   */
  function smartTitle(raw) {
    if (!raw) return '';
    var text = String(raw).trim();

    // 1. Antigravity ve XML sarmalayıcılarını ayıkla
    var userReqMatch = /<USER_REQUEST>([\s\S]*?)<\/USER_REQUEST>/i.exec(text);
    if (userReqMatch) {
      text = userReqMatch[1].trim();
    }
    text = text.replace(/<ADDITIONAL_METADATA>[\s\S]*?<\/ADDITIONAL_METADATA>/gi, ' ')
               .replace(/<USER_SETTINGS_CHANGE>[\s\S]*?<\/USER_SETTINGS_CHANGE>/gi, ' ')
               .replace(/<\/?[a-zA-Z0-9_\-]+(?:\s+[^>]*)?>/g, ' ')
               .replace(/\[Image\s*#?\d*\]/gi, ' ')
               .replace(/media_\d+_[a-f0-9]+\.(?:png|jpg|jpeg|webp)/gi, ' ');

    // 2. Parantez içi görev başlıkları: [GÖREV: Başlık] veya [TASK: Title]
    var bracketTask = /^\s*\[(?:GÖREV|TASK|INSTRUCTION)\s*:\s*([^\]]+)\]/i.exec(text);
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
    var textWithoutUrls = text.replace(/\[?(?:https?|file):\/\/\/[^\s\])]+\]?/gi, ' ')
                                .replace(/https?:\/\/[^\s]+/gi, ' ')
                                .replace(/\(\s*\)/g, ' ')
                                .replace(/\s+/g, ' ')
                                .trim();

    if (textWithoutUrls.replace(/[^a-zA-Z0-9ğüşıöçĞÜŞİÖÇ]/g, '').length >= 8) {
      text = textWithoutUrls;
    } else if (/^https?:\/\//i.test(text)) {
      try {
        var u = new URL(text.split(/\s+/)[0]);
        var domain = u.hostname.replace(/^www\./, '');
        var pathname = u.pathname.replace(/\/+$/, '');
        text = (domain + (pathname && pathname !== '/' ? pathname.slice(0, 30) : '')).slice(0, 48);
      } catch (_uErr) {
        text = text.slice(0, 48);
      }
    }

    // Dosya yollarını basename'e dönüştür
    text = text.replace(/[A-Za-z]:\\(?:[^:*?"<>|\r\n]+\\)+([a-zA-Z0-9_\-.]+\.[a-zA-Z0-9]+)/g, '$1');
    text = text.replace(/(?:\/[a-zA-Z0-9_.\-]+)+\/([a-zA-Z0-9_\-.]+\.[a-zA-Z0-9]+)/g, '$1');

    // 5. Selamlaşma ve dolgu kelimelerini temizle
    var noisePatterns = [
      /^(?:lütfen\s+|acaba\s+|bana\s+|merhaba[,!\s]*|selam[,!\s]*|selamlar[,!\s]*|hey[,!\s]*|hi[,!\s]*|hello[,!\s]*)+/i,
      /^(?:böyle bir video buldum\s+|şöyle bir video buldum\s+|buna bakar mısın\s+|bakar mısın\s+|bişey sorcam\s+|bir şey soracağım\s+|şunu yapar mısın\s+)+/i,
      /^(?:please\s+|can you\s+|could you\s+|help me\s+|how to\s+)+/i
    ];
    var changed = true;
    while (changed) {
      changed = false;
      for (var i = 0; i < noisePatterns.length; i++) {
        var pat = noisePatterns[i];
        if (pat.test(text)) {
          text = text.replace(pat, '').trim();
          changed = true;
        }
      }
    }

    // 6. Tek satıra indir, boşlukları temizle
    text = text.replace(/\r?\n/g, ' ').replace(/\s+/g, ' ').trim();
    text = text.replace(/^[`#>*_\-\s:;,]+/, '').replace(/[`*_\-\s:;,]+$/, '').trim();

    // 7. Noop kontrolü
    if (!text || /^noop$/i.test(text)) {
      return t('history.untitled') || 'Başlıksız oturum';
    }

    // 8. İlk harfi büyük yap
    text = text.charAt(0).toLocaleUpperCase('tr-TR') + text.slice(1);

    // 9. Uzunluk sınırlandırması (~48 karakter)
    if (text.length > 48) {
      var cut = text.slice(0, 48);
      var lastSpace = cut.lastIndexOf(' ');
      text = (lastSpace > 18 ? cut.slice(0, lastSpace) : cut).trim() + '…';
    }

    return text || String(raw).slice(0, 48);
  }

  root.ObsMarkdown = {
    render: renderMd,
    renderMd: renderMd,
    copyText: copyText,
    highlightCode: highlightCode,
    toolKind: toolKind,
    toolSummary: toolSummary,
    noticeFor: noticeFor,
    noticeText: noticeText,
    metaText: metaText,
    smartTitle: smartTitle
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = root.ObsMarkdown;
  }
})(typeof window !== 'undefined' ? window : globalThis);
