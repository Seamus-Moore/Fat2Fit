/* SS+ Fit (project Fat2Fit) — barcode calorie tracker (Open Food Facts). Plain JS, no bundler. */
'use strict';
const VERSION = '0.6.0';
const KJ = 4.184;
const MEALS = [
  { id: 'breakfast', name: 'Breakfast', ico: '🌅' },
  { id: 'lunch', name: 'Lunch', ico: '🥪' },
  { id: 'dinner', name: 'Dinner', ico: '🍽️' },
  { id: 'snacks', name: 'Snacks', ico: '🍫' },
  { id: 'drinks', name: 'Drinks', ico: '🥤' },
];
const NUTRIENTS = [ // key in OFF nutriments, label, unit
  { id: 'proteins', name: 'Protein', u: 'g' },
  { id: 'carbohydrates', name: 'Carbs', u: 'g' },
  { id: 'sugars', name: 'Sugars', u: 'g' },
  { id: 'fat', name: 'Fat', u: 'g' },
  { id: 'saturated-fat', name: 'Sat. fat', u: 'g' },
  { id: 'fiber', name: 'Fibre', u: 'g' },
  { id: 'sodium', name: 'Sodium', u: 'mg', mul: 1000 },
];
const WIDGETS = [
  ...NUTRIENTS.map(n => ({ id: n.id, name: n.name })),
  { id: 'water', name: 'Drinks volume (mL)' },
  { id: 'items', name: 'Items logged' },
];

