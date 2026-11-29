// main.js — the game loop: phases, HUD, buttons, test scoring, screenshot mode.
// One job: wire every other file together and run the frame loop.
(function (global) {
  'use strict';
  var W = global.WreckWorld;
  var P = global.WreckPhysics;
  var Parts = global.WreckParts;

  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');
  var game = W.createGame();
  var fx = global.WreckEffects.createEffects();
  var input = null;
  var frozen = false;
  var lastSnap = null;

  var el = {
    score: document.getElementById('scoreVal'),
    budget: document.getElementById('budgetVal'),
    parts: document.getElementById('partsVal'),
    quake: document.getElementById('quakeVal'),
    phase: document.getElementById('phaseBadge'),
    goals: document.getElementById('goalList'),
    banner: document.getElementById('banner'),
    bannerTitle: document.getElementById('bannerTitle'),
    bannerText: document.getElementById('bannerText'),
    bannerStars: document.getElementById('bannerStars'),
    msg: document.getElementById('msg'),
    wind: document.getElementById('btnWind')
  };

  var ui = {
    say: function (text) { el.msg.textContent = text; },
    refresh: refreshHud
  };

  function refreshHud() {
    el.score.textContent = game.score;
    el.budget.textContent = game.budget;
    el.parts.textContent = Parts.countBuilt(game.world);
    el.quake.textContent = game.quakeLevel;
    el.phase.textContent = game.phase.toUpperCase();
    el.phase.className = game.phase === 'test' ? 'test' : game.phase === 'result' ? 'result' : '';
    document.getElementById('goalBridge').className = game.goals.bridge ? 'done' : '';
    document.getElementById('goalHeight').className = game.goals.height ? 'done' : '';
    document.getElementById('goalSurvive').className = game.goals.survive ? 'done' : '';
    document.getElementById('goalBridge').textContent =
      (game.goals.bridge ? '✓ ' : '○ ') + 'Bridge the gap — cart crosses to the far cliff';
    document.getElementById('goalHeight').textContent =
      (game.goals.height ? '✓ ' : '○ ') + 'Top of the tower above the flag line';
    document.getElementById('goalSurvive').textContent =
      (game.goals.survive ? '✓ ' : '○ ') + '80% of parts still standing after Quake 5';
    el.wind.textContent = 'WIND: ' + (game.windOn ? 'ON' : 'OFF');
  }

  function showBanner(title, text, stars) {
    el.bannerTitle.textContent = title;
    el.bannerText.textContent = text;
    el.bannerStars.textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
    el.banner.style.display = 'block';
  }

  function hideBanner() { el.banner.style.display = 'none'; }

  function startQuake() {
    if (game.phase === 'result') return;
    if (game.phase === 'build') {
      lastSnap = W.snapshot(game);
      game.phase = 'test';
      game.builtAtTestStart = Parts.countBuilt(game.world);
      hideBanner();
    }
    if (game.quakeLevel >= W.QUAKE_MAX) { say('Quake is already at max (5).'); return; }
    game.quakeLevel++;
    game.world.quake = game.quakeLevel;
    game.world.quakeTime = 2.2;
    global.WreckAudio.playQuake();
    say('QUAKE ' + game.quakeLevel + ' — hold on to your beams!');
    refreshHud();
  }

  function dropBall() {
    if (game.phase === 'build') {
      lastSnap = W.snapshot(game);
      game.phase = 'test';
      game.builtAtTestStart = Parts.countBuilt(game.world);
      hideBanner();
    }
    var ball = P.addBall(game.world, 1060, 120, 940, 280);
    ball.bob.px = ball.bob.x - 9;
    global.WreckAudio.playQuake();
    say('Wrecking ball away! Drag it in the air to fling it.');
    refreshHud();
  }

  function toggleWind() {
    game.windOn = !game.windOn;
    game.world.wind = game.windOn ? 1 : 0;
    global.WreckAudio.playClick();
    refreshHud();
  }

  function rebuild() {
    if (lastSnap) W.restore(game, lastSnap);
    game.phase = 'build';
    game.quakeLevel = 0;
    game.score = 0;
    game.goals = { bridge: false, height: false, survive: false };
    hideBanner();
    say('Back to the drawing board. Same budget, same parts.');
    refreshHud();
  }

  function say(text) { el.msg.textContent = text; }

  function finishTest() {
    game.phase = 'result';
    W.checkGoals(game);
    var score = W.scoreTest(game);
    var stars = W.starsFor(game);
    var held = Parts.countStanding(game.world) + ' of ' + game.builtAtTestStart + ' parts standing';
    if (game.goals.survive) {
      showBanner('TOWER HELD!', 'SCORE ' + score + ' — ' + held + '. It took Quake 5 and stayed up!', stars);
      global.WreckAudio.playWin();
    } else if (stars > 0) {
      showBanner('IT (MOSTLY) STANDS', 'SCORE ' + score + ' — ' + held + '. ' + stars + ' of 3 goals.', stars);
    } else {
      showBanner('TOTAL WRECK!', 'SCORE ' + score + ' — ' + held + '. Rebuild stronger!', stars);
    }
    refreshHud();
  }

  // Breaks during a test puff dust and splinters at the snapped joint.
  game.world.onBreak = function (links) {
    links.forEach(function (l) {
      var mx = (l.a.x + l.b.x) / 2, my = (l.a.y + l.b.y) / 2;
      global.WreckEffects.splinters(fx, mx, my, l.kind === 'cable' ? '#3d3d3d' : '#8a5a22');
      global.WreckEffects.dust(fx, mx, my);
    });
    global.WreckAudio.playSnap();
  };

  function stepWorld() {
    P.step(game.world);
    global.WreckEffects.step(fx, P.DT);
    W.checkGoals(game);
    if (game.phase === 'test') {
      // Live score: every standing part is worth 10, right now.
      game.score = Parts.countStanding(game.world) * 10 +
        (game.goals.bridge ? 1500 : 0) + (game.goals.height ? 1000 : 0);
      if (game.world.quakeTime <= 0 && game.quakeLevel >= W.QUAKE_MAX) finishTest();
    }
    refreshHud();
  }

  function frame() {
    if (!frozen) stepWorld();
    var drag = null;
    if (input && input.dragFrom) drag = input;
    else if (game.ghost) drag = { dragFrom: game.ghost.from, dragTo: game.ghost.to };
    global.WreckRender.draw(game, ctx, fx, drag);
    if (!frozen) requestAnimationFrame(frame);
  }

  document.getElementById('btnQuake').addEventListener('click', startQuake);
  document.getElementById('btnBall').addEventListener('click', dropBall);
  document.getElementById('btnWind').addEventListener('click', toggleWind);
  document.getElementById('btnRebuild').addEventListener('click', rebuild);

  // ---- boot ----
  W.seedAnchors(game);
  input = global.WreckInput.bindInput(game, canvas, ui);
  refreshHud();

  // Screenshot mode: ?shot=1..4 builds a fixed scene, steps it, and freezes.
  var shot = new URLSearchParams(location.search).get('shot');
  if (shot) {
    var plan = global.WreckShots.applyShot(game, parseInt(shot, 10));
    // Rebind the break handler to the fresh world the shot may have built.
    game.world.onBreak = function (links) {
      links.forEach(function (l) {
        var mx = (l.a.x + l.b.x) / 2, my = (l.a.y + l.b.y) / 2;
        global.WreckEffects.splinters(fx, mx, my, l.kind === 'cable' ? '#3d3d3d' : '#8a5a22');
      });
    };
    var i;
    for (i = 0; i < plan.steps; i++) stepWorld();
    if (plan.result) finishTest();
    frozen = true;
    refreshHud();
    global.WreckRender.draw(game, ctx, fx, game.ghost ?
      { dragFrom: game.ghost.from, dragTo: game.ghost.to } : null);
    document.title = 'WRECKYARD shot ' + shot;
  } else {
    requestAnimationFrame(frame);
  }
})(typeof window !== 'undefined' ? window : globalThis);
