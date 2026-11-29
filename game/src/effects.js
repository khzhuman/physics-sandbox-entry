// effects.js — dust puffs, flying splinters and screen shake.
// One job: make force visible. Purely cosmetic; never touches the simulation.
(function (global) {
  'use strict';

  function createEffects() {
    return { particles: [], shake: 0, rngState: 1234567 };
  }

  // Small deterministic RNG so screenshot scenes burst the same way every run.
  function rnd(fx) {
    fx.rngState = (fx.rngState * 1664525 + 1013904223) >>> 0;
    return fx.rngState / 4294967296;
  }

  function burst(fx, x, y, color, count, speed) {
    var i;
    for (i = 0; i < count; i++) {
      var a = rnd(fx) * Math.PI * 2, v = (0.3 + rnd(fx) * 0.7) * speed;
      fx.particles.push({
        x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.25,
        life: 0.5 + rnd(fx) * 0.7, maxLife: 1.2, size: 2 + rnd(fx) * 4, color: color
      });
    }
    fx.shake = Math.min(14, fx.shake + 5);
  }

  function dust(fx, x, y) {
    burst(fx, x, y, '#cbb98f', 10, 70);
  }

  function splinters(fx, x, y, color) {
    burst(fx, x, y, color || '#8a5a22', 14, 170);
  }

  function step(fx, dt) {
    var i, p;
    for (i = fx.particles.length - 1; i >= 0; i--) {
      p = fx.particles[i];
      p.life -= dt;
      if (p.life <= 0) { fx.particles.splice(i, 1); continue; }
      p.vy += 320 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    if (fx.shake > 0) fx.shake = Math.max(0, fx.shake - 30 * dt);
  }

  global.WreckEffects = {
    createEffects: createEffects, burst: burst, dust: dust,
    splinters: splinters, step: step
  };
})(typeof window !== 'undefined' ? window : globalThis);