/* ---------- storage ---------- */
const DEF_SETTINGS = {
  goal: 2000, unit: 'kcal', hero: 'remaining', water: 2000,
  meals: { breakfast: true, lunch: true, dinner: true, snacks: true, drinks: true },
  widgets: { proteins: true, carbohydrates: true, fat: true, sugars: true, water: true, items: false },
  showRecent: true, showWeight: true, quests: { walk: true, swim: true, weights: true, stretch: false, water: true }, customQuests: [], startKg: null, goalKg: null, times: { breakfast: '10:30', lunch: '15:00', dinner: '21:00' },
};
const store = {
  get(k, d) { try { const v = localStorage.getItem('f2f_' + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { localStorage.setItem('f2f_' + k, JSON.stringify(v)); },
};
let S = Object.assign({}, DEF_SETTINGS, store.get('settings', {}));
S.meals = Object.assign({}, DEF_SETTINGS.meals, S.meals);
S.widgets = Object.assign({}, DEF_SETTINGS.widgets, S.widgets);
S.times = Object.assign({}, DEF_SETTINGS.times, S.times);
S.quests = Object.assign({}, DEF_SETTINGS.quests, S.quests); S.customQuests = S.customQuests || [];
let LOG = store.get('log', []); // entries
let CACHE = store.get('cache', {}); // barcode -> product
let WEIGHTS = store.get('weights', []); // [{ts, kg}]
const BASE_QUESTS = [
  { id: 'walk', name: 'Go for a 30 min walk', ico: '🚶' },
  { id: 'swim', name: 'Go for a swim', ico: '🏊' },
  { id: 'weights', name: 'Do a little weights workout', ico: '🏋️' },
  { id: 'stretch', name: 'Stretch for 10 minutes', ico: '🧘' },
  { id: 'water', name: 'Drink your water goal', ico: '💧', auto: true },
];
let QDONE = store.get('questsDone', {}); // { 'YYYY-MM-DD': [ids] }
let ACTS = store.get('activities', []); // [{id, ts, type, mins, note, xp}]
const ACT_TYPES = [['walk', '🚶', 'Walk', 1], ['run', '🏃', 'Run', 2], ['swim', '🏊', 'Swim', 2], ['gym', '🏋️', 'Gym', 1.5], ['cycle', '🚴', 'Cycling', 1.5], ['sport', '⚽', 'Sport', 1.5], ['yoga', '🧘', 'Yoga', 1], ['other', '⭐', 'Other', 1]];
const GRADES = [['F', 0, '#ff3b5c'], ['E', 15, '#9aa8bb'], ['D', 30, '#4fffb0'], ['C', 45, '#4fc3ff'], ['B', 58, '#6f8bff'], ['A', 70, '#a27bff'], ['S', 82, '#ff5fd2'], ['SS', 94, '#ffd84a'], ['SS+', 104, '#fff09a']];
const saveS = () => store.set('settings', S);
const saveLog = () => store.set('log', LOG);

/* ---------- helpers ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const r1 = n => Math.round(n * 10) / 10;
const dayKey = d => { const x = new Date(d); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
let viewDay = dayKey(Date.now());
const energy = kcal => S.unit === 'kj' ? Math.round(kcal * KJ) : Math.round(kcal);
const eu = () => S.unit === 'kj' ? 'kJ' : 'Cal';
const fmtTime = ts => new Date(ts).toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' });
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.remove('hidden'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.add('hidden'), 2200); }
function mealForNow(isDrink) {
  if (isDrink) return 'drinks';
  const n = new Date(), hm = n.getHours() * 60 + n.getMinutes();
  const m = t => { const [h, mm] = t.split(':').map(Number); return h * 60 + mm; };
  if (hm < m(S.times.breakfast)) return 'breakfast';
  if (hm < m(S.times.lunch)) return 'lunch';
  if (hm < m(S.times.dinner)) return 'dinner';
  return 'snacks';
}
const dayEntries = () => LOG.filter(e => dayKey(e.ts) === viewDay);

/* ---------- Open Food Facts ---------- */
const OFF_FIELDS = 'code,product_name,product_name_en,brands,serving_size,serving_quantity,serving_quantity_unit,quantity,product_quantity,product_quantity_unit,nutriments,image_front_small_url,categories_tags';
async function lookup(code) {
  if (CACHE[code]) return CACHE[code];
  const url = `https://au.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?cc=au&lc=en&fields=${OFF_FIELDS}`;
  const res = await fetch(url, { headers: { 'Accept': 'application/json' } });
  if (!res.ok && res.status !== 404) throw new Error('Network error ' + res.status);
  const j = await res.json();
  if (j.status !== 1 || !j.product) return null;
  const p = normalise(j.product, code);
  CACHE[code] = p; store.set('cache', CACHE);
  return p;
}
function normalise(p, code) {
  const n = p.nutriments || {};
  const cats = (p.categories_tags || []).join(' ');
  const unitRaw = (p.serving_quantity_unit || p.product_quantity_unit || '').toLowerCase();
  const servText = (p.serving_size || '').toLowerCase();
  const isLiquid = unitRaw === 'ml' || /\bml\b|\bl\b/.test(servText) || /\d\s*(ml|l)\b/i.test(p.quantity || '') || /beverage|drink|water|juice|soda|milk/.test(cats);
  let kcal100 = n['energy-kcal_100g'] ?? (n['energy-kj_100g'] != null ? n['energy-kj_100g'] / KJ : (n['energy_100g'] != null ? n['energy_100g'] / KJ : null));
  let serving = parseFloat(p.serving_quantity);
  let servingKnown = serving > 0;
  if (!servingKnown) serving = 100;
  const per100 = { kcal: kcal100 };
  NUTRIENTS.forEach(x => { per100[x.id] = n[x.id + '_100g'] ?? null; });
  return {
    code, name: p.product_name_en || p.product_name || 'Unknown product', brand: (p.brands || '').split(',')[0].trim(),
    img: p.image_front_small_url || '', unit: isLiquid ? 'mL' : 'g', serving, servingKnown,
    servingText: p.serving_size || '', isDrink: isLiquid, per100,
  };
}
function calc(p, amount) { // amount in g/mL
  const f = amount / 100, o = { kcal: (p.per100.kcal || 0) * f };
  NUTRIENTS.forEach(x => { o[x.id] = p.per100[x.id] == null ? null : p.per100[x.id] * f; });
  return o;
}

/* ---------- scanning ---------- */
async function scan() {
  const C = window.Capacitor;
  const BS = C && C.isNativePlatform && C.isNativePlatform() && C.Plugins && C.Plugins.BarcodeScanner;
  if (!BS) return webScan();
  try {
    try {
      const a = await BS.isGoogleBarcodeScannerModuleAvailable();
      if (a && a.available === false) { toast('Installing scanner module…'); await BS.installGoogleBarcodeScannerModule(); }
    } catch (e) { /* older plugin / ignore */ }
    const r = await BS.scan({ formats: ['EAN_13', 'EAN_8', 'UPC_A', 'UPC_E', 'CODE_128'] });
    const code = r && r.barcodes && r.barcodes[0] && (r.barcodes[0].rawValue || r.barcodes[0].displayValue);
    if (code) openBarcode(code);
  } catch (e) {
    const msg = String(e && e.message || e);
    if (/cancel/i.test(msg)) return;
    toast('Scanner error — type the barcode');
    manualBarcode(msg);
  }
}
/* ---------- web camera scanner (browser / live test version) ---------- */
let ZX = null;
function loadZxing() {
  if (window.ZXing) return Promise.resolve();
  return ZX || (ZX = new Promise((ok, bad) => { const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js'; s.onload = ok; s.onerror = bad; document.head.appendChild(s); }));
}
async function webScan() {
  if (!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia)) return manualBarcode('Camera not available here');
  sheet(`<h3>Scan barcode</h3><div class="cam"><video id="camv" playsinline muted></video><div class="cam-line"></div></div>
    <p class="muted small" style="text-align:center">Line the barcode up with the glowing line</p>
    <button class="btn" id="camType">Type it instead</button><button class="btn" data-close>Cancel</button>`);
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } }, audio: false }); }
  catch (e) { return manualBarcode('Camera blocked: allow camera access and try again'); }
  const v = $('#camv'); v.srcObject = stream; try { await v.play(); } catch (e) {}
  let stop = false, reader = null;
  const end = () => { stop = true; try { reader && reader.reset(); } catch (e) {} stream.getTracks().forEach(t => t.stop()); };
  window._camStop = end;
  $('#camType').onclick = () => { closeSheet(); manualBarcode(); };
  const done = code => { if (stop) return; if (navigator.vibrate) navigator.vibrate(60); closeSheet(); openBarcode(code); };
  if ('BarcodeDetector' in window) {
    const det = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'] });
    const loop = async () => { if (stop) return; try { const r = await det.detect(v); if (r.length) return done(r[0].rawValue); } catch (e) {} setTimeout(loop, 120); };
    loop();
  } else {
    try { await loadZxing(); } catch (e) { closeSheet(); return manualBarcode('Scanner failed to load'); }
    if (stop) return;
    reader = new ZXing.BrowserMultiFormatReader();
    reader.decodeFromStream(stream, v, res => { if (res) done(res.getText()); });
  }
}
function manualBarcode(err) {
  sheet(`<h3>Enter barcode</h3>${err ? `<p class="muted small">${esc(err)}</p>` : ''}
    <input id="mCode" inputmode="numeric" placeholder="e.g. 9300633603338">
    <button class="btn primary" id="mGo">Look up</button><button class="btn" data-close>Cancel</button>`);
  $('#mCode').focus();
  $('#mGo').onclick = () => { const c = $('#mCode').value.trim(); if (c) { closeSheet(); openBarcode(c); } };
}
async function openBarcode(code) {
  show('product');
  $('#productCard').innerHTML = `<div class="spin"></div><p class="empty">Looking up ${esc(code)}…</p>`;
  try {
    const p = await lookup(code);
    if (!p) return notFound(code);
    productView(p);
  } catch (e) {
    $('#productCard').innerHTML = `<h3>Connection problem</h3><p class="muted">${esc(e.message)}</p>
      <button class="btn primary" onclick="openBarcode('${esc(code)}')">Retry</button><button class="btn" onclick="quickAdd('${esc(code)}')">Add manually</button>`;
  }
}
function notFound(code) {
  $('#productCard').innerHTML = `<h3>Not in database</h3><p class="muted">Barcode ${esc(code)} isn't on Open Food Facts yet.</p>
    <button class="btn primary" onclick="quickAdd('${esc(code)}')">Add it manually</button><button class="btn" onclick="scan()">Scan again</button>`;
}

