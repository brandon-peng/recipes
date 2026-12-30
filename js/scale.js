// Scaling math: ingredient amounts, unit conversion, friendly fractions, step times.
// No DOM code here, so the same file runs in the browser and in Node tests.
(function (root) {
  'use strict';

  // Unit aliases -> canonical unit
  var ALIASES = {
    t: 'tsp', tsp: 'tsp', tsps: 'tsp', teaspoon: 'tsp', teaspoons: 'tsp',
    T: 'tbsp', tbsp: 'tbsp', tbsps: 'tbsp', tbs: 'tbsp', tablespoon: 'tbsp', tablespoons: 'tbsp',
    c: 'cup', cup: 'cup', cups: 'cup',
    'fl oz': 'fl oz', floz: 'fl oz', 'fluid ounce': 'fl oz', 'fluid ounces': 'fl oz',
    oz: 'oz', ounce: 'oz', ounces: 'oz',
    lb: 'lb', lbs: 'lb', pound: 'lb', pounds: 'lb',
    g: 'g', gram: 'g', grams: 'g',
    kg: 'kg', kilogram: 'kg', kilograms: 'kg',
    ml: 'ml', mL: 'ml', milliliter: 'ml', milliliters: 'ml',
    l: 'l', L: 'l', liter: 'l', liters: 'l', litre: 'l', litres: 'l'
  };

  // Each family has a base unit (factor 1). Candidates are tried largest first;
  // a candidate wins when the amount is at least `min` of it and lands on a
  // "nice" fraction of that unit (denominators in `dens`).
  var FAMILIES = {
    // US volume, base = tsp. Food recipes.
    volume: {
      factors: { tsp: 1, tbsp: 3, 'fl oz': 6, cup: 48 },
      candidates: [
        { unit: 'cup', min: 0.25, dens: [1, 2, 3, 4] },
        { unit: 'tbsp', min: 1, dens: [1, 2] },
        { unit: 'tsp', min: 0, dens: [1, 2, 4, 8] }
      ]
    },
    // Bar volume, base = tsp. Drink recipes, where "oz" means fluid ounces.
    bar: {
      factors: { tsp: 1, tbsp: 3, oz: 6, 'fl oz': 6, cup: 48 },
      candidates: [
        { unit: 'cup', min: 1, dens: [1, 2, 3, 4] },
        { unit: 'oz', min: 0.5, dens: [1, 2, 4] },
        { unit: 'tsp', min: 0, dens: [1, 2, 4] }
      ]
    },
    // US weight, base = oz.
    weight: {
      factors: { oz: 1, lb: 16 },
      candidates: [
        { unit: 'lb', min: 1, dens: [1, 2, 4] },
        { unit: 'oz', min: 0, dens: [1, 2, 4] }
      ]
    },
    metricMass: {
      factors: { g: 1, kg: 1000 },
      candidates: [
        { unit: 'kg', min: 1, dens: [1, 2, 4, 10] },
        { unit: 'g', min: 0, dens: [1] }
      ]
    },
    metricVolume: {
      factors: { ml: 1, l: 1000 },
      candidates: [
        { unit: 'l', min: 1, dens: [1, 2, 4, 10] },
        { unit: 'ml', min: 0, dens: [1] }
      ]
    }
  };

  var PLURALS = {
    cup: 'cups', clove: 'cloves', can: 'cans', slice: 'slices', pinch: 'pinches',
    dash: 'dashes', sprig: 'sprigs', stick: 'sticks', piece: 'pieces', bunch: 'bunches'
  };

  var EPS = 1e-9;

  function normalizeUnit(unit) {
    if (unit == null) return '';
    var u = String(unit).trim();
    if (ALIASES[u]) return ALIASES[u];
    var lower = u.toLowerCase().replace(/\.$/, '');
    return ALIASES[lower] || lower;
  }

  function familyFor(unit, type) {
    if (type === 'drink' && FAMILIES.bar.factors[unit]) return 'bar';
    var names = ['volume', 'weight', 'metricMass', 'metricVolume'];
    for (var i = 0; i < names.length; i++) {
      if (FAMILIES[names[i]].factors[unit]) return names[i];
    }
    return null;
  }

  // True when value sits on (or within a hair of) k/d for one of the denominators.
  function isNice(value, dens) {
    for (var i = 0; i < dens.length; i++) {
      var d = dens[i];
      var n = Math.round(value * d);
      if (n === 0) continue;
      if (Math.abs(value - n / d) <= 0.02 / d) return true;
    }
    return false;
  }

  // Pick the unit that reads best for an amount. Returns {qty, unit}.
  function bestUnit(qty, unit, type) {
    var fam = familyFor(unit, type);
    if (!fam || !(qty > 0)) return { qty: qty, unit: unit };
    var f = FAMILIES[fam];
    var base = qty * f.factors[unit];
    for (var i = 0; i < f.candidates.length; i++) {
      var c = f.candidates[i];
      var v = base / f.factors[c.unit];
      if (v + EPS >= c.min && isNice(v, c.dens)) return { qty: v, unit: c.unit };
    }
    return { qty: qty, unit: unit }; // nothing nicer: keep the recipe's own unit
  }

  // Friendly fractions
  var GLYPHS = {
    '1/2': '½', '1/3': '⅓', '2/3': '⅔', '1/4': '¼', '3/4': '¾',
    '1/8': '⅛', '3/8': '⅜', '5/8': '⅝', '7/8': '⅞'
  };
  var FRACTIONS = [[1, 2], [1, 3], [2, 3], [1, 4], [3, 4], [1, 8], [3, 8], [5, 8], [7, 8]];

  function formatQty(value) {
    if (value == null || isNaN(value)) return '';
    if (value <= 0) return '0';
    var whole = Math.floor(value + EPS);
    var frac = value - whole;
    if (frac < 0.02) return String(whole);
    if (frac > 0.98) return String(whole + 1);
    var best = null, bestErr = 1;
    for (var i = 0; i < FRACTIONS.length; i++) {
      var err = Math.abs(frac - FRACTIONS[i][0] / FRACTIONS[i][1]);
      if (err < bestErr) { bestErr = err; best = FRACTIONS[i]; }
    }
    if (bestErr <= 0.02) {
      var g = GLYPHS[best[0] + '/' + best[1]];
      return whole ? whole + g : g;
    }
    // Not close to a kitchen fraction: plain decimal
    if (value >= 10) return String(Math.round(value));
    return String(Math.round(value * 100) / 100);
  }

  // Parse "1 1/2", "3/4", "1.5", "1½" into a number. Returns NaN on bad input.
  function parseQty(text) {
    if (typeof text === 'number') return text;
    var s = String(text || '').trim();
    if (!s) return NaN;
    Object.keys(GLYPHS).forEach(function (k) {
      s = s.split(GLYPHS[k]).join(' ' + k);
    });
    s = s.trim();
    var m = s.match(/^(\d+)\s+(\d+)\/(\d+)$/);
    if (m) return Number(m[1]) + Number(m[2]) / Number(m[3]);
    m = s.match(/^(\d+)\/(\d+)$/);
    if (m) return Number(m[1]) / Number(m[2]);
    if (/^\d*\.?\d+$/.test(s)) return Number(s);
    return NaN;
  }

  function unitLabel(unit, qty) {
    if (!unit) return '';
    if (qty > 1 + EPS && PLURALS[unit]) return PLURALS[unit];
    return unit;
  }

  function scaleFactor(wanted, base) {
    if (!(base > 0) || !(wanted > 0)) return 1;
    return wanted / base;
  }

  // Returns {qty, unit, qtyText, unitText} for one ingredient.
  function scaleIngredient(ing, scale, type) {
    var qty = parseQty(ing.qty);
    var unit = normalizeUnit(ing.unit);
    if (isNaN(qty)) {
      // "to taste" style entries: leave as written
      return { qty: null, unit: ing.unit || '', qtyText: ing.qty == null ? '' : String(ing.qty), unitText: ing.unit || '' };
    }
    var scaled = qty * scale;
    var out = { qty: scaled, unit: ing.unit || '' };
    // At the base serving count, show the recipe exactly as written.
    if (Math.abs(scale - 1) > EPS) out = bestUnit(scaled, unit, type);
    return {
      qty: out.qty,
      unit: out.unit,
      qtyText: formatQty(out.qty),
      unitText: unitLabel(out.unit, out.qty)
    };
  }

  function formatMinutes(min) {
    var m = Math.round(min);
    if (m < 60) return m + ' min';
    var h = Math.floor(m / 60), r = m % 60;
    return r ? h + ' hr ' + r + ' min' : h + ' hr';
  }

  // Returns {minutes, batches, timeText, note} for one step. Untimed steps get null minutes.
  // size:  time x scale^0.67, with a check-for-doneness note when scaled.
  // batch: same time per batch; batches = ceil(scale / per_batch), where per_batch is
  //        how many base recipes fit in one batch (1 = the whole base recipe at once).
  function scaleStep(step, scale) {
    var time = Number(step.time);
    var kind = step.scale || 'fixed';
    var res = { minutes: null, batches: null, timeText: '', note: '' };
    if (kind === 'batch') {
      var per = Number(step.per_batch) > 0 ? Number(step.per_batch) : 1;
      res.batches = Math.max(1, Math.ceil(scale / per - EPS));
    }
    if (!(time > 0)) {
      if (res.batches > 1) res.timeText = res.batches + ' batches';
      return res;
    }
    if (kind === 'size') {
      res.minutes = time * Math.pow(scale, 0.67);
      var scaled = Math.abs(scale - 1) > EPS;
      res.timeText = (scaled ? 'about ' : '') + formatMinutes(res.minutes);
      if (scaled) res.note = 'Check for doneness';
    } else if (kind === 'batch') {
      res.minutes = time;
      res.timeText = res.batches > 1
        ? res.batches + ' batches × ' + formatMinutes(time)
        : formatMinutes(time);
    } else {
      res.minutes = time;
      res.timeText = formatMinutes(time);
    }
    return res;
  }

  var api = {
    normalizeUnit: normalizeUnit,
    bestUnit: bestUnit,
    formatQty: formatQty,
    parseQty: parseQty,
    scaleFactor: scaleFactor,
    scaleIngredient: scaleIngredient,
    scaleStep: scaleStep,
    formatMinutes: formatMinutes
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Scale = api;
})(this);
