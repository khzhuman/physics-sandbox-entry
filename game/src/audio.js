// audio.js — synthesized sound effects, no audio files.
// One job: blips, snaps and rumbles from a single WebAudio oscillator.
(function (global) {
  'use strict';

  var ctx = null;

  function ensure() {
    if (ctx) return ctx;
    try {
      var AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    } catch (e) { ctx = null; }
    return ctx;
  }

  function tone(freq, dur, type, gain, slideTo) {
    var c = ensure();
    if (!c) return;
    try {
      var o = c.createOscillator(), g = c.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, c.currentTime);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, c.currentTime + dur);
      g.gain.setValueAtTime(gain || 0.12, c.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
      o.connect(g); g.connect(c.destination);
      o.start(); o.stop(c.currentTime + dur);
    } catch (e) { /* sound is garnish, never fatal */ }
  }

  function playPlace() { tone(520, 0.07, 'triangle', 0.10, 760); }
  function playSnap() { tone(180, 0.16, 'sawtooth', 0.16, 60); }
  function playQuake() { tone(55, 0.9, 'sawtooth', 0.20, 38); }
  function playWin() {
    tone(523, 0.14, 'triangle', 0.12);
    setTimeout(function () { tone(659, 0.14, 'triangle', 0.12); }, 130);
    setTimeout(function () { tone(784, 0.28, 'triangle', 0.14); }, 260);
  }
  function playClick() { tone(700, 0.04, 'square', 0.06); }

  global.WreckAudio = {
    playPlace: playPlace, playSnap: playSnap, playQuake: playQuake,
    playWin: playWin, playClick: playClick
  };
})(typeof window !== 'undefined' ? window : globalThis);