/* ---------- product view ---------- */
function productView(p, editEntry) {
  let mode = 'serv'; // serv | amt
  let qty = editEntry ? editEntry.servings : 1;
  let amount = editEntry ? editEntry.amount : p.serving;
  let meal = editEntry ? editEntry.meal : mealForNow(p.isDrink);
  const el = $('#productCard');
  const render = () => {
    if (mode === 'serv') amount = r1(qty * p.serving); else qty = r1(amount / p.serving);
    const c = calc(p, amount);
    const rows = NUTRIENTS.map(x => {
      const v = c[x.id], v1 = p.per100[x.id], m = x.mul || 1;
      return `<tr><td>${x.name}</td><td>${v == null ? '–' : r1(v * m) + ' ' + x.u}</td><td class="muted">${v1 == null ? '–' : r1(v1 * m) + ' ' + x.u}</td></tr>`;
    }).join('');
    el.innerHTML = `
      <div class="prod-top">${p.img ? `<img src="${esc(p.img)}" alt="">` : ''}<div><h2>${esc(p.name)}</h2><div class="muted">${esc(p.brand)}</div>
      <div class="muted small">Serving: ${p.servingKnown ? esc(p.servingText || p.serving + ' ' + p.unit) : 'not listed — using 100 ' + p.unit}</div></div></div>
      <div class="kcal-big">${energy(c.kcal)} <span style="font-size:18px">${eu()}</span></div>
      <div class="muted small">${S.unit === 'kj' ? Math.round(c.kcal) + ' Cal' : Math.round(c.kcal * KJ) + ' kJ'} · ${amount} ${p.unit}</div>
      <h3 style="margin-top:16px">Amount</h3>
      <div class="seg" id="modeSeg"><button data-m="serv" class="${mode === 'serv' ? 'on' : ''}">Servings</button><button data-m="amt" class="${mode === 'amt' ? 'on' : ''}">${p.unit}</button></div>
      <div class="qty" style="margin-top:10px"><button id="qm">−</button><input id="qv" type="number" inputmode="decimal" value="${mode === 'serv' ? qty : amount}"><button id="qp">+</button>
      <span class="muted">${mode === 'serv' ? '× ' + p.serving + ' ' + p.unit : p.unit}</span></div>
      <h3 style="margin-top:16px">Meal</h3>
      <div class="seg" id="mealSeg">${MEALS.map(m => `<button data-meal="${m.id}" class="${m.id === meal ? 'on' : ''}">${m.ico} ${m.name}</button>`).join('')}</div>
      <table><tr><th>Nutrition</th><th>This amount</th><th>Per 100${p.unit}</th></tr>${rows}</table>
      <button class="btn primary" id="logBtn">${editEntry ? 'Save changes' : 'Log it'}</button>
      <button class="btn" id="cancelBtn">Cancel</button>`;
    el.querySelectorAll('#modeSeg button').forEach(b => b.onclick = () => { mode = b.dataset.m; render(); });
    el.querySelectorAll('#mealSeg button').forEach(b => b.onclick = () => { meal = b.dataset.meal; render(); });
    const step = mode === 'serv' ? 0.5 : (p.unit === 'mL' ? 50 : 10);
    const setv = v => { v = Math.max(0, r1(v)); if (mode === 'serv') qty = v; else amount = v; render(); };
    $('#qm').onclick = () => setv((mode === 'serv' ? qty : amount) - step);
    $('#qp').onclick = () => setv((mode === 'serv' ? qty : amount) + step);
    $('#qv').onchange = e => setv(parseFloat(e.target.value) || 0);
    $('#cancelBtn').onclick = () => show('home');
    $('#logBtn').onclick = () => {
      const c2 = calc(p, amount);
      const entry = { id: editEntry ? editEntry.id : Date.now() + '' + Math.random().toString(36).slice(2, 6),
        ts: editEntry ? editEntry.ts : stampFor(viewDay), code: p.code, name: p.name, brand: p.brand, img: p.img, unit: p.unit,
        servings: qty, amount, meal, kcal: c2.kcal, nut: Object.fromEntries(NUTRIENTS.map(x => [x.id, c2[x.id]])), product: p };
      if (editEntry) LOG = LOG.map(e => e.id === entry.id ? entry : e); else LOG.push(entry);
      saveLog(); toast(editEntry ? 'Updated' : `+${energy(entry.kcal)} ${eu()} → ${MEALS.find(m => m.id === meal).name}`);
      show('home');
    };
  };
  render();
}
function stampFor(day) { // log on viewed day, current time
  const now = new Date(); if (day === dayKey(now)) return now.getTime();
  const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d, now.getHours(), now.getMinutes()).getTime();
}

