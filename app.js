(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const el = (tag, attrs = {}, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
    }
    kids.flat().forEach(c => c != null && e.append(c));
    return e;
  };

  const CATS = [
    { id: 'outer', label: 'Jacket', plural: 'Jackets' },
    { id: 'layer', label: 'Layer', plural: 'Layers' },
    { id: 'top', label: 'Top', plural: 'Tops' },
    { id: 'bottom', label: 'Bottom', plural: 'Bottoms' },
    { id: 'shoes', label: 'Shoes', plural: 'Shoes' },
    { id: 'extra', label: 'Extra', plural: 'Extras' },
  ];
  const ROW_W = { outer: 1, layer: 1, top: 1, bottom: 1.45, shoes: 0.62 };
  const FITS = ['Baggy', 'Regular', 'Tight'];
  const COLORS = {
    black: '#1c1c1f', charcoal: '#45454b', grey: '#9a9a9a', white: '#f2f2f0', cream: '#e8dfcf', tan: '#c2b19a',
    brown: '#6b4f3e', navy: '#2b3150', denim: '#8fa3ba', green: '#2f5a4f', olive: '#6b6b4a', slate: '#6f8a99',
    burgundy: '#6b2a35', other: '#999999',
  };
  const PLACES = { evanston: { name: 'Evanston', lat: 42.0451, lon: -87.6877 } };
  const KEY = 'fits.v1';

  // ---------- data ----------
  const fresh = () => ({
    over: {}, custom: [], saved: [], log: [],
    settings: { occasion: 'any', rows: { outer: false, layer: true }, loc: 'evanston' },
    cur: {}, locks: {}, weather: null,
  });
  let D;
  try { D = Object.assign(fresh(), JSON.parse(localStorage.getItem(KEY) || 'null') || {}); } catch (e) { D = fresh(); }
  const save = () => localStorage.setItem(KEY, JSON.stringify(D));
  const imgURLs = {};

  function allItems(includeHidden) {
    const seed = window.SEED_ITEMS.map(it => Object.assign({}, it, D.over[it.id] || {}));
    const custom = D.custom.map(it => Object.assign({}, it, { img: imgURLs[it.id] || '' }));
    return seed.concat(custom).filter(it => includeHidden || !it.hidden);
  }
  const byId = id => allItems(true).find(i => i.id === id);
  const available = it => it.away !== true;

  function updateItem(id, patch) {
    const c = D.custom.find(x => x.id === id);
    if (c) Object.assign(c, patch);
    else D.over[id] = Object.assign(D.over[id] || {}, patch);
    save();
  }

  // IndexedDB for custom photos
  const idb = (() => {
    let dbp;
    const open = () => dbp || (dbp = new Promise((res, rej) => {
      const r = indexedDB.open('fits-img', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('img');
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    }));
    const tx = async (mode, fn) => {
      const db = await open();
      return new Promise((res, rej) => {
        const t = db.transaction('img', mode); const st = t.objectStore('img');
        const out = fn(st); t.oncomplete = () => res(out && out.result); t.onerror = () => rej(t.error);
      });
    };
    return {
      put: (k, v) => tx('readwrite', s => s.put(v, k)),
      get: k => tx('readonly', s => s.get(k)),
      del: k => tx('readwrite', s => s.delete(k)),
    };
  })();

  // ---------- helpers ----------
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const daysAgo = iso => Math.round((new Date(today()) - new Date(iso)) / 864e5);
  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.hidden = false;
    clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 1800);
  }
  function recentSet() {
    const s = new Set();
    D.log.forEach(l => { if (daysAgo(l.date) <= 2) Object.values(l.items).forEach(id => id && s.add(id)); });
    return s;
  }
  function wearCounts() {
    const c = {}; const last = {};
    D.log.forEach(l => Object.values(l.items).forEach(id => { if (!id) return; c[id] = (c[id] || 0) + 1; if (!last[id] || l.date > last[id]) last[id] = l.date; }));
    return { c, last };
  }
  function ctx() {
    const favs = new Set(allItems().filter(i => i.fav).map(i => i.id));
    return { occasion: D.settings.occasion, weather: D.weather, recent: recentSet(), favs };
  }
  function activeRows() {
    return CATS.map(c => c.id).filter(id => id !== 'extra' && (id === 'top' || id === 'bottom' || id === 'shoes' || D.settings.rows[id]));
  }
  function pools() {
    const p = {}; allItems().filter(available).forEach(it => { (p[it.cat] = p[it.cat] || []).push(it); }); return p;
  }
  function currentOutfit() {
    const o = { outer: null, layer: null, top: null, bottom: null, shoes: null };
    activeRows().forEach(r => { const it = D.cur[r] && byId(D.cur[r]); o[r] = it && !it.hidden ? it : null; });
    return o;
  }

  // ---------- navigation ----------
  const TITLES = { style: 'Dress Me', closet: 'Closet', add: 'Add item', saved: 'Saved', more: 'More' };
  function show(name) {
    document.querySelectorAll('.screen').forEach(s => s.classList.toggle('active', s.id === 'screen-' + name));
    document.querySelectorAll('.tabbar button').forEach(b => b.classList.toggle('active', b.dataset.screen === name));
    $('#title').textContent = TITLES[name];
    if (name === 'style') renderRows();
    if (name === 'closet') renderCloset();
    if (name === 'saved') renderSaved();
    if (name === 'more') renderMore();
  }
  document.querySelectorAll('.tabbar button').forEach(b => b.addEventListener('click', () => show(b.dataset.screen)));

  // ---------- STYLE screen ----------
  const LOCK_SVG = '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
  function renderRows() {
    const wrap = $('#rows'); wrap.textContent = '';
    const P = pools(); const rows = activeRows();
    rows.forEach(cat => {
      const list = P[cat] || [];
      if (!D.cur[cat] || !list.some(i => i.id === D.cur[cat])) D.cur[cat] = list[0] ? list[0].id : null;
      const row = el('div', { class: 'row' + (list.length ? '' : ' empty'), 'data-cat': cat });
      row.style.flex = ROW_W[cat] + ' 1 0';
      const track = el('div', { class: 'track' });
      if (!list.length) track.textContent = 'No ' + CATS.find(c => c.id === cat).plural.toLowerCase() + ' yet';
      else {
        track.append(el('div', { class: 'cell pad' }));
        list.forEach(it => {
          const cell = el('div', { class: 'cell', 'data-id': it.id }, el('img', { src: it.img, alt: it.name, loading: 'lazy', draggable: 'false' }));
          cell.addEventListener('click', () => {
            if (D.cur[cat] === it.id) openItem(it.id); else scrollToItem(track, it.id, true);
          });
          track.append(cell);
        });
        track.append(el('div', { class: 'cell pad' }));
        let t;
        track.addEventListener('scroll', () => { clearTimeout(t); t = setTimeout(() => settle(track, cat), 90); }, { passive: true });
      }
      const lock = el('button', { class: 'lock' + (D.locks[cat] ? ' on' : ''), 'aria-label': 'Lock ' + cat });
      lock.innerHTML = LOCK_SVG;
      lock.addEventListener('click', () => {
        D.locks[cat] = !D.locks[cat]; lock.classList.toggle('on', !!D.locks[cat]); save();
        toast(D.locks[cat] ? 'Locked. Shuffle keeps this piece.' : 'Unlocked');
      });
      row.append(track, el('span', { class: 'row-label', text: CATS.find(c => c.id === cat).label }), el('span', { class: 'fit-badge' }), lock);
      wrap.append(row);
    });
    $('#tglOuter').setAttribute('aria-pressed', !!D.settings.rows.outer);
    $('#tglLayer').setAttribute('aria-pressed', !!D.settings.rows.layer);
    requestAnimationFrame(() => {
      document.querySelectorAll('.row').forEach(r => {
        const cat = r.dataset.cat; const tr = r.querySelector('.track');
        if (D.cur[cat]) scrollToItem(tr, D.cur[cat], false);
        markOn(r, cat);
      });
      verdict();
    });
  }
  function scrollToItem(track, id, smooth) {
    const cell = track.querySelector(`.cell[data-id="${CSS.escape(id)}"]`); if (!cell) return;
    const left = cell.offsetLeft - (track.clientWidth - cell.clientWidth) / 2;
    track.scrollTo({ left, behavior: smooth ? 'smooth' : 'auto' });
  }
  function settle(track, cat) {
    const mid = track.scrollLeft + track.clientWidth / 2; let best = null; let bd = 1e9;
    track.querySelectorAll('.cell[data-id]').forEach(c => {
      const d = Math.abs(c.offsetLeft + c.clientWidth / 2 - mid); if (d < bd) { bd = d; best = c; }
    });
    if (best && D.cur[cat] !== best.dataset.id) { D.cur[cat] = best.dataset.id; save(); }
    markOn(track.parentElement, cat); verdict();
  }
  function markOn(row, cat) {
    row.querySelectorAll('.cell[data-id]').forEach(c => c.classList.toggle('on', c.dataset.id === D.cur[cat]));
    const it = D.cur[cat] && byId(D.cur[cat]);
    const b = row.querySelector('.fit-badge'); if (b) { b.textContent = it ? it.fit : ''; b.style.display = it ? '' : 'none'; }
  }
  function verdict() {
    const res = Stylist.score(currentOutfit(), ctx());
    $('#vScore').textContent = res.score ? `${Stylist.label(res.score)} ${res.score}` : '--';
    const top = res.reasons.find(r => r.pts > 0) || res.reasons[0];
    $('#vText').textContent = top ? top.text : 'Looks fine.';
    const box = $('#reasons'); box.textContent = '';
    res.reasons.forEach(r => box.append(el('div', { class: r.pts >= 0 ? 'pos' : 'neg' }, el('b', { text: (r.pts > 0 ? '+' : '') + r.pts }), el('span', { text: r.text }))));
    extrasHint(box);
    return res;
  }
  function extrasHint(box) {
    const ex = allItems().filter(i => i.cat === 'extra' && available(i));
    const w = D.weather; const o = currentOutfit(); const tips = [];
    const beanie = ex.find(i => i.beanie);
    if (beanie && w && w.temp < 40) tips.push(`Add the ${beanie.name.toLowerCase()}, it's cold out.`);
    const belt = ex.find(i => /belt/i.test(i.name));
    if (belt && o.bottom && o.bottom.form >= 2 && o.top && o.top.fit !== 'Baggy' && !o.layer) tips.push(`Tuck the tee and wear the ${belt.name.toLowerCase()}.`);
    tips.forEach(t => box.append(el('div', { class: 'pos' }, el('b', { text: '+' }), el('span', { text: t }))));
  }
  $('#verdict').addEventListener('click', () => {
    const r = $('#reasons'); r.hidden = !r.hidden; $('#verdict').setAttribute('aria-expanded', !r.hidden);
  });

  function autoLayers() {
    const w = D.weather; if (!w || typeof w.temp !== 'number') return;
    if (w.temp < 42) { D.settings.rows.outer = true; D.settings.rows.layer = true; }
    else if (w.temp < 62) { D.settings.rows.layer = true; }
  }
  function shuffle() {
    const btn = $('#shuffle'); btn.classList.remove('spin'); void btn.offsetWidth; btn.classList.add('spin');
    const P = pools(); const rows = activeRows(); const locked = {};
    rows.forEach(r => { if (D.locks[r] && D.cur[r]) locked[r] = byId(D.cur[r]); });
    const pick = Stylist.generate(P, rows, locked, ctx());
    if (!pick) return;
    rows.forEach(r => { D.cur[r] = pick.o[r] ? pick.o[r].id : null; });
    save();
    document.querySelectorAll('.row').forEach(row => {
      const cat = row.dataset.cat; const tr = row.querySelector('.track');
      if (D.cur[cat]) scrollToItem(tr, D.cur[cat], true); markOn(row, cat);
    });
    verdict();
  }
  $('#shuffle').addEventListener('click', shuffle);
  $('#tglOuter').addEventListener('click', () => { D.settings.rows.outer = !D.settings.rows.outer; save(); renderRows(); });
  $('#tglLayer').addEventListener('click', () => { D.settings.rows.layer = !D.settings.rows.layer; save(); renderRows(); });

  const occSel = $('#occasion');
  Object.entries(Stylist.OCCASIONS).forEach(([k, v]) => occSel.append(el('option', { value: k, text: k === 'any' ? 'Any occasion' : v.label })));
  occSel.value = D.settings.occasion;
  occSel.addEventListener('change', () => { D.settings.occasion = occSel.value; save(); verdict(); });

  // Save outfit
  $('#saveTab').addEventListener('click', () => {
    const o = currentOutfit();
    if (!o.top && !o.layer) return toast('Pick a top first');
    const res = Stylist.score(o, ctx());
    const name = el('input', { value: suggestName(o), 'aria-label': 'Outfit name' });
    const doSave = wear => {
      const items = {}; Object.entries(o).forEach(([k, v]) => { if (v) items[k] = v.id; });
      const id = 'o' + Date.now();
      D.saved.unshift({ id, name: name.value.trim() || 'Outfit', occasion: D.settings.occasion, items, score: res.score, created: today() });
      if (wear) D.log.unshift({ date: today(), items, outfitId: id });
      save(); closeSheet(); toast(wear ? 'Saved and logged for today' : 'Outfit saved');
    };
    openSheet([
      el('h2', { text: 'Save outfit' }),
      outfitMini(items0(o)),
      el('label', {}, 'Name', name),
      el('div', { class: 'btnrow' },
        el('button', { class: 'btn', onclick: () => doSave(false), text: 'Save' }),
        el('button', { class: 'btn primary', style: 'margin-top:0', onclick: () => doSave(true), text: 'Save + wearing today' })),
    ]);
  });
  const items0 = o => { const r = {}; Object.entries(o).forEach(([k, v]) => { if (v) r[k] = v.id; }); return r; };
  function suggestName(o) {
    const a = o.layer || o.top; const b = o.bottom;
    return a && b ? `${a.name.split(' ')[0]} ${a.name.split(' ').slice(-1)[0]} + ${b.name.split(' ').slice(-1)[0]}`.replace(/^\w/, c => c.toUpperCase()) : 'Outfit';
  }

  // ---------- weather ----------
  async function loadWeather(force) {
    const chip = $('#weatherChip');
    if (!force && D.weather && Date.now() - D.weather.at < 45 * 60e3) { paintWeather(); return; }
    try {
      let place = PLACES.evanston;
      if (D.settings.loc === 'here' && navigator.geolocation) {
        place = await new Promise(res => navigator.geolocation.getCurrentPosition(
          p => res({ name: 'Here', lat: p.coords.latitude, lon: p.coords.longitude }), () => res(PLACES.evanston), { timeout: 8000, maximumAge: 36e5 }));
      }
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${place.lat}&longitude=${place.lon}&current=temperature_2m,apparent_temperature,weather_code&daily=temperature_2m_max,temperature_2m_min&temperature_unit=fahrenheit&timezone=auto&forecast_days=1`;
      const j = await (await fetch(url)).json();
      const code = j.current.weather_code;
      D.weather = {
        temp: j.current.apparent_temperature ?? j.current.temperature_2m, actual: j.current.temperature_2m,
        hi: j.daily.temperature_2m_max[0], lo: j.daily.temperature_2m_min[0], code, place: place.name,
        snowy: (code >= 71 && code <= 77) || code === 85 || code === 86,
        rainy: (code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95, at: Date.now(),
      };
      save();
    } catch (e) { if (!D.weather) chip.textContent = 'Weather offline'; }
    paintWeather();
  }
  function paintWeather() {
    const w = D.weather; if (!w) return;
    const icon = w.snowy ? '\u2744\ufe0f' : w.rainy ? '\u2614' : w.actual < 40 ? '\ud83e\udd76' : '\u2600\ufe0f';
    $('#weatherChip').textContent = `${icon} ${Math.round(w.actual)}\u00b0F \u00b7 ${w.place}`;
    $('#weatherChip').title = `Feels like ${Math.round(w.temp)}\u00b0F, high ${Math.round(w.hi)}, low ${Math.round(w.lo)}. Tap to refresh.`;
  }
  $('#weatherChip').addEventListener('click', async () => {
    await loadWeather(true); autoLayers(); save(); renderRows();
    if (D.weather) toast(`Feels like ${Math.round(D.weather.temp)}\u00b0F. Layers set for the weather.`);
  });

  // ---------- CLOSET ----------
  let fCat = 'all'; let fFit = 'any';
  function renderCloset() {
    const cf = $('#catFilters'); cf.textContent = '';
    [['all', 'All']].concat(CATS.map(c => [c.id, c.plural])).forEach(([k, l]) =>
      cf.append(el('button', { class: fCat === k ? 'on' : '', text: l, onclick: () => { fCat = k; renderCloset(); } })));
    const ff = $('#fitFilters'); ff.textContent = '';
    [['any', 'Any fit']].concat(FITS.map(f => [f, f])).concat([['fav', '\u2605 Favorites'], ['away', 'At college']]).forEach(([k, l]) =>
      ff.append(el('button', { class: fFit === k ? 'on' : '', text: l, onclick: () => { fFit = k; renderCloset(); } })));
    const g = $('#closetGrid'); g.textContent = '';
    const list = allItems().filter(i => (fCat === 'all' || i.cat === fCat) &&
      (fFit === 'any' || i.fit === fFit || (fFit === 'fav' && i.fav) || (fFit === 'away' && i.away)));
    if (!list.length) { g.append(el('div', { class: 'empty-msg', style: 'grid-column:1/-1', text: 'Nothing here yet.' })); return; }
    list.forEach(it => g.append(el('button', { class: 'tile' + (available(it) ? '' : ' away'), onclick: () => openItem(it.id) },
      el('img', { src: it.img, alt: '', loading: 'lazy' }),
      el('span', { class: 'fit', text: it.fit }),
      it.fav ? el('span', { class: 'fav', text: '\u2605' }) : null,
      el('div', { class: 'nm', text: it.name }))));
  }

  function selectFrom(opts, val, onchange) {
    const s = el('select', { onchange: () => onchange(s.value) });
    opts.forEach(([v, l]) => s.append(el('option', { value: v, text: l })));
    s.value = String(val); return s;
  }
  function segFrom(opts, val, onchange) {
    const s = el('div', { class: 'seg' });
    opts.forEach(o => s.append(el('button', {
      type: 'button', class: o === val ? 'on' : '', text: o,
      onclick: e => { s.querySelectorAll('button').forEach(b => b.classList.remove('on')); e.currentTarget.classList.add('on'); onchange(o); },
    })));
    return s;
  }
  function toggleRow(label, checked, onchange) {
    const cb = el('input', { type: 'checkbox', onchange: () => onchange(cb.checked) }); cb.checked = !!checked;
    return el('label', { class: 'toggle-row' }, el('span', { text: label }), cb);
  }

  function openItem(id) {
    const it = byId(id); if (!it) return;
    const { c, last } = wearCounts();
    const up = patch => { updateItem(id, patch); refreshAfterEdit(); };
    const name = el('input', { value: it.name, onchange: () => up({ name: name.value.trim() || it.name }) });
    const isCustom = D.custom.some(x => x.id === id);
    openSheet([
      el('div', { class: 'hero' }, el('img', { src: it.img, alt: it.name })),
      el('label', {}, 'Name', name),
      el('label', {}, 'Fit', segFrom(FITS, it.fit, v => up({ fit: v }))),
      el('label', {}, 'Type', selectFrom(CATS.map(c => [c.id, c.label]), it.cat, v => up({ cat: v }))),
      el('label', {}, 'Color', selectFrom(Object.keys(COLORS).map(k => [k, k[0].toUpperCase() + k.slice(1)]), it.color, v => up({ color: v, hex: isCustom ? it.hex : COLORS[v] }))),
      el('label', {}, 'Vibe', selectFrom([['1', 'Lounge / gym'], ['2', 'Casual'], ['3', 'Smart casual']], it.form, v => up({ form: +v }))),
      toggleRow('With me now (uncheck if at college or in the wash)', available(it), v => up({ away: !v })),
      toggleRow('Favorite', it.fav, v => up({ fav: v })),
      toggleRow('Has a graphic', it.graphic, v => up({ graphic: v })),
      el('p', { class: 'note', text: `Worn ${c[id] || 0} time${c[id] === 1 ? '' : 's'}${last[id] ? `, last on ${last[id]}` : ''}.${it.photo ? ' Original photo: ' + it.photo : ''}` }),
      el('div', { class: 'btnrow' },
        it.cat !== 'extra' ? el('button', { class: 'btn primary', style: 'margin-top:0', text: 'Style around this', onclick: () => styleAround(id) }) : null,
        el('button', {
          class: 'btn danger', text: isCustom ? 'Delete' : 'Remove from closet', onclick: async () => {
            if (isCustom) { D.custom = D.custom.filter(x => x.id !== id); idb.del(id).catch(() => {}); } else updateItem(id, { hidden: true });
            save(); closeSheet(); refreshAfterEdit(); toast('Removed');
          },
        })),
    ]);
  }
  function refreshAfterEdit() {
    if ($('#screen-closet').classList.contains('active')) renderCloset();
    if ($('#screen-style').classList.contains('active')) verdict();
  }
  function styleAround(id) {
    const it = byId(id); closeSheet();
    if (it.cat === 'outer' || it.cat === 'layer') D.settings.rows[it.cat] = true;
    if (it.away) updateItem(id, { away: false });
    D.cur[it.cat] = id; Object.keys(D.locks).forEach(k => { D.locks[k] = false; }); D.locks[it.cat] = true; save();
    show('style'); setTimeout(shuffle, 120);
  }

  // ---------- sheet ----------
  function openSheet(children) {
    const s = $('#sheet'); s.textContent = ''; s.append(el('div', { class: 'grab' }), ...children);
    s.hidden = false; $('#sheetBackdrop').hidden = false;
  }
  function closeSheet() { $('#sheet').hidden = true; $('#sheetBackdrop').hidden = true; }
  $('#sheetBackdrop').addEventListener('click', closeSheet);

  // ---------- ADD ----------
  const addCat = $('#addCat'); CATS.forEach(c => addCat.append(el('option', { value: c.id, text: c.label })));
  addCat.value = 'top';
  const addColor = $('#addColor'); Object.keys(COLORS).forEach(k => addColor.append(el('option', { value: k, text: k[0].toUpperCase() + k.slice(1) })));
  let addFitVal = 'Regular';
  $('#addFit').replaceWith(Object.assign(segFrom(FITS, addFitVal, v => { addFitVal = v; }), { id: 'addFit' }));
  let addBlob = null; let addHex = null;
  $('#addPhoto').addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return;
    const img = await loadImage(f);
    const max = 900; const sc = Math.min(1, max / Math.max(img.width, img.height));
    const cv = document.createElement('canvas'); cv.width = Math.round(img.width * sc); cv.height = Math.round(img.height * sc);
    const cx = cv.getContext('2d'); cx.drawImage(img, 0, 0, cv.width, cv.height);
    // sample center to guess color
    const d = cx.getImageData(Math.round(cv.width * .35), Math.round(cv.height * .35), Math.max(1, Math.round(cv.width * .3)), Math.max(1, Math.round(cv.height * .3))).data;
    let r = 0, g = 0, b = 0, n = 0; for (let i = 0; i < d.length; i += 16) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; }
    r /= n; g /= n; b /= n; addHex = '#' + [r, g, b].map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
    addColor.value = nearestColor(r, g, b);
    addBlob = await new Promise(res => cv.toBlob(res, 'image/jpeg', .85));
    $('#addPreview').src = URL.createObjectURL(addBlob); $('.photo-pick').classList.add('has');
  });
  function loadImage(file) {
    return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); });
  }
  function nearestColor(r, g, b) {
    let best = 'other', bd = 1e9;
    Object.entries(COLORS).forEach(([k, h]) => {
      if (k === 'other') return; const n = parseInt(h.slice(1), 16);
      const d = (r - (n >> 16 & 255)) ** 2 + (g - (n >> 8 & 255)) ** 2 + (b - (n & 255)) ** 2; if (d < bd) { bd = d; best = k; }
    });
    return best;
  }
  $('#addForm').addEventListener('submit', async e => {
    e.preventDefault(); if (!addBlob) return toast('Add a photo first');
    const id = 'c' + Date.now();
    await idb.put(id, addBlob); imgURLs[id] = URL.createObjectURL(addBlob);
    D.custom.push({
      id, name: $('#addName').value.trim(), cat: addCat.value, fit: addFitVal, color: addColor.value,
      hex: addHex || COLORS[addColor.value], form: +$('#addForm1').value, warm: 2, graphic: $('#addGraphic').checked,
      boot: addCat.value === 'shoes' && /boot/i.test($('#addName').value), beanie: /beanie/i.test($('#addName').value),
    });
    save(); e.target.reset(); addBlob = null; $('.photo-pick').classList.remove('has'); toast('Added to your closet');
    fCat = D.custom[D.custom.length - 1].cat; show('closet');
  });

  // ---------- SAVED ----------
  let savedTab = 'outfits';
  function outfitMini(items) {
    const m = el('div', { class: 'mini' });
    ['outer', 'layer', 'top', 'bottom', 'shoes'].forEach(k => { const it = items[k] && byId(items[k]); if (it) m.append(el('img', { src: it.img, alt: '' })); });
    return m;
  }
  function renderSaved() {
    const tabs = $('#savedTabs'); tabs.textContent = '';
    [['outfits', `Outfits (${D.saved.length})`], ['log', 'Worn log']].forEach(([k, l]) =>
      tabs.append(el('button', { class: savedTab === k ? 'on' : '', text: l, onclick: () => { savedTab = k; renderSaved(); } })));
    const L = $('#savedList'); L.textContent = '';
    if (savedTab === 'outfits') {
      if (!D.saved.length) return L.append(el('div', { class: 'empty-msg', text: 'No saved outfits yet. Build one in Dress Me and tap Save outfit.' }));
      const lastWorn = {}; D.log.forEach(l => { if (l.outfitId && (!lastWorn[l.outfitId] || l.date > lastWorn[l.outfitId])) lastWorn[l.outfitId] = l.date; });
      D.saved.forEach(s => L.append(el('button', { class: 'outfit', style: 'width:100%;text-align:left', onclick: () => openOutfit(s.id) },
        outfitMini(s.items),
        el('div', { class: 'meta' }, el('b', { text: s.name }),
          el('span', { text: `${Stylist.OCCASIONS[s.occasion] ? Stylist.OCCASIONS[s.occasion].label : 'Any'} \u00b7 ${s.score ? Stylist.label(s.score) + ' ' + s.score : ''}${lastWorn[s.id] ? ' \u00b7 worn ' + lastWorn[s.id] : ''}` })))));
    } else {
      if (!D.log.length) return L.append(el('div', { class: 'empty-msg', text: 'Nothing logged yet. Use "Save + wearing today" or "Wore it today" to keep track, so suggestions avoid repeats.' }));
      D.log.forEach((l, i) => L.append(el('div', { class: 'outfit' }, outfitMini(l.items),
        el('div', { class: 'meta' }, el('b', { text: l.date }), el('span', { text: Object.values(l.items).map(id => (byId(id) || {}).name).filter(Boolean).join(', ') })),
        el('button', { class: 'chip', text: 'Remove', onclick: () => { D.log.splice(i, 1); save(); renderSaved(); } }))));
    }
  }
  function openOutfit(id) {
    const s = D.saved.find(x => x.id === id); if (!s) return;
    const name = el('input', { value: s.name, onchange: () => { s.name = name.value.trim() || s.name; save(); renderSaved(); } });
    const list = el('div', {}, ...Object.entries(s.items).map(([k, iid]) => {
      const it = byId(iid); return el('div', { class: 'stat' }, el('span', { text: CATS.find(c => c.id === k).label }), el('span', { text: it ? it.name + ' (' + it.fit + ')' : 'removed item' }));
    }));
    openSheet([
      el('h2', { text: 'Outfit' }), outfitMini(s.items), el('label', {}, 'Name', name), list,
      el('div', { class: 'btnrow' },
        el('button', { class: 'btn primary', style: 'margin-top:0', text: 'Open in Dress Me', onclick: () => {
          D.settings.rows.outer = !!s.items.outer; D.settings.rows.layer = !!s.items.layer;
          Object.assign(D.cur, s.items); save(); closeSheet(); show('style');
        } }),
        el('button', { class: 'btn', text: 'Wore it today', onclick: () => { D.log.unshift({ date: today(), items: s.items, outfitId: s.id }); save(); closeSheet(); renderSaved(); toast('Logged for today'); } })),
      el('div', { class: 'btnrow' }, el('button', { class: 'btn danger', text: 'Delete outfit', onclick: () => { D.saved = D.saved.filter(x => x.id !== id); save(); closeSheet(); renderSaved(); } })),
    ]);
  }

  // ---------- MORE ----------
  function renderMore() {
    const seg = segFrom(['Evanston', 'My location'], D.settings.loc === 'here' ? 'My location' : 'Evanston', v => {
      D.settings.loc = v === 'Evanston' ? 'evanston' : 'here'; save(); loadWeather(true);
    });
    $('#locSeg').replaceWith(Object.assign(seg, { id: 'locSeg' }));
    $('#locNote').textContent = 'Weather sets how many layers the stylist suggests. Tap the weather chip on Dress Me to refresh.';
    const st = $('#stats'); st.textContent = '';
    const items = allItems(); const { c } = wearCounts();
    CATS.forEach(cat => { const n = items.filter(i => i.cat === cat.id).length; st.append(el('div', { class: 'stat' }, el('span', { text: cat.plural }), el('b', { text: n }))); });
    const fits = FITS.map(f => `${f} ${items.filter(i => i.fit === f && i.cat !== 'extra').length}`).join(' \u00b7 ');
    st.append(el('p', { class: 'note', text: 'Fit mix: ' + fits }));
    const worn = items.filter(i => c[i.id]).sort((a, b) => c[b.id] - c[a.id]).slice(0, 3);
    if (worn.length) st.append(el('p', { class: 'note', text: 'Most worn: ' + worn.map(i => `${i.name} (${c[i.id]})`).join(', ') }));
    // gaps
    const gaps = [];
    if (!items.some(i => i.cat === 'outer' && i.warm >= 3)) gaps.push('No warm winter coat yet. The hooded parka on your gift list fills this.');
    if (!items.some(i => i.color === 'burgundy')) gaps.push('No burgundy yet, and it is one of your best colors. A burgundy quarter-zip or sweater would add range.');
    if (!items.some(i => i.cat === 'bottom' && i.color === 'black')) gaps.push('No black pants. Relaxed black jeans or trousers would go with almost every top you own.');
    if (items.filter(i => i.cat === 'shoes').length < 3 || !items.some(i => i.cat === 'shoes' && ['white', 'cream'].includes(i.color))) gaps.push('A clean white or cream sneaker would brighten the darker outfits.');
    if (gaps.length) { st.append(el('h3', { text: 'Gaps to fill', style: 'margin-top:12px' })); gaps.forEach(g => st.append(el('p', { class: 'note', text: '\u2022 ' + g }))); }
    const hidden = allItems(true).filter(i => i.hidden);
    if (hidden.length) st.append(el('button', { class: 'btn', style: 'margin-top:8px', text: `Restore ${hidden.length} removed item${hidden.length > 1 ? 's' : ''}`, onclick: () => { hidden.forEach(i => updateItem(i.id, { hidden: false })); renderMore(); } }));
  }
  $('#exportBtn').addEventListener('click', async () => {
    const imgs = {};
    for (const it of D.custom) { const b = await idb.get(it.id); if (b) imgs[it.id] = await blobToDataURL(b); }
    const blob = new Blob([JSON.stringify({ v: 1, data: D, imgs })], { type: 'application/json' });
    const a = el('a', { href: URL.createObjectURL(blob), download: `fits-backup-${today()}.json` }); document.body.append(a); a.click(); a.remove();
  });
  $('#importFile').addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const j = JSON.parse(await f.text()); if (!j.data) throw new Error('bad');
      D = Object.assign(fresh(), j.data);
      for (const [id, url] of Object.entries(j.imgs || {})) { const b = await (await fetch(url)).blob(); await idb.put(id, b); imgURLs[id] = URL.createObjectURL(b); }
      save(); toast('Backup restored'); renderMore();
    } catch (err) { toast('That file is not a Fits backup'); }
  });
  const blobToDataURL = b => new Promise(res => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(b); });

  // ---------- boot ----------
  (async function boot() {
    for (const it of D.custom) { try { const b = await idb.get(it.id); if (b) imgURLs[it.id] = URL.createObjectURL(b); } catch (e) { /* ignore */ } }
    const firstRun = !D.cur.top;
    renderRows(); paintWeather();
    await loadWeather(false);
    if (firstRun) { autoLayers(); save(); renderRows(); setTimeout(shuffle, 200); } else verdict();
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
  })();
})();
