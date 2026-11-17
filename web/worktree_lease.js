// @ts-mandatory: Git Worktree izolasyonu, merge çakışma ön denetimi ve kabul kapısı modülü.
(function (root) {
  'use strict';

  function getI18n() {
    return root.ObsI18n || null;
  }

  function t(key, params) {
    var i18n = getI18n();
    return i18n && typeof i18n.t === 'function' ? i18n.t(key, params) : key;
  }

  /** Merge öncesi çakışma ön denetimi: çalışma ağacına dokunmaz. */
  async function checkWorktreeConflicts(task, btn, api, apiMsg) {
    if (!task) return;
    var repo = task.leaseWorktree || task.cwd;
    if (!repo || !task.leaseBranch) return;
    if (btn) btn.disabled = true;
    try {
      var callApi = api || root.api;
      var result = await callApi('/api/lease/conflicts?repo=' + encodeURIComponent(repo) + '&source=' + encodeURIComponent(task.leaseBranch));
      if (result.clean) {
        root.alert(t('lease.conflictsClean'));
      } else {
        root.alert(t('lease.conflicts') + '\n· ' + (result.conflictFiles || []).join('\n· ') + (result.error ? '\n' + result.error : ''));
      }
    } catch (err) {
      var formatMsg = apiMsg || root.apiMsg || function (e) { return String(e && e.message ? e.message : e); };
      root.alert(formatMsg(err));
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  /** İzole worktree dalını test kapısından geçirip ana dala birleştirir; onay kullanıcıdan alınır. */
  async function acceptWorktree(task, api, apiMsg) {
    if (!task) return;
    var repo = task.leaseWorktree || task.cwd;
    if (!repo || !task.leaseBranch) return;
    var command = root.prompt(t('lease.acceptCommand'), 'npm test');
    if (!command) return;
    if (!root.confirm(t('lease.acceptConfirm', { branch: task.leaseBranch }))) return;
    try {
      var callApi = api || root.api;
      var result = await callApi('/api/lease/accept', { repoPath: repo, sourceBranch: task.leaseBranch, verificationCommand: command, confirm: true });
      root.alert(t('lease.accepted', { branch: task.leaseBranch }) + (result.merged ? '' : ' · ' + (result.error || '')));
    } catch (err) {
      var formatMsg = apiMsg || root.apiMsg || function (e) { return String(e && e.message ? e.message : e); };
      var info = (err && err.info) || {};
      var conflicts = Array.isArray(info.conflictFiles) && info.conflictFiles.length
        ? '\n' + t('lease.conflicts') + '\n· ' + info.conflictFiles.join('\n· ')
        : '';
      root.alert(formatMsg(err) + conflicts);
    }
  }

  root.ObsWorktreeLease = {
    checkWorktreeConflicts: checkWorktreeConflicts,
    acceptWorktree: acceptWorktree
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = root.ObsWorktreeLease;
  }
})(typeof window !== 'undefined' ? window : globalThis);