/* ---------- quick add ---------- */
function quickAdd(code) {
  sheet(`<h3>Quick add</h3>
    <label>Name<input id="qaName" placeholder="e.g. Homemade toastie"></label>
    <label>Energy (${eu()})<input id="qaKcal" type="number" inputmode="numeric"></label>
    <label>Protein (g, optional)<input id="qaP" type="number" inputmode="decimal"></label>
    <label>Drink volume (mL, optional)<input id="qaMl" type="number" inputmode="numeric"></label>
    <label>Meal<select id="qaMeal">${MEALS.map(m => `<option value="${m.id}" ${m.id === mealForNow() ? 'selected' : ''}>${m.name}</option>`).join('')}</select></label>
    <button class="btn primary" id="qaGo">Log it</button><button class="btn" data-close>Cancel</button>`);
  $('#qaGo').onclick = () => {
    let e = parseFloat($('#qaKcal').value); if (!e) return toast('Enter energy');
    const kcal = S.unit === 'kj' ? e / KJ : e, ml = parseFloat($('#qaMl').value) || 0;
    LOG.push({ id: Date.now() + 'q', ts: stampFor(viewDay), code: code || '', name: $('#qaName').value || 'Quick add', brand: '', img: '',
      unit: ml ? 'mL' : 'g', servings: 1, amount: ml || 0, meal: $('#qaMeal').value, kcal,
      nut: { proteins: parseFloat($('#qaP').value) || null } });
    saveLog(); closeSheet(); toast('Logged'); show('home');
  };
}

/* ---------- home ---------- */
function totals(entries) {
  const t = { kcal: 0, water: 0, items: entries.length, meal: {} };
  MEALS.forEach(m => t.meal[m.id] = 0);
  NUTRIENTS.forEach(n => t[n.id] = 0);
  entries.forEach(e => {
    t.kcal += e.kcal; t.meal[e.meal] = (t.meal[e.meal] || 0) + e.kcal;
    NUTRIENTS.forEach(n => { if (e.nut && e.nut[n.id] != null) t[n.id] += e.nut[n.id]; });
    if (e.meal === 'drinks' && e.unit === 'mL') t.water += e.amount;
  });
  return t;
}
function levelInfo() { // XP: +100 per day logged within goal, +25 per day logged at all
  const days = {}; LOG.forEach(e => { const k = dayKey(e.ts); days[k] = (days[k] || 0) + e.kcal; });
  let xp = 0; Object.values(days).forEach(k => { xp += 25; if (k <= S.goal * 1.0 && k >= S.goal * 0.6) xp += 100; });
  Object.values(QDONE).forEach(a => { xp += 30 * a.length; });
  ACTS.forEach(a => { xp += a.xp || 0; });
  const lvl = Math.floor(Math.sqrt(xp / 50)) + 1, cur = 50 * (lvl - 1) ** 2, nxt = 50 * lvl ** 2;
  const ranks = ['E', 'D', 'C', 'B', 'A', 'S']; const rank = ranks[Math.min(5, Math.floor((lvl - 1) / 5))];
  return { lvl, rank, pct: (xp - cur) / (nxt - cur), xp, nxt };
}
function renderHome() {
  const t = totals(dayEntries());
  const left = S.goal - t.kcal, pct = Math.min(1, t.kcal / S.goal);
  const L = levelInfo();
  const done = t.kcal > 0 && t.kcal <= S.goal;
  const sc = dayScore(viewDay, t), G = gradeFor(sc);
  const gm = $('#gradeMark'); gm.textContent = G[0]; gm.classList.toggle('big2', G[0].length > 1); $('#gradeTag').textContent = 'GRADE ' + G[0]; document.body.style.setProperty('--gc', G[2]);
  const qs = activeQuests();
  $('#questCard').innerHTML = `<div class="tag">DAILY QUEST</div>
    <div class="grade-tag">TODAY'S GRADE: ${G[0]}</div>
    <div class="quests"><div class="qmain"><div class="qbox" style="${done ? 'background:var(--acc);box-shadow:0 0 12px var(--acc)' : ''}"></div><div class="qn">Stay within <b>${energy(S.goal)} ${eu()}</b> ${t.kcal === 0 ? '' : done ? '<span style="color:var(--l)">· ON TRACK</span>' : '<span style="color:var(--warn)">· OVER</span>'}</div><div class="qxp">+100 XP</div></div>
    ${qs.map(q => { const d = questDone(q, viewDay, t); return `<div class="qrow ${d ? 'done' : ''}" ${q.auto ? '' : `onclick="toggleQuest('${esc(q.id)}')"`}><div class="qbox"></div><div class="qn">${q.ico} ${esc(q.name)}${q.auto ? ' <span class="muted small">(auto)</span>' : ''}</div><div class="qxp">+30 XP</div></div>`; }).join('')}</div>`;
  if (current === 'quests') renderQuestPage(t, G, L);
  const fg = $('#ringFg'); fg.style.strokeDashoffset = 326.7 * (1 - pct); fg.classList.toggle('over', left < 0);
  const hero = S.hero === 'consumed' ? [energy(t.kcal), eu() + ' logged'] : S.hero === 'percent' ? [Math.round(t.kcal / S.goal * 100) + '%', 'of goal'] :
    [energy(Math.abs(left)), left >= 0 ? eu() + ' remaining' : eu() + ' over'];
  $('#heroNum').textContent = hero[0]; $('#heroLabel').textContent = hero[1];
  $('#statGoal').textContent = energy(S.goal); $('#statLogged').textContent = energy(t.kcal); $('#statLeft').textContent = energy(left);
  $('#mealCards').innerHTML = MEALS.filter(m => S.meals[m.id]).map(m =>
    `<div class="tile m-${m.id}" onclick="show('log')"><div class="t">${m.ico} ${m.name}</div><div class="v">${energy(t.meal[m.id])}</div><div class="sub">${eu()}</div></div>`).join('');
  $('#widgets').innerHTML = WIDGETS.filter(w => S.widgets[w.id]).map(w => {
    if (w.id === 'water') return `<div class="tile"><div class="t">💧 Drinks</div><div class="v">${Math.round(t.water)} <span class="sub">mL</span></div><div class="bar"><i style="width:${Math.min(100, t.water / S.water * 100)}%"></i></div></div>`;
    if (w.id === 'items') return `<div class="tile"><div class="t">Items</div><div class="v">${t.items}</div></div>`;
    const n = NUTRIENTS.find(x => x.id === w.id), m = n.mul || 1;
    return `<div class="tile"><div class="t">${n.name}</div><div class="v">${Math.round(t[n.id] * m)} <span class="sub">${n.u}</span></div></div>`;
  }).join('');
  renderWeight();
  $('#recentCard').style.display = S.showRecent ? '' : 'none';
  const rec = dayEntries().slice().sort((a, b) => b.ts - a.ts).slice(0, 5);
  $('#recentList').innerHTML = rec.length ? rec.map(itemHtml).join('') : '<div class="empty">Nothing logged yet. Tap SCAN to start.</div>';
}
function itemHtml(e) {
  return `<div class="item" onclick="editEntry('${e.id}')">${e.img ? `<img src="${esc(e.img)}" alt="">` : `<div class="ph">${MEALS.find(m => m.id === e.meal).ico}</div>`}
    <div class="nm"><b>${esc(e.name)}</b><span class="muted small">${fmtTime(e.ts)} · ${e.amount ? r1(e.amount) + ' ' + e.unit : ''}${e.servings && e.product ? ' (' + r1(e.servings) + ' serv)' : ''}</span></div>
    <div class="kc">${energy(e.kcal)}<div class="muted small">${eu()}</div></div></div>`;
}
window.editEntry = id => { const e = LOG.find(x => x.id === id); if (!e) return;
  if (e.product) { show('product'); productView(e.product, e); }
  else if (confirm(`Delete "${e.name}"?`)) { LOG = LOG.filter(x => x.id !== id); saveLog(); render(); } };

