import { db, uid, exportAll, importAll, requestPersistence } from './db.js';
import { CATEGORIES, TYPES, PATTERNS, OCCASIONS, MOODS, WEATHER, BUILDS, SKIN, typesFor } from './catalog.js';
import { analyzeFile } from './vision.js';
import { itemSVG } from './replica.js';
import { suggest, comboKey, tempToBand, formalityOf } from './engine.js';
import { mannequin2D } from './mannequin2d.js';
import { colorName } from './color.js';
import { SAMPLE_ITEMS } from './sample.js';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ymd = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const ICON = {
  heart: '<svg viewBox="0 0 24 24"><path d="M12 20 L4.5 12.5 A4.5 4.5 0 0 1 12 6.5 A4.5 4.5 0 0 1 19.5 12.5 Z"/></svg>',
  down: '<svg viewBox="0 0 24 24"><path d="M7 4 H17 L18 13 H13 L13.5 19 Q12 21 10.5 19 L10 13 H6 Z"/></svg>',
  shuffle: '<svg viewBox="0 0 24 24"><path d="M3 7 H7 L15 17 H21 M17 13 L21 17 L17 21 M3 17 H7 L9 14.5 M13 9.5 L15 7 H21 M17 3 L21 7 L17 11"/></svg>',
  prev: '<svg viewBox="0 0 24 24"><path d="M15 5 L8 12 L15 19"/></svg>',
  next: '<svg viewBox="0 0 24 24"><path d="M9 5 L16 12 L9 19"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M5 12.5 L10 17 L19 7"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5 V19 M5 12 H19"/></svg>',
};

const state = {
  tab: 'today', items: [], history: [], feedback: {}, profile: null,
  settings: { occasion: 'office', mood: 'any', weather: 'auto' },
  temp: null, outfits: [], idx: 0, seed: 0, pinnedId: null, view: '2d', wardrobeFilter: 'all',
  missing: [], warn: null,
};
let handle3d = null;

// ---------- boot ----------

async function init() {
  const [items, history, feedback, profile, settings] = await Promise.all([
    db.all('items'), db.all('history'), db.get('feedback', {}), db.get('profile', null), db.get('settings', null),
  ]);
  Object.assign(state, { items, history, feedback, profile });
  if (settings) Object.assign(state.settings, settings);
  $('#today-date').textContent = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });

  document.querySelectorAll('.tabbar button').forEach(b => b.addEventListener('click', () => go(b.dataset.tab)));
  $('#main').addEventListener('click', onClick);
  $('#main').addEventListener('change', onChange);
  $('#sheet').addEventListener('click', onClick);
  $('#sheet').addEventListener('change', onChange);
  $('#sheet').addEventListener('input', onInput);
  $('#main').addEventListener('input', onInput);
  $('#sheet-backdrop').addEventListener('click', closeSheet);

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  requestPersistence();
  refresh();
  render();
  loadWeather();
}

function go(tab) {
  state.tab = tab;
  document.querySelectorAll('.tabbar button').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  window.scrollTo(0, 0);
  render();
}

// ---------- weather ----------

