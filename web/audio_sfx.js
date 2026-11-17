// @ts-mandatory: Tarayıcıda saf Web Audio API ile sıfır-bağımlılık SFX ve durum bildirim sesleri modülü.
(function (root) {
  'use strict';

  var STORAGE_KEY_ENABLED = 'obs_sfx_enabled';
  var STORAGE_KEY_VOL = 'obs_sfx_volume';

  var audioCtx = null;
  var enabled = true;
  var masterVolume = 0.2;

  // Ayarları localStorage'dan oku
  try {
    var storedEn = root.localStorage ? root.localStorage.getItem(STORAGE_KEY_ENABLED) : null;
    if (storedEn !== null) enabled = storedEn === 'true';
    var storedVol = root.localStorage ? root.localStorage.getItem(STORAGE_KEY_VOL) : null;
    if (storedVol !== null) {
      var v = parseFloat(storedVol);
      if (!isNaN(v) && v >= 0 && v <= 1) masterVolume = v;
    }
  } catch (_e) {
    /* depolama erişimi yok: bellek varsayılanları */
  }

  function getAudioContext() {
    if (!audioCtx && typeof root.AudioContext !== 'undefined') {
      audioCtx = new root.AudioContext();
    } else if (!audioCtx && typeof root.webkitAudioContext !== 'undefined') {
      audioCtx = new root.webkitAudioContext();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(function () {});
    }
    return audioCtx;
  }

  // İlk kullanıcı etkileşiminde AudioContext'i güvenle uyandır
  if (typeof document !== 'undefined') {
    var unlockAudio = function () {
      getAudioContext();
      document.removeEventListener('pointerdown', unlockAudio);
      document.removeEventListener('keydown', unlockAudio);
    };
    document.addEventListener('pointerdown', unlockAudio, { once: true, passive: true });
    document.addEventListener('keydown', unlockAudio, { once: true, passive: true });
  }

  /**
   * Saf sinüs/üçgen dalga osilatör sentezi ile hafif ses efekti çalar
   */
  function playTone(freq, duration, type, startGain, endGain, delay) {
    if (!enabled) return;
    var ctx = getAudioContext();
    if (!ctx) return;

    var startAt = ctx.currentTime + (delay || 0);
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();

    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, startAt);

    var peakGain = (startGain || 0.15) * masterVolume;
    var targetGain = (endGain !== undefined ? endGain : 0.0001) * masterVolume;

    gain.gain.setValueAtTime(peakGain, startAt);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.00001, targetGain), startAt + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(startAt);
    osc.stop(startAt + duration);
  }

  // Efekt kitaplığı
  function playClick() {
    playTone(900, 0.03, 'sine', 0.12, 0.0001, 0);
  }

  function playStep() {
    playTone(1200, 0.02, 'sine', 0.08, 0.0001, 0);
  }

  function playStart() {
    playTone(523.25, 0.1, 'sine', 0.14, 0.01, 0);       // C5
    playTone(659.25, 0.14, 'sine', 0.16, 0.0001, 0.07); // E5
  }

  function playComplete() {
    playTone(523.25, 0.35, 'sine', 0.15, 0.0001, 0);       // C5
    playTone(659.25, 0.35, 'sine', 0.15, 0.0001, 0.08);    // E5
    playTone(783.99, 0.45, 'sine', 0.18, 0.0001, 0.16);    // G5
    playTone(1046.50, 0.55, 'sine', 0.15, 0.0001, 0.24);   // C6
  }

  function playFail() {
    if (!enabled) return;
    var ctx = getAudioContext();
    if (!ctx) return;
    var startAt = ctx.currentTime;
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, startAt);
    osc.frequency.exponentialRampToValueAtTime(130, startAt + 0.28);

    gain.gain.setValueAtTime(0.12 * masterVolume, startAt);
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.3);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startAt);
    osc.stop(startAt + 0.3);
  }

  function playNotice() {
    playTone(880, 0.18, 'sine', 0.16, 0.01, 0);        // A5
    playTone(1318.51, 0.28, 'sine', 0.18, 0.0001, 0.1); // E6
  }

  function play(type) {
    switch (type) {
      case 'click': return playClick();
      case 'step': return playStep();
      case 'start': return playStart();
      case 'complete':
      case 'success': return playComplete();
      case 'fail':
      case 'error': return playFail();
      case 'notice':
      case 'alert': return playNotice();
      default: return playClick();
    }
  }

  function isEnabled() {
    return enabled;
  }

  function setEnabled(val) {
    enabled = Boolean(val);
    try {
      if (root.localStorage) root.localStorage.setItem(STORAGE_KEY_ENABLED, String(enabled));
    } catch (_e) {}
    return enabled;
  }

  function toggle() {
    return setEnabled(!enabled);
  }

  function getVolume() {
    return masterVolume;
  }

  function setVolume(v) {
    var num = parseFloat(String(v));
    if (!isNaN(num) && num >= 0 && num <= 1) {
      masterVolume = num;
      try {
        if (root.localStorage) root.localStorage.setItem(STORAGE_KEY_VOL, String(masterVolume));
      } catch (_e) {}
    }
    return masterVolume;
  }

  root.ObsAudioSfx = {
    play: play,
    playClick: playClick,
    playStep: playStep,
    playStart: playStart,
    playComplete: playComplete,
    playFail: playFail,
    playNotice: playNotice,
    isEnabled: isEnabled,
    setEnabled: setEnabled,
    toggle: toggle,
    getVolume: getVolume,
    setVolume: setVolume,
    init: getAudioContext
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = root.ObsAudioSfx;
  }
})(typeof window !== 'undefined' ? window : globalThis);
