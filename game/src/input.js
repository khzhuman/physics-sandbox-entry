// input.js — mouse and toolbar input: place parts, erase, drag the wrecking ball.
// One job: translate pointer events into game actions. No simulation code here.
(function (global) {
  'use strict';
  var W = global.WreckWorld;

  function bindInput(game, canvas, ui) {
    var state = {
      tool: 'wood', dragFrom: null, dragTo: null,
      ballGrab: null, mouse: { x: 0, y: 0, down: false }
    };

    function pos(evt) {
      var r = canvas.getBoundingClientRect();
      return { x: evt.clientX - r.left, y: evt.clientY - r.top };
    }

    function pickTool(name) {
      state.tool = name;
      var btns = document.querySelectorAll('#toolbar .tool');
      btns.forEach(function (b) { b.classList.toggle('sel', b.dataset.part === name); });
      ui.say(toolHint(name));
    }

    function toolHint(name) {
      if (name === 'erase') return 'Click a part to erase it (half refund).';
      return 'Drag from a dot to a dot to place ' + global.WreckParts.partLabel(name) + '.';
    }

    canvas.addEventListener('mousedown', function (evt) {
      var p = pos(evt);
      state.mouse.down = true; state.mouse.x = p.x; state.mouse.y = p.y;
      if (game.phase !== 'build') {
        // In test phase the player may grab the wrecking ball and fling it.
        var w = game.world, i, ball;
        for (i = 0; i < w.balls.length; i++) {
          ball = w.balls[i];
          var d = Math.sqrt((ball.bob.x - p.x) * (ball.bob.x - p.x) + (ball.bob.y - p.y) * (ball.bob.y - p.y));
          if (d < 44) { state.ballGrab = ball; ball.bob.px = ball.bob.x; ball.bob.py = ball.bob.y; return; }
        }
        return;
      }
      if (state.tool === 'erase') {
        if (W.eraseAt(game, p.x, p.y)) ui.refresh();
        return;
      }
      var node = W.nearestNode(game, p.x, p.y, 26);
      if (!node) {
        // Clicking bare ground drops a free anchor dot (costs nothing, holds nothing).
        node = W.addNode(game, p.x, Math.min(p.y, 615), false);
      }
      state.dragFrom = node;
      state.dragTo = p;
    });

    canvas.addEventListener('mousemove', function (evt) {
      var p = pos(evt);
      state.mouse.x = p.x; state.mouse.y = p.y;
      if (state.ballGrab) {
        var b = state.ballGrab.bob;
        b.x = p.x; b.y = p.y; b.px = p.x; b.py = p.y;
      }
      if (state.dragFrom) state.dragTo = p;
    });

    canvas.addEventListener('mouseup', function (evt) {
      var p = pos(evt);
      state.mouse.down = false;
      if (state.ballGrab) { state.ballGrab = null; return; }
      if (!state.dragFrom || game.phase !== 'build') { state.dragFrom = null; return; }
      var target = W.nearestNode(game, p.x, p.y, 26);
      if (!target) target = W.addNode(game, p.x, Math.min(p.y, 615), false);
      if (target !== state.dragFrom) {
        var link = W.buildPart(game, state.tool, state.dragFrom, target);
        if (link) { global.WreckAudio.playPlace(); ui.refresh(); }
        else ui.say('Not enough budget! Erase something or press REBUILD.');
      }
      state.dragFrom = null;
      state.dragTo = null;
    });

    document.querySelectorAll('#toolbar .tool').forEach(function (btn) {
      btn.addEventListener('click', function () { pickTool(btn.dataset.part); });
    });

    return state;
  }

  global.WreckInput = { bindInput: bindInput };
})(typeof window !== 'undefined' ? window : globalThis);