async function loadWeather() {
  const cached = await db.get('weatherCache', null);
  if (cached && Date.now() - cached.ts < 3 * 3600e3 && cached.day === ymd()) { setTemp(cached.max); return; }
  let lat = 25.2048, lon = 55.2708; // Dubai fallback
  try {
    const pos = await new Promise((res, rej) => navigator.geolocation
      ? navigator.geolocation.getCurrentPosition(res, rej, { timeout: 6000, maximumAge: 6 * 3600e3 })
      : rej());
    lat = pos.coords.latitude; lon = pos.coords.longitude;
  } catch (_) { /* use fallback */ }
  try {
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}&daily=apparent_temperature_max&timezone=auto&forecast_days=1`);
    const j = await r.json();
    const max = j?.daily?.apparent_temperature_max?.[0];
    if (typeof max === 'number') { await db.set('weatherCache', { ts: Date.now(), day: ymd(), max }); setTemp(max); }
  } catch (_) { /* offline: weather stays manual */ }
}

function setTemp(t) {
  state.temp = t;
  const pill = $('#weather-pill');
  pill.hidden = false;
  pill.textContent = `Feels ${Math.round(t)}°C`;
  if (state.settings.weather === 'auto') { refresh(); if (state.tab === 'today') render(); }
}

const weatherBand = () => state.settings.weather === 'auto' ? tempToBand(state.temp ?? 30) : state.settings.weather;

// ---------- suggestions ----------

function refresh(keepIdx = false) {
  const r = suggest(state.items, {
    occasion: state.settings.occasion, mood: state.settings.mood, weather: weatherBand(),
    history: state.history, feedback: state.feedback, pinnedId: state.pinnedId, seed: state.seed || 0,
  });
  state.outfits = r.outfits; state.missing = r.missing; state.warn = r.warn;
  if (!keepIdx || state.idx >= state.outfits.length) state.idx = 0;
}

// ---------- render ----------

function render() {
  if (handle3d) { handle3d.dispose(); handle3d = null; }
  const titles = { today: 'Today', wardrobe: 'Wardrobe', history: 'History', profile: 'Profile' };
  $('#title').textContent = titles[state.tab];
  const main = $('#main');
  document.querySelector('.fab')?.remove();
  if (state.tab === 'today') main.innerHTML = renderToday();
  if (state.tab === 'wardrobe') main.innerHTML = renderWardrobe();
  if (state.tab === 'history') main.innerHTML = renderHistory();
  if (state.tab === 'profile') main.innerHTML = renderProfile();
  if (state.tab === 'wardrobe') {
    const fab = document.createElement('button');
    fab.className = 'fab'; fab.dataset.action = 'add-item'; fab.setAttribute('aria-label', 'Add item');
    fab.innerHTML = ICON.plus; fab.addEventListener('click', () => openEditor(null));
    document.body.appendChild(fab);
  }
  if (state.tab === 'today' && state.view === '3d' && state.outfits[state.idx]) mount3d();
}

async function mount3d() {
  const stage = $('#stage');
  if (!stage) return;
  stage.innerHTML = '<span class="muted small">Loading 3D view…</span>';
  try {
    const mod = await import('./mannequin3d.js');
    if (!$('#stage') || state.view !== '3d') return;
    handle3d = mod.mount3D($('#stage'), state.outfits[state.idx], state.profile || {});
  } catch (e) {
    stage.innerHTML = '<span class="muted small">3D view is not available on this device.</span>';
  }
}

const chips = (list, key, cur) => `<div class="chips" role="radiogroup">${list.map(o =>
  `<button class="chip ${o.id === cur ? 'on' : ''}" role="radio" aria-checked="${o.id === cur}" data-action="set" data-key="${key}" data-val="${o.id}">${esc(o.label)}</button>`).join('')}</div>`;

function renderToday() {
  const s = state.settings;
  const wLabel = s.weather === 'auto' ? `Auto${state.temp != null ? ` · ${weatherBand()}` : ''}` : null;
  const weatherList = WEATHER.map(w => w.id === 'auto' && wLabel ? { ...w, label: wLabel } : w);
  let html = `
    <div class="label-row"><span class="eyebrow">Occasion</span></div>${chips(OCCASIONS, 'occasion', s.occasion)}
    <div class="label-row"><span class="eyebrow">Mood</span></div>${chips(MOODS, 'mood', s.mood)}
    <div class="label-row"><span class="eyebrow">Weather</span></div>${chips(weatherList, 'weather', s.weather)}`;

  if (!state.profile) html += `<div class="banner"><span>Set your height and build for a true-to-size mannequin.</span><button data-action="tab" data-val="profile">Set up</button></div>`;
  if (state.pinnedId) {
    const p = state.items.find(i => i.id === state.pinnedId);
    if (p) html += `<div class="banner"><span>Styling around <b>${esc(p.name)}</b></span><button data-action="unpin">Clear</button></div>`;
  }

  if (!state.items.length) {
    return html + `<div class="empty"><h3>Your wardrobe is empty</h3><p>Photograph your shirts, trousers, jackets and shoes to get daily outfit suggestions.</p>
      <div class="actions" style="justify-content:center"><button class="btn primary" data-action="tab" data-val="wardrobe">Add clothes</button>
      <button class="btn" data-action="load-sample">Try sample wardrobe</button></div></div>`;
  }
  if (state.missing.length) return html + `<div class="empty"><p>Add some ${state.missing.join(' and ')} to get suggestions.</p><button class="btn primary" data-action="tab" data-val="wardrobe">Open wardrobe</button></div>`;
  const o = state.outfits[state.idx];
  if (!o) return html + `<div class="empty"><p>No outfit in your wardrobe fits this occasion. Try another occasion or add more items.</p></div>`;

  const key = comboKey(o), fb = state.feedback[key];
  const pieces = [o.top, o.bottom, o.outer, o.shoes].filter(Boolean);
  html += `
  <div class="card stage-card">
    <div class="stage-head">
      <div class="seg" role="tablist">
        <button class="${state.view === '2d' ? 'on' : ''}" data-action="view" data-val="2d">2D</button>
        <button class="${state.view === '3d' ? 'on' : ''}" data-action="view" data-val="3d">3D</button>
      </div>
      <div class="pager">
        <button class="btn icon" data-action="prev" aria-label="Previous" ${state.idx === 0 ? 'disabled' : ''}>${ICON.prev}</button>
        <span>${state.idx + 1} of ${state.outfits.length}</span>
        <button class="btn icon" data-action="next" aria-label="Next" ${state.idx >= state.outfits.length - 1 ? 'disabled' : ''}>${ICON.next}</button>
      </div>
    </div>
    <div class="stage" id="stage">${state.view === '2d' ? mannequin2D(o, state.profile || {}) : ''}</div>
    <div class="pieces">${pieces.map(p => `<button class="piece" data-action="edit" data-id="${p.id}">${itemSVG(p, 64)}<span>${esc(p.name)}</span></button>`).join('')}</div>
    ${o.reasons.length ? `<ul class="reasons">${o.reasons.map(r => `<li>${esc(r)}</li>`).join('')}</ul>` : ''}
    ${state.warn ? `<p class="small muted">${esc(state.warn)}</p>` : ''}
    <div class="actions">
      <button class="btn icon ${fb === 1 ? 'on' : ''}" data-action="like" aria-label="Like">${ICON.heart}</button>
      <button class="btn icon" data-action="dislike" aria-label="Not for me">${ICON.down}</button>
      <button class="btn icon" data-action="shuffle" aria-label="Shuffle">${ICON.shuffle}</button>
      <button class="btn primary grow" data-action="wear">${ICON.check} Wear this</button>
    </div>
  </div><div class="spacer"></div>`;
  return html;
}

function renderWardrobe() {
  const f = state.wardrobeFilter;
  const tabs = [{ id: 'all', label: `All (${state.items.length})` }, ...CATEGORIES.map(c => ({ id: c.id, label: `${c.label} (${state.items.filter(i => TYPES[i.type]?.cat === c.id).length})` }))];
  const list = state.items
    .filter(i => f === 'all' || TYPES[i.type]?.cat === f)
    .sort((a, b) => (CATEGORIES.findIndex(c => c.id === TYPES[a.type]?.cat) - CATEGORIES.findIndex(c => c.id === TYPES[b.type]?.cat)) || (b.created || 0) - (a.created || 0));
  let html = `<div class="spacer"></div>${chips(tabs, 'wardrobeFilter', f)}<div class="spacer"></div>`;
  if (!list.length) {
    return html + `<div class="empty"><p>Nothing here yet. Tap + to photograph an item.</p>
      ${!state.items.length ? '<button class="btn" data-action="load-sample">Try sample wardrobe</button>' : ''}</div>`;
  }
  html += `<div class="grid">${list.map(i => `
    <button class="tile" data-action="edit" data-id="${i.id}">
      ${i.fav ? '<span class="fav" aria-label="Favourite">&#9829;</span>' : ''}
      ${itemSVG(i, 100)}
      <div class="name">${esc(i.name)}</div>
      <div class="sub">${esc(TYPES[i.type]?.label || '')}</div>
    </button>`).join('')}</div><div class="spacer"></div>`;
  return html;
}

function thumbs(ids) {
  return ids.map(id => state.items.find(i => i.id === id)).filter(Boolean).map(i => itemSVG(i, 40)).join('');
}

function renderHistory() {
  const liked = Object.entries(state.feedback).filter(([, v]) => v === 1).map(([k]) => k.split('|'));
  const hist = [...state.history].sort((a, b) => b.ts - a.ts);
  let html = '<h2>Liked outfits</h2>';
  html += liked.length ? `<div class="list">${liked.map(ids => `
    <div class="card row"><div class="thumbs">${thumbs(ids)}</div><div class="meta"></div>
      <button class="link" data-action="show-combo" data-ids="${ids.join('|')}">View</button>
      <button class="link" data-action="unlike" data-ids="${ids.join('|')}">Remove</button></div>`).join('')}</div>`
    : '<p class="muted small">Tap the heart on an outfit to save it here.</p>';
  html += '<h2>Worn</h2>';
  html += hist.length ? `<div class="list">${hist.map(h => `
    <div class="card row"><div class="thumbs">${thumbs(h.itemIds)}</div>
      <div class="meta"><div>${new Date(h.ts).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}</div>
      <div class="small muted">${esc(OCCASIONS.find(o => o.id === h.occasion)?.label || '')}${h.mood && h.mood !== 'any' ? ' · ' + esc(MOODS.find(m => m.id === h.mood)?.label) : ''}</div></div>
      <button class="link" data-action="del-history" data-id="${h.id}">Remove</button></div>`).join('')}</div>`
    : '<p class="muted small">Outfits you mark as worn appear here. Recently worn pieces are rotated out of suggestions.</p>';
  return html + '<div class="spacer"></div>';
}

function renderProfile() {
  const p = state.profile || { heightCm: 175, build: 'regular', skin: 0 };
  return `
    <h2>Body</h2>
    <div class="card">
      <div class="field"><label for="p-height">Height (cm)</label><input id="p-height" type="number" inputmode="numeric" min="140" max="210" value="${p.heightCm || ''}" data-prof="heightCm"></div>
      <div class="field"><label for="p-weight">Weight (kg, optional)</label><input id="p-weight" type="number" inputmode="decimal" min="40" max="200" value="${p.weightKg || ''}" data-prof="weightKg"></div>
      <div class="field"><span class="lbl">Build</span><div class="seg">${BUILDS.map(b => `<button class="${p.build === b.id ? 'on' : ''}" data-action="prof-build" data-val="${b.id}">${b.label}</button>`).join('')}</div></div>
      <div class="field"><span class="lbl">Mannequin tone</span><div class="swatches">${SKIN.map((c, i) => `<button class="skin ${(p.skin ?? 0) === i ? 'on' : ''}" style="background:${c}" data-action="prof-skin" data-val="${i}" aria-label="Tone ${i + 1}"></button>`).join('')}</div></div>
      <div style="display:flex;justify-content:center">${mannequin2D({}, p).replace('class="mannequin2d"', 'class="mannequin2d" style="height:220px"')}</div>
    </div>
    <h2>Backup</h2>
    <div class="card">
      <p class="small muted" style="margin-top:0">Your wardrobe is stored only on this phone. Export a backup now and then, and save it to Files or iCloud Drive.</p>
      <div class="actions">
        <button class="btn grow" data-action="export">Export backup</button>
        <label class="btn grow photo-btn">Import backup<input type="file" accept="application/json,.json" data-action="import"></label>
      </div>
    </div>
    <h2>Data</h2>
    <div class="card">
      <p class="small muted" style="margin-top:0">${state.items.length} items · ${state.history.length} worn outfits</p>
      <div class="actions">
        ${!state.items.length ? '<button class="btn grow" data-action="load-sample">Load sample wardrobe</button>' : ''}
        <button class="btn danger grow" data-action="wipe">Erase everything</button>
      </div>
    </div>
    <p class="small muted" style="text-align:center;margin:18px 0">Personal Stylist · photos are analysed on this phone and never saved</p>`;
}

// ---------- events ----------

async function onClick(e) {
  const el = e.target.closest('[data-action]');
  if (!el || el.tagName === 'INPUT') return;
  const a = el.dataset.action, val = el.dataset.val;
  switch (a) {
    case 'tab': go(val); break;
    case 'set': {
      if (el.dataset.key === 'wardrobeFilter') { state.wardrobeFilter = val; render(); break; }
      state.settings[el.dataset.key] = val; state.seed = 0;
      db.set('settings', state.settings); refresh(); render(); break;
    }
    case 'view': state.view = val; render(); break;
    case 'prev': state.idx = Math.max(0, state.idx - 1); render(); break;
    case 'next': state.idx = Math.min(state.outfits.length - 1, state.idx + 1); render(); break;
    case 'shuffle': state.seed = (state.seed || 1) * 31 % 2147483647 + 7; refresh(); render(); break;
    case 'like': {
      const k = comboKey(state.outfits[state.idx]);
      if (state.feedback[k] === 1) delete state.feedback[k]; else state.feedback[k] = 1;
      await db.set('feedback', state.feedback); refresh(true); render();
      toast(state.feedback[k] === 1 ? 'Saved to liked outfits' : 'Removed from liked'); break;
    }
    case 'dislike': {
      state.feedback[comboKey(state.outfits[state.idx])] = -1;
      await db.set('feedback', state.feedback); refresh(true); render(); toast('Noted. You won\'t see that combination again'); break;
    }
    case 'unlike': delete state.feedback[el.dataset.ids]; await db.set('feedback', state.feedback); refresh(); render(); break;
    case 'wear': {
      const o = state.outfits[state.idx];
      const h = { id: uid(), ts: Date.now(), day: ymd(), itemIds: [o.top, o.bottom, o.outer, o.shoes].filter(Boolean).map(p => p.id), occasion: state.settings.occasion, mood: state.settings.mood };
      await db.put('history', h); state.history.push(h); toast('Logged as today\'s outfit'); break;
    }
    case 'show-combo': {
      const ids = el.dataset.ids.split('|');
      const ps = ids.map(id => state.items.find(i => i.id === id)).filter(Boolean);
      const pick = cat => ps.find(p => TYPES[p.type]?.cat === cat) || null;
      const o = { top: pick('top'), bottom: pick('bottom'), outer: pick('outer'), shoes: pick('shoes'), score: 0, reasons: ['You liked this before'] };
      if (o.top && o.bottom) { state.outfits = [o]; state.idx = 0; go('today'); }
      break;
    }
    case 'del-history': await db.del('history', el.dataset.id); state.history = state.history.filter(h => h.id !== el.dataset.id); refresh(); render(); break;
    case 'unpin': state.pinnedId = null; refresh(); render(); break;
    case 'edit': openEditor(state.items.find(i => i.id === el.dataset.id)); break;
    case 'add-item': openEditor(null); break;
    case 'load-sample': {
      for (const it of SAMPLE_ITEMS) { const x = { ...it, id: uid(), created: Date.now(), sample: true }; await db.put('items', x); state.items.push(x); }
      refresh(); render(); toast('Sample wardrobe loaded. Delete items any time'); break;
    }
    case 'prof-build': await saveProfile({ build: val }); render(); break;
    case 'prof-skin': await saveProfile({ skin: +val }); render(); break;
    case 'export': await doExport(); break;
    case 'wipe': {
      if (!confirm('Erase all items, history and settings from this phone? This cannot be undone.')) break;
      await db.clear('items'); await db.clear('history'); await db.set('feedback', {}); await db.set('profile', null);
      Object.assign(state, { items: [], history: [], feedback: {}, profile: null, pinnedId: null });
      refresh(); render(); toast('Everything erased'); break;
    }
    // editor sheet
    case 'close-sheet': closeSheet(); break;
    case 'save-item': await saveDraft(); break;
    case 'delete-item': await deleteDraft(); break;
    case 'style-around': state.pinnedId = draft.id; closeSheet(); refresh(); go('today'); break;
    case 'pattern': draft.pattern = val; drawEditor(); break;
    case 'rm-color': draft.colors.splice(+val, 1); drawEditor(); break;
    case 'add-color': draft.colors.push({ hex: '#808080', weight: 0.2 }); drawEditor(); break;
    case 'toggle-fav': draft.fav = !draft.fav; drawEditor(); break;
    case 'reset-formality': delete draft.formality; drawEditor(); break;
  }
}

async function onChange(e) {
  const t = e.target;
  if (t.dataset.action === 'photo' && t.files?.[0]) {
    const file = t.files[0];
    t.value = '';
    setStatus('Reading colours…');
    try {
      const r = await analyzeFile(file);
      draft.colors = r.colors; draft.pattern = r.pattern; draft.photoAnalysed = true;
      drawEditor();
      setStatus(`Found ${r.colors.length} colour${r.colors.length > 1 ? 's' : ''}, ${r.pattern} pattern. Photo discarded. Adjust below if needed.`);
    } catch (err) {
      setStatus('Could not read that photo. Try another or set colours manually.');
    }
    return;
  }
  if (t.dataset.action === 'import' && t.files?.[0]) {
    try {
      const data = JSON.parse(await t.files[0].text());
      if (!confirm(`Replace this phone's wardrobe with the backup (${data.items?.length ?? 0} items)?`)) return;
      await importAll(data);
      Object.assign(state, { items: await db.all('items'), history: await db.all('history'), feedback: await db.get('feedback', {}), profile: await db.get('profile', null) });
      refresh(); render(); toast('Backup restored');
    } catch (err) { toast(err.message || 'Import failed'); }
    t.value = '';
    return;
  }
  if (t.dataset.field === 'type') { draft.type = t.value; delete draft.formality; drawEditor(); }
}