/* ---------- side quests & grade ---------- */
const allQuests = () => [...BASE_QUESTS, ...S.customQuests.map(q => ({ ...q, ico: '⭐' }))];
const activeQuests = () => allQuests().filter(q => q.custom ? true : S.quests[q.id]);
function questDone(q, day, t) { if (q.auto && q.id === 'water') return (t || totals(LOG.filter(e => dayKey(e.ts) === day))).water >= S.water; return (QDONE[day] || []).includes(q.id); }
window.toggleQuest = id => { const d = QDONE[viewDay] = QDONE[viewDay] || []; const i = d.indexOf(id);
  if (i >= 0) d.splice(i, 1); else { d.push(id); toast('Quest complete +30 XP'); if (navigator.vibrate) navigator.vibrate(40); }
  store.set('questsDone', QDONE); render(); };
function dayScore(day, t) { // 0..~110
  t = t || totals(LOG.filter(e => dayKey(e.ts) === day));
  let cal = 0; const r = t.kcal / S.goal;
  if (t.kcal > 0) cal = r <= 1 ? 40 * Math.min(1, r / 0.75) : Math.max(0, 40 - (r - 1) * 200);
  const qs = activeQuests(), done = qs.filter(q => questDone(q, day, t)).length;
  const qpts = qs.length ? 60 * done / qs.length : 0;
  const actMin = ACTS.filter(a => dayKey(a.ts) === day).reduce((n, a) => n + a.mins, 0);
  const bonus = Math.min(10, actMin / 6) + (done === qs.length && qs.length && r >= 0.75 && r <= 1 ? 6 : 0) + (WEIGHTS.some(w => dayKey(w.ts) === day) ? 4 : 0);
  return cal + qpts + bonus;
}
function gradeFor(score) { let g = GRADES[0]; GRADES.forEach(x => { if (score >= x[1]) g = x; }); return g; }

