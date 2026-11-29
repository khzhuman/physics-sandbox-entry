// world.js — the yard itself: ground, gap, flag line, goals, budget and score.
// One job: hold the level state and answer "did the player beat it?".
(function (global) {
  'use strict';
  var P = global.WreckPhysics;
  var Parts = global.WreckParts;

  var BUDGET = 2000;
  var GAP = { x0: 520, x1: 760 };   // the chasm the bridge must span
  var FLAG_Y = 220;                 // tower top must rise above this line
  var QUAKE_MAX = 5;

  function createGame() {
    return {
      world: P.createWorld(),
      nodes: [],            // player anchor dots (physics points)
      built: [],            // {name, a, b, link, cost} for refund/rebuild
      phase: 'build',       // build | test | result
      budget: BUDGET,
      score: 0,
      quakeLevel: 0,
      windOn: false,
      goals: { bridge: false, height: false, survive: false },
      builtAtTestStart: 0,
      topY: 9999,
      banner: null
    };
  }

  function addNode(game, x, y, fixed) {
    var p = P.addPoint(game.world, x, y, fixed);
    p.isNode = true;
    game.nodes.push(p);
    return p;
  }

  function nearestNode(game, x, y, maxDist) {
    var best = null, bestD = maxDist, i, n, d;
    for (i = 0; i < game.nodes.length; i++) {
      n = game.nodes[i];
      d = Math.sqrt((n.x - x) * (n.x - x) + (n.y - y) * (n.y - y));
      if (d < bestD) { bestD = d; best = n; }
    }
    return best;
  }

  // Fixed ground anchors the player can build from for free.
  function seedAnchors(game) {
    var xs = [60, 180, 300, 420, 500, 780, 900, 1020, 1140, 1240];
    var i;
    for (i = 0; i < xs.length; i++) addNode(game, xs[i], 620, true);
    addNode(game, 60, 520, true);
    addNode(game, 1240, 520, true);
  }

  function spend(game, name) {
    var cost = Parts.partCost(name);
    if (game.budget < cost) return false;
    game.budget -= cost;
    return true;
  }

  function buildPart(game, name, a, b) {
    if (!spend(game, name)) return null;
    var link = Parts.placePart(game.world, name, a, b);
    if (!link) { game.budget += Parts.partCost(name); return null; }
    game.built.push({ name: name, a: a, b: b, link: link, cost: Parts.partCost(name) });
    return link;
  }

  // Remove a built part, refund half its cost.
  function eraseAt(game, x, y) {
    var i, rec, l, mx, my, d;
    for (i = game.built.length - 1; i >= 0; i--) {
      rec = game.built[i];
      l = rec.link;
      if (!l.a || !l.b) continue;
      mx = (l.a.x + l.b.x) / 2; my = (l.a.y + l.b.y) / 2;
      d = Math.sqrt((mx - x) * (mx - x) + (my - y) * (my - y));
      if (d < 26) {
        l.broken = true;
        if (l.links) l.links.forEach(function (s) { s.broken = true; });
        game.budget += Math.floor(rec.cost / 2);
        game.built.splice(i, 1);
        return true;
      }
    }
    return false;
  }

  // Snapshot the built structure so REBUILD can restore it after a test.
  function snapshot(game) {
    return game.built.map(function (rec) {
      return { name: rec.name, ax: rec.a.x, ay: rec.a.y, bx: rec.b.x, by: rec.b.y };
    });
  }

  function restore(game, snap) {
    game.world = P.createWorld();
    game.nodes = [];
    game.built = [];
    seedAnchors(game);
    var i, s, a, b;
    for (i = 0; i < snap.length; i++) {
      s = snap[i];
      a = nearestNode(game, s.ax, s.ay, 1) || addNode(game, s.ax, s.ay, false);
      b = nearestNode(game, s.bx, s.by, 1) || addNode(game, s.bx, s.by, false);
      var link = Parts.placePart(game.world, s.name, a, b);
      game.built.push({ name: s.name, a: a, b: b, link: link, cost: Parts.partCost(s.name) });
    }
    game.budget = BUDGET - snap.reduce(function (t, s) { return t + Parts.partCost(s.name); }, 0);
  }

  // Score the test: surviving parts pay, height pays, each goal pays.
  function scoreTest(game) {
    var standing = Parts.countStanding(game.world);
    var total = game.builtAtTestStart || 1;
    var score = standing * 10;
    var top = game.topY;
    if (top < FLAG_Y) score += 500;
    if (game.goals.bridge) score += 1500;
    if (game.goals.height) score += 1000;
    if (game.goals.survive) score += 2000;
    if (standing === total && total > 4) score += 1000;
    game.score = score;
    return score;
  }

  function checkGoals(game) {
    var w = game.world, i, c, p;
    for (i = 0; i < w.carts.length; i++) {
      c = w.carts[i];
      if (c.crossed) game.goals.bridge = true;
    }
    // Height counts only for nodes that belong to a structure still standing:
    // a loose node flung above the line by a collapse must not tick the goal.
    game.topY = 9999;
    for (i = 0; i < w.points.length; i++) w.points[i].standing = false;
    for (i = 0; i < w.links.length; i++) {
      var l = w.links[i];
      if (!l.broken && (l.kind === 'beam' || l.kind === 'cable')) {
        l.a.standing = true;
        l.b.standing = true;
      }
    }
    for (i = 0; i < game.nodes.length; i++) {
      p = game.nodes[i];
      if (p.standing && p.y < game.topY) game.topY = p.y;
    }
    if (game.topY < FLAG_Y) game.goals.height = true;
    if (game.phase === 'test' && game.quakeLevel >= QUAKE_MAX && game.world.quakeTime <= 0) {
      var total = game.builtAtTestStart || 1;
      if (Parts.countStanding(w) / total >= 0.8) game.goals.survive = true;
    }
  }

  function starsFor(game) {
    var n = 0;
    if (game.goals.bridge) n++;
    if (game.goals.height) n++;
    if (game.goals.survive) n++;
    return n;
  }

  global.WreckWorld = {
    BUDGET: BUDGET, GAP: GAP, FLAG_Y: FLAG_Y, QUAKE_MAX: QUAKE_MAX,
    createGame: createGame, addNode: addNode, nearestNode: nearestNode,
    seedAnchors: seedAnchors, buildPart: buildPart, eraseAt: eraseAt,
    snapshot: snapshot, restore: restore, scoreTest: scoreTest,
    checkGoals: checkGoals, starsFor: starsFor
  };
})(typeof window !== 'undefined' ? window : globalThis);