function onInput(e) {
  const t = e.target;
  if (t.dataset.prof) {
    const v = parseFloat(t.value);
    saveProfile({ [t.dataset.prof]: isNaN(v) ? null : v });
    return;
  }
  if (t.dataset.field === 'name') { draft.name = t.value; return; }
  if (t.dataset.field === 'formality') { draft.formality = +t.value; $('#f-val').textContent = formalityText(+t.value); return; }
  if (t.dataset.field === 'color') {
    draft.colors[+t.dataset.i].hex = t.value;
    t.closest('.swatch').style.background = t.value;
    $('#sheet .preview').innerHTML = itemSVG(draft, 150);
  }
}

let profTimer;
async function saveProfile(patch) {
  state.profile = { heightCm: 175, build: 'regular', skin: 0, ...(state.profile || {}), ...patch };
  clearTimeout(profTimer);
  profTimer = setTimeout(() => db.set('profile', state.profile), 250);
}

// ---------- item editor ----------

let draft = null, draftIsNew = false;

function openEditor(item) {
  draftIsNew = !item;
  const defaultType = { top: 'casual_shirt', bottom: 'chinos', outer: 'blazer', shoes: 'loafer' }[state.wardrobeFilter] || 'casual_shirt';
  draft = item ? structuredClone(item) : { id: uid(), type: defaultType, colors: [{ hex: '#8a8f99', weight: 1 }], pattern: 'solid', name: '', fav: false, created: Date.now() };
  $('#sheet-backdrop').hidden = false;
  $('#sheet').hidden = false;
  drawEditor();
}

