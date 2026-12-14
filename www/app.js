/* SS+ Fit (project Fat2Fit) — barcode calorie tracker (Open Food Facts). Plain JS, no bundler. */
'use strict';
/* ---------- problem log (local only) ---------- */
(function () { const push = m => { try { const L = JSON.parse(localStorage.getItem('f2f_errors') || '[]'); L.push({ t: new Date().toISOString(), m: String(m).slice(0, 400) }); localStorage.setItem('f2f_errors', JSON.stringify(L.slice(-20))); } catch (e) {} };
  window.addEventListener('error', e => push((e.message || 'error') + ' @' + (e.lineno || '?')));
  window.addEventListener('unhandledrejection', e => push('promise: ' + (e.reason && e.reason.message || e.reason))); })();
const VERSION = '0.9.1';
const KJ = 4.184;
const BASE_MEALS = [
  { id: 'breakfast', name: 'Breakfast', ico: '🌅' },
  { id: 'lunch', name: 'Lunch', ico: '🥪' },
  { id: 'dinner', name: 'Dinner', ico: '🍽️' },
  { id: 'snacks', name: 'Snacks', ico: '🍫' },
  { id: 'drinks', name: 'Drinks', ico: '🥤' },
];
let MEALS = [];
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
  showRecent: true, showWeight: true, customCats: [], proteinGoal: 120, bossMins: 150, favs: [], remind: false, remindDinner: '19:00', remindQuest: '08:00', lastLevel: 0, quests: { walk: true, swim: false, pushups: true, situps: true, squats: true, stretch: false, water: true, protein: true }, setupDone: false, profile: null, customQuests: [], startKg: null, goalKg: null, times: { breakfast: '10:30', lunch: '15:00', dinner: '21:00' },
};
const store = {
  get(k, d) { try { const v = localStorage.getItem('f2f_' + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('f2f_' + k, JSON.stringify(v)); } catch (e) { toast('Storage full — export a backup and clear old data'); } },
};
let S = Object.assign({}, DEF_SETTINGS, store.get('settings', {}));
S.meals = Object.assign({}, DEF_SETTINGS.meals, S.meals);
S.widgets = Object.assign({}, DEF_SETTINGS.widgets, S.widgets);
S.times = Object.assign({}, DEF_SETTINGS.times, S.times);
S.favs = Array.isArray(S.favs) ? S.favs : [];
S.quests = Object.assign({}, DEF_SETTINGS.quests, S.quests); S.customQuests = Array.isArray(S.customQuests) ? S.customQuests : []; S.customCats = Array.isArray(S.customCats) ? S.customCats : [];
const syncMeals = () => { MEALS = [...BASE_MEALS, ...S.customCats.map(c => ({ id: c.id, name: c.name, ico: c.ico || '🏷️', custom: true }))]; };
syncMeals();
const mealOf = id => MEALS.find(m => m.id === id) || { id, name: 'Other', ico: '🏷️' };
let LOG = store.get('log', []); // entries
let CACHE = store.get('cache', {}); // barcode -> product
let MYFOODS = store.get('myfoods', {}); // code -> user created/edited food
let WEIGHTS = store.get('weights', []); // [{ts, kg}]
const BASE_QUESTS = [
  { id: 'walk', name: 'Go for a 30 min walk', ico: '🚶' },
  { id: 'swim', name: 'Go for a swim', ico: '🏊' },
  { id: 'pushups', name: 'Push-ups', ico: '💪', base: 10 },
  { id: 'situps', name: 'Sit-ups', ico: '🔥', base: 10 },
  { id: 'squats', name: 'Squats', ico: '🦵', base: 15 },
  { id: 'stretch', name: 'Stretch for 10 minutes', ico: '🧘' },
  { id: 'water', name: 'Drink your water goal', ico: '💧', auto: true },
  { id: 'protein', name: 'Hit your protein goal', ico: '🥩', auto: true },
];
let QDONE = store.get('questsDone', {}); // { 'YYYY-MM-DD': [ids] }
let QREPS = store.get('questReps', {}); // { day: { id: reps } }
let ACTS = store.get('activities', []); // [{id, ts, type, mins, note, xp}]
const ACT_TYPES = [['walk', '🚶', 'Walk', 1], ['run', '🏃', 'Run', 2], ['swim', '🏊', 'Swim', 2], ['gym', '🏋️', 'Gym', 1.5], ['cycle', '🚴', 'Cycling', 1.5], ['sport', '⚽', 'Sport', 1.5], ['yoga', '🧘', 'Yoga', 1], ['other', '⭐', 'Other', 1]];
const GRADES = [['F', 0, '#ff3b5c'], ['E', 15, '#9aa8bb'], ['D', 30, '#4fffb0'], ['C', 45, '#4fc3ff'], ['B', 58, '#6f8bff'], ['A', 70, '#a27bff'], ['S', 82, '#ff5fd2'], ['SS', 94, '#ffd84a'], ['SS+', 104, '#fff09a']];
const saveS = () => store.set('settings', S);
const saveLog = () => { store.set('log', LOG); if (typeof scheduleReminders === 'function') scheduleReminders(); };

/* ---------- helpers ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const r1 = n => Math.round(n * 10) / 10;
const dayKey = d => { const x = new Date(d); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
let viewDay = dayKey(Date.now()), followToday = true;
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
  if (MYFOODS[code]) return MYFOODS[code];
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
  const sUnit = (p.serving_quantity_unit || '').toLowerCase();
  const servText = (p.serving_size || '').toLowerCase();
  const servMl = /\d\s*(ml|l)\b/.test(servText), servG = /\d\s*g\b/.test(servText);
  const isLiquid = sUnit ? sUnit === 'ml' : servMl ? true : servG ? false : (/\d\s*(ml|l)\b/i.test(p.quantity || '') || /beverage/.test(cats));
  const isDrinkCat = /beverages|drinks|waters|juices|sodas|milks|coffees|teas/.test(cats) && !/sauces|condiments|oils|dressings/.test(cats);
  let kcal100 = n['energy-kcal_100g'] ?? (n['energy-kj_100g'] != null ? n['energy-kj_100g'] / KJ : (n['energy_100g'] != null ? n['energy_100g'] / KJ : null));
  let serving = parseFloat(p.serving_quantity);
  let servingKnown = serving > 0;
  if (!servingKnown) serving = 100;
  const per100 = { kcal: kcal100 };
  NUTRIENTS.forEach(x => { per100[x.id] = n[x.id + '_100g'] ?? null; });
  return {
    code, name: p.product_name_en || p.product_name || 'Unknown product', brand: (p.brands || '').split(',')[0].trim(),
    img: p.image_front_small_url || '', unit: isLiquid ? 'mL' : 'g', serving, servingKnown,
    servingText: p.serving_size || '', isDrink: isDrinkCat || (isLiquid && !/sauces|condiments|oils|dressings/.test(cats)), per100,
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
    <button class="btn primary" onclick="createFood('${esc(code)}')">Create this food</button>
    <button class="btn" onclick="quickAdd('${esc(code)}')">Quick add calories</button>
    <a class="btn" style="text-align:center;text-decoration:none" href="https://world.openfoodfacts.org/product/${encodeURIComponent(code)}" target="_blank" rel="noopener">Add it to Open Food Facts ↗</a>
    <p class="muted small">Adding it to Open Food Facts (free account, website or their app) makes it scannable for everyone.</p>
    <button class="btn" onclick="scan()">Scan again</button>`;
}

/* ---------- generic fresh foods (approximate per-100 g/mL values) ---------- */
const GENERIC = [
  // name, Cal, protein, carbs, sugars, fat, fibre, serving, unit
  ['Banana', 89, 1.1, 22.8, 12.2, 0.3, 2.6, 120, 'g'], ['Apple', 52, 0.3, 13.8, 10.4, 0.2, 2.4, 150, 'g'], ['Orange', 47, 0.9, 11.8, 9.4, 0.1, 2.4, 140, 'g'],
  ['Strawberries', 32, 0.7, 7.7, 4.9, 0.3, 2, 100, 'g'], ['Blueberries', 57, 0.7, 14.5, 10, 0.3, 2.4, 100, 'g'], ['Grapes', 69, 0.7, 18, 15.5, 0.2, 0.9, 100, 'g'],
  ['Watermelon', 30, 0.6, 7.6, 6.2, 0.2, 0.4, 200, 'g'], ['Mango', 60, 0.8, 15, 13.7, 0.4, 1.6, 150, 'g'], ['Avocado', 160, 2, 8.5, 0.7, 14.7, 6.7, 50, 'g'],
  ['Carrot (raw)', 41, 0.9, 9.6, 4.7, 0.2, 2.8, 80, 'g'], ['Broccoli (raw)', 34, 2.8, 6.6, 1.7, 0.4, 2.6, 90, 'g'], ['Potato (boiled)', 87, 1.9, 20, 0.9, 0.1, 1.8, 150, 'g'],
  ['Sweet potato (baked)', 90, 2, 20.7, 6.5, 0.2, 3.3, 150, 'g'], ['Tomato', 18, 0.9, 3.9, 2.6, 0.2, 1.2, 120, 'g'], ['Cucumber', 15, 0.7, 3.6, 1.7, 0.1, 0.5, 100, 'g'],
  ['Lettuce', 15, 1.4, 2.9, 0.8, 0.2, 1.3, 50, 'g'], ['Spinach (raw)', 23, 2.9, 3.6, 0.4, 0.4, 2.2, 50, 'g'], ['Onion', 40, 1.1, 9.3, 4.2, 0.1, 1.7, 80, 'g'],
  ['Corn (cooked)', 96, 3.4, 21, 4.5, 1.5, 2.4, 100, 'g'], ['Peas (cooked)', 84, 5.4, 15.6, 5.9, 0.2, 5.5, 80, 'g'],
  ['Egg (1 large)', 143, 12.6, 0.7, 0.4, 9.5, 0, 50, 'g'], ['Chicken breast (cooked)', 165, 31, 0, 0, 3.6, 0, 150, 'g'], ['Beef mince (cooked)', 250, 26, 0, 0, 15, 0, 120, 'g'],
  ['Salmon (cooked)', 206, 22, 0, 0, 12.4, 0, 120, 'g'], ['Tuna (canned in water)', 116, 26, 0, 0, 0.8, 0, 95, 'g'],
  ['White rice (cooked)', 130, 2.7, 28, 0.1, 0.3, 0.4, 180, 'g'], ['Brown rice (cooked)', 112, 2.3, 23.5, 0.4, 0.8, 1.8, 180, 'g'], ['Pasta (cooked)', 158, 5.8, 31, 0.6, 0.9, 1.8, 180, 'g'],
  ['Rolled oats (dry)', 389, 16.9, 66, 1, 6.9, 10.6, 40, 'g'], ['White bread (slice)', 265, 9, 49, 5, 3.2, 2.7, 35, 'g'], ['Wholemeal bread (slice)', 247, 13, 41, 6, 3.4, 7, 35, 'g'],
  ['Full cream milk', 64, 3.4, 4.8, 4.8, 3.6, 0, 250, 'mL'], ['Skim milk', 35, 3.5, 5, 5, 0.1, 0, 250, 'mL'], ['Greek yoghurt (plain)', 97, 9, 4, 4, 5, 0, 170, 'g'],
  ['Cheddar cheese', 403, 25, 1.3, 0.5, 33, 0, 20, 'g'], ['Butter', 717, 0.9, 0.1, 0.1, 81, 0, 10, 'g'], ['Olive oil', 884, 0, 0, 0, 100, 0, 10, 'g'],
  ['Peanut butter', 588, 25, 20, 9, 50, 6, 20, 'g'], ['Almonds', 579, 21, 22, 4.4, 50, 12.5, 30, 'g'], ['Honey', 304, 0.3, 82, 82, 0, 0, 20, 'g'], ['Sugar', 387, 0, 100, 100, 0, 0, 4, 'g'],
  ['Hot chips', 312, 3.4, 41, 0.3, 15, 3.8, 150, 'g'], ['Water', 0, 0, 0, 0, 0, 0, 250, 'mL'], ['Black coffee', 2, 0.3, 0, 0, 0, 0, 250, 'mL'],
  ['Beer (regular)', 43, 0.5, 3.6, 0, 0, 0, 375, 'mL'], ['Red wine', 85, 0.1, 2.6, 0.6, 0, 0, 150, 'mL'],
].map(g => ({ code: 'gen:' + g[0].toLowerCase().replace(/[^a-z]+/g, '-'), name: g[0], brand: 'Generic (approx.)', img: '', unit: g[8], serving: g[7], servingKnown: true,
  servingText: g[7] + ' ' + g[8], isDrink: g[8] === 'mL', generic: true,
  per100: { kcal: g[1], proteins: g[2], carbohydrates: g[3], sugars: g[4], fat: g[5], 'saturated-fat': null, fiber: g[6], sodium: null } }));

/* ---------- search food by name ---------- */
window.searchFood = () => {
  sheet(`<h3>Search food</h3><input id="sq" placeholder="e.g. banana, Tim Tam, chicken breast" autocomplete="off"><div id="sres" style="margin-top:8px"></div><button class="btn" data-close>Close</button>`);
  const box = $('#sres'); let timer = null, seq = 0; $('#sq').focus();
  const row = (p, src) => `<div class="item" onclick="pickFood('${esc(p.code)}')"><div class="ph">${p.img ? `<img src="${esc(p.img)}" alt="" style="width:100%;height:100%;object-fit:cover">` : src}</div><div class="nm"><b>${esc(p.name)}</b><span class="muted small">${energy(p.per100.kcal || 0)} ${eu()} / 100 ${p.unit}${p.brand ? ' · ' + esc(p.brand) : ''}</span></div></div>`;
  window._sr = {};
  $('#sq').oninput = () => { clearTimeout(timer); const q = $('#sq').value.trim().toLowerCase(); const my = ++seq;
    if (!q) { box.innerHTML = ''; return; }
    const local = [...Object.values(MYFOODS).map(p => [p, '📒']), ...GENERIC.map(p => [p, '🥦'])].filter(([p]) => p.name.toLowerCase().includes(q)).slice(0, 8);
    local.forEach(([p]) => window._sr[p.code] = p);
    box.innerHTML = local.map(([p, s]) => row(p, s)).join('') + (q.length >= 3 ? '<div class="spin" style="width:24px;height:24px;margin:12px auto"></div>' : '');
    if (q.length < 3) return;
    timer = setTimeout(async () => { try {
      const url = `https://au.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=20&fields=${OFF_FIELDS}&tagtype_0=countries&tag_contains_0=contains&tag_0=australia`;
      const j = await (await fetch(url)).json(); if (my !== seq) return;
      const prods = (j.products || []).map(x => normalise(x, x.code)).filter(p => p.code && p.per100.kcal != null).slice(0, 15);
      prods.forEach(p => window._sr[p.code] = p);
      box.innerHTML = local.map(([p, s]) => row(p, s)).join('') + (prods.length ? '<p class="muted small" style="margin:10px 0 0">PACKAGED (OPEN FOOD FACTS)</p>' + prods.map(p => row(p, '🛒')).join('') : (local.length ? '' : '<div class="empty">No matches. Try another word, or Create food.</div>'));
    } catch (e) { if (my === seq) box.innerHTML = local.map(([p, s]) => row(p, s)).join('') + '<p class="muted small">Online search unavailable right now.</p>'; } }, 450); };
};
window.pickFood = code => { const p = window._sr && window._sr[code]; if (!p) return; if (!p.generic && !MYFOODS[code]) { CACHE[code] = p; store.set('cache', CACHE); } closeSheet(); show('product'); productView(p); };

/* ---------- goal calculator (first run + settings) ---------- */
function calcGoal(pr) { const bmr = 10 * pr.kg + 6.25 * pr.cm - 5 * pr.age + (pr.sex === 'm' ? 5 : -161);
  const tdee = bmr * pr.act, g = Math.round((tdee + pr.adj) / 10) * 10; return { tdee: Math.round(tdee), goal: Math.max(g, pr.sex === 'm' ? 1500 : 1200), protein: Math.min(220, Math.round(pr.kg * 1.6 / 5) * 5) }; }
window.setupGoal = () => { const pr = S.profile || { sex: 'm', age: 25, cm: 175, kg: (WEIGHTS[WEIGHTS.length - 1] || {}).kg || 80, act: 1.375, adj: -550, goalKg: S.goalKg || '' };
  sheet(`<h3>Set your goal</h3><p class="muted small">Works out your daily Cal using the Mifflin-St Jeor formula. A general estimate, not medical advice.</p>
    <div class="seg" id="gSex"><button data-v="m">Male</button><button data-v="f">Female</button></div>
    <div class="two" style="margin-top:8px"><label>Age<input id="gAge" type="number" inputmode="numeric" value="${pr.age}"></label><label>Height (cm)<input id="gCm" type="number" inputmode="numeric" value="${pr.cm}"></label>
    <label>Weight (kg)<input id="gKg" type="number" inputmode="decimal" value="${pr.kg}"></label><label>Goal weight (kg)<input id="gGoalKg" type="number" inputmode="decimal" value="${pr.goalKg || ''}"></label></div>
    <label>Activity<select id="gAct"><option value="1.2">Mostly sitting</option><option value="1.375">Light (1–3 workouts/wk)</option><option value="1.55">Moderate (3–5/wk)</option><option value="1.725">Very active (6–7/wk)</option></select></label>
    <label>Goal<select id="gAdj"><option value="-550">Lose ~0.5 kg / week</option><option value="-275">Lose ~0.25 kg / week</option><option value="0">Maintain</option><option value="275">Gain ~0.25 kg / week</option></select></label>
    <div class="card" style="text-align:center;margin:8px 0"><div class="muted small">YOUR DAILY GOAL</div><div class="kcal-big" id="gOut" style="margin:4px 0"></div><div class="muted small" id="gOut2"></div></div>
    <button class="btn primary" id="gGo">Use this goal</button><button class="btn" id="gSkip">${S.setupDone ? 'Cancel' : 'Skip for now'}</button>`);
  let sex = pr.sex; $('#gAct').value = String(pr.act); $('#gAdj').value = String(pr.adj);
  const read = () => ({ sex, age: clampNum($('#gAge').value, 100) || 25, cm: clampNum($('#gCm').value, 250) || 175, kg: clampNum($('#gKg').value, 400) || 80, act: +$('#gAct').value, adj: +$('#gAdj').value, goalKg: clampNum($('#gGoalKg').value, 400) || '' });
  const upd = () => { document.querySelectorAll('#gSex button').forEach(b => b.classList.toggle('on', b.dataset.v === sex)); const r = calcGoal(read());
    $('#gOut').textContent = energy(r.goal) + ' ' + eu(); $('#gOut2').textContent = `Maintenance ≈ ${energy(r.tdee)} ${eu()} · Protein goal ${r.protein} g`; };
  document.querySelectorAll('#gSex button').forEach(b => b.onclick = () => { sex = b.dataset.v; upd(); });
  ['#gAge', '#gCm', '#gKg', '#gAct', '#gAdj'].forEach(id => $(id).oninput = upd); upd();
  $('#gSkip').onclick = () => { S.setupDone = true; saveS(); closeSheet(); };
  $('#gGo').onclick = () => { const v = read(), r = calcGoal(v); S.profile = v; S.goal = r.goal; S.proteinGoal = r.protein; S.setupDone = true;
    if (v.goalKg) S.goalKg = r1(v.goalKg); if (S.startKg == null) S.startKg = r1(v.kg);
    if (!WEIGHTS.some(w => dayKey(w.ts) === dayKey(Date.now()))) { WEIGHTS.push({ ts: Date.now(), kg: r1(v.kg) }); store.set('weights', WEIGHTS); }
    saveS(); closeSheet(); toast(`Goal set: ${energy(r.goal)} ${eu()}`); render(); };
};

/* ---------- report a problem ---------- */
window.reportProblem = () => { let errs = []; try { errs = JSON.parse(localStorage.getItem('f2f_errors') || '[]'); } catch (e) {}
  const txt = `SS+ Fit v${VERSION}\n${navigator.userAgent}\nScreen ${screen.width}x${screen.height}\nEntries ${LOG.length}\n\nErrors:\n` + (errs.length ? errs.map(e => e.t + ' ' + e.m).join('\n') : 'none');
  sheet(`<h3>Report a problem</h3><p class="muted small">Copy this and send it with a description of what happened. No personal food data is included.</p><textarea readonly id="rpTxt">${esc(txt)}</textarea>
    <button class="btn primary" id="rpCopy">Copy</button><button class="btn" id="rpClear">Clear error log</button><button class="btn" data-close>Close</button>`);
  $('#rpCopy').onclick = () => navigator.clipboard.writeText(txt).then(() => toast('Copied'), () => toast('Long-press the text to copy'));
  $('#rpClear').onclick = () => { localStorage.removeItem('f2f_errors'); toast('Cleared'); closeSheet(); }; };

/* ---------- my foods: create / edit ---------- */
const clampNum = (v, max) => { v = parseFloat(v); return isFinite(v) && v >= 0 ? Math.min(v, max) : null; };
function foodEditor(p, code, onSave) {
  const isNew = !p;
  p = p || { code: code || ('my' + Date.now()), name: '', brand: '', img: '', unit: 'g', serving: 100, servingKnown: true, servingText: '', isDrink: false, per100: { kcal: null } };
  const nv = (v, m) => v == null ? '' : r1(v * (m || 1));
  sheet(`<h3>${isNew ? 'Create food' : 'Edit food info'}</h3>
    <label>Name<input id="fName" maxlength="80" value="${esc(p.name)}" placeholder="e.g. BBQ sauce"></label>
    <label>Brand (optional)<input id="fBrand" maxlength="60" value="${esc(p.brand)}"></label>
    <div class="two"><label>Serving size<input id="fServ" type="number" inputmode="decimal" value="${p.serving}"></label>
    <label>Unit<select id="fUnit"><option value="g">g</option><option value="mL" ${p.unit === 'mL' ? 'selected' : ''}>mL</option></select></label></div>
    <p class="muted small">Nutrition per 100 g / 100 mL, from the label.</p>
    <div class="two"><label>Energy (${eu()})<input id="f_kcal" type="number" inputmode="decimal" value="${p.per100.kcal == null ? '' : energy(p.per100.kcal)}"></label>
    ${NUTRIENTS.map(x => `<label>${x.name} (${x.u})<input id="f_${x.id}" type="number" inputmode="decimal" value="${nv(p.per100[x.id], x.mul)}"></label>`).join('')}</div>
    ${/^my/.test(p.code) ? '' : `<p class="muted small">Barcode ${esc(p.code)}. Your changes stay on this phone.</p>`}
    <button class="btn primary" id="fSave">Save to My Foods</button><button class="btn" data-close>Cancel</button>`);
  $('#fSave').onclick = () => {
    const name = $('#fName').value.trim(); if (!name) return toast('Enter a name');
    const e = clampNum($('#f_kcal').value, S.unit === 'kj' ? 3800 : 900); if (e == null) return toast('Enter energy per 100');
    const per100 = { kcal: S.unit === 'kj' ? e / KJ : e };
    NUTRIENTS.forEach(x => { const v = clampNum($('#f_' + x.id).value, x.mul ? 100000 : 100); per100[x.id] = v == null ? null : v / (x.mul || 1); });
    const unit = $('#fUnit').value === 'mL' ? 'mL' : 'g', serv = clampNum($('#fServ').value, 5000) || 100;
    const np = { ...p, name: name.slice(0, 80), brand: $('#fBrand').value.trim().slice(0, 60), unit, isDrink: unit === 'mL', serving: serv, servingKnown: true, servingText: serv + ' ' + unit, per100, edited: true };
    MYFOODS[np.code] = np; store.set('myfoods', MYFOODS); closeSheet(); toast(isNew ? 'Saved to My Foods' : 'Food info updated'); onSave(np);
  };
}
window.createFood = code => foodEditor(null, code, np => { show('product'); productView(np); });
window.myFoods = () => {
  const list = Object.values(MYFOODS).sort((a, b) => a.name.localeCompare(b.name));
  sheet(`<h3>My Foods</h3>${list.length ? list.map(p => `<div class="item"><div class="ph">📒</div><div class="nm" onclick="openMyFood('${esc(p.code)}')"><b>${esc(p.name)}</b><span class="muted small">${energy(p.per100.kcal || 0)} ${eu()} / 100 ${p.unit}${p.brand ? ' · ' + esc(p.brand) : ''}</span></div><button class="del" onclick="delMyFood('${esc(p.code)}')">✕</button></div>`).join('')
    : '<div class="empty">No saved foods yet. Create one, or edit a scanned food.</div>'}
    <button class="btn primary" onclick="closeSheet();createFood()">+ Create food</button><button class="btn" data-close>Close</button>`);
};
window.openMyFood = code => { const p = MYFOODS[code]; if (!p) return; closeSheet(); show('product'); productView(p); };
window.delMyFood = code => { if (!confirm('Remove this food from My Foods?')) return; delete MYFOODS[code]; store.set('myfoods', MYFOODS); myFoods(); };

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
      <div class="seg" id="mealSeg">${MEALS.map(m => `<button data-meal="${m.id}" class="${m.id === meal ? 'on' : ''}">${m.ico} ${esc(m.name)}</button>`).join('')}</div>
      <table><tr><th>Nutrition</th><th>This amount</th><th>Per 100${p.unit}</th></tr>${rows}</table>
      <button class="btn primary" id="logBtn">${editEntry ? 'Save changes' : 'Log it'}</button>
      <button class="btn" id="editFood">✏️ Edit food info</button>
      <button class="btn" id="cancelBtn">Cancel</button>
      ${p.edited ? '<p class="muted small">Using your edited info (My Foods).</p>' : /^my/.test(p.code) ? '' : `<p class="muted small">Data: Open Food Facts. <a href="https://world.openfoodfacts.org/product/${encodeURIComponent(p.code)}" target="_blank" rel="noopener" style="color:var(--acc)">Wrong? Fix it for everyone ↗</a></p>`}`;
    $('#editFood').onclick = () => foodEditor(p, p.code, np => { p = np; render(); });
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
      saveLog(); toast(editEntry ? 'Updated' : `+${energy(entry.kcal)} ${eu()} → ${mealOf(meal).name}`);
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
    <label>Meal<select id="qaMeal">${MEALS.map(m => `<option value="${m.id}" ${m.id === mealForNow() ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select></label>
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
  xp += 200 * bossWeeksDone();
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
    <p class="muted small" style="text-align:center;margin:6px 0 0">Rep targets grow as you level up (+2 per level).</p>
    ${qs.map(q => { const d = questDone(q, viewDay, t);
      if (isRep(q)) { const tg = repTarget(q, L.lvl), cur = ((QREPS[viewDay] || {})[q.id]) || 0;
        return `<div class="qrow ${d ? 'done' : ''}"><div class="qbox"></div><div class="qn">${q.ico} ${esc(q.name)} ×${tg} <span class="muted small">${Math.min(cur, tg)}/${tg}</span></div><button class="rp" aria-label="Add 1 rep" onclick="addReps('${esc(q.id)}',1)">+1</button><button class="rp" aria-label="Add 5 reps" onclick="addReps('${esc(q.id)}',5)">+5</button></div>`; }
      return `<div class="qrow ${d ? 'done' : ''}" ${q.auto ? '' : `onclick="toggleQuest('${esc(q.id)}')"`}><div class="qbox"></div><div class="qn">${q.ico} ${esc(q.name)}${q.id === 'protein' ? ` <span class="muted small">${Math.round(t.proteins)}/${S.proteinGoal} g</span>` : q.id === 'water' ? ` <span class="muted small">${Math.round(t.water)}/${S.water} mL</span>` : ''}</div><div class="qxp">+30 XP</div></div>`; }).join('')}</div>`;
  checkLevelUp(L);
  if (current === 'quests') renderQuestPage(t, G, L);
  const fg = $('#ringFg'); fg.style.strokeDashoffset = 326.7 * (1 - pct); fg.classList.toggle('over', left < 0);
  const hero = S.hero === 'consumed' ? [energy(t.kcal), eu() + ' logged'] : S.hero === 'percent' ? [Math.round(t.kcal / S.goal * 100) + '%', 'of goal'] :
    [energy(Math.abs(left)), left >= 0 ? eu() + ' remaining' : eu() + ' over'];
  $('#heroNum').textContent = hero[0]; $('#heroLabel').textContent = hero[1];
  $('#statGoal').textContent = energy(S.goal); $('#statLogged').textContent = energy(t.kcal); $('#statLeft').textContent = energy(left);
  $('#mealCards').innerHTML = MEALS.filter(m => S.meals[m.id] !== false).map(m =>
    `<div class="tile m-${m.id}" onclick="show('log')"><div class="t">${m.ico} ${esc(m.name)}</div><div class="v">${energy(t.meal[m.id] || 0)}</div><div class="sub">${eu()}</div></div>`).join('') + `<button class="tile addtile" onclick="catSheet()">+ Add category</button>`;
  $('#widgets').innerHTML = WIDGETS.filter(w => S.widgets[w.id]).map(w => {
    if (w.id === 'water') return `<div class="tile"><div class="t">💧 Drinks</div><div class="v">${Math.round(t.water)} <span class="sub">mL</span></div><div class="bar"><i style="width:${Math.min(100, t.water / S.water * 100)}%"></i></div></div>`;
    if (w.id === 'items') return `<div class="tile"><div class="t">Items</div><div class="v">${t.items}</div></div>`;
    const n = NUTRIENTS.find(x => x.id === w.id), m = n.mul || 1;
    return `<div class="tile"><div class="t">${n.name}</div><div class="v">${Math.round(t[n.id] * m)} <span class="sub">${n.u}</span></div></div>`;
  }).join('');
  renderWeight();
  $('#recentCard').style.display = S.showRecent ? '' : 'none';
  const rec = dayEntries().slice().sort((a, b) => b.ts - a.ts).slice(0, 5);
  $('#recentList').innerHTML = rec.length ? rec.map(e => `<div class="irow">${itemHtml(e)}<button class="del" title="Favourite" onclick="toggleFav('${e.id}')">${S.favs.some(f => f.k === favKey(e)) ? '⭐' : '☆'}</button><button class="del" title="Log again" onclick="relog('${e.id}')">↻</button></div>`).join('') : '<div class="empty">Nothing logged yet. Tap SCAN to start.</div>';
}
function itemHtml(e) {
  return `<div class="item" onclick="editEntry('${e.id}')">${e.img ? `<img src="${esc(e.img)}" alt="">` : `<div class="ph">${mealOf(e.meal).ico}</div>`}
    <div class="nm"><b>${esc(e.name)}</b><span class="muted small">${fmtTime(e.ts)} · ${e.amount ? r1(e.amount) + ' ' + e.unit : ''}${e.servings && e.product ? ' (' + r1(e.servings) + ' serv)' : ''}</span></div>
    <div class="kc">${energy(e.kcal)}<div class="muted small">${eu()}</div></div></div>`;
}
window.editEntry = id => { const e = LOG.find(x => x.id === id); if (!e) return;
  if (e.product) { show('product'); productView(e.product, e); }
  else if (confirm(`Delete "${e.name}"?`)) { LOG = LOG.filter(x => x.id !== id); saveLog(); render(); } };

/* ---------- side quests & grade ---------- */
const allQuests = () => [...BASE_QUESTS, ...S.customQuests.map(q => ({ ...q, ico: '⭐' }))];
const isRep = q => !!(q.base || q.target);
function repTarget(q, lvl) { return q.target ? q.target : Math.min(100, q.base + 2 * ((lvl || levelInfo().lvl) - 1)); }
window.addReps = (id, n) => { const q = allQuests().find(x => x.id === id); if (!q) return; const tg = repTarget(q);
  const d = QREPS[viewDay] = QREPS[viewDay] || {}; d[id] = Math.max(0, (d[id] || 0) + n);
  const done = QDONE[viewDay] = QDONE[viewDay] || [];
  if (d[id] >= tg && !done.includes(id)) { done.push(id); toast(`Quest complete: ${q.name} ×${tg} +30 XP`); if (navigator.vibrate) navigator.vibrate(60); }
  else if (d[id] < tg && done.includes(id)) done.splice(done.indexOf(id), 1);
  store.set('questReps', QREPS); store.set('questsDone', QDONE); render(); };
const activeQuests = () => allQuests().filter(q => q.custom ? true : S.quests[q.id]);
function questDone(q, day, t) { if (q.auto) { t = t || totals(LOG.filter(e => dayKey(e.ts) === day)); if (q.id === 'water') return t.water >= S.water; if (q.id === 'protein') return t.proteins >= S.proteinGoal; } return (QDONE[day] || []).includes(q.id); }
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

/* ---------- weekly boss, favourites, level up ---------- */
const weekStart = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x.getTime(); }; // Monday
const weekMins = ws => ACTS.filter(a => weekStart(a.ts) === ws).reduce((n, a) => n + a.mins, 0);
function bossWeeksDone() { const ws = new Set(ACTS.map(a => weekStart(a.ts))); let n = 0; ws.forEach(w => { if (weekMins(w) >= S.bossMins) n++; }); return n; }
function relog(id) { const e = LOG.find(x => x.id === id); if (!e) return;
  const keep = e.meal === 'drinks' || mealOf(e.meal).custom; const ne = { ...e, id: Date.now() + '' + Math.random().toString(36).slice(2, 6), ts: stampFor(viewDay), meal: keep ? e.meal : mealForNow(false) };
  LOG.push(ne); saveLog(); toast(`+${energy(ne.kcal)} ${eu()} → ${mealOf(ne.meal).name}`); if (navigator.vibrate) navigator.vibrate(30); render(); }
window.relog = relog;
function favKey(e) { return e.code || ('q:' + e.name); }
window.toggleFav = id => { const e = LOG.find(x => x.id === id); if (!e) return; const k = favKey(e), i = S.favs.findIndex(f => f.k === k);
  if (i >= 0) { S.favs.splice(i, 1); toast('Removed from favourites'); } else { S.favs.push({ k, id }); toast('⭐ Added to favourites'); } saveS(); render(); };
window.quickLog = () => {
  const since = Date.now() - 30 * 86400000, counts = {};
  LOG.filter(e => e.ts > since).forEach(e => { const k = favKey(e); (counts[k] = counts[k] || { n: 0, e }).n++; if (e.ts > counts[k].e.ts) counts[k].e = e; });
  const favIds = new Set(S.favs.map(f => f.k));
  const favs = S.favs.map(f => (counts[f.k] && counts[f.k].e) || LOG.filter(e => favKey(e) === f.k).pop()).filter(Boolean);
  const freq = Object.values(counts).filter(c => !favIds.has(favKey(c.e))).sort((a, b) => b.n - a.n).slice(0, 8).map(c => c.e);
  const row = e => `<div class="item"><div class="ph">${favIds.has(favKey(e)) ? '⭐' : mealOf(e.meal).ico}</div><div class="nm"><b>${esc(e.name)}</b><span class="muted small">${energy(e.kcal)} ${eu()}${e.amount ? ' · ' + r1(e.amount) + ' ' + e.unit : ''}</span></div><button class="btn sm primary" onclick="closeSheet();relog('${e.id}')">+ Log</button></div>`;
  sheet(`<h3>Log again</h3>${favs.length ? '<p class="muted small">⭐ FAVOURITES</p>' + favs.map(row).join('') : ''}
    ${freq.length ? '<p class="muted small" style="margin-top:10px">FREQUENT (30 DAYS)</p>' + freq.map(row).join('') : ''}
    ${!favs.length && !freq.length ? '<div class="empty">Log some food first. Tap ☆ on any logged item to make it a favourite.</div>' : ''}
    <button class="btn" data-close>Close</button>`);
};
function checkLevelUp(L) {
  if (!S.lastLevel) { S.lastLevel = L.lvl; saveS(); return; }
  if (L.lvl > S.lastLevel) { const from = S.lastLevel; S.lastLevel = L.lvl; saveS();
    $('#lvup').innerHTML = `<div class="lvbox"><div class="tag">SYSTEM</div><div class="lvt">LEVEL UP!</div><div class="lvn">${from} → <b>${L.lvl}</b></div><p class="muted small">Keep completing quests to grow stronger.</p><button class="btn primary" onclick="document.getElementById('lvup').classList.add('hidden')">Confirm</button></div>`;
    $('#lvup').classList.remove('hidden'); if (navigator.vibrate) navigator.vibrate([60, 40, 120]); }
  else if (L.lvl < S.lastLevel) { S.lastLevel = L.lvl; saveS(); }
}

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
  const bm = weekMins(weekStart(Date.now())), bp = Math.min(1, bm / S.bossMins);
  $('#bossCard').innerHTML = `<div class="meal-h"><h3>Weekly boss</h3><span class="qxp">+200 XP</span></div><div class="q">Be active for <b>${S.bossMins} minutes</b> this week ${bp >= 1 ? '<span style="color:var(--l)">· DEFEATED</span>' : ''}</div><div class="bar" style="height:10px"><i style="width:${Math.round(bp * 100)}%"></i></div><div class="muted small" style="margin-top:6px">${bm} / ${S.bossMins} min · resets Monday</div>`;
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

/* ---------- reminders (Android local notifications) ---------- */
const LN = () => { const C = window.Capacitor; return C && C.isNativePlatform && C.isNativePlatform() && C.Plugins && C.Plugins.LocalNotifications; };
const notifyAvailable = () => !!LN();
let remTimer = null;
async function scheduleReminders(ask) {
  const N = LN(); if (!N) return;
  clearTimeout(remTimer);
  remTimer = setTimeout(async () => { try {
    if (S.remind && ask) { const p = await N.requestPermissions(); if (p.display !== 'granted') { S.remind = false; saveS(); toast('Notifications not allowed'); renderSettings(); return; } }
    const pend = await N.getPending(); if (pend.notifications.length) await N.cancel({ notifications: pend.notifications.map(n => ({ id: n.id })) });
    if (!S.remind) return;
    const list = [], hm = t => t.split(':').map(Number);
    for (let i = 0; i < 7; i++) {
      const d = new Date(); d.setDate(d.getDate() + i);
      const [qh, qm] = hm(S.remindQuest), q = new Date(d); q.setHours(qh, qm, 0, 0);
      if (q > new Date()) list.push({ id: 100 + i, title: 'DAILY QUEST', body: 'New quests are ready. Get today\'s grade up!', schedule: { at: q, allowWhileIdle: true } });
      const [dh, dm] = hm(S.remindDinner), dn = new Date(d); dn.setHours(dh, dm, 0, 0);
      const k = dayKey(d), logged = LOG.some(e => dayKey(e.ts) === k && e.meal === 'dinner');
      if (dn > new Date() && !logged) list.push({ id: 200 + i, title: 'Log your dinner', body: 'Keep your streak alive: log dinner in SS+ Fit.', schedule: { at: dn, allowWhileIdle: true } });
    }
    if (list.length) await N.schedule({ notifications: list });
  } catch (e) { console.warn('reminders', e); } }, 400);
}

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
  el.innerHTML = `<div onclick="show('weight')" style="cursor:pointer"><div class="t">⚖️ Weight</div><div class="wv">${f(cur)}<span> / ${f(goal)} KG</span></div></div>
    ${bar}<div class="muted small" style="margin-top:6px">${sub}${last ? ' · last ' + new Date(last.ts).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' }) : ''}</div>
    <div class="two" style="margin-top:10px"><button class="btn sm" style="width:100%" onclick="show('weight')">📈 Trend</button><button class="btn sm primary" style="width:100%" onclick="logWeight()">+ Log weight</button></div>`;
}
window.logWeight = () => {
  const last = WEIGHTS[WEIGHTS.length - 1];
  sheet(`<h3>Log weight</h3><label>Today's weight (kg)<input id="wKg" type="number" inputmode="decimal" step="0.1" value="${last ? last.kg : ''}"></label>
    <label>Goal weight (kg)<input id="wGoal" type="number" inputmode="decimal" step="0.1" value="${S.goalKg ?? ''}"></label>
    <button class="btn primary" id="wGo">Save</button><button class="btn" data-close>Cancel</button>`);
  $('#wGo').onclick = () => {
    const kg = parseFloat($('#wKg').value), g = parseFloat($('#wGoal').value);
    if (!(kg > 20 && kg < 400)) return toast('Enter weight in kg');
    WEIGHTS.push({ ts: stampFor(viewDay), kg: r1(kg) }); WEIGHTS.sort((a, b) => a.ts - b.ts); store.set('weights', WEIGHTS);
    if (S.startKg == null) S.startKg = r1(kg);
    if (g > 20 && g < 400) S.goalKg = r1(g);
    saveS(); closeSheet(); toast(`Weight logged: ${r1(kg)} kg`); render();
  };
};

/* ---------- weight trend chart (pinch / drag / wheel zoom) ---------- */
const DAY = 86400000;
let WV = null; // view window {t0, t1}
function weightView() {
  const pts = WEIGHTS.slice().sort((a, b) => a.ts - b.ts);
  const last = pts[pts.length - 1];
  $('#wtHead').innerHTML = `<div class="meal-h"><h3>Weight trend</h3><button class="btn sm primary" onclick="logWeight()">+ Log</button></div>
    <div class="wv">${last ? last.kg.toFixed(1) : '--'}<span> / ${S.goalKg ? S.goalKg.toFixed(1) : '--'} KG</span></div>
    <div class="seg" id="wRange" style="margin-top:10px">${[['-1', 'Fit'], ['7', '1W'], ['30', '1M'], ['90', '3M'], ['365', '1Y'], ['0', 'All']].map(r => `<button data-r="${r[0]}">${r[1]}</button>`).join('')}</div>
    <p class="muted small" style="margin:6px 0 0">Pinch or scroll to zoom, drag to move. Zoom right in to see each day.</p>`;
  $('#wList').innerHTML = pts.length ? pts.slice().reverse().map(w => `<div class="item"><div class="ph">⚖️</div><div class="nm"><b>${w.kg.toFixed(1)} kg</b><span class="muted small">${new Date(w.ts).toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })} · ${fmtTime(w.ts)}</span></div><button class="del" onclick="delWeight(${w.ts})">✕</button></div>`).join('') : '<div class="empty">No weights yet. Tap + Log.</div>';
  document.querySelectorAll('#wRange button').forEach(b => b.onclick = () => { setRange(+b.dataset.r); });
  setRange(WV && WV._days !== undefined ? WV._days : -1);
}
function setRange(days) {
  const pts = WEIGHTS, now = Date.now() + DAY * 0.5;
  if (days === -1) { // fit to data
    if (!pts.length) { WV = { t0: now - 30 * DAY, t1: now }; }
    else { const a = Math.min(...pts.map(w => w.ts)), b = Math.max(...pts.map(w => w.ts)), span = Math.max(b - a, 6 * 3600000), pad = span * 0.15;
      WV = { t0: a - pad, t1: b + pad }; } }
  else if (!days) { const first = pts.length ? Math.min(...pts.map(w => w.ts)) : now - 30 * DAY; WV = { t0: first - DAY, t1: now }; }
  else WV = { t0: now - days * DAY, t1: now };
  WV._days = days;
  document.querySelectorAll('#wRange button').forEach(b => b.classList.toggle('on', +b.dataset.r === days));
  drawChart();
}
window.delWeight = ts => { if (!confirm('Delete this weight entry?')) return; WEIGHTS = WEIGHTS.filter(w => w.ts !== ts); store.set('weights', WEIGHTS); weightView(); };
let hoverPt = null;
function drawChart() {
  const cv = $('#wChart'); if (!cv || !WV) return;
  const dpr = window.devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr;
  const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
  const css = getComputedStyle(document.body), acc = '#4fc3ff', mut = '#7d93b3', gold = '#ffd84a';
  const pad = { l: 40, r: 12, t: 14, b: 26 }, pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
  const pts = WEIGHTS.slice().sort((a, b) => a.ts - b.ts);
  const vis = pts.filter(p => p.ts >= WV.t0 - DAY && p.ts <= WV.t1 + DAY);
  let ys = vis.map(p => p.kg); if (S.goalKg) ys.push(S.goalKg); if (!ys.length) ys = [70, 80];
  let lo = Math.min(...ys), hi = Math.max(...ys); if (hi - lo < 2) { lo -= 1; hi += 1; } const m = (hi - lo) * 0.12; lo -= m; hi += m;
  const X = t => pad.l + (t - WV.t0) / (WV.t1 - WV.t0) * pw, Y = v => pad.t + (hi - v) / (hi - lo) * ph;
  c.font = '11px system-ui, sans-serif'; c.fillStyle = mut; c.strokeStyle = 'rgba(79,195,255,.12)'; c.lineWidth = 1;
  // y grid
  const ystep = (hi - lo) > 20 ? 5 : (hi - lo) > 8 ? 2 : (hi - lo) > 4 ? 1 : 0.5;
  for (let v = Math.ceil(lo / ystep) * ystep; v <= hi; v += ystep) { const y = Y(v); c.beginPath(); c.moveTo(pad.l, y); c.lineTo(W - pad.r, y); c.stroke(); c.textAlign = 'right'; c.fillText(v.toFixed(ystep < 1 ? 1 : 0), pad.l - 6, y + 4); }
  // x ticks: hours when inside a day or two, daily when zoomed in, then weeks / months
  const span = (WV.t1 - WV.t0) / DAY;
  c.textAlign = 'center';
  if (span <= 2) {
    const hs = span <= 0.5 ? 1 : span <= 1 ? 3 : 6, h0 = new Date(WV.t0); h0.setMinutes(0, 0, 0);
    for (let t = h0.getTime(); t <= WV.t1; t += 3600000) { const d = new Date(t); if (d.getHours() % hs) continue; const x = X(t); if (x < pad.l || x > W - pad.r) continue;
      c.beginPath(); c.moveTo(x, pad.t); c.lineTo(x, H - pad.b); c.stroke();
      c.fillText(d.getHours() === 0 ? d.getDate() + '/' + (d.getMonth() + 1) : d.toLocaleTimeString('en-AU', { hour: 'numeric' }).replace(' ', ''), x, H - 8); }
  } else {
  const step = span <= 16 ? 1 : span <= 45 ? 7 : span <= 200 ? 30 : 91;
  const d0 = new Date(WV.t0); d0.setHours(0, 0, 0, 0);
  for (let t = d0.getTime(); t <= WV.t1; t += DAY) {
    const d = new Date(t); if (step === 7 && d.getDay() !== 1) continue; if (step >= 30 && d.getDate() !== 1) continue; if (step === 91 && d.getMonth() % 3) continue;
    const x = X(t); if (x < pad.l || x > W - pad.r) continue;
    c.beginPath(); c.moveTo(x, pad.t); c.lineTo(x, H - pad.b); c.stroke();
    c.fillText(step === 1 ? d.toLocaleDateString('en-AU', { weekday: 'narrow' }) + d.getDate() : step < 30 ? d.getDate() + '/' + (d.getMonth() + 1) : d.toLocaleDateString('en-AU', { month: 'short' }), x, H - 8);
  } }
  // goal line
  if (S.goalKg) { c.setLineDash([5, 5]); c.strokeStyle = gold; c.beginPath(); c.moveTo(pad.l, Y(S.goalKg)); c.lineTo(W - pad.r, Y(S.goalKg)); c.stroke(); c.setLineDash([]); c.fillStyle = gold; c.textAlign = 'left'; c.fillText('goal ' + S.goalKg.toFixed(1), pad.l + 4, Y(S.goalKg) - 5); }
  // line + points
  c.save(); c.beginPath(); c.rect(pad.l, 0, pw, H); c.clip();
  c.strokeStyle = acc; c.lineWidth = 2.5; c.shadowColor = acc; c.shadowBlur = 8; c.beginPath();
  vis.forEach((p, i) => { const x = X(p.ts), y = Y(p.kg); i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.stroke(); c.shadowBlur = 0;
  const r = vis.length < 3 ? 6 : span <= 45 ? 4 : 2.5; c.fillStyle = gold;
  vis.forEach(p => { c.beginPath(); c.arc(X(p.ts), Y(p.kg), r, 0, 7); c.fill(); });
  if (hoverPt) { const x = X(hoverPt.ts), y = Y(hoverPt.kg); c.fillStyle = acc; c.beginPath(); c.arc(x, y, 6, 0, 7); c.fill();
    const lbl = hoverPt.kg.toFixed(1) + ' kg · ' + new Date(hoverPt.ts).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' });
    c.font = 'bold 12px system-ui, sans-serif'; const tw = c.measureText(lbl).width + 14, bx = Math.min(Math.max(x - tw / 2, pad.l), W - pad.r - tw);
    c.fillStyle = 'rgba(5,11,24,.95)'; c.fillRect(bx, Math.max(2, y - 34), tw, 22); c.strokeStyle = acc; c.strokeRect(bx, Math.max(2, y - 34), tw, 22); c.fillStyle = '#dcecff'; c.textAlign = 'left'; c.fillText(lbl, bx + 7, Math.max(2, y - 34) + 15); }
  c.restore();
  if (vis.length < 2) { c.fillStyle = mut; c.textAlign = 'center'; c.font = '13px system-ui, sans-serif'; c.fillText(vis.length ? 'Log another weight to start your trend line' : 'No weights in this range', W / 2, pad.t + 18); }
  cv._map = { X, pad, pw, pts: vis };
}
function zoomAt(fx, factor) { // fx = 0..1 position in plot
  const span = WV.t1 - WV.t0, ns = Math.min(Math.max(span * factor, 0.25 * DAY), 3650 * DAY), tc = WV.t0 + span * fx;
  WV = { t0: tc - ns * fx, t1: tc + ns * (1 - fx) }; document.querySelectorAll('#wRange button').forEach(b => b.classList.remove('on')); drawChart();
}
function bindChart() {
  const cv = $('#wChart'), ptrs = new Map(); let last = null, pinch = null;
  const fx = clientX => { const r = cv.getBoundingClientRect(), m = cv._map; return Math.min(1, Math.max(0, (clientX - r.left - m.pad.l) / m.pw)); };
  cv.addEventListener('pointerdown', e => { try { cv.setPointerCapture(e.pointerId); } catch (_) {} ptrs.set(e.pointerId, e.clientX); last = e.clientX;
    if (ptrs.size === 2) { const xs = [...ptrs.values()]; pinch = { d: Math.abs(xs[0] - xs[1]) || 1, span: WV.t1 - WV.t0 }; } });
  cv.addEventListener('pointermove', e => { if (!ptrs.has(e.pointerId)) return; ptrs.set(e.pointerId, e.clientX);
    if (ptrs.size === 2 && pinch) { const xs = [...ptrs.values()], d = Math.abs(xs[0] - xs[1]) || 1, mid = fx((xs[0] + xs[1]) / 2);
      const target = pinch.span * pinch.d / d; zoomAt(mid, target / (WV.t1 - WV.t0)); }
    else if (ptrs.size === 1) { const dx = e.clientX - last; last = e.clientX; const dt = -dx / cv._map.pw * (WV.t1 - WV.t0); WV = { t0: WV.t0 + dt, t1: WV.t1 + dt }; hoverPt = null; drawChart(); } });
  const up = e => { ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch = null; };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', e => { e.preventDefault(); zoomAt(fx(e.clientX), e.deltaY > 0 ? 1.15 : 1 / 1.15); }, { passive: false });
  cv.addEventListener('click', e => { const m = cv._map; if (!m || !m.pts.length) return; const r = cv.getBoundingClientRect(), x = e.clientX - r.left;
    let best = null, bd = 1e9; m.pts.forEach(p => { const d = Math.abs(m.X(p.ts) - x); if (d < bd) { bd = d; best = p; } }); hoverPt = bd < 40 ? best : null; drawChart(); });
  window.addEventListener('resize', drawChart);
}

/* ---------- log ---------- */
function renderLog() {
  const es = dayEntries(), t = totals(es);
  $('#logList').innerHTML = MEALS.map(m => {
    const list = es.filter(e => e.meal === m.id).sort((a, b) => a.ts - b.ts);
    return `<div class="card"><div class="meal-h"><h3><span class="dot" style="color:var(--${m.id === 'breakfast' ? 'b' : m.id === 'lunch' ? 'l' : m.id === 'dinner' ? 'd' : m.id === 'snacks' ? 's' : 'dr'});background:currentColor"></span>${esc(m.name)}</h3><b>${energy(t.meal[m.id] || 0)} ${eu()}</b></div>
      ${list.length ? list.map(e => `<div style="display:flex;align-items:center">${itemHtml(e).replace('class="item"', 'class="item" style="flex:1"')}<button class="del" onclick="delEntry('${e.id}')">✕</button></div>`).join('') : '<div class="muted small">—</div>'}</div>`;
  }).join('') + `<button class="btn" onclick="catSheet()">+ Add category</button><div class="card" style="margin-top:12px"><div class="meal-h"><h3>Day total</h3><b>${energy(t.kcal)} ${eu()}</b></div></div>`;
}
window.catSheet = () => { sheet(`<h3>New category</h3><div class="row"><input id="ncIco" placeholder="🥫" maxlength="4" style="width:64px;text-align:center"><input id="ncName" placeholder="e.g. Sauces, Pre-workout" maxlength="24" style="flex:1"></div>
  <button class="btn primary" id="ncGo">Add category</button><button class="btn" data-close>Cancel</button>`); $('#ncName').focus();
  $('#ncGo').onclick = () => { const n = $('#ncName').value.trim(); if (!n) return toast('Enter a category name');
    S.customCats.push({ id: 'cat' + Date.now(), name: n.slice(0, 24), ico: ($('#ncIco').value.trim() || '🏷️').slice(0, 4) }); saveS(); syncMeals(); closeSheet(); toast('Category added'); render(); }; };
window.addCat = () => { const n = $('#newCat').value.trim(); if (!n) return toast('Enter a category name');
  const ico = ($('#newCatIco').value.trim() || '🏷️').slice(0, 4);
  S.customCats.push({ id: 'cat' + Date.now(), name: n.slice(0, 24), ico }); saveS(); syncMeals(); $('#newCat').value = ''; renderSettings(); toast('Category added'); };
window.delCat = id => { if (!confirm('Delete this category? Its logged food moves to Snacks.')) return;
  S.customCats = S.customCats.filter(c => c.id !== id); LOG.forEach(e => { if (e.meal === id) e.meal = 'snacks'; }); saveLog(); saveS(); syncMeals(); renderSettings(); };
window.delQuest = id => { S.customQuests = S.customQuests.filter(q => q.id !== id); saveS(); renderSettings(); };
window.delEntry = id => { if (confirm('Delete this entry?')) { LOG = LOG.filter(x => x.id !== id); saveLog(); render(); } };

/* ---------- settings ---------- */
function renderSettings() {
  $('#setGoal').value = energy(S.goal); $('#goalUnit').textContent = eu();
  $('#setUnit').value = S.unit; $('#setHero').value = S.hero; $('#setWater').value = S.water; $('#setRecent').checked = S.showRecent;
  $('#setProtein').value = S.proteinGoal; $('#setBoss').value = S.bossMins; $('#setRemind').checked = S.remind; $('#tRemDinner').value = S.remindDinner; $('#tRemQuest').value = S.remindQuest;
  $('#remindRow').style.display = notifyAvailable() ? '' : 'none';
  $('#setStartKg').value = S.startKg ?? ''; $('#setGoalKg').value = S.goalKg ?? ''; $('#setShowWeight').checked = S.showWeight;
  $('#tBreakfast').value = S.times.breakfast; $('#tLunch').value = S.times.lunch; $('#tDinner').value = S.times.dinner;
  $('#setMeals').innerHTML = MEALS.map(m => `<label class="row">${m.ico} ${esc(m.name)} card <span>${m.custom ? `<button class="del" onclick="event.preventDefault();delCat('${esc(m.id)}')">✕</button>` : ''}<input type="checkbox" data-meal="${m.id}" ${S.meals[m.id] !== false ? 'checked' : ''}></span></label>`).join('');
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
  $('#addCat').onclick = addCat;
  $('#addQuest2').onclick = () => { const n = $('#newQuest2').value.trim(); if (!n) return; const r = Math.round(clampNum($('#newQuestReps').value, 1000) || 0); S.customQuests.push({ id: 'c' + Date.now(), name: n.slice(0, 60), custom: true, target: r > 0 ? r : undefined }); $('#newQuestReps').value = ''; saveS(); $('#newQuest2').value = ''; toast('Quest added'); render(); };
  $('#addQuest').onclick = () => { const n = $('#newQuest').value.trim(); if (!n) return; S.customQuests.push({ id: 'c' + Date.now(), name: n.slice(0, 60), custom: true }); saveS(); $('#newQuest').value = ''; renderSettings(); toast('Quest added'); };
  $('#setProtein').onchange = e => { const v = clampNum(e.target.value, 500); if (v) { S.proteinGoal = Math.round(v); saveS(); } };
  $('#setBoss').onchange = e => { const v = clampNum(e.target.value, 3000); if (v) { S.bossMins = Math.round(v); saveS(); } };
  $('#setRemind').onchange = async e => { S.remind = e.target.checked; saveS(); await scheduleReminders(true); };
  $('#tRemDinner').onchange = e => { S.remindDinner = e.target.value; saveS(); scheduleReminders(); };
  $('#tRemQuest').onchange = e => { S.remindQuest = e.target.value; saveS(); scheduleReminders(); };
  $('#setShowWeight').onchange = e => { S.showWeight = e.target.checked; saveS(); };
  $('#setStartKg').onchange = e => { const v = parseFloat(e.target.value); S.startKg = v > 0 ? r1(v) : null; saveS(); };
  $('#setGoalKg').onchange = e => { const v = parseFloat(e.target.value); S.goalKg = v > 0 ? r1(v) : null; saveS(); };
  ['Breakfast', 'Lunch', 'Dinner'].forEach(k => $('#t' + k).onchange = e => { S.times[k.toLowerCase()] = e.target.value; saveS(); });
  $('#btnExport').onclick = () => { const d = JSON.stringify({ v: VERSION, settings: S, log: LOG, weights: WEIGHTS, quests: QDONE, activities: ACTS, myfoods: MYFOODS, questReps: QREPS });
    sheet(`<h3>Backup</h3><p class="muted small">Copy this text somewhere safe.</p><textarea readonly>${esc(d)}</textarea><button class="btn" id="cp">Copy</button><button class="btn" data-close>Close</button>`);
    $('#cp').onclick = () => navigator.clipboard.writeText(d).then(() => toast('Copied')); };
  $('#btnImport').onclick = () => { sheet(`<h3>Import backup</h3><textarea id="imp"></textarea><button class="btn primary" id="impGo">Import</button><button class="btn" data-close>Cancel</button>`);
    $('#impGo').onclick = () => { try { const d = JSON.parse($('#imp').value);
      if (!d || typeof d !== 'object' || !Array.isArray(d.log)) throw 0;
      const arr = v => Array.isArray(v) ? v : [], obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
      S = Object.assign({}, DEF_SETTINGS, obj(d.settings)); S.customCats = arr(S.customCats); S.customQuests = arr(S.customQuests);
      LOG = d.log.filter(e => e && typeof e.kcal === 'number' && typeof e.ts === 'number');
      WEIGHTS = arr(d.weights); QDONE = obj(d.quests); ACTS = arr(d.activities); MYFOODS = obj(d.myfoods); QREPS = obj(d.questReps); store.set('questReps', QREPS);
      store.set('weights', WEIGHTS); store.set('questsDone', QDONE); store.set('activities', ACTS); store.set('myfoods', MYFOODS);
      saveS(); saveLog(); syncMeals(); closeSheet(); toast('Imported'); show('home'); } catch (e) { toast('Invalid backup'); } }; };
  $('#btnClear').onclick = () => { if (confirm('Delete ALL logged food and settings?')) { LOG = []; CACHE = {}; WEIGHTS = []; store.set('weights', []); QDONE = {}; store.set('questsDone', {}); ACTS = []; store.set('activities', []); MYFOODS = {}; store.set('myfoods', {}); QREPS = {}; store.set('questReps', {}); syncMeals(); S = JSON.parse(JSON.stringify(DEF_SETTINGS)); saveS(); saveLog(); store.set('cache', {}); show('home'); } };
}

/* ---------- nav ---------- */
let current = 'home';
window.show = v => { current = v; document.querySelectorAll('.view').forEach(x => x.classList.toggle('active', x.id === 'view-' + v));
  document.querySelectorAll('#tabs [data-view]').forEach(b => b.classList.toggle('active', b.dataset.view === v));
 render(); window.scrollTo(0, 0); };
function render() {
  const today = dayKey(Date.now());
  if (followToday) viewDay = today;
  $('#dayLabel').textContent = viewDay === today ? 'Today' : new Date(viewDay + 'T12:00').toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' });
  $('#topbar').style.visibility = current === 'settings' || current === 'product' || current === 'weight' ? 'hidden' : '';
  if (current === 'home' || current === 'quests') renderHome(); else if (current === 'weight') weightView(); else if (current === 'log') renderLog(); else if (current === 'settings') renderSettings();
}
function shiftDay(n) { const d = new Date(viewDay + 'T12:00'); d.setDate(d.getDate() + n); viewDay = dayKey(d); followToday = viewDay === dayKey(Date.now()); render(); }
function sheet(html) { $('#sheetBody').innerHTML = html; $('#sheet').classList.remove('hidden');
  $('#sheetBody').querySelectorAll('[data-close]').forEach(b => b.onclick = closeSheet); }
function closeSheet() { if (window._camStop) { window._camStop(); window._camStop = null; } $('#sheet').classList.add('hidden'); }
window.openBarcode = openBarcode; window.quickAdd = quickAdd; window.scan = scan;

document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('#tabs [data-view]').forEach(b => b.onclick = () => show(b.dataset.view));
  window.addMenu = () => sheet(`<h3>Add food</h3><button class="btn primary" onclick="closeSheet();scan()">📷 Scan barcode</button>
    <button class="btn" onclick="closeSheet();manualBarcodeG()">⌨️ Type barcode</button><button class="btn" onclick="closeSheet();quickAdd()">⚡ Quick add calories</button><button class="btn" onclick="closeSheet();searchFood()">🔍 Search food by name</button><button class="btn" onclick="closeSheet();quickLog()">↻ Log again / favourites</button><button class="btn" onclick="myFoods()">📒 My Foods</button><button class="btn" onclick="closeSheet();createFood()">✏️ Create food</button><button class="btn" data-close>Cancel</button>`);
  $('#navScan').onclick = scan; $('#prevDay').onclick = () => shiftDay(-1); $('#nextDay').onclick = () => shiftDay(1);
  $('#sheet').onclick = e => { if (e.target.id === 'sheet') closeSheet(); };
  bindSettings(); bindChart(); show('home'); scheduleReminders();
  if (!S.setupDone && !LOG.length) setTimeout(setupGoal, 300);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });
  { const W0 = window.Capacitor; if (W0 && W0.Plugins && W0.Plugins.App) W0.Plugins.App.addListener('resume', () => render()); }
  const C = window.Capacitor; if (C && C.Plugins && C.Plugins.App) C.Plugins.App.addListener('backButton', () => { if (!$('#sheet').classList.contains('hidden')) closeSheet(); else if (current !== 'home') show('home'); else C.Plugins.App.exitApp(); });
});
window.closeSheet = closeSheet; window.manualBarcodeG = () => manualBarcode();