/* ---------- quests page ---------- */
function renderQuestPage(t, G, L) {
  const tk = dayKey(Date.now());
  const days = []; for (let i = 6; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); days.push(dayKey(d)); }
  let streak = 0; for (let i = 0; i < 365; i++) { const d = new Date(); d.setDate(d.getDate() - i); const k = dayKey(d);
    if (dayScore(k) >= 45) streak++; else if (i > 0) break; }
  const weekMin = ACTS.filter(a => days.includes(dayKey(a.ts))).reduce((n, a) => n + a.mins, 0);
  const totalQ = Object.values(QDONE).reduce((n, a) => n + a.length, 0);
  $('#statCard').innerHTML = `<div class="stat-g ${G[0].length > 1 ? 'sm' : ''}">${G[0]}</div><div class="stat-r"><div class="t muted small" style="letter-spacing:.2em">PLAYER STATUS</div>
    <div class="lv">LEVEL ${L.lvl}</div><div class="small" style="display:flex;justify-content:space-between"><span class="muted">XP</span><span class="muted">${L.xp} / ${L.nxt}</span></div><div class="bar"><i style="width:${Math.round(L.pct * 100)}%"></i></div>
    <div class="chips"><div class="chip"><b>🔥 ${streak}</b><span>Streak</span></div><div class="chip"><b>${weekMin}</b><span>Min / wk</span></div><div class="chip"><b>${totalQ}</b><span>Quests</span></div></div></div>`;
  const today = ACTS.filter(a => dayKey(a.ts) === viewDay).sort((a, b) => a.ts - b.ts);
  $('#actCard').innerHTML = `<div class="meal-h"><h3>Fitness log</h3><button class="btn sm primary" onclick="logActivity()">+ Log activity</button></div>
    ${today.length ? today.map(a => { const ty = ACT_TYPES.find(x => x[0] === a.type) || ACT_TYPES[7]; return `<div class="item"><div class="ph">${ty[1]}</div><div class="nm"><b>${esc(a.note || ty[2])}</b><span class="muted small">${fmtTime(a.ts)} · ${a.mins} min</span></div><div class="kc">+${a.xp}<div class="muted small">XP</div></div><button class="del" onclick="delAct('${a.id}')">✕</button></div>`; }).join('')
      : '<div class="empty">No workouts logged today. Any movement counts: walks, swims, gym, sport.</div>'}`;
  $('#weekCard').innerHTML = `<h3>Last 7 days</h3><div class="week">${days.map(k => { const g = gradeFor(dayScore(k)); return `<div class="wd ${k === tk ? 'today' : ''}"><b style="color:${g[2]};text-shadow:0 0 8px ${g[2]}">${g[0]}</b><span>${new Date(k + 'T12:00').toLocaleDateString('en-AU', { weekday: 'short' })}</span></div>`; }).join('')}</div>`;
}
window.logActivity = () => {
  let type = 'walk';
  sheet(`<h3>Log activity</h3><div class="acts">${ACT_TYPES.map(a => `<button data-t="${a[0]}" class="${a[0] === type ? 'on' : ''}"><i>${a[1]}</i>${a[2]}</button>`).join('')}</div>
    <label>Minutes<input id="aMin" type="number" inputmode="numeric" value="30"></label>
    <label>Name (optional)<input id="aNote" placeholder="e.g. Beach swim, footy training"></label>
    <p class="muted small" id="aXp"></p>
    <button class="btn primary" id="aGo">Log it</button><button class="btn" data-close>Cancel</button>`);
  const xpOf = () => { const m = Math.max(0, parseFloat($('#aMin').value) || 0), ty = ACT_TYPES.find(x => x[0] === type); return Math.min(200, Math.round(m * ty[3])); };
  const upd = () => { $('#aXp').textContent = `Worth +${xpOf()} XP`; document.querySelectorAll('.acts button').forEach(b => b.classList.toggle('on', b.dataset.t === type)); };
  document.querySelectorAll('.acts button').forEach(b => b.onclick = () => { type = b.dataset.t; upd(); });
  $('#aMin').oninput = upd; upd();
  $('#aGo').onclick = () => { const m = parseFloat($('#aMin').value); if (!(m > 0)) return toast('Enter minutes');
    const xp = xpOf(); ACTS.push({ id: 'a' + Date.now(), ts: stampFor(viewDay), type, mins: Math.round(m), note: $('#aNote').value.trim().slice(0, 60), xp });
    store.set('activities', ACTS); closeSheet(); toast(`+${xp} XP · ${Math.round(m)} min`); if (navigator.vibrate) navigator.vibrate(60); render(); };
};
window.delAct = id => { ACTS = ACTS.filter(a => a.id !== id); store.set('activities', ACTS); render(); };

