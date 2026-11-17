// @ts-mandatory: Proje seçimi, düzenleme, OS klasör seçimi ve etkileşimli klasör ağacı modülü.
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

  function getIcon(name) {
    var icons = root.ICON || {};
    return icons[name] || '';
  }

  /**
   * Proje Ekleme ve Düzenleme Diyaloğu (OS Klasör Seçimi Dahil)
   */
  function openProjectDialog(p, ctx) {
    if (typeof document === 'undefined' || document.querySelector('.dlg')) return;
    var c = ctx || root._obsCtx || {};
    var st = c.st || root.st || { cfg: { projects: [] }, cwd: '' };
    var api = c.api || root.api;
    var ObsProjects = c.ObsProjects || root.ObsProjects;
    var selectProject = c.selectProject || function () {};
    var refreshConfig = c.refreshConfig || function () {};
    var refreshControls = c.refreshControls || function () {};
    var renderCrumb = c.renderCrumb || function () {};
    var renderHistory = c.renderHistory || function () {};
    var saveSettings = c.saveSettings || function () {};
    var ask = c.ask || root.ask || (async function () { return 0; });
    var apiMsg = c.apiMsg || root.apiMsg || function (e) { return String(e && e.message ? e.message : e); };

    var ov = el('div', 'dlg');
    var box = el('div', 'dlgbox caps');
    box.setAttribute('role', 'dialog');

    var close = function () {
      ov.remove();
      document.removeEventListener('keydown', onKey, true);
    };

    var onKey = function (ev) {
      if (ev.key === 'Escape' && document.querySelectorAll('.dlg').length === 1) {
        ev.stopPropagation();
        close();
      }
    };

    if (!p) {
      // Yeni Proje / Kaynak Klasörleri Listesi
      var head = el('p', 'ctitle', t('proj.sourcesTitle'));
      var list = el('div', 'pcard-list');
      var paths = (st.cfg && st.cfg.projects ? st.cfg.projects : []).map(function (x) { return x.path; });

      if (paths.length) {
        paths.forEach(function (pt) {
          var base = pt.split(/[\\/]/).filter(Boolean).pop() || pt;
          var card = el('div', 'pcard');
          var ico = el('span', 'pcard-ico');
          ico.innerHTML = getIcon('folder');
          var info = el('div', 'pcard-info');
          info.append(el('div', 'pcard-title', base), el('div', 'pcard-path', pt));
          var act = el('span', 'pcard-action', t('proj.addProject'));
          card.append(ico, info, act);
          card.onclick = function () {
            if (ObsProjects) {
              var r = ObsProjects.save({
                id: ObsProjects.newId(),
                name: base,
                cwd: pt,
                instructions: '',
                created: Date.now(),
                touched: Date.now()
              });
              close();
              if (r) selectProject(r.id);
            }
          };
          list.appendChild(card);
        });
      } else {
        list.appendChild(el('div', 'source-empty-hint', t('proj.noSources')));
      }

      // Kaynak klasörü ekleme butonu: [📁+ Gözat]
      var scard = el('div', 'source-card');
      var sbtn = el('button', 'btn-source-add');
      sbtn.type = 'button';
      var sico = el('span', 'ico');
      sico.innerHTML = getIcon('folderPlus');
      var slbl = el('span', '', t('proj.browse'));
      sbtn.append(sico, slbl);

      sbtn.onclick = async function () {
        sbtn.disabled = true;
        try {
          if (api) {
            var r = await api('/api/folders/browse', {});
            if (r && r.path) {
              await refreshConfig();
              var pName = r.name || r.path.split(/[\\/]/).filter(Boolean).pop() || r.path;
              if (ObsProjects) {
                var saved = ObsProjects.save({
                  id: ObsProjects.newId(),
                  name: pName,
                  cwd: r.path,
                  instructions: '',
                  created: Date.now(),
                  touched: Date.now()
                });
                close();
                if (saved) selectProject(saved.id);
              }
            }
          }
        } catch (_err) {
          // yerel dialog kapandı
        } finally {
          sbtn.disabled = false;
        }
      };
      scard.appendChild(sbtn);

      var cancel = el('button', '', t('rewind.cancel'));
      cancel.type = 'button';
      cancel.onclick = close;

      box.append(head, list, scard, cancel);
      document.addEventListener('keydown', onKey, true);
      ov.onclick = function (ev) { if (ev.target === ov) close(); };
      ov.appendChild(box);
      document.body.appendChild(ov);
      return;
    }

    // Mevcut Projeyi Düzenleme (Ad ve Klasör)
    var name = el('input', 'addin');
    name.type = 'text';
    name.maxLength = (ObsProjects && ObsProjects.NAME_MAX) || 40;
    name.placeholder = t('proj.namePh');
    name.value = p.name;

    var folder = el('select', 'addin');
    var curPaths = ((st.cfg && st.cfg.projects) || []).map(function (x) { return x.path; });
    var cur = p.cwd || st.cwd;
    if (cur && !curPaths.includes(cur)) curPaths.unshift(cur);

    curPaths.forEach(function (pt) {
      var o = el('option', '', pt.split(/[\\/]/).filter(Boolean).pop() || pt);
      o.value = pt;
      o.title = pt;
      o.selected = pt === cur;
      folder.appendChild(o);
    });

    var err = el('p', 'adderr', '');
    var save = el('button', 'primary', t('proj.save'));
    save.type = 'button';
    save.onclick = function () {
      if (ObsProjects) {
        var r = ObsProjects.save({
          id: p.id,
          name: name.value,
          cwd: folder.value,
          instructions: p.instructions || '',
          created: p.created,
          touched: Date.now()
        });
        if (!r) {
          err.textContent = t('proj.nameNeeded');
          name.focus();
          return;
        }
        close();
        if (st.project === r.id && r.cwd) {
          st.cwd = r.cwd;
          saveSettings();
          refreshControls();
        }
        renderCrumb();
        renderHistory();
      }
    };

    var cancelEdit = el('button', '', t('rewind.cancel'));
    cancelEdit.type = 'button';
    cancelEdit.onclick = close;

    var del = el('button', '', t('proj.delete'));
    del.type = 'button';
    del.onclick = async function () {
      var cAns = await ask(t('proj.deleteAsk'), [t('proj.delete'), t('rewind.cancel')]);
      if (cAns !== 0) return;
      if (ObsProjects) {
        ObsProjects.remove(p.id);
        if (st.project === p.id) st.project = null;
        close();
        saveSettings();
        renderCrumb();
        renderHistory();
      }
    };

    box.append(
      el('p', 'ctitle', t('proj.edit')),
      el('div', 'hgroup', t('proj.namePh')), name,
      el('div', 'hgroup', t('proj.folder')), folder,
      err, save, del, cancelEdit
    );

    document.addEventListener('keydown', onKey, true);
    ov.onclick = function (ev) { if (ev.target === ov) close(); };
    ov.appendChild(box);
    document.body.appendChild(ov);
  }

  /**
   * Üst Menüdeki Proje/Klasör Seçim Menüsü (#projectMenu)
   */
  function openProjectMenu(ctx) {
    var menu = $('#projectMenu');
    if (!menu) return;
    if (!menu.hidden) { menu.hidden = true; return; }

    var c = ctx || root._obsCtx || {};
    var st = c.st || root.st;
    var api = c.api || root.api;
    var saveSettings = c.saveSettings || function () {};
    var refreshControls = c.refreshControls || function () {};
    var refreshConfig = c.refreshConfig || function () {};
    var closeMenus = c.closeMenus || function () {};
    var placeMenu = c.placeMenu || function () {};
    var apiMsg = c.apiMsg || root.apiMsg || function (e) { return String(e && e.message ? e.message : e); };

    var modMenu = $('#modelMenu');
    if (modMenu) modMenu.hidden = true;
    if (typeof root.hideSlash === 'function') root.hideSlash();

    menu.replaceChildren();

    var projects = (st && st.cfg && st.cfg.projects) || [];
    projects.forEach(function (p) {
      var b = el('button', 'item');
      b.type = 'button';
      var ic = el('span', 'ico');
      ic.innerHTML = getIcon('folder');
      var txt = el('span');
      txt.append(el('div', 't', p.name), el('div', 's', p.path));
      var ck = el('span', 'check');
      if (st && p.path === st.cwd) ck.innerHTML = getIcon('check');
      b.append(ic, txt, ck);

      b.onclick = function () {
        if (st) st.cwd = p.path;
        saveSettings();
        refreshControls();
        closeMenus();
      };

      if (p.custom) {
        var x = el('span', 'rm');
        x.setAttribute('role', 'button');
        x.title = t('project.remove');
        x.innerHTML = getIcon('x');
        x.onclick = async function (ev) {
          ev.stopPropagation();
          try {
            if (api) await api('/api/folders/remove', { path: p.path });
            await refreshConfig();
            menu.hidden = true;
            openProjectMenu(ctx);
          } catch (_e) { /* yoksay */ }
        };
        b.appendChild(x);
      }
      menu.appendChild(b);
    });

    if (st && st.cfg && st.cfg.remote) {
      menu.hidden = false;
      placeMenu(menu);
      return;
    }

    var add = el('button', 'item add');
    add.type = 'button';
    var ai = el('span', 'ico');
    ai.innerHTML = getIcon('plus');
    add.append(ai, el('span', 't', t('project.add')));

    add.onclick = function (ev) {
      ev.stopPropagation();
      var input = el('input', 'addin');
      input.type = 'text';
      input.spellcheck = false;
      input.placeholder = t('project.addPlaceholder');
      var err = el('div', 'adderr');
      var row = el('div', 'addrow');
      row.append(input, err);
      add.replaceWith(row);
      input.focus();

      input.onkeydown = async function (e2) {
        if (e2.key === 'Escape') {
          e2.stopPropagation();
          menu.hidden = true;
          return;
        }
        if (e2.key !== 'Enter' || !input.value.trim()) return;
        try {
          if (api) {
            var r = await api('/api/folders', { path: input.value.trim() });
            await refreshConfig();
            if (st) st.cwd = r.path;
            saveSettings();
            refreshControls();
            closeMenus();
          }
        } catch (e3) {
          err.textContent = e3.info ? apiMsg(e3) : String(e3.message || e3);
        }
      };
    };

    menu.appendChild(add);
    menu.hidden = false;
    placeMenu(menu);
  }

  /**
   * Dizin içeriğini sunucudan okur
   */
  async function loadProjectDirectory(dirPath, ctx) {
    var c = ctx || root._obsCtx || {};
    var api = c.api || root.api;
    if (!api) return [];
    try {
      var r = await api('/api/folders/tree?path=' + encodeURIComponent(dirPath || ''));
      return (r && r.items) || [];
    } catch (_e) {
      return [];
    }
  }

  /**
   * Ağaç öğesi DOM düğümü oluşturur
   */
  function renderProjectTreeItem(item, depth, options) {
    var opts = options || {};
    var row = el('div', 'tree-item depth-' + (depth || 0));
    var isDir = Boolean(item.isDir || item.isDirectory);

    var iconSpan = el('span', 'tree-item-icon');
    iconSpan.innerHTML = isDir ? getIcon('folder') : getIcon('file');

    var labelSpan = el('span', 'tree-item-label', item.name);
    row.append(iconSpan, labelSpan);

    if (isDir) {
      row.classList.add('is-directory');
      row.onclick = function (ev) {
        ev.stopPropagation();
        row.classList.toggle('expanded');
        if (typeof opts.onToggleDir === 'function') opts.onToggleDir(item, row);
      };
    } else {
      row.classList.add('is-file');
      row.onclick = function (ev) {
        ev.stopPropagation();
        if (typeof opts.onSelectFile === 'function') opts.onSelectFile(item);
      };
    }

    return row;
  }

  /**
   * Klasör ve dosya hiyerarşisini DOM konteyneri içine çizer
   */
  function renderProjectTree(container, items, options) {
    if (!container) return;
    container.replaceChildren();
    var list = Array.isArray(items) ? items : [];
    if (!list.length) {
      container.appendChild(el('div', 'tree-empty', t('proj.emptyTree') || 'Dosya yok'));
      return;
    }
    list.forEach(function (it) {
      container.appendChild(renderProjectTreeItem(it, 0, options));
    });
  }

  /**
   * Arama metnine göre ağaç filtreleme
   */
  function filterTree(items, query) {
    var q = String(query || '').toLowerCase().trim();
    if (!q) return items;
    return (items || []).filter(function (it) {
      return String(it.name || '').toLowerCase().includes(q);
    });
  }

  root.ObsProjectTree = {
    openProjectDialog: openProjectDialog,
    openProjectMenu: openProjectMenu,
    loadProjectDirectory: loadProjectDirectory,
    renderProjectTree: renderProjectTree,
    renderProjectTreeItem: renderProjectTreeItem,
    filterTree: filterTree
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = root.ObsProjectTree;
  }
})(typeof window !== 'undefined' ? window : globalThis);