function closeSheet() {
  $('#sheet').hidden = true; $('#sheet-backdrop').hidden = true; $('#sheet').innerHTML = ''; draft = null;
}

const formalityText = v => ['Sport', 'Very casual', 'Casual', 'Smart casual', 'Smart', 'Formal'][Math.round(v)] || '';

function drawEditor() {
  const d = draft;
  const f = formalityOf(d);
  const groups = CATEGORIES.map(c => `<optgroup label="${c.label}">${typesFor(c.id).map(t => `<option value="${t.id}" ${t.id === d.type ? 'selected' : ''}>${t.label}</option>`).join('')}</optgroup>`).join('');
  const prevStatus = $('#sheet .status')?.textContent || '';
  $('#sheet').innerHTML = `
    <div class="grab"></div>
    <div class="sheet-head"><h3>${draftIsNew ? 'Add item' : 'Edit item'}</h3><button class="link" data-action="close-sheet">Cancel</button></div>
    <div class="preview">${itemSVG(d, 150)}</div>
    <label class="btn grow photo-btn" style="width:100%">${draftIsNew && !d.photoAnalysed ? 'Take or choose photo' : 'Re-photograph'}
      <input type="file" accept="image/*" data-action="photo"></label>
    <div class="status">${esc(prevStatus || (draftIsNew ? 'Lay the item flat on a plain background, filling most of the frame.' : ''))}</div>
    <div class="field"><label for="f-type">Type</label><select id="f-type" data-field="type">${groups}</select></div>
    <div class="field"><span class="lbl">Colours (tap to adjust)</span><div class="swatches">
      ${d.colors.map((c, i) => `<div class="swatch-wrap"><div class="swatch" style="background:${c.hex}"><input type="color" value="${c.hex}" data-field="color" data-i="${i}" aria-label="Colour ${i + 1}"></div>
        ${d.colors.length > 1 ? `<button class="rm" data-action="rm-color" data-val="${i}">remove</button>` : `<span>${esc(colorName(c.hex))}</span>`}</div>`).join('')}
      ${d.colors.length < 3 ? '<button class="add-swatch" data-action="add-color" aria-label="Add colour">+</button>' : ''}
    </div></div>
    <div class="field"><span class="lbl">Pattern</span><div class="seg">${PATTERNS.map(p => `<button class="${d.pattern === p.id ? 'on' : ''}" data-action="pattern" data-val="${p.id}">${p.label}</button>`).join('')}</div></div>
    <div class="field"><label for="f-form">Formality: <span id="f-val">${formalityText(f)}</span>${d.formality != null ? ' <button class="link small" data-action="reset-formality">reset</button>' : ''}</label>
      <input id="f-form" type="range" min="0" max="5" step="1" value="${f}" data-field="formality"></div>
    <div class="field"><label for="f-name">Name</label><input id="f-name" type="text" placeholder="${esc(autoName(d))}" value="${esc(d.name)}" data-field="name"></div>
    <div class="actions"><button class="btn ${d.fav ? 'on' : ''}" data-action="toggle-fav">${ICON.heart} Favourite</button>
      <button class="btn primary grow" data-action="save-item">Save</button></div>
    ${!draftIsNew ? `<div class="actions"><button class="btn grow" data-action="style-around">Style around this</button><button class="btn danger" data-action="delete-item">Delete</button></div>` : ''}`;
}