/* ---------- weight ---------- */
function renderWeight() {
  const el = $('#weightCard'); el.style.display = S.showWeight ? '' : 'none'; if (!S.showWeight) return;
  const last = WEIGHTS[WEIGHTS.length - 1], cur = last ? last.kg : null, goal = S.goalKg, start = S.startKg ?? (WEIGHTS[0] && WEIGHTS[0].kg);
  const f = v => v == null ? '--' : (+v).toFixed(1);
  let bar = '', sub = 'Log your weight to start tracking';
  if (cur != null && goal) {
    const pct = start != null && start !== goal ? Math.max(0, Math.min(1, (start - cur) / (start - goal))) : 0;
    bar = `<div class="bar"><i style="width:${Math.round(pct * 100)}%"></i></div>`;
    sub = Math.abs(cur - goal) < 0.05 ? 'GOAL REACHED' : `${f(Math.abs(cur - goal))} kg to go${start != null ? ' · started ' + f(start) + ' kg' : ''}`;
  } else if (cur != null) sub = 'Set a goal weight in Settings';
  el.innerHTML = `<div class="wt-top"><div><div class="t">⚖️ Weight</div><div class="wv">${f(cur)}<span> / ${f(goal)} KG</span></div></div>
    <button class="btn sm primary" onclick="logWeight()">+ Log</button></div>${bar}<div class="muted small" style="margin-top:6px">${sub}${last ? ' · last ' + new Date(last.ts).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' }) : ''}</div>`;
}
window.logWeight = () => {
  const last = WEIGHTS[WEIGHTS.length - 1];
  sheet(`<h3>Log weight</h3><label>Today's weight (kg)<input id="wKg" type="number" inputmode="decimal" step="0.1" value="${last ? last.kg : ''}"></label>
    <label>Goal weight (kg)<input id="wGoal" type="number" inputmode="decimal" step="0.1" value="${S.goalKg ?? ''}"></label>
    <button class="btn primary" id="wGo">Save</button><button class="btn" data-close>Cancel</button>`);
  $('#wGo').onclick = () => {
    const kg = parseFloat($('#wKg').value), g = parseFloat($('#wGoal').value);
    if (!(kg > 20 && kg < 400)) return toast('Enter weight in kg');
    WEIGHTS.push({ ts: Date.now(), kg: r1(kg) }); store.set('weights', WEIGHTS);
    if (S.startKg == null) S.startKg = r1(kg);
    if (g > 20 && g < 400) S.goalKg = r1(g);
    saveS(); closeSheet(); toast(`Weight logged: ${r1(kg)} kg`); render();
  };
};

/* ---------- log ---------- */
function renderLog() {
  const es = dayEntries(), t = totals(es);
  $('#logList').innerHTML = MEALS.map(m => {
    const list = es.filter(e => e.meal === m.id).sort((a, b) => a.ts - b.ts);
    return `<div class="card"><div class="meal-h"><h3><span class="dot" style="color:var(--${m.id === 'breakfast' ? 'b' : m.id === 'lunch' ? 'l' : m.id === 'dinner' ? 'd' : m.id === 'snacks' ? 's' : 'dr'});background:currentColor"></span>${m.name}</h3><b>${energy(t.meal[m.id])} ${eu()}</b></div>
      ${list.length ? list.map(e => `<div style="display:flex;align-items:center">${itemHtml(e).replace('class="item"', 'class="item" style="flex:1"')}<button class="del" onclick="delEntry('${e.id}')">✕</button></div>`).join('') : '<div class="muted small">—</div>'}</div>`;
  }).join('') + `<div class="card"><div class="meal-h"><h3>Day total</h3><b>${energy(t.kcal)} ${eu()}</b></div></div>`;
}
window.delQuest = id => { S.customQuests = S.customQuests.filter(q => q.id !== id); saveS(); renderSettings(); };
window.delEntry = id => { if (confirm('Delete this entry?')) { LOG = LOG.filter(x => x.id !== id); saveLog(); render(); } };

