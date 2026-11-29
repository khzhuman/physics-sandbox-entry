// physics.js — tiny verlet point-mass engine: points, links, stress, breakage.
// One job: step the simulation forward and report what broke.
(function (global) {
  'use strict';

  var GRAVITY = 900;      // px / s^2
  var DT = 1 / 60;        // fixed step
  var ITERATIONS = 8;     // constraint relaxation passes per step
  var DAMPING = 0.995;    // air drag on velocity

  function makePoint(x, y, fixed) {
    return { x: x, y: y, px: x, py: y, fx: !!fixed, r: 5, stress: 0, balloon: 0 };
  }

  function makeLink(a, b, kind, breakStrain) {
    var dx = b.x - a.x, dy = b.y - a.y;
    return {
      a: a, b: b, kind: kind, rest: Math.sqrt(dx * dx + dy * dy),
      breakStrain: breakStrain, broken: false, strain: 0, slack: kind === 'cable'
    };
  }

  function createWorld() {
    return {
      points: [], links: [], balls: [], carts: [],
      wind: 0, quake: 0, quakeTime: 0, time: 0,
      groundY: 620, onBreak: null, onLand: null
    };
  }

  function addPoint(world, x, y, fixed) {
    var p = makePoint(x, y, fixed);
    world.points.push(p);
    return p;
  }

  function addLink(world, a, b, kind, breakStrain) {
    var l = makeLink(a, b, kind, breakStrain);
    world.links.push(l);
    return l;
  }

  // A heavy wrecking ball hanging from a crane pivot by a chain link.
  function addBall(world, pivotX, pivotY, x, y) {
    var pivot = makePoint(pivotX, pivotY, true);
    var bob = makePoint(x, y, false);
    bob.r = 26;
    bob.heavy = true;
    world.points.push(pivot, bob);
    var chain = makeLink(pivot, bob, 'chain', 999);
    world.links.push(chain);
    var ball = { pivot: pivot, bob: bob, chain: chain, grabbed: false };
    world.balls.push(ball);
    return ball;
  }

  // A little cart: two wheel-points joined by a deck link, rolls on the ground.
  function addCart(world, x, y) {
    var w1 = makePoint(x - 22, y, false); w1.r = 12;
    var w2 = makePoint(x + 22, y, false); w2.r = 12;
    world.points.push(w1, w2);
    var deck = makeLink(w1, w2, 'deck', 999);
    deck.isCartDeck = true; // the cart's own axle: never a floor for its own wheels
    world.links.push(deck);
    var cart = { w1: w1, w2: w2, deck: deck, speed: 55, crossed: false };
    world.carts.push(cart);
    return cart;
  }

  function applyForces(world) {
    var dt2 = DT * DT, i, p;
    for (i = 0; i < world.points.length; i++) {
      p = world.points[i];
      if (p.fx) continue;
      var ax = world.wind * 260;
      // Slow shake (9 rad/s): a fast shake only jitters, a slow one sways the
      // tower top tens of pixels and racks a badly-braced tower apart.
      if (world.quakeTime > 0) ax += Math.sin(world.time * 9) * 620 * world.quake;
      var ay = GRAVITY - (p.balloon || 0) * 1050;
      var vx = (p.x - p.px) * DAMPING, vy = (p.y - p.py) * DAMPING;
      p.px = p.x; p.py = p.y;
      p.x += vx + ax * dt2;
      p.y += vy + ay * dt2;
    }
    // Balloons pull their anchor point up; heavy balls swing harder.
    for (i = 0; i < world.points.length; i++) {
      p = world.points[i];
      if (p.heavy) { p.x += (p.x - p.px) * 0.02; }
    }
  }

  function solveLink(l) {
    var a = l.a, b = l.b;
    var dx = b.x - a.x, dy = b.y - a.y;
    var dist = Math.sqrt(dx * dx + dy * dy) || 0.0001;
    var strain = (dist - l.rest) / l.rest;
    l.strain = strain;
    if (l.slack && dist <= l.rest) return; // cable: only pulls, never pushes
    if (l.broken) return;
    if (Math.abs(strain) > l.breakStrain) {
      l.broken = true;
      return;
    }
    var diff = (dist - l.rest) / dist;
    var wa = a.fx ? 0 : 1, wb = b.fx ? 0 : 1, sum = wa + wb;
    if (sum === 0) return;
    var ox = dx * diff, oy = dy * diff;
    a.x += ox * (wa / sum); a.y += oy * (wa / sum);
    b.x -= ox * (wb / sum); b.y -= oy * (wb / sum);
  }

  // The top of the highest unbroken beam/deck segment under a point, or null.
  // Lets cart wheels roll across a player-built deck spanning the chasm.
  function segmentSupport(world, p) {
    var best = null, i, l, ax, ay, bx, by, dx, dy, len2, t, sx, sy;
    for (i = 0; i < world.links.length; i++) {
      l = world.links[i];
      if (l.broken || l.isCartDeck || (l.kind !== 'beam' && l.kind !== 'deck')) continue;
      ax = l.a.x; ay = l.a.y; bx = l.b.x; by = l.b.y;
      dx = bx - ax; dy = by - ay;
      // Only a near-horizontal segment can be a floor: a wheel beside a mast
      // or a steep brace must not "stand" on it and ride up the slope.
      if (Math.abs(dx) < Math.abs(dy)) continue;
      len2 = dx * dx + dy * dy;
      if (len2 === 0) continue;
      t = ((p.x - ax) * dx + (p.y - ay) * dy) / len2;
      if (t < 0 || t > 1) continue;
      sx = ax + t * dx; sy = ay + t * dy;
      // True distance to the segment, not just vertical: a wheel beside a mast
      // must not "stand" on it. Only a surface under the wheel counts.
      var dd = Math.sqrt((p.x - sx) * (p.x - sx) + (p.y - sy) * (p.y - sy));
      if (p.y <= sy + 2 && dd <= p.r + 8) {
        if (best === null || sy < best) best = sy;
      }
    }
    return best;
  }

  function collide(world) {
    var i, p, c;
    for (i = 0; i < world.points.length; i++) {
      p = world.points[i];
      if (p.fx) continue;
      if (p.y + p.r > world.groundY) {
        // The chasm swallows anything that falls into it.
        if (p.x > 520 && p.x < 760) continue;
        p.y = world.groundY - p.r;
        p.py = p.y; // resting: the ground carries the weight, no velocity debt
        p.x -= (p.x - p.px) * 0.4; // ground friction
      }
      if (p.x < p.r) p.x = p.r;
      if (p.x > 1280 - p.r) p.x = 1280 - p.r;
      if (p.y < p.r) p.y = p.r;
    }
    for (i = 0; i < world.carts.length; i++) {
      c = world.carts[i];
      // Support the cart as one unit from its centre: snapping each wheel
      // separately tilts the rigid axle and launches the cart.
      var cx = (c.w1.x + c.w2.x) / 2, cy = (c.w1.y + c.w2.y) / 2;
      var centre = { x: cx, y: cy, r: 12 };
      var deckY = segmentSupport(world, centre);
      var onGround = cy + 12 >= world.groundY - 1 && !(cx > 520 && cx < 760);
      if (deckY !== null) {
        var dy = deckY - 12 - cy;
        c.w1.y += dy; c.w2.y += dy;
        // Resting on the deck: the deck carries the weight, so vertical
        // velocity resets — otherwise gravity accumulates in (y - py) while
        // the snap pins y, and the cart plunges the moment support ends.
        c.w1.py = c.w1.y; c.w2.py = c.w2.y;
      }
      if (deckY !== null || onGround) {
        // Kinematic roll: move px too, or the roll accelerates the cart.
        c.w1.x += c.speed * DT; c.w2.x += c.speed * DT;
        c.w1.px += c.speed * DT; c.w2.px += c.speed * DT;
      }
      // Crossed only counts standing on the far cliff, not flung through the air.
      if (c.w1.x > 760 && c.w1.y + c.w1.r >= world.groundY - 2 && !c.crossed) { c.crossed = true; }
    }
  }

  // The wrecking ball is a ghost without this: a heavy circle that shoves every
  // beam it touches, so a swing transfers momentum into the structure and snaps wood.
  function ballCollide(world) {
    var bi, li, ball, bob, l, ax, ay, bx, by, dx, dy, len2, t, cx, cy, ddx, ddy, dist, overlap, nx, ny;
    for (bi = 0; bi < world.balls.length; bi++) {
      ball = world.balls[bi];
      bob = ball.bob;
      for (li = 0; li < world.links.length; li++) {
        l = world.links[li];
        if (l.broken || (l.kind !== 'beam' && l.kind !== 'cable')) continue;
        ax = l.a.x; ay = l.a.y; bx = l.b.x; by = l.b.y;
        dx = bx - ax; dy = by - ay;
        len2 = dx * dx + dy * dy;
        if (len2 === 0) continue;
        t = ((bob.x - ax) * dx + (bob.y - ay) * dy) / len2;
        if (t < 0) t = 0; else if (t > 1) t = 1;
        cx = ax + t * dx; cy = ay + t * dy;
        ddx = bob.x - cx; ddy = bob.y - cy;
        dist = Math.sqrt(ddx * ddx + ddy * ddy) || 0.0001;
        overlap = bob.r + 4 - dist;
        if (overlap > 0) {
          nx = ddx / dist; ny = ddy / dist;
          // Heavy ball: it barely deflects, the beam takes the hit.
          bob.x += nx * overlap * 0.2; bob.y += ny * overlap * 0.2;
          if (!l.a.fx) { l.a.x -= nx * overlap * 1.3; l.a.y -= ny * overlap * 1.3; }
          if (!l.b.fx) { l.b.x -= nx * overlap * 1.3; l.b.y -= ny * overlap * 1.3; }
        }
      }
    }
  }

  function step(world) {
    world.time += DT;
    if (world.quakeTime > 0) world.quakeTime -= DT;
    applyForces(world);
    var iter, i, l, brokenNow = [];
    for (iter = 0; iter < ITERATIONS; iter++) {
      for (i = 0; i < world.links.length; i++) {
        l = world.links[i];
        var wasBroken = l.broken;
        solveLink(l);
        if (l.broken && !wasBroken) brokenNow.push(l);
      }
    }
    ballCollide(world);
    collide(world);
    // Stress shown on screen: worst strain this step, eased toward it.
    for (i = 0; i < world.points.length; i++) world.points[i].stress = 0;
    for (i = 0; i < world.links.length; i++) {
      l = world.links[i];
      if (l.broken || l.kind === 'chain' || l.kind === 'deck') continue;
      var s = Math.min(1, Math.abs(l.strain) / l.breakStrain);
      if (s > l.a.stress) l.a.stress = s;
      if (s > l.b.stress) l.b.stress = s;
    }
    if (brokenNow.length && world.onBreak) world.onBreak(brokenNow);
    return brokenNow;
  }

  global.WreckPhysics = {
    createWorld: createWorld, addPoint: addPoint, addLink: addLink,
    addBall: addBall, addCart: addCart, step: step, DT: DT
  };
})(typeof window !== 'undefined' ? window : globalThis);