function setStatus(t) { const s = $('#sheet .status'); if (s) s.textContent = t; }
const autoName = d => `${colorName(d.colors[0]?.hex || '#808080')} ${(TYPES[d.type]?.label || '').toLowerCase()}`.trim();

async function saveDraft() {
  const d = draft;
  d.name = (d.name || '').trim() || autoName(d);
  delete d.photoAnalysed;
  const tw = d.colors.reduce((s, c) => s + (c.weight || 0.3), 0);
  d.colors = d.colors.map(c => ({ hex: c.hex, weight: +((c.weight || 0.3) / tw).toFixed(2) }));
  d.updated = Date.now();
  await db.put('items', d);
  const i = state.items.findIndex(x => x.id === d.id);
  if (i >= 0) state.items[i] = d; else state.items.push(d);
  closeSheet(); refresh(true); render(); toast(draftIsNew ? 'Added to wardrobe' : 'Saved');
}

async function deleteDraft() {
  if (!confirm(`Delete ${draft.name || 'this item'} from your wardrobe?`)) return;
  const id = draft.id;
  await db.del('items', id);
  state.items = state.items.filter(i => i.id !== id);
  for (const k of Object.keys(state.feedback)) if (k.split('|').includes(id)) delete state.feedback[k];
  await db.set('feedback', state.feedback);
  if (state.pinnedId === id) state.pinnedId = null;
  closeSheet(); refresh(); render(); toast('Deleted');
}

// ---------- backup ----------

async function doExport() {
  const data = await exportAll();
  const name = `${ymd()}-stylist-backup.json`;
  const file = new File([JSON.stringify(data)], name, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'Stylist backup' }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 2600);
}

init();
