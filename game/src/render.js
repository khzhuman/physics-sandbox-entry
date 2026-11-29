// render.js — everything the eye sees: sky, yard, parts, stress, debris, labels.
// One job: draw the current game state on the canvas. No simulation code here.
(function (global) {
  'use strict';
  var W = global.WreckWorld;

  function stressColor(s) {
    // Green (relaxed) -> yellow -> red (about to snap).
    if (s < 0.5) return 'rgb(' + Math.round(90 + s * 330) + ',200,90)';
    return 'rgb(230,' + Math.round(200 - (s - 0.5) * 340) + ',60)';
  }

  function draw(game, ctx, fx, drag) {
    var w = game.world;
    ctx.save();
    if (fx.shake > 0.5) ctx.translate((Math.random() - 0.5) * fx.shake, (Math.random() - 0.5) * fx.shake);

    // Sky, sun, clouds, distant hills.
    var sky = ctx.createLinearGradient(0, 0, 0, 678);
    sky.addColorStop(0, '#7fb2dd'); sky.addColorStop(1, '#cfe4f2');
    ctx.fillStyle = sky; ctx.fillRect(-20, -20, 1320, 720);
    ctx.fillStyle = '#ffd76a';
    ctx.beginPath(); ctx.arc(1120, 90, 42, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    [[200, 90], [640, 60], [980, 150]].forEach(function (c) {
      ctx.beginPath();
      ctx.ellipse(c[0], c[1], 70, 22, 0, 0, Math.PI * 2); ctx.fill();
    });
    ctx.fillStyle = '#8fae7e';
    ctx.beginPath(); ctx.moveTo(0, 620); ctx.lineTo(0, 520);
    ctx.quadraticCurveTo(300, 440, 640, 540); ctx.quadraticCurveTo(1000, 620, 1280, 500);
    ctx.lineTo(1280, 620); ctx.closePath(); ctx.fill();

    // Flag line: tower top must rise above it.
    ctx.strokeStyle = '#b3402e'; ctx.setLineDash([8, 6]); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, W.FLAG_Y); ctx.lineTo(1280, W.FLAG_Y); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#b3402e'; ctx.font = 'bold 13px Verdana';
    ctx.fillText('FLAG LINE — build above this!', 14, W.FLAG_Y - 8);

    // Ground slabs with the chasm gap in the middle.
    ctx.fillStyle = '#6b5a44'; ctx.fillRect(0, 620, 520, 58);
    ctx.fillStyle = '#6b5a44'; ctx.fillRect(760, 620, 520, 58);
    ctx.fillStyle = '#7d6b52';
    ctx.fillRect(0, 620, 520, 8); ctx.fillRect(760, 620, 520, 8);
    ctx.fillStyle = '#3d3428'; ctx.font = 'bold 15px Verdana';
    ctx.fillText('THE GAP — bridge it!', 560, 668);
    ctx.fillStyle = '#8a6d4b';
    ctx.fillRect(0, 600, 1280, 4);

    // Crane that holds the wrecking ball.
    ctx.strokeStyle = '#4a4a52'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(1180, 620); ctx.lineTo(1180, 120); ctx.lineTo(1060, 120); ctx.stroke();
    ctx.fillStyle = '#4a4a52'; ctx.fillRect(1162, 600, 36, 20);

    drawLinks(game, ctx);
    drawNodes(game, ctx);
    drawBalls(game, ctx);
    drawCarts(game, ctx);
    drawParticles(ctx, fx);
    if (drag && drag.dragFrom && drag.dragTo) drawGhost(ctx, drag);
    ctx.restore();

    // On-canvas score shout, big enough to read at a glance.
    ctx.fillStyle = 'rgba(20,22,28,.75)';
    ctx.fillRect(10, 10, 250, 46);
    ctx.fillStyle = '#ffd76a'; ctx.font = 'bold 24px Verdana';
    ctx.fillText('SCORE ' + game.score, 20, 42);
  }

  function drawLinks(game, ctx) {
    var w = game.world, i, l;
    for (i = 0; i < w.links.length; i++) {
      l = w.links[i];
      if (l.broken) continue;
      if (l.kind === 'chain') {
        ctx.strokeStyle = '#333'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(l.a.x, l.a.y); ctx.lineTo(l.b.x, l.b.y); ctx.stroke();
        continue;
      }
      if (l.kind === 'deck') continue; // drawn with the cart
      var s = Math.min(1, Math.abs(l.strain || 0) / (l.breakStrain || 1));
      ctx.lineCap = 'round';
      if (l.kind === 'cable') {
        ctx.strokeStyle = s > 0.55 ? stressColor(s) : '#2e2e2e';
        ctx.lineWidth = 2;
      } else {
        ctx.strokeStyle = stressColor(s);
        ctx.lineWidth = l.kind === 'beam' ? 7 : 5;
      }
      ctx.beginPath(); ctx.moveTo(l.a.x, l.a.y); ctx.lineTo(l.b.x, l.b.y); ctx.stroke();
      if (l.kind === 'beam') {
        // Wood grain / steel rivet hint along the beam.
        ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 1;
        var mx = (l.a.x + l.b.x) / 2, my = (l.a.y + l.b.y) / 2;
        ctx.beginPath(); ctx.moveTo(l.a.x, l.a.y); ctx.lineTo(mx, my); ctx.stroke();
        ctx.beginPath(); ctx.arc(mx, my, 2, 0, Math.PI * 2); ctx.fill();
      }
    }
    // Balloons: red bubbles floating above their anchor node.
    for (i = 0; i < game.built.length; i++) {
      var rec = game.built[i];
      if (rec.name !== 'balloon' || !rec.link || rec.link.broken) continue;
      var n = rec.a;
      ctx.fillStyle = '#e14b4b';
      ctx.beginPath(); ctx.arc(n.x, n.y - 34, 16, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#7d2a2a'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(n.x, n.y - 18); ctx.lineTo(n.x, n.y); ctx.stroke();
    }
  }

  function drawNodes(game, ctx) {
    var i, n;
    for (i = 0; i < game.nodes.length; i++) {
      n = game.nodes[i];
      ctx.fillStyle = n.fx ? '#3a3f52' : '#f2ede3';
      ctx.strokeStyle = '#22242a'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(n.x, n.y, n.fx ? 7 : 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
  }

  function drawBalls(game, ctx) {
    var i, ball;
    for (i = 0; i < game.world.balls.length; i++) {
      ball = game.world.balls[i];
      ctx.fillStyle = '#22242a';
      ctx.beginPath(); ctx.arc(ball.bob.x, ball.bob.y, 26, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#555a6b';
      ctx.beginPath(); ctx.arc(ball.bob.x - 8, ball.bob.y - 8, 8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f2ede3'; ctx.font = 'bold 11px Verdana';
      ctx.fillText('WRECK', ball.bob.x - 20, ball.bob.y + 4);
    }
  }

  function drawCarts(game, ctx) {
    var i, c;
    for (i = 0; i < game.world.carts.length; i++) {
      c = game.world.carts[i];
      ctx.fillStyle = '#f5a623';
      ctx.fillRect(c.w1.x - 10, c.w1.y - 34, 64, 22);
      ctx.fillStyle = '#b3402e'; ctx.font = 'bold 11px Verdana';
      ctx.fillText('CART', c.w1.x + 8, c.w1.y - 18);
      [c.w1, c.w2].forEach(function (wh) {
        ctx.fillStyle = '#22242a';
        ctx.beginPath(); ctx.arc(wh.x, wh.y, 12, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#888';
        ctx.beginPath(); ctx.arc(wh.x, wh.y, 4, 0, Math.PI * 2); ctx.fill();
      });
    }
  }

  function drawParticles(ctx, fx) {
    var i, p;
    for (i = 0; i < fx.particles.length; i++) {
      p = fx.particles[i];
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
  }

  function drawGhost(ctx, drag) {
    ctx.strokeStyle = 'rgba(245,166,35,.9)'; ctx.lineWidth = 4; ctx.setLineDash([6, 4]);
    ctx.beginPath(); ctx.moveTo(drag.dragFrom.x, drag.dragFrom.y);
    ctx.lineTo(drag.dragTo.x, drag.dragTo.y); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#f5a623';
    ctx.beginPath(); ctx.arc(drag.dragTo.x, drag.dragTo.y, 5, 0, Math.PI * 2); ctx.fill();
  }

  global.WreckRender = { draw: draw };
})(typeof window !== 'undefined' ? window : globalThis);
