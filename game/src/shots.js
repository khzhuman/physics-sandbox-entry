// shots.js — deterministic demo scenes for the screenshots (?shot=1..4).
// One job: build a scene with the same calls the player uses, drive it a fixed
// number of steps, and leave it frozen at its densest moment.
(function (global) {
  'use strict';
  var W = global.WreckWorld;
  var P = global.WreckPhysics;

  // Find the node at (x, y) or drop a new free node there.
  function nodeAt(game, x, y) {
    return W.nearestNode(game, x, y, 1) || W.addNode(game, x, y, false);
  }

  function span(game, part, x1, y1, x2, y2) {
    return W.buildPart(game, part, nodeAt(game, x1, y1), nodeAt(game, x2, y2));
  }

  // A braced tower: two columns, cross-braced levels, a pointed top.
  function tower(game, x0, x1, part, levels) {
    var ys = [620, 520, 420, 320, 220, 140], i, y0, y1, w;
    var inset = [0, 12, 24, 34, 42, 48];
    for (i = 0; i < levels; i++) {
      y0 = ys[i]; y1 = ys[i + 1];
      var ax = x0 + inset[i], bx = x1 - inset[i];
      var cx = x0 + inset[i + 1], dx = x1 - inset[i + 1];
      span(game, part, ax, y0, bx, y0);            // floor beam
      span(game, part, ax, y0, cx, y1);            // left upright
      span(game, part, bx, y0, dx, y1);            // right upright
      span(game, part, ax, y0, dx, y1);            // diagonal /
      span(game, part, bx, y0, cx, y1);            // diagonal backslash
    }
    span(game, part, x0 + inset[levels], ys[levels], x1 - inset[levels], ys[levels]);
    return ys[levels];
  }

  function startTest(game, quakeLevel, seconds) {
    game.phase = 'test';
    game.quakeLevel = quakeLevel;
    game.world.quake = quakeLevel;
    game.world.quakeTime = seconds;
    game.builtAtTestStart = global.WreckParts.countBuilt(game.world);
  }

  // Pin a tower's two base nodes to the ground so a quake shears the structure
  // instead of sliding it across the yard like a rug.
  function anchorBase(game, x0, x1) {
    [x0, x1].forEach(function (x) {
      var n = W.nearestNode(game, x, 620, 1);
      if (n) n.fx = true;
    });
  }

  function applyShot(game, n) {
    W.seedAnchors(game);
    if (n === 1) return shotCollapse(game);
    if (n === 2) return shotBuild(game);
    if (n === 3) return shotBridge(game);
    return shotResult(game);
  }

  // A badly-braced tower: verticals + floors + diagonals. 'single' = one
  // diagonal per level (racks and folds); 'x' = both diagonals (snaps them
  // one by one as it racks, so the collapse sheds parts instead of folding).
  function ricketyTower(game, x0, x1, part, levels, diagMode) {
    var ys = [620, 520, 420, 320, 220, 140], i, y0, y1;
    var inset = [0, 12, 24, 34, 42, 48];
    for (i = 0; i < levels; i++) {
      y0 = ys[i]; y1 = ys[i + 1];
      var ax = x0 + inset[i], bx = x1 - inset[i];
      var cx = x0 + inset[i + 1], dx = x1 - inset[i + 1];
      span(game, part, ax, y0, bx, y0);            // floor beam
      span(game, part, ax, y0, cx, y1);            // left upright
      span(game, part, bx, y0, dx, y1);            // right upright
      if (diagMode === 'x' || i % 2 === 0) span(game, part, ax, y0, dx, y1);
      if (diagMode === 'x' || i % 2 === 1) span(game, part, bx, y0, cx, y1);
    }
    span(game, part, x0 + inset[levels], ys[levels], x1 - inset[levels], ys[levels]);
    return ys[levels];
  }

  // 1 — COVER: X-braced wooden tower mid-collapse under Quake 5, wrecking ball mid-swing.
  function shotCollapse(game) {
    ricketyTower(game, 860, 1060, 'wood', 5, 'x');
    anchorBase(game, 860, 1060);
    var ball = P.addBall(game.world, 1060, 120, 1150, 210);
    ball.bob.px = ball.bob.x + 16; // released high on the right, swinging left into the tower
    ball.bob.py = ball.bob.y;
    startTest(game, 5, 6.0); // long quake so the shot freezes mid-test, not at the result
    return { steps: 150, freeze: true };
  }

  // 2 — BUILD: half a tower, ghost beam preview, budget half spent.
  function shotBuild(game) {
    tower(game, 140, 320, 'wood', 2);
    span(game, 'steel', 140, 420, 320, 420);
    var from = W.nearestNode(game, 164, 420, 1);
    game.ghost = { from: from, to: { x: 296, y: 320 } };
    game.phase = 'build';
    return { steps: 0, freeze: true };
  }

  // 3 — BRIDGE: cart mid-span on a cable-stayed deck, balloon lifting the middle.
  function shotBridge(game) {
    var i, x;
    // Masts pinned to the ground and braced, so the cables have something to pull on.
    span(game, 'steel', 480, 420, 480, 620);
    span(game, 'steel', 800, 420, 800, 620);
    span(game, 'steel', 480, 420, 420, 620);
    span(game, 'steel', 800, 420, 900, 620);
    anchorBase(game, 480, 800);
    // Deck beams flush with the ground line, each deck node hung from BOTH masts:
    // the cables must land on the deck nodes themselves, not on spare nodes.
    for (i = 0; i < 5; i++) {
      x = 500 + i * 65;
      span(game, 'steel', x, 620, x + 65, 620);
      span(game, 'cable', 480, 420, x, 620);
      span(game, 'cable', 800, 420, x + 65, 620);
    }
    var cart = P.addCart(game.world, 460, 600);
    cart.speed = 55;
    startTest(game, 1, 1.0);
    return { steps: 110, freeze: true };
  }

  // 4 — RESULT: steel tower holds through Quake 5, banner and stars up.
  function shotResult(game) {
    tower(game, 140, 320, 'steel', 4);
    anchorBase(game, 140, 320);
    span(game, 'steel', 140, 140, 320, 140);
    startTest(game, 5, 3.0);
    return { steps: 200, freeze: true, result: true };
  }

  global.WreckShots = { applyShot: applyShot };
})(typeof window !== 'undefined' ? window : globalThis);