/* ---------- settings ---------- */
function renderSettings() {
  $('#setGoal').value = energy(S.goal); $('#goalUnit').textContent = eu();
  $('#setUnit').value = S.unit; $('#setHero').value = S.hero; $('#setWater').value = S.water; $('#setRecent').checked = S.showRecent;
  $('#setStartKg').value = S.startKg ?? ''; $('#setGoalKg').value = S.goalKg ?? ''; $('#setShowWeight').checked = S.showWeight;
  $('#tBreakfast').value = S.times.breakfast; $('#tLunch').value = S.times.lunch; $('#tDinner').value = S.times.dinner;
  $('#setMeals').innerHTML = MEALS.map(m => `<label class="row">${m.ico} ${m.name} card <input type="checkbox" data-meal="${m.id}" ${S.meals[m.id] ? 'checked' : ''}></label>`).join('');
  $('#setWidgets').innerHTML = WIDGETS.map(w => `<label class="row">${w.name} <input type="checkbox" data-w="${w.id}" ${S.widgets[w.id] ? 'checked' : ''}></label>`).join('');
  document.querySelectorAll('[data-meal]').forEach(c => c.onchange = () => { S.meals[c.dataset.meal] = c.checked; saveS(); });
  document.querySelectorAll('[data-w]').forEach(c => c.onchange = () => { S.widgets[c.dataset.w] = c.checked; saveS(); });
  $('#setQuests').innerHTML = BASE_QUESTS.map(q => `<label class="row">${q.ico} ${q.name} <input type="checkbox" data-q="${q.id}" ${S.quests[q.id] ? 'checked' : ''}></label>`).join('') +
    S.customQuests.map(q => `<div class="row">⭐ ${esc(q.name)} <button class="del" onclick="delQuest('${esc(q.id)}')">✕</button></div>`).join('');
  document.querySelectorAll('[data-q]').forEach(c => c.onchange = () => { S.quests[c.dataset.q] = c.checked; saveS(); });
  $('#ver').textContent = VERSION;
}
function bindSettings() {
  $('#setGoal').onchange = e => { const v = parseFloat(e.target.value); if (v > 0) { S.goal = S.unit === 'kj' ? v / KJ : v; saveS(); } };
  $('#setUnit').onchange = e => { S.unit = e.target.value; saveS(); renderSettings(); };
  $('#setHero').onchange = e => { S.hero = e.target.value; saveS(); };
  $('#setWater').onchange = e => { S.water = parseFloat(e.target.value) || 2000; saveS(); };
  $('#setRecent').onchange = e => { S.showRecent = e.target.checked; saveS(); };
  $('#addQuest2').onclick = () => { const n = $('#newQuest2').value.trim(); if (!n) return; S.customQuests.push({ id: 'c' + Date.now(), name: n.slice(0, 60), custom: true }); saveS(); $('#newQuest2').value = ''; toast('Quest added'); render(); };
  $('#addQuest').onclick = () => { const n = $('#newQuest').value.trim(); if (!n) return; S.customQuests.push({ id: 'c' + Date.now(), name: n.slice(0, 60), custom: true }); saveS(); $('#newQuest').value = ''; renderSettings(); toast('Quest added'); };
  $('#setShowWeight').onchange = e => { S.showWeight = e.target.checked; saveS(); };
  $('#setStartKg').onchange = e => { const v = parseFloat(e.target.value); S.startKg = v > 0 ? r1(v) : null; saveS(); };
  $('#setGoalKg').onchange = e => { const v = parseFloat(e.target.value); S.goalKg = v > 0 ? r1(v) : null; saveS(); };
  ['Breakfast', 'Lunch', 'Dinner'].forEach(k => $('#t' + k).onchange = e => { S.times[k.toLowerCase()] = e.target.value; saveS(); });
  $('#btnExport').onclick = () => { const d = JSON.stringify({ v: VERSION, settings: S, log: LOG, weights: WEIGHTS, quests: QDONE, activities: ACTS });
    sheet(`<h3>Backup</h3><p class="muted small">Copy this text somewhere safe.</p><textarea readonly>${esc(d)}</textarea><button class="btn" id="cp">Copy</button><button class="btn" data-close>Close</button>`);
    $('#cp').onclick = () => navigator.clipboard.writeText(d).then(() => toast('Copied')); };
  $('#btnImport').onclick = () => { sheet(`<h3>Import backup</h3><textarea id="imp"></textarea><button class="btn primary" id="impGo">Import</button><button class="btn" data-close>Cancel</button>`);
    $('#impGo').onclick = () => { try { const d = JSON.parse($('#imp').value); S = Object.assign({}, DEF_SETTINGS, d.settings); LOG = d.log || []; WEIGHTS = d.weights || []; store.set('weights', WEIGHTS); QDONE = d.quests || {}; store.set('questsDone', QDONE); ACTS = d.activities || []; store.set('activities', ACTS); saveS(); saveLog(); closeSheet(); toast('Imported'); show('home'); } catch { toast('Invalid backup'); } }; };
  $('#btnClear').onclick = () => { if (confirm('Delete ALL logged food and settings?')) { LOG = []; CACHE = {}; WEIGHTS = []; store.set('weights', []); QDONE = {}; store.set('questsDone', {}); ACTS = []; store.set('activities', []); S = JSON.parse(JSON.stringify(DEF_SETTINGS)); saveS(); saveLog(); store.set('cache', {}); show('home'); } };
}

/* ---------- nav ---------- */
let current = 'home';
window.show = v => { current = v; document.querySelectorAll('.view').forEach(x => x.classList.toggle('active', x.id === 'view-' + v));
  document.querySelectorAll('#tabs [data-view]').forEach(b => b.classList.toggle('active', b.dataset.view === v));
  $('#fabScan').style.display = v === 'product' || v === 'settings' ? 'none' : ''; render(); window.scrollTo(0, 0); };
function render() {
  const today = dayKey(Date.now());
  $('#dayLabel').textContent = viewDay === today ? 'Today' : new Date(viewDay + 'T12:00').toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' });
  $('#topbar').style.visibility = current === 'settings' || current === 'product' ? 'hidden' : '';
  if (current === 'home' || current === 'quests') renderHome(); else if (current === 'log') renderLog(); else if (current === 'settings') renderSettings();
}
function shiftDay(n) { const d = new Date(viewDay + 'T12:00'); d.setDate(d.getDate() + n); viewDay = dayKey(d); render(); }
function sheet(html) { $('#sheetBody').innerHTML = html; $('#sheet').classList.remove('hidden');
  $('#sheetBody').querySelectorAll('[data-close]').forEach(b => b.onclick = closeSheet); }
function closeSheet() { if (window._camStop) { window._camStop(); window._camStop = null; } $('#sheet').classList.add('hidden'); }
window.openBarcode = openBarcode; window.quickAdd = quickAdd; window.scan = scan;

document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('#tabs [data-view]').forEach(b => b.onclick = () => show(b.dataset.view));
  $('#tabAdd').onclick = () => sheet(`<h3>Add food</h3><button class="btn primary" onclick="closeSheet();scan()">📷 Scan barcode</button>
    <button class="btn" onclick="closeSheet();manualBarcodeG()">⌨️ Type barcode</button><button class="btn" onclick="closeSheet();quickAdd()">⚡ Quick add calories</button><button class="btn" data-close>Cancel</button>`);
  $('#fabScan').onclick = scan; $('#prevDay').onclick = () => shiftDay(-1); $('#nextDay').onclick = () => shiftDay(1);
  $('#sheet').onclick = e => { if (e.target.id === 'sheet') closeSheet(); };
  bindSettings(); show('home');
  const C = window.Capacitor; if (C && C.Plugins && C.Plugins.App) C.Plugins.App.addListener('backButton', () => { if (!$('#sheet').classList.contains('hidden')) closeSheet(); else if (current !== 'home') show('home'); else C.Plugins.App.exitApp(); });
});
window.closeSheet = closeSheet; window.manualBarcodeG = () => manualBarcode();
