// Styling rules, tuned to Owen's profile:
// 5'6", athletic V-shape, strong thighs, prefers baggy pants, medium contrast,
// neutral undertone. Best near the face: navy, charcoal, pine/forest green,
// slate blue, burgundy, cream, chocolate brown, black. Away from face: camel,
// olive, taupe, black. Avoid near face: beige/tan that matches skin, mustard.
(function () {
  const NEUTRAL = new Set(['black', 'charcoal', 'grey', 'white', 'cream', 'tan', 'brown', 'navy', 'denim']);
  const FACE_LOVE = new Set(['navy', 'charcoal', 'green', 'slate', 'burgundy', 'cream', 'brown', 'black', 'white']);
  const FACE_AVOID = new Set(['tan', 'mustard', 'orange']);
  const GOOD_PAIRS = [
    ['navy', 'grey'], ['navy', 'cream'], ['navy', 'tan'], ['navy', 'denim'], ['navy', 'brown'],
    ['green', 'cream'], ['green', 'tan'], ['green', 'denim'], ['green', 'grey'], ['green', 'brown'], ['green', 'black'],
    ['black', 'grey'], ['black', 'cream'], ['black', 'denim'], ['black', 'olive'], ['black', 'tan'],
    ['brown', 'cream'], ['brown', 'denim'], ['charcoal', 'cream'], ['charcoal', 'denim'], ['charcoal', 'tan'],
    ['olive', 'cream'], ['olive', 'denim'], ['olive', 'grey'], ['slate', 'cream'], ['slate', 'grey'],
    ['burgundy', 'grey'], ['burgundy', 'denim'], ['burgundy', 'cream'], ['burgundy', 'navy'],
    ['cream', 'grey'], ['cream', 'denim'], ['tan', 'denim'],
  ].map(p => p.slice().sort().join('+'));
  const BAD_PAIRS = {
    'green+olive': 'Two different greens compete. Pair one green with a neutral.',
    'black+navy': 'Navy next to black can look like a mismatch.',
    'black+brown': 'Black and brown side by side read a bit off.',
  };
  const OCCASIONS = {
    any: { label: 'Any', ideal: null },
    class: { label: 'Class', ideal: 2 },
    out: { label: 'Going out', ideal: 2.5 },
    date: { label: 'Date', ideal: 3 },
    dressy: { label: 'Dressy', ideal: 3 },
    gym: { label: 'Gym', ideal: 1 },
  };
  const FIT_COMBOS = {
    'Tight/Baggy': [12, 'Fitted top with roomy pants shows off your shoulders and gives your thighs room.'],
    'Regular/Baggy': [10, 'Regular top with baggy pants is relaxed and balanced on you.'],
    'Baggy/Baggy': [3, 'All baggy works for streetwear, but at your height one oversized piece usually reads cleaner.'],
    'Baggy/Regular': [7, 'A boxy top over straighter pants keeps the shape clean.'],
    'Regular/Regular': [8, 'Regular on regular is classic and proportional.'],
    'Tight/Regular': [6, 'Fitted top with regular pants looks sharp and shows your build.'],
    'Tight/Tight': [-10, 'Tight top and tight pants is a lot for your build. Loosen one of them.'],
    'Regular/Tight': [-2, 'Tight pants tend to pull across your thighs.'],
    'Baggy/Tight': [-4, 'Baggy top with tight pants makes your legs look short.'],
  };

  function lightness(hex) {
    const n = parseInt(hex.slice(1), 16);
    const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => {
      v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    const Y = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    return 116 * Math.cbrt(Y) - 16; // CIE L*
  }

  function pairKey(a, b) { return [a, b].sort().join('+'); }

  // o = {outer, layer, top, bottom, shoes} (item objects or null)
  // ctx = {occasion, weather:{temp, snowy, rainy}, recent:Set(ids worn in last 2 days), favs}
  function score(o, ctx) {
    const R = []; let s = 45;
    const add = (pts, text) => { s += pts; if (text) R.push({ pts, text }); };
    const face = o.layer || o.top; const bottom = o.bottom; const shoes = o.shoes;
    if (!face || !bottom) return { score: 0, reasons: [{ pts: 0, text: 'Pick a top and pants.' }] };

    // Fit
    const fc = FIT_COMBOS[face.fit + '/' + bottom.fit];
    if (fc) add(fc[0], fc[1]);
    if (o.layer && o.top) {
      if (o.top.fit === 'Baggy' && o.layer.fit !== 'Baggy') add(-6, 'A baggy tee will bunch under a fitted layer.');
      if (o.top.fit === 'Tight' && o.layer.fit === 'Baggy') add(2, 'Fitted tee under a roomy layer sits smooth.');
    }
    if (o.outer && o.layer && o.layer.fit === 'Baggy' && o.outer.fit !== 'Baggy') add(-3, 'A bulky layer under a regular jacket can get tight in the arms.');
    const baggyCount = [o.outer, face, bottom].filter(x => x && x.fit === 'Baggy').length;
    if (baggyCount >= 3) add(-5, 'Three baggy pieces can swallow a 5\u20326\u2033 frame.');

    // Color near the face
    if (FACE_LOVE.has(face.color)) add(6, `${cap(face.color)} near your face is one of your best colors.`);
    else if (FACE_AVOID.has(face.color)) add(-5, `${cap(face.color)} near your face can wash you out. Better under a layer or as pants.`);
    if (o.outer && FACE_LOVE.has(o.outer.color)) add(2);

    // Top vs pants color
    const pk = pairKey(face.color, bottom.color);
    if (face.color === bottom.color && face.color !== 'denim') add(-8, 'Top and pants are the same color. Break it up.');
    else if (GOOD_PAIRS.includes(pk)) add(8, `${cap(face.color)} with ${bottom.color} is a proven pairing.`);
    if (BAD_PAIRS[pk]) add(-5, BAD_PAIRS[pk]);
    if (o.layer && o.top) {
      const k2 = pairKey(o.layer.color, o.top.color);
      if (BAD_PAIRS[k2]) add(-3, BAD_PAIRS[k2]);
    }

    // Light/dark contrast (medium contrast coloring)
    const dL = Math.abs(lightness(face.hex) - lightness(bottom.hex));
    if (dL >= 25) add(7, 'Good light/dark contrast between top and pants.');
    else if (dL < 10 && face.color !== bottom.color) add(-4, 'Top and pants are close in shade and blur together.');

    // Accent colors
    const pieces = [o.outer, o.layer, o.top, bottom, shoes].filter(Boolean);
    const accents = new Set(pieces.map(p => p.color).filter(c => !NEUTRAL.has(c)));
    if (accents.size >= 3) add(-10, 'Too many colors at once. Keep it to one or two accents.');
    else if (accents.size === 0) add(1);

    // Shoes
    if (shoes) {
      if (shoes.boot && bottom.form === 1) add(-5, 'Duck boots look off with sweatpants.');
      if (shoes.color === 'brown' && bottom.color === 'black') add(-4, 'Brown boots with black pants clash a little.');
      if (shoes.color === 'brown' && ['denim', 'brown', 'grey', 'navy'].includes(bottom.color)) add(3, 'Brown boots ground denim and earth tones well.');
      const k3 = pairKey(shoes.color, bottom.color);
      if (shoes.color === bottom.color && shoes.color === 'tan') add(-2);
      if (BAD_PAIRS[k3] && k3 !== 'black+brown') add(-2);
    }

    // Occasion
    const oc = OCCASIONS[ctx.occasion] || OCCASIONS.any;
    if (oc.ideal) {
      let off = 0;
      pieces.forEach(p => { off += Math.max(0, Math.abs(p.form - oc.ideal) - 0.5); });
      if (off > 0) add(-Math.round(off * 3), off >= 2 ? `Some pieces are off for ${oc.label.toLowerCase()}.` : null);
      if ((ctx.occasion === 'date' || ctx.occasion === 'dressy') && bottom.form === 1) add(-15, 'Save the sweatpants for class or the gym.');
      if (ctx.occasion === 'dressy' && pieces.some(p => p.graphic)) add(-8, 'Skip graphics for something dressy.');
      if (ctx.occasion === 'gym' && bottom.form >= 3) add(-10, 'Chinos at the gym? Go sweats.');
      if (ctx.occasion === 'gym' && shoes && shoes.boot) add(-12, 'Wear sneakers to the gym.');
    }

    // Weather
    const w = ctx.weather;
    if (w && typeof w.temp === 'number') {
      const t = w.temp;
      if (t < 40) {
        if (!o.outer) add(-12, `It's ${Math.round(t)}\u00b0F. Add a jacket.`); else add(4, 'Jacket on for the cold.');
        if (!o.layer) add(-6, 'Add a sweater or hoodie under the jacket.');
        if (shoes && shoes.boot) add(6, 'Boots are right for the cold and slush.');
      } else if (t < 60) {
        if (o.layer) add(4, 'A layer suits today\u2019s temperature.'); else add(-4, `It's ${Math.round(t)}\u00b0F. A sweater would help.`);
      } else if (t > 72 && o.layer) add(-8, 'Probably too warm for a layer today.');
      if ((w.snowy || w.rainy) && shoes) {
        if (shoes.boot) add(5, w.snowy ? 'Boots for the snow.' : 'Boots keep your feet dry.');
        else add(-4, w.snowy ? 'Sneakers in snow will soak through.' : 'Rain today, sneakers may get wet.');
      }
    }

    // Variety and favorites
    pieces.forEach(p => {
      if (ctx.recent && ctx.recent.has(p.id)) add(-4, `You wore the ${p.name.toLowerCase()} recently.`);
      if (ctx.favs && ctx.favs.has(p.id)) add(2);
    });

    s = Math.max(0, Math.min(100, Math.round(s)));
    R.sort((a, b) => Math.abs(b.pts) - Math.abs(a.pts));
    return { score: s, reasons: R };
  }

  function label(s) { return s >= 85 ? 'Great' : s >= 72 ? 'Solid' : s >= 60 ? 'OK' : 'Risky'; }
  function cap(x) { return x.charAt(0).toUpperCase() + x.slice(1); }

  // pools = {cat: [items]}, rows = ['outer','layer','top','bottom','shoes'] active rows,
  // locked = {cat: item}
  function generate(pools, rows, locked, ctx, tries = 700) {
    const pick = a => a[Math.floor(Math.random() * a.length)];
    const best = [];
    for (let i = 0; i < tries; i++) {
      const o = { outer: null, layer: null, top: null, bottom: null, shoes: null };
      for (const r of rows) {
        o[r] = locked[r] || (pools[r] && pools[r].length ? pick(pools[r]) : null);
      }
      const res = score(o, ctx);
      best.push({ o, ...res });
      if (best.length > 30) { best.sort((a, b) => b.score - a.score); best.length = 12; }
    }
    best.sort((a, b) => b.score - a.score);
    // avoid identical combos at the top; choose among top few for variety
    const seen = new Set(); const uniq = [];
    for (const b of best) {
      const k = rows.map(r => b.o[r] && b.o[r].id).join('|');
      if (!seen.has(k)) { seen.add(k); uniq.push(b); }
      if (uniq.length >= 4) break;
    }
    const w = [5, 3, 2, 1].slice(0, uniq.length); const tot = w.reduce((a, b) => a + b, 0);
    let r = Math.random() * tot;
    for (let i = 0; i < uniq.length; i++) { r -= w[i]; if (r <= 0) return uniq[i]; }
    return uniq[0];
  }

  window.Stylist = { score, generate, label, lightness, OCCASIONS };
})();
