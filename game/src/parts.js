// parts.js — the build catalog: what each part costs, how strong it is, what it looks like.
// One job: turn a part name + two nodes into physics, and price it.
(function (global) {
  'use strict';
  var P = global.WreckPhysics;

  // breakStrain: how far a link may stretch past its rest length before it snaps.
  var CATALOG = {
    wood:   { cost: 40, kind: 'beam',  breakStrain: 0.08, color: '#b07a3a', label: 'Wood beam' },
    steel:  { cost: 90, kind: 'beam',  breakStrain: 0.30, color: '#7d8aa0', label: 'Steel beam' },
    cable:  { cost: 15, kind: 'cable', breakStrain: 0.34, color: '#3d3d3d', label: 'Cable' },
    balloon:{ cost: 60, kind: 'balloon', breakStrain: 0.20, color: '#e14b4b', label: 'Balloon' },
    wheel:  { cost: 50, kind: 'wheel', breakStrain: 0.20, color: '#22242a', label: 'Wheel' }
  };

  function partCost(name) {
    return CATALOG[name] ? CATALOG[name].cost : 0;
  }

  function partLabel(name) {
    return CATALOG[name] ? CATALOG[name].label : name;
  }

  // Place one part between two nodes. Returns the link (or null for a balloon,
  // which is a lift force on one node, not a link).
  function placePart(world, name, a, b) {
    var spec = CATALOG[name];
    if (!spec) return null;
    if (name === 'balloon') {
      a.balloon = (a.balloon || 0) + 1;
      return { kind: 'balloon', a: a, b: null, broken: false, strain: 0, rest: 0, balloon: true };
    }
    if (name === 'wheel') {
      var w = P.addPoint(world, (a.x + b.x) / 2, (a.y + b.y) / 2, false);
      w.r = 14;
      var l1 = P.addLink(world, a, w, 'beam', spec.breakStrain);
      var l2 = P.addLink(world, w, b, 'beam', spec.breakStrain);
      return { kind: 'wheel', a: a, b: b, wheel: w, links: [l1, l2], broken: false, strain: 0, rest: 0 };
    }
    return P.addLink(world, a, b, spec.kind, spec.breakStrain);
  }

  // Count every player-built link that is still whole.
  function countStanding(world) {
    var n = 0, i, l;
    for (i = 0; i < world.links.length; i++) {
      l = world.links[i];
      if (!l.broken && (l.kind === 'beam' || l.kind === 'cable')) n++;
    }
    return n;
  }

  function countBuilt(world) {
    var n = 0, i, l;
    for (i = 0; i < world.links.length; i++) {
      l = world.links[i];
      if (l.kind === 'beam' || l.kind === 'cable') n++;
    }
    return n;
  }

  global.WreckParts = {
    CATALOG: CATALOG, partCost: partCost, partLabel: partLabel,
    placePart: placePart, countStanding: countStanding, countBuilt: countBuilt
  };
})(typeof window !== 'undefined' ? window : globalThis);
