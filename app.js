{
// copie passée dans l'adresse (#import=...) : lue au démarrage, jamais envoyée au serveur (partie après #)
const IMPORT_LINK = (location.hash || '').startsWith('#import=') ? location.hash.slice(8) : '';
if (IMPORT_LINK) history.replaceState(null, '', location.pathname + location.search);
// ---------- Données (stockées sur le téléphone) ----------
const KEY = 'mes-cultures-v1';
const APP_V = '0.99'; // 0.9 = 1re version en ligne, puis 0.91, 0.92… jusqu'à 1.0
const blank = () => ({ cultures: [], seeds: [], ferts: [], notes: [], memos: [], done: {}, set: { dur: 90, flo: 60, floLen: 60, water: 3 } });
let S = load();
function load() {
  try { const d = JSON.parse(localStorage.getItem(KEY)); if (d) { const b = blank(); return { ...b, ...d, set: { ...b.set, ...(d.set || {}) } }; } } catch (e) {}
  return blank();
}
// ancienne version : une seule graine par culture -> liste de graines
function migrate() {
  // ancien engrais (une seule règle) -> liste de règles
  for (const f of S.ferts) if (!Array.isArray(f.rules)) {
    f.rules = f.phase && f.phase !== 'none' && String(f.weeks || '').trim() ? [{ phase: f.phase, weeks: f.weeks, dose: f.dose || '', n: 1 }] : [];
    f.doseUnit = f.doseUnit || 'mlL';
    delete f.phase; delete f.weeks; delete f.when; delete f.every; delete f.dose;
  }
  if (S.set.flo === 35 && !S.set.grow2) { S.set.flo = 60; S.set.grow2 = 1; } // ancien défaut -> 2 mois de croissance
  for (const c of S.cultures) if (!Array.isArray(c.seeds)) { c.seeds = c.seed ? [{ id: c.seed, n: 1 }] : []; delete c.seed; } }
migrate();
const seedCount = c => (c.seeds || []).reduce((a, r) => a + num(r.n), 0);
// alerte stock de graines : armée quand le total dépasse le seuil, déclenchée quand il repasse en dessous
const seedTotal = () => S.seeds.reduce((a, s) => a + (parseFloat(s.qty) || 0), 0);
const seedLimit = () => +S.set.seedMin || 9;
let seedPopup = false;
const seedLow = () => !!S.set.seedArmed && seedTotal() < seedLimit();
function checkSeeds() {
  const t = seedTotal(), lim = seedLimit();
  if (t > lim) S.set.seedArmed = 1;
  if (t >= lim) { S.set.seedAlerted = 0; delete S.set.seedHide; }
  else if (S.set.seedArmed && !S.set.seedAlerted) { S.set.seedAlerted = 1; seedPopup = true; }
}
// croix des alertes rouges : l'alerte enlevée ne revient que s'il y a du nouveau (moins de graines, autre jour en retard)
const xBtn = (k, label) => `<button class="xal" data-hide="${esc(k)}" aria-label="${label}">×</button>`;
const seedHidden = () => S.set.seedHide != null && seedTotal() >= +S.set.seedHide;
const lateHidden = d => (S.set.lateHide || []).includes(d);
const seedBanner = () => seedLow() && !seedHidden() ? `<div class="alwrap">${xBtn('graines', 'Enlever l\'alerte')}<a class="alert" href="#graines"><b>Stock de graines bas</b><br>Il te reste ${seedTotal()} graine${seedTotal() > 1 ? 's' : ''}, toutes variétés confondues (seuil : ${seedLimit()}).</a></div>` : '';
function save() { checkSeeds(); try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast('Sauvegarde impossible sur cet appareil'); } }
try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) {}

// ---------- Outils ----------
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 10);
const pad = n => String(n).padStart(2, '0');
const ds = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const pd = s => { const [a, b, c] = s.split('-').map(Number); return new Date(a, b - 1, c); };
const addD = (s, n) => { const d = pd(s); d.setDate(d.getDate() + n); return ds(d); };
const diff = (a, b) => Math.round((pd(b) - pd(a)) / 864e5);
const today = () => ds(new Date());
const fmt = (s, o = { weekday: 'short', day: 'numeric', month: 'short' }) => pd(s).toLocaleDateString('fr-CH', o);
const num = v => { const n = parseFloat(String(v).replace(',', '.')); return isNaN(n) ? 0 : n; };
let tt;
let undoFn = null;
// toast ; avec undo, un bouton « Annuler » reste 5 s
function toast(t, undo) {
  const e = $('#toast'); undoFn = undo || null;
  e.innerHTML = esc(t) + (undo ? ' <button id="undoBtn" type="button">Annuler</button>' : '');
  e.classList.toggle('act', !!undo); e.classList.add('on'); clearTimeout(tt);
  tt = setTimeout(() => { e.classList.remove('on', 'act'); undoFn = null; }, undo ? 5000 : 1800);
}
// photo de l'état actuel, pour « Annuler »
const snap = (msg = 'Annulé') => { const keep = JSON.stringify(S), ph = PH.slice(); return () => { const gone = ph.filter(p => !PH.includes(p)); S = JSON.parse(keep); applyUi(); PH = ph; gone.forEach(p => DB.put(p).catch(() => {})); save(); render(); toast(msg); }; };
const vib = () => { try { navigator.vibrate && navigator.vibrate(12); } catch (e) {} };

// "5,6" ou "1-2" ou "5 et 6" -> [5,6]
function parseWeeks(t) {
  const out = new Set();
  String(t || '').split(/[,;\s]+|et/).forEach(p => {
    const m = p.match(/^(\d+)\s*[-–à]\s*(\d+)$/);
    if (m) { for (let i = +m[1]; i <= +m[2] && i < 60; i++) out.add(i); }
    else if (/^\d+$/.test(p)) out.add(+p);
  });
  return [...out].filter(n => n > 0).sort((a, b) => a - b);
}
const weeksTxt = w => { if (!w.length) return ''; const r = []; let a = w[0], p = w[0]; for (const x of w.slice(1).concat(null)) { if (x === p + 1) { p = x; continue; } r.push(a === p ? a : a + '–' + p); a = p = x; } return r.join(', '); };

// ---------- Calcul des événements de l'agenda ----------
const LABEL = { cure: 'Ouvrir le bocal', start: 'Début', end: 'Fin prévue', flo: 'Début floraison', water: 'Arroser', fert: 'Engrais', note: 'Action' };
function eventsFor(c) {
  const ev = [];
  if (!c.start) return ev;
  // récoltée plus tôt que prévu : le planning s'arrête au jour de la récolte
  const end = cut(c) && c.harvest.d && c.harvest.d < c.end ? c.harvest.d : c.end || c.start;
  ev.push({ t: 'start', d: c.start, c });
  if (c.flo) ev.push({ t: 'flo', d: c.flo, c });
  if (c.end) ev.push({ t: 'end', d: end, c });
  const waterDays = [];
  // rythme d'arrosage : celui du départ, puis les changements faits en cours de route (chacun à partir de sa date)
  const plan = waterPlan(c);
  let last = null;
  plan.forEach((p, i) => {
    const until = plan[i + 1] ? plan[i + 1].from : addD(end, 1);
    if (!(p.every > 0)) return;
    let d = p.from;
    if (last) { const nx = addD(last, p.every); if (nx > d) d = nx; } // on repart du dernier arrosage
    for (let k = 0; d < until && d <= end && k < 2000; d = addD(d, p.every), k++) { waterDays.push(d); ev.push({ t: 'water', d, c }); last = d; }
  });
  for (const f of S.ferts) {
    if (f.only && f.only.length && !f.only.includes(c.id)) continue;
    const seen = new Set();
    for (const r of f.rules || []) {
      const base = r.phase === 'flo' ? c.flo : c.start;
      if (!base) continue;
      const n = Math.max(1, +r.n || 1);
      let cnt = 0; // on compte les arrosages sur toute la règle : 1 sur N
      for (const w of parseWeeks(r.weeks)) {
        const a = addD(base, (w - 1) * 7), b = addD(a, 6);
        const days = waterDays.length ? waterDays.filter(d => d >= a && d <= b) : [a]; // sans arrosage prévu : une fois par semaine
        for (const d of days) {
          if ((cnt++ % n) !== 0) continue;
          if (d < c.start || d > end || seen.has(d)) continue;
          seen.add(d);
          ev.push({ t: 'fert', d, c, f, w, ph: r.phase, dose: r.dose });
        }
      }
    }
  }
  return cut(c) ? ev.filter(e => !(e.t === 'water' || e.t === 'fert') || e.d < c.harvest.d || S.done[keyOf(e)]) : ev;
}
const waterPlan = c => [{ from: c.start, every: +c.water || 0 }].concat((c.waterChanges || []).filter(w => w.from > c.start).sort((a, b) => a.from.localeCompare(b.from)).map(w => ({ from: w.from, every: +w.every || 0 })));
const waterNow = c => { const p = waterPlan(c); return p[p.length - 1].every; };
function allEvents() {
  const ev = [];
  for (const c of S.cultures) ev.push(...eventsFor(c));
  // ce qui a été coché reste dans l'historique, même si le planning a changé depuis
  const keys = new Set(ev.map(keyOf));
  for (const k of Object.keys(S.done)) {
    if (keys.has(k)) continue;
    const [t, cid, fid, , d] = k.split('|'), c = S.cultures.find(x => x.id === cid);
    if (!c || (t !== 'water' && t !== 'fert')) continue;
    const f = t === 'fert' ? (S.ferts.find(x => x.id === fid) || { id: fid, name: (S.done[k] && S.done[k].n) || 'Engrais supprimé' }) : null;
    ev.push({ t, d, c, f, old: true });
  }
  for (const n of S.notes) ev.push({ t: 'note', d: n.d, n, c: S.cultures.find(c => c.id === n.cid) });
  // curing : rappel d'ouverture des bocaux chaque jour de la cure
  for (const c of S.cultures) for (const [sid, j] of Object.entries(c.cure || {})) {
    if (!j.start || !(num(j.per) > 0)) continue;
    const last = j.end ? addD(j.end, -1) : addD(j.start, 365);
    for (let d = j.start, k = 0; d <= last && k < 400; d = addD(d, 1), k++) ev.push({ t: 'cure', d, c, sid, j });
  }
  return ev;
}
const keyOf = e => [e.t, e.c ? e.c.id : '', e.f ? e.f.id : '', e.n ? e.n.id : '', e.d].join('|');
const doseU = f => f.doseUnit !== 'ml' ? (f.unit || 'ml') + '/L' : (f.unit || '');
const doseOf = e => { const k = S.done[keyOf(e)]; return k && typeof k === 'object' && k.dose !== undefined && k.dose !== '' ? k.dose : e.dose; };
const doseTxt = e => { const d = doseOf(e); return num(d) ? ' · ' + nf(num(d)) + ' ' + doseU(e.f) : ''; };
const byDay = ev => ev.reduce((m, e) => ((m[e.d] = m[e.d] || []).push(e), m), {});
const ORDER = { start: 0, flo: 1, water: 2, fert: 3, cure: 4, end: 5, note: 6 };
function evTitle(e) {
  const cn = e.c ? esc(e.c.name) : '';
  if (e.t === 'fert') return `${esc(e.f.name)}<b>${esc(doseTxt(e))}</b> <span class="mute">· ${cn}${e.old ? ', ancien planning' : `, sem. ${e.w} ${e.ph === 'flo' ? 'flo' : 'croissance'}`}</span>`;
  if (e.old) return `${LABEL[e.t]} <span class="mute">· ${cn}, ancien planning</span>`;
  if (e.t === 'note') return `${noteTitle(e.n)}${cn ? ' <span class="mute">· ' + cn + '</span>' : ''}`;
  return `${LABEL[e.t]} <span class="mute">· ${cn}</span>`;
}
// un arrosage et les engrais du même jour pour la même culture = une seule bulle
function dayRows(es) {
  const out = [], used = new Set();
  for (const e of es) {
    if (used.has(e)) continue;
    if (e.t === 'water') {
      const fs = es.filter(x => x.t === 'fert' && x.c === e.c && !used.has(x));
      fs.forEach(x => used.add(x)); used.add(e);
      out.push(fs.length ? waterBubble(e, fs) : taskRow(e));
    } else { used.add(e); out.push(taskRow(e)); }
  }
  return out.join('');
}
function waterBubble(w, fs) {
  const keys = [w, ...fs].map(keyOf), dn = keys.every(k => S.done[k]);
  const L = 0;
  return `<div class="task ${dn ? 'done' : ''}" style="align-items:flex-start">
    <button class="chk" data-group="${esc(keys.join(','))}" aria-label="Fait" style="margin-top:2px">${dn ? '✓' : ''}</button>
    <div class="grow"><div class="tl">Arroser <span class="mute">· ${esc(w.c.name)}${L ? ' · ' + nf(L) + ' L' : ''}</span></div>
      <div class="bubble">${fs.map(f => { const d = num(doseOf(f)); return `<div class="row"><span class="sq fert"></span><span class="grow">${esc(f.f.name)}</span><b>${d ? nf(d) + ' ' + esc(doseU(f.f)) : 'dose ?'}</b>${L && d && f.f.doseUnit !== 'ml' ? `<span class="mute small" style="min-width:4.2em;text-align:end">${nf(d * L)} ${esc(f.f.unit || 'ml')}</span>` : ''}</div>`; }).join('')}</div>
    </div></div>`;
}
function cureRow(e) {
  const got = num((e.j.opens || {})[e.d]), want = num(e.j.per), dn = got >= want;
  return `<div class="task ${dn ? 'done' : ''}">
    <button class="chk cnt" data-open="${esc(e.c.id)}:${esc(e.sid)}:${e.d}" aria-label="Ouverture faite">${dn ? '✓' : got + '/' + want}</button>
    <div class="grow tl">Ouvrir le bocal ${withType(seedName(e.sid))} <span class="mute">· ${want}× par jour · ${esc(e.c.name)}</span></div></div>`;
}
function taskRow(e) {
  if (e.t === 'cure') return cureRow(e);
  const k = keyOf(e), dn = !!S.done[k];
  const can = e.t === 'water' || e.t === 'fert';
  return `<div class="task ${dn ? 'done' : ''}">
    ${can ? `<button class="chk" data-done="${esc(k)}" aria-label="Fait">${dn ? '✓' : ''}</button>` : `<span class="sq ${e.t}" style="margin:0 9px"></span>`}
    <div class="grow tl">${evTitle(e)}</div>
    ${e.t === 'note' ? `<button class="pill" data-note="${esc(e.n.id)}">Modifier</button>` : ''}
  </div>`;
}
function toggleDone(k, quiet) {
  const u = quiet ? null : snap();
  const ev = allEvents().find(e => keyOf(e) === k);
  if (S.done[k]) delete S.done[k];
  else S.done[k] = { at: Date.now(), n: ev && ev.f ? ev.f.name : '', dose: ev && ev.dose !== undefined ? ev.dose : '' }; // la dose est gardée pour l'historique
  if (!quiet) { save(); render(); vib(); toast(S.done[k] ? 'Fait' : 'Décoché', u); }
}

// ---------- Icônes ----------
const ICO = {
  agenda: '<svg viewBox="0 0 48 48" fill="none" stroke="#f4f4f4" stroke-width="3"><rect x="6" y="9" width="36" height="33" rx="7"/><path d="M6 19h36M16 5v8M32 5v8"/><rect x="13" y="25" width="6" height="6" rx="1.5" fill="#5fd38d" stroke="none"/><rect x="21" y="25" width="6" height="6" rx="1.5" fill="#3b9cff" stroke="none"/><rect x="29" y="33" width="6" height="6" rx="1.5" fill="#f2c94c" stroke="none"/></svg>',
  cultures: '<svg viewBox="0 0 48 48" fill="none" stroke="#5fd38d" stroke-width="3" stroke-linecap="round"><path d="M24 42V22"/><path d="M24 24c0-8 6-13 15-13 0 9-6 13-15 13zM24 28c0-6-5-10-13-10 0 7 5 10 13 10z" fill="#5fd38d" stroke="none"/><path d="M14 42h20"/></svg>',
  graines: '<svg viewBox="0 0 48 48" fill="none" stroke="#f4f4f4" stroke-width="3"><path d="M12 10h24l3 32H9z" stroke-linejoin="round"/><ellipse cx="20" cy="28" rx="3" ry="4.5" fill="#b78cff" stroke="none"/><ellipse cx="29" cy="31" rx="3" ry="4.5" fill="#b78cff" stroke="none"/><path d="M12 16h24"/></svg>',
  engrais: '<svg viewBox="0 0 48 48" fill="none" stroke="#f4f4f4" stroke-width="3" stroke-linejoin="round"><path d="M19 5h10v7l6 6v24H13V18l6-6z"/><path d="M13 26h22v10H13z" fill="#f2c94c" stroke="none"/></svg>',
  journal: '<svg viewBox="0 0 48 48" fill="none" stroke="#f4f4f4" stroke-width="3" stroke-linejoin="round"><path d="M6 16h8l3-5h14l3 5h8v24H6z"/><circle cx="24" cy="27" r="7" fill="#3b9cff" stroke="none"/></svg>',
  recolte: '<svg viewBox="0 0 48 48" fill="none" stroke="#f4f4f4" stroke-width="3" stroke-linejoin="round"><path d="M6 20h36l-5 20H11z"/><path d="M15 20l6-11M33 20l-6-11"/><circle cx="19" cy="30" r="3.5" fill="#ff6b6b" stroke="none"/><circle cx="29" cy="30" r="3.5" fill="#5fd38d" stroke="none"/></svg>',
  stats: '<svg viewBox="0 0 48 48" fill="none" stroke-linecap="round" stroke-width="6"><path d="M12 40V26" stroke="#5fd38d"/><path d="M24 40V12" stroke="#b78cff"/><path d="M36 40V20" stroke="#f4f4f4"/></svg>',
  curing: '<svg viewBox="0 0 48 48" fill="none" stroke="#f4f4f4" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"><rect x="14" y="4" width="20" height="7" rx="1.5"/><path d="M18 4v7M22 4v7M26 4v7M30 4v7" stroke-width="1.6"/><path d="M16 11v3c-4 2-6 5-6 9v15a6 6 0 0 0 6 6h16a6 6 0 0 0 6-6V23c0-4-2-7-6-9v-3"/><path d="M13 27h22v11a3 3 0 0 1-3 3H16a3 3 0 0 1-3-3z" fill="#b78cff" stroke="none"/><path d="M15 20v4" stroke-width="2"/></svg>',
  album: '<svg viewBox="0 0 48 48" fill="none" stroke="#f4f4f4" stroke-width="3" stroke-linejoin="round"><rect x="12" y="6" width="30" height="30" rx="5" stroke="#8d8d8d"/><rect x="6" y="12" width="30" height="30" rx="5" fill="#000"/><circle cx="15" cy="21" r="3" fill="#f2c94c" stroke="none"/><path d="M9 38l9-10 6 6 4-4 6 6v2a2 2 0 0 1-2 2H11a2 2 0 0 1-2-2z" fill="#ff8fcf" stroke="none"/></svg>',
  robot: '<svg viewBox="0 0 48 48" fill="none" stroke="#f4f4f4" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M24 6v6"/><circle cx="24" cy="5" r="2" fill="#f4f4f4" stroke="none"/><rect x="9" y="12" width="30" height="24" rx="8"/><circle cx="18" cy="23" r="3" fill="#5fd38d" stroke="none"/><circle cx="30" cy="23" r="3" fill="#5fd38d" stroke="none"/><path d="M19 30h10M5 21v8M43 21v8M17 36v5M31 36v5"/></svg>',
  memo: '<svg viewBox="0 0 48 48" fill="none" stroke="#f4f4f4" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M10 6h20l8 8v28H10z"/><path d="M30 6v8h8"/><path d="M16 22h16M16 29h16M16 36h10" stroke="#f2c94c"/></svg>',
  search: '<svg viewBox="0 0 48 48" fill="none" stroke="#f4f4f4" stroke-width="4" stroke-linecap="round"><circle cx="21" cy="21" r="12"/><path d="M30 30l11 11"/></svg>',
  cam: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="round"><path d="M6 16h8l3-5h14l3 5h8v24H6z"/><circle cx="24" cy="27" r="7"/></svg>',
  drop: '<svg viewBox="0 0 48 48" fill="none" stroke="#3b9cff" stroke-width="3.5" stroke-linejoin="round"><path d="M24 5c7 10 13 17 13 24a13 13 0 0 1-26 0c0-7 6-14 13-24z" fill="rgba(59,156,255,.25)"/></svg>',
  home: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linejoin="round"><path d="M7 22L24 8l17 14v19H7z"/><path d="M19 41V29h10v12"/></svg>',
  more: '<svg viewBox="0 0 48 48" fill="currentColor"><circle cx="12" cy="24" r="4"/><circle cx="24" cy="24" r="4"/><circle cx="36" cy="24" r="4"/></svg>',
  reglages: '<svg viewBox="0 0 48 48" fill="none" stroke="#8d8d8d" stroke-width="3" stroke-linecap="round"><path d="M8 14h20M36 14h4M8 34h4M20 34h20"/><circle cx="32" cy="14" r="4"/><circle cx="16" cy="34" r="4"/></svg>'
};

// ---------- Écrans ----------
let month = (() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); })();
let selDay = today();
let deferredInstall = null;
// nouvelle version déjà téléchargée, activée seulement quand on touche « Activer » (ou au prochain vrai lancement)
let updReady = null;
const updateBanner = () => updReady ? `<div class="card row upd"><div class="grow"><b>Nouvelle version prête</b><p class="small">Tes données ne bougent pas</p></div><button class="btn main" id="updGo">Activer</button></div>` : '';
function applyUpdate() {
  if (updReady === 'test') { updReady = null; render(); return toast('Essai seulement, rien à activer ici'); }
  navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
  updReady.postMessage('activer');
}

function top(t) { return `<div class="top"><a class="back" href="#" aria-label="Retour">‹</a><h1>${t}</h1></div>`; }

// tâches pas faites : arrosage + engrais du même jour = 1 tâche, bocal = fait quand toutes ses ouvertures sont faites
function taskState(es) {
  const out = [];
  for (const e of es) {
    if (e.t === 'cure') out.push({ e, ok: num((e.j.opens || {})[e.d]) >= num(e.j.per) });
    else if (e.t === 'water') out.push({ e, ok: [e, ...es.filter(x => x.t === 'fert' && x.c === e.c)].every(x => S.done[keyOf(x)]) });
    else if (e.t === 'fert' && !es.some(x => x.t === 'water' && x.c === e.c)) out.push({ e, ok: !!S.done[keyOf(e)] });
  }
  return out;
}
// en retard : les 7 derniers jours, seulement ce qui n'a pas été coché
function lateDays(ev) {
  const t = today(), out = [];
  for (let i = 7; i >= 1; i--) {
    const d = addD(t, -i), es = (ev[d] || []).filter(e => !((e.t === 'water' || e.t === 'fert') && cut(e.c))); // récoltée : plus rien à rattraper
    const bad = taskState(es).filter(x => !x.ok).map(x => x.e);
    if (!bad.length) continue;
    const keep = es.filter(e => bad.includes(e) || (e.t === 'fert' && bad.some(b => b.t === 'water' && b.c === e.c)));
    out.push([d, keep.sort((a, b) => ORDER[a.t] - ORDER[b.t])]);
  }
  return out;
}
const runningC = () => { const t = today(); return S.cultures.filter(c => c.start <= t && (!realEnd(c) || realEnd(c) >= t) && !cut(c)).sort((a, b) => a.start.localeCompare(b.start)); };
// rappel de copie de secours : 30 jours sans aucune copie, ou 90 jours sans copie complète s'il y a des photos à protéger
// S.set.lastBackup = dernière copie complète, S.set.lastLight = dernière copie légère (sans photos)
const lastAny = () => [S.set.lastBackup, S.set.lastLight].filter(Boolean).sort().pop();
function backupDue() {
  if (!S.cultures.length) return null;
  if (S.set.backupSnooze && diff(S.set.backupSnooze, today()) < 7) return null;
  const since = S.set.since || today(), any = lastAny(), n = diff(any || since, today()), nf = diff(S.set.lastBackup || since, today());
  if (PH.length && nf >= 90) return { full: true, n: nf, never: !S.set.lastBackup };
  return n >= 30 ? { n, never: !any } : null;
}

function ripeCard(c) {
  const n = diff(c.end, today());
  return `<div class="card ripe"><b style="font-size:18px;color:var(--green)">Récolte prévue${n ? '' : ' aujourd\'hui'}</b>
    <p style="margin-top:4px"><b>${esc(c.name)}</b> <span class="mute">· jour ${diff(c.start, today()) + 1}</span></p>
    <p class="small mute">${n ? `Prévue le ${fmt(c.end, { weekday: 'long', day: 'numeric', month: 'long' })}, il y a ${n} jour${n > 1 ? 's' : ''}.` : 'Tu récoltes, ou tu lui laisses encore un peu de temps ?'}</p>
    <div class="btns" style="margin-top:12px"><button class="btn main" data-harv="${esc(c.id)}" style="flex:1">Noter la récolte</button><button class="btn" data-ext="${esc(c.id)}" style="flex:1">Prolonger</button></div></div>`;
}
function vHome() {
  const t = today(), ev = byDay(allEvents());
  const sortE = a => a.slice().sort((x, y) => ORDER[x.t] - ORDER[y.t]);
  const todayE = sortE((ev[t] || []).filter(e => e.t !== 'end')); // la fin a sa propre carte
  const run = S.cultures.filter(c => c.start <= t && (!realEnd(c) || realEnd(c) >= t) && !cut(c)).sort((a, b) => a.start.localeCompare(b.start));
  const ripe = run.filter(due);
  // une tâche = une case à cocher de « Aujourd'hui » : arrosage + ses engrais comptent pour 1, un bocal est fait quand toutes ses ouvertures sont faites
  const tasks = taskState(todayE).map(x => x.ok);
  const nTodo = tasks.length, nDone = tasks.filter(Boolean).length;
  const late = lateDays(ev).filter(([d]) => !lateHidden(d)), nLate = late.reduce((a, [, es]) => a + taskState(es).filter(x => !x.ok).length, 0);
  const bk = backupDue();
  const left = nTodo - nDone + nLate + ripe.length; // ce qui reste à cocher, retards compris
  const title = left ? `${left} chose${left > 1 ? 's' : ''} à faire` : nTodo ? 'Tout est fait' : 'Rien à faire aujourd\'hui';
  return `
  <header class="hhead">
    <div class="brand"><div class="logo">${ICO.robot}</div><div class="grow"><p class="kick">STICKY</p><p class="mute small" style="text-transform:capitalize">${fmt(t, { weekday: 'long', day: 'numeric', month: 'long' })}</p></div><a class="iconbtn" href="#recherche" aria-label="Rechercher">${ICO.search}</a></div>
    <h1>${title}</h1>
    ${nTodo && nDone && left ? `<p class="mute small">${nDone} sur ${nTodo} déjà faite${nDone > 1 ? 's' : ''} aujourd'hui</p>` : ''}
  </header>
  ${updateBanner()}
  ${ripe.map(ripeCard).join('')}
  ${late.length ? `<h2 style="color:var(--red)">En retard <span class="small" style="font-weight:400">· ${nLate} tâche${nLate > 1 ? 's' : ''}</span></h2><div class="list">${late.map(([d, es]) => `<div class="card late">${xBtn(d, 'Enlever ce retard')}<p class="small" style="font-weight:600;text-transform:capitalize;margin-bottom:2px;color:var(--red)">${fmt(d, { weekday: 'long', day: 'numeric', month: 'long' })}</p>${dayRows(es)}</div>`).join('')}</div>` : ''}
  ${todayE.length ? `${late.length ? '<h2>Aujourd\'hui</h2>' : ''}<div class="card"${late.length ? '' : ' style="margin-top:14px"'}>${dayRows(todayE)}</div>` : late.length ? '' : S.cultures.length ? '' : '<div class="card" style="margin-top:14px"><p class="mute">Crée ta première culture pour remplir l\'agenda.</p><div class="btns" style="margin-top:10px"><button class="btn main" id="addCult">Nouvelle culture</button></div></div>'}
  ${S.cultures.length ? `<div class="quick"><button class="btn main" data-qphoto-open="">${ICO.cam} Photo</button><button class="btn" id="quickAdd">+ Ajouter</button></div>` : ''}
  ${seedBanner()}
  ${bk ? `<div class="card bkcard"><b>Copie de secours</b><p class="small mute" style="margin-top:2px">${bk.full ? `${bk.never ? 'Tes photos n\'ont encore jamais été copiées.' : `Dernière copie complète il y a ${bk.n} jours.`} Fais-en une avec les photos.` : `${bk.never ? 'Tu n\'as encore jamais fait de copie.' : `Dernière copie il y a ${bk.n} jours.`} La légère suffit, elle s'envoie par e-mail.`}</p><div class="btns" style="margin-top:10px"><button class="btn main" id="exp">Faire une copie</button><button class="btn" id="bkLater">Plus tard</button></div></div>` : ''}
  ${run.length ? `<h2>Mes cultures</h2><div class="runs" style="margin-top:0">${run.map(c => {
      const tot = c.end ? Math.max(1, diff(c.start, c.end)) : null, dn = diff(c.start, t) + 1;
      const inFlo = c.flo && t >= c.flo, ph = inFlo ? `Floraison · sem. ${Math.floor(diff(c.flo, t) / 7) + 1}` : `Croissance · jour ${dn}`;
      const left = c.end ? diff(t, c.end) : null;
      return `<a class="run" href="#culture-${esc(c.id)}"><div class="row"><b class="grow">${esc(c.name)}</b><span class="small" style="color:${inFlo ? 'var(--violet)' : 'var(--green)'}">${ph}</span><button class="cam" data-qphoto-open="${esc(c.id)}" aria-label="Photo de ${esc(c.name)}">${ICO.cam}</button></div>
        <div class="prog"><i style="width:${tot ? Math.min(100, dn / tot * 100) : 0}%;background:${inFlo ? 'var(--violet)' : 'var(--green)'}"></i>${c.flo && tot ? `<s style="left:${Math.min(100, diff(c.start, c.flo) / tot * 100)}%"></s>` : ''}</div>
        <p class="mute small">Jour ${dn}${tot ? ' sur ' + tot : ''}${left !== null ? ` · ${left > 0 ? 'récolte dans ' + left + ' j' : left === 0 ? 'récolte prévue aujourd\'hui' : 'récolte en retard de ' + -left + ' j'}` : ''}</p></a>`;
    }).join('')}</div>` : ''}
  ${ui('home') === 'oui' ? tabsHtml() : ''}
  ${deferredInstall ? `<div class="btns"><button class="btn main" id="install">Installer l'appli sur le téléphone</button></div>` : ''}`;
}

// ---------- « Plus » : tous les onglets, rangés par moment ----------
const TABS = { journal: ['Journal', '#3b9cff', 'journal'], album: ['Album', '#ff8fcf', 'album'], recolte: ['Récolte', '#ff6b6b', 'recolte'], curing: ['Curing', '#b78cff', 'curing'], stats: ['Statistiques', '#5fd38d', 'stats'], graines: ['Graines', '#b78cff', 'graines'], engrais: ['Engrais', '#f2c94c', 'engrais'], memos: ['Notes', '#f2c94c', 'memo'], reglages: ['Réglages', '#8d8d8d', 'reglages'] };
function tile(id, sub, big, wide, badge) {
  const [title, col, ico] = TABS[id], bg = fondUrl('tab-' + id);
  return `<a class="tile${wide ? ' wide' : ''}${bg ? ' pic' : ''}" href="#${id}" style="--glow:${tabCol(id) || col}${bg ? `;background-image:linear-gradient(180deg,rgba(0,0,0,.35),rgba(0,0,0,.8)),url(${bg})` : ''}">${badge ? `<i class="badge">${badge}</i>` : ''}<div class="tic">${ICO[ico]}</div><div><b>${title}</b>${big !== undefined ? `<em>${big}</em>` : ''}<span>${sub}</span></div>${wide ? '<i class="go">›</i>' : ''}</a>`;
}
function tabsHtml() {
  const harv = harvested(), s = n => n > 1 ? 's' : '', nC = S.cultures.length, nM = (S.memos || []).length;
  const jars = S.cultures.flatMap(c => Object.values(c.cure || {})).filter(j => jarState(j) === 'En cure').length;
  const jarTodo = taskState((byDay(allEvents())[today()] || []).filter(e => e.t === 'cure')).filter(x => !x.ok).length;
  const memo = (S.memos || []).slice().sort((a, b) => b.at - a.at)[0];
  const g3 = ui('view') === 'g3', w = !g3; // par 3 : les 9 onglets font une grille pleine, sans familles
  const tJ = tile('journal', `carnet${s(nC)} de culture, jour par jour`, nC);
  const tA = tile('album', `photo${s(PH.length)}, triées par date`, PH.length);
  const tR = tile('recolte', `récolte${s(harv.length)} notée${s(harv.length)}`, harv.length);
  const tC = tile('curing', `boca${jars > 1 ? 'ux' : 'l'} en cure`, jars, false, jarTodo);
  const tS = tile('stats', harv.length ? `${nf(avgOf(harv.map(c => num(c.harvest.total))))} ${esc(harv[0].harvest.unit || 'g')} en moyenne par culture` : 'Moyennes, rentabilité, meilleures variétés', undefined, w);
  const tG = tile('graines', `en stock · ${S.seeds.length} sachet${s(S.seeds.length)}`, nf(seedTotal()));
  const tE = tile('engrais', `produit${s(S.ferts.length)}`, S.ferts.length);
  const tM = tile('memos', nM ? `${nM} note${s(nM)} · ${esc(memo.title || 'Sans titre')}` : 'Ce qu\'il faut retenir pour la prochaine fois', undefined, w);
  const tZ = tile('reglages', 'Apparence, copie de secours, code d\'accès', undefined, w);
  if (g3) return `<div class="tiles">${[tJ, tA, tR, tC, tS, tG, tE, tM, tZ].join('')}</div>`;
  const fam = (t, ...x) => `<h2 class="fam">${t}</h2><div class="tiles">${x.join('')}</div>`;
  return fam('Suivre', tJ, tA) + fam('Après la récolte', tR, tC, tS) + fam('Mon matériel', tG, tE) + fam('Le reste', tM, tZ);
}
function vPlus() {
  return `<div class="top"><h1>Plus</h1></div>${tabsHtml()}
  ${window.STICKY_TEST ? `<div class="card" style="margin-top:28px"><b>Version de test</b><p class="small mute" style="margin-top:2px">Deux nouveautés ne peuvent pas marcher pour de vrai dans cet aperçu. Voici à quoi elles ressemblent.</p>
    <div class="btns"><label class="btn" style="margin:0;flex:1 1 100%">Faire comme si la Galerie partageait des photos<input type="file" accept="image/*" multiple id="fakeShare" hidden></label><button class="btn" id="fakeUpd" style="flex:1 1 100%">Voir le bandeau « Nouvelle version prête »</button></div></div>` : ''}`;
}

// ---------- Apparence (tout est dans S.set.ui ; vide = look d'origine) ----------
const UI0 = { size: 'l', view: 'g2', corner: 'rond', fill: 'degrade', bar: 'noms', home: 'non', wall: '', wallDark: 50, wallBlur: 0, lockWall: '', lockDark: 50, pad: 'chiffres', keys: 'rond', lockLogo: 'oui' };
const ui = k => { const v = (S.set.ui || {})[k]; return v === undefined ? UI0[k] : v; };
function setUi(k, v) { S.set.ui = { ...(S.set.ui || {}) }; if (v === undefined || v === UI0[k]) delete S.set.ui[k]; else S.set.ui[k] = v; save(); }
const hex = v => /^#[0-9a-f]{6}$/i.test(v || '') ? v : ''; // une copie restaurée ne doit rien pouvoir glisser d'autre dans le style
// [clé, nom, variable CSS, couleur d'origine]
const COLS = [['bg', 'Fond', '--bg', '#000000'], ['card', 'Blocs', '--card', '#111111'], ['ink', 'Texte', '--ink', '#f4f4f4'], ['green', 'Croissance, fait', '--green', '#5fd38d'], ['violet', 'Floraison', '--violet', '#b78cff'], ['blue', 'Arrosage', '--blue', '#3b9cff'], ['yellow', 'Engrais', '--yellow', '#f2c94c'], ['pink', 'Curing', '--pink', '#ff8fcf'], ['red', 'Retard, fin', '--red', '#ff6b6b']];
const uiCol = k => hex((ui('cols') || {})[k]), tabCol = id => hex((ui('tabs') || {})[id]);
const LOOKS = {
  origine: ['Origine', {}, {}],
  ocean: ['Océan', { bg: '#03131f', card: '#0a2233', green: '#3fd0c9', violet: '#7aa8ff', blue: '#4fb8ff' }, '#4fb8ff'],
  foret: ['Forêt', { bg: '#07140c', card: '#10251a', green: '#7ddc6f', violet: '#d3a4ff', yellow: '#e9d46a' }, '#7ddc6f'],
  braise: ['Braise', { bg: '#160806', card: '#2a120d', green: '#ff9f5a', violet: '#ff7fb0', blue: '#ffc46b', red: '#ff5a4d' }, '#ff9f5a'],
  prune: ['Prune', { bg: '#120a1f', card: '#211433', green: '#9be08a', violet: '#d08cff', blue: '#8f9dff' }, '#d08cff'],
  gris: ['Sobre', { bg: '#0d0d0d', card: '#1a1a1a' }, '#d0d0d0']
};
const lookOn = id => { const [, c, t] = LOOKS[id], a = ui('cols') || {}, b = ui('tabs') || {}; const same = (x, y) => Object.keys({ ...x, ...y }).every(k => x[k] === y[k]); return same(a, c) && same(b, typeof t === 'string' ? Object.fromEntries(Object.keys(TABS).map(k => [k, t])) : t); };
// fonds dessinés, sans image à charger
const WALLS = { feuilles: ['Feuilles', `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120"><g fill="#2f7a4c"><path d="M20 60q0-32 34-34 0 32-34 34z"/><path d="M80 110q-4-30 28-36 4 30-28 36z"/><path d="M78 40q-22-6-20-30 22 6 20 30z"/></g></svg>')}") #0e2a1a`],
  aurore: ['Aurore', 'radial-gradient(90% 60% at 15% 10%,#1f8f6b,transparent),radial-gradient(90% 60% at 90% 45%,#5a3fb0,transparent),radial-gradient(90% 50% at 30% 100%,#155a8a,transparent),#071018'],
  coucher: ['Coucher', 'linear-gradient(180deg,#2b1055,#a83e6c 55%,#f08a4b)'],
  points: ['Points', 'radial-gradient(circle,#6a6a6a 1.6px,transparent 2px) 0 0/22px 22px,#1a1a1a'] };
// images choisies : base à part, pour ne pas les mélanger aux photos des cultures
const FD = (() => {
  let p; const open = () => p || (p = new Promise((res, rej) => { const r = indexedDB.open('mes-cultures-fonds', 1); r.onupgradeneeded = () => r.result.createObjectStore('fonds', { keyPath: 'id' }); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }));
  const tx = (mode, fn) => open().then(db => new Promise((res, rej) => { const t = db.transaction('fonds', mode); let q; t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error || new Error('écriture annulée')); try { q = fn(t.objectStore('fonds')); } catch (e) { t.abort(); rej(e); } }));
  return { all: () => tx('readonly', s => s.getAll()), put: o => tx('readwrite', s => s.put(o)), del: id => tx('readwrite', s => s.delete(id)), replace: l => tx('readwrite', s => { s.clear(); l.forEach(o => s.put(o)); }) };
})();
let FONDS = {};
const fondUrl = id => FONDS[id] ? FONDS[id].url : '';
async function loadFonds() { try { const a = await FD.all(); Object.values(FONDS).forEach(f => URL.revokeObjectURL(f.url)); FONDS = {}; a.forEach(o => { FONDS[o.id] = { blob: o.blob, url: URL.createObjectURL(o.blob) }; }); } catch (e) {} applyUi(); render(); }
async function setFond(id, file) {
  try { await FD.put({ id, blob: await shrink(file, id.startsWith('tab-') ? 700 : 1800) }); if (id === 'app') setUi('wall', 'photo'); if (id === 'lock') setUi('lockWall', 'photo'); await loadFonds(); toast('Image mise en fond'); } catch (e) { toast('Image impossible à lire'); }
}
const wallCss = (v, id) => v === 'photo' ? (fondUrl(id) ? `url(${fondUrl(id)}) center/cover` : '') : WALLS[v] ? WALLS[v][1] : '';
function applyUi() {
  const r = document.documentElement.style, b = document.body;
  for (const [k, , css] of COLS) uiCol(k) ? r.setProperty(css, uiCol(k)) : r.removeProperty(css);
  const card = uiCol('card');
  for (const [v, x] of [['--card2', `color-mix(in srgb,${card} 90%,#fff)`], ['--line', `color-mix(in srgb,${card} 84%,#fff)`], ['--t1', card], ['--t2', `color-mix(in srgb,${card} 75%,#000)`]]) card ? r.setProperty(v, x) : r.removeProperty(v);
  for (const k of ['size', 'view', 'corner', 'fill', 'bar', 'keys']) b.dataset['ui' + k] = ui(k);
  let w = $('#wall'); if (!w) { w = document.createElement('div'); w.id = 'wall'; w.innerHTML = '<i></i><u></u>'; b.prepend(w); }
  const css = wallCss(ui('wall'), 'app'); b.classList.toggle('walled', !!css);
  w.firstChild.style.background = css; w.firstChild.style.filter = num(ui('wallBlur')) ? `blur(${num(ui('wallBlur'))}px)` : ''; w.lastChild.style.opacity = num(ui('wallDark')) / 100;
  const l = wallCss(ui('lockWall'), 'lock'), d = num(ui('lockDark')) / 100;
  $('#lock').style.background = l ? `linear-gradient(rgba(0,0,0,${d}),rgba(0,0,0,${d})),${l}` : '';
}
const segUi = (k, opts) => `<div class="aseg" style="grid-template-columns:repeat(${opts.length},1fr)">${opts.map(([v, l]) => `<button data-ui="${k}:${v}" class="${String(ui(k)) === v ? 'on' : ''}" aria-pressed="${String(ui(k)) === v}">${l}</button>`).join('')}</div>`;
const optUi = (lab, k, opts) => `<p class="olab">${lab}</p>${segUi(k, opts)}`;
const wallPick = (k, id) => `<div class="walls">${[['', 'Aucun', 'var(--bg)'], ...Object.entries(WALLS).map(([v, [n, c]]) => [v, n, c]), ...(FONDS[id] ? [['photo', 'Ma photo', wallCss('photo', id)]] : [])].map(([v, n, c]) => `<button data-ui="${k}:${v}" class="${ui(k) === v ? 'on' : ''}" aria-pressed="${ui(k) === v}"><i style="background:${esc(c)}"></i>${n}</button>`).join('')}</div>
  <div class="btns" style="margin-top:12px"><label class="btn" style="margin:0;flex:1">${FONDS[id] ? 'Changer ma photo' : 'Choisir une photo'}<input type="file" accept="image/*" data-fond="${id}" hidden></label>${FONDS[id] ? `<button class="btn danger" data-fdel="${id}">Retirer</button>` : ''}</div>`;
const slide = (lab, k, max, u) => `<label style="margin:16px 0 0"><span>${lab} : <b id="v-${k}">${num(ui(k))}${u}</b></span><input type="range" min="0" max="${max}" value="${num(ui(k))}" data-uir="${k}" data-u="${u}"></label>`;
const swatch = (attr, name, v, custom) => `<label class="swl"><input type="color" ${attr} value="${v}"><span>${name}</span>${custom ? '<i>modifié</i>' : ''}</label>`;
const lockKind = () => lockData && lockData.kind === 'schema' ? 'schema' : ui('pad');
function vApparence() {
  return `${top('Apparence')}<p class="mute small">Tout change tout de suite. Rien ne touche à tes cultures.</p>
  <h2>Ambiance</h2><div class="looks">${Object.entries(LOOKS).map(([id, [n, c, t]]) => `<button data-look="${id}" class="${lookOn(id) ? 'on' : ''}" aria-pressed="${lookOn(id)}"><i style="background:${c.bg || '#000'}"><u style="background:${c.card || '#1b1b1b'}"></u><u style="background:${typeof t === 'string' ? t : '#5fd38d'}"></u><u style="background:${c.violet || '#b78cff'}"></u></i>${n}</button>`).join('')}</div>
  <h2>Couleurs</h2><div class="card sws">${COLS.map(([k, n, , def]) => swatch(`data-col="${k}"`, n, uiCol(k) || def, uiCol(k))).join('')}</div>
  <h2>Onglets</h2><div class="card"><div class="tiles demo">${tile('journal', 'exemple', 5)}${tile('album', 'exemple', 27)}</div>
    ${optUi('Taille', 'size', [['s', 'Petits'], ['m', 'Moyens'], ['l', 'Grands']])}
    ${optUi('Affichage', 'view', [['g2', 'Par 2'], ['g3', 'Par 3'], ['liste', 'Liste']])}
    ${optUi('Coins', 'corner', [['rond', 'Ronds'], ['doux', 'Doux'], ['carre', 'Carrés']])}
    ${optUi('Remplissage', 'fill', [['degrade', 'Dégradé'], ['plein', 'Coloré'], ['contour', 'Contour']])}
    ${optUi('Barre du bas', 'bar', [['noms', 'Icônes et noms'], ['icones', 'Icônes seules']])}
    ${optUi('Onglets aussi sur l\'accueil', 'home', [['non', 'Non'], ['oui', 'Oui, sous les cultures']])}</div>
  <h2>Chaque onglet</h2><div class="card tabcs">${Object.entries(TABS).map(([id, [n, col]]) => `<div class="row">${swatch(`data-tabcol="${id}"`, n, tabCol(id) || col, tabCol(id))}<label class="btn">${FONDS['tab-' + id] ? 'Changer' : 'Image'}<input type="file" accept="image/*" data-fond="tab-${id}" hidden></label>${FONDS['tab-' + id] ? `<button class="iconbtn" data-fdel="tab-${id}" aria-label="Retirer l'image de ${n}">×</button>` : ''}</div>`).join('')}</div>
  <h2>Fond d'écran de l'appli</h2><div class="card">${wallPick('wall', 'app')}${ui('wall') ? slide('Assombrir', 'wallDark', 90, ' %') + slide('Flou', 'wallBlur', 20, ' px') : ''}</div>
  <h2>Écran de code</h2><div class="card"><p class="olab" style="margin-top:0">Pour ouvrir l'appli</p>
    <div class="aseg three">${[['chiffres', 'Chiffres'], ['symboles', 'Symboles'], ['schema', 'Schéma']].map(([v, l]) => `<button data-lk="${v}" class="${lockKind() === v ? 'on' : ''}" aria-pressed="${lockKind() === v}">${l}</button>`).join('')}</div>
    <p class="hint" style="margin:8px 0 0">${{ chiffres: 'Un code à 4 chiffres.', symboles: 'Le même code à 4 touches, avec des dessins à la place des chiffres. Les touches sont aux mêmes endroits.', schema: 'Un dessin à tracer en reliant au moins 4 points.' }[lockKind()]}</p>
    ${lockKind() === 'schema' ? '' : optUi('Touches', 'keys', [['rond', 'Rondes'], ['carre', 'Carrées'], ['nu', 'Sans fond']])}
    ${optUi('Logo', 'lockLogo', [['oui', 'Affiché'], ['non', 'Caché']])}
    <p class="olab">Fond de l'écran de code</p>${wallPick('lockWall', 'lock')}${ui('lockWall') ? slide('Assombrir', 'lockDark', 90, ' %') : ''}
    <div class="btns"><button class="btn" id="lockSee" style="flex:1">Voir l'écran de code</button><button class="btn" id="chCode" style="flex:1">Changer le code</button></div></div>
  <h2>Texte</h2><div class="card"><label style="margin:0"><span>Taille du texte</span><select id="sFs">${[[1, 'Normale'], [1.1, 'Grande'], [1.2, 'Très grande'], [1.3, 'Énorme']].map(([v, l]) => `<option value="${v}" ${num(S.set.fs || 1) === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>
  <div class="btns" style="margin-top:28px"><button class="btn" id="uiReset" style="flex:1">Remettre le look d'origine</button></div><p class="hint" style="margin-top:8px">Tes images restent enregistrées, et ta façon d'ouvrir l'appli ne change pas.</p>`;
}

// ---------- Ajouts rapides ----------
function quickSheet() {
  const run = runningC();
  const wt = run.map(c => { const es = (byDay(allEvents())[today()] || []).filter(e => e.c === c && (e.t === 'water' || e.t === 'fert')); return { c, es, ok: es.length && es.every(e => S.done[keyOf(e)]) }; }).filter(x => x.es.length);
  openSheet(`<h2>Ajout rapide</h2>
    <div class="qgrid">
      <button data-qphoto-open="">${ICO.cam}<b>Photo</b><span>dans une culture</span></button>
      <button data-qact="1">${ICO.journal}<b>Action</b><span>taille, rempotage…</span></button>
      <button data-qmemo="1">${ICO.memo}<b>Note</b><span>pense-bête</span></button>
      <button data-qwater="1"${wt.length ? '' : ' disabled'}>${ICO.drop}<b>Arrosage fait</b><span>${wt.length ? wt.filter(x => !x.ok).length + ' à faire aujourd\'hui' : 'rien de prévu'}</span></button>
    </div>
    <div class="btns"><button class="btn" id="cancel" style="flex:1">Fermer</button></div>`, () => { $('#cancel').onclick = () => closeSheet(); });
}
// photo : on choisit la culture et le jour ; elle part dans le Journal, l'Album et la fiche de la culture
function photoSheet(cid) {
  const list = cultSort(), run = runningC();
  if (!list.length) return toast('Crée d\'abord une culture');
  const def = cid || (run.length ? run[run.length - 1].id : list[0].id);
  openSheet(`<h2>Ajouter des photos</h2>
    ${field('Culture', `<select id="qpC">${list.map(c => `<option value="${esc(c.id)}" ${c.id === def ? 'selected' : ''}>${esc(c.name)} · ${state(c)}</option>`).join('')}</select>`)}
    ${field('Jour', `<input type="date" id="qpD" value="${today()}" max="${today()}">`, 'La photo est rangée à ce jour dans le Journal, l\'Album et la fiche de la culture.')}
    <div class="btns"><label class="btn main" style="margin:0;flex:1">Appareil photo<input type="file" accept="image/*" capture="environment" data-qphoto="1" hidden></label><label class="btn" style="margin:0;flex:1">Galerie<input type="file" accept="image/*" multiple data-qphoto="1" hidden></label></div>
    <div class="btns"><button class="btn" id="cancel" style="flex:1">Annuler</button></div>`, () => { $('#cancel').onclick = () => closeSheet(); });
}
function waterSheet() {
  const all = byDay(allEvents())[today()] || [];
  const run = runningC().map(c => ({ c, es: all.filter(e => e.c === c && (e.t === 'water' || e.t === 'fert')) })).filter(x => x.es.length);
  openSheet(`<h2>Arrosage d'aujourd'hui</h2><div class="card">${run.map(x => dayRows(x.es)).join('') || '<p class="mute">Rien de prévu aujourd\'hui.</p>'}</div>
    <div class="btns"><button class="btn" id="cancel" style="flex:1">Fermer</button></div>`, () => { $('#cancel').onclick = () => closeSheet(); });
}
// quitter une feuille puis changer d'écran (sinon le retour arrière annule le changement)
function goAfterSheet(h) { if (!sheetOpen) { location.hash = h; return; } addEventListener('popstate', () => setTimeout(() => { location.hash = h; }), { once: true }); closeSheet(); }

let agMode = 'mois';
const legend = () => `<div class="legend">${['start', 'flo', 'water', 'fert', 'cure', 'end', 'note'].map(x => `<span><i class="sq ${x}"></i>${{ start: 'Début', flo: 'Floraison', water: 'Arrosage', fert: 'Engrais', end: 'Fin', note: 'Action', cure: 'Curing' }[x]}</span>`).join('')}</div>`;
function vAgenda() {
  const ev = byDay(allEvents());
  const y = month.getFullYear(), m = month.getMonth();
  const first = new Date(y, m, 1), shift = (first.getDay() + 6) % 7;
  const start = new Date(y, m, 1 - shift);
  const t = today();
  let cells = '';
  for (let i = 0; i < 42; i++) {
    const d = new Date(start); d.setDate(start.getDate() + i);
    if (i === 35 && d.getMonth() !== m) break;
    const s = ds(d), es = (ev[s] || []).slice().sort((a, b) => ORDER[a.t] - ORDER[b.t]);
    const types = [...new Set(es.map(e => e.t))];
    cells += `<button class="day ${d.getMonth() !== m ? 'out' : ''} ${s === t ? 'today' : ''} ${s === selDay ? 'sel' : ''}" data-day="${s}">
      <span class="n">${d.getDate()}</span><span class="dots">${types.map(x => `<i class="sq ${x}"></i>`).join('')}</span></button>`;
  }
  const dayE = (ev[selDay] || []).slice().sort((a, b) => ORDER[a.t] - ORDER[b.t]);
  const seg = `<div class="aseg three" style="margin-bottom:12px">${[['mois', 'Mois'], ['semaine', 'Semaine'], ['liste', 'Liste']].map(([k, l]) => `<button data-agm="${k}" class="${agMode === k ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  if (agMode === 'semaine') {
    const st = addD(selDay, -((pd(selDay).getDay() + 6) % 7));
    return `${top('Agenda')}${seg}
    <div class="mnav"><button data-wk="-1" aria-label="Semaine précédente">‹</button><b>${fmt(st, { day: 'numeric', month: 'short' })} – ${fmt(addD(st, 6), { day: 'numeric', month: 'short', year: 'numeric' })}</b><button data-wk="1" aria-label="Semaine suivante">›</button></div>
    <div class="list swipe-wk">${[0, 1, 2, 3, 4, 5, 6].map(i => { const d = addD(st, i), es = (ev[d] || []).slice().sort((a, b) => ORDER[a.t] - ORDER[b.t]);
      return `<div class="card${d === t ? ' tcard' : ''}"><div class="row"><p class="grow" style="font-weight:600;text-transform:capitalize">${fmt(d, { weekday: 'long', day: 'numeric', month: 'long' })}</p><button class="pill" data-addday="${d}">+ Action</button></div>${es.length ? dayRows(es) : '<p class="mute small">Rien.</p>'}</div>`; }).join('')}</div>
    ${legend()}`;
  }
  if (agMode === 'liste') {
    const days = []; for (let i = 0; i < 30; i++) { const d = addD(t, i); if (ev[d]) days.push(d); }
    return `${top('Agenda')}${seg}<p class="mute small" style="margin-bottom:10px">Les 30 prochains jours, seulement ceux où il y a quelque chose.</p>
    ${days.length ? `<div class="list">${days.map(d => `<div class="card${d === t ? ' tcard' : ''}"><p style="font-weight:600;text-transform:capitalize;margin-bottom:4px">${d === t ? 'Aujourd\'hui' : fmt(d, { weekday: 'long', day: 'numeric', month: 'long' })}</p>${dayRows(ev[d].slice().sort((a, b) => ORDER[a.t] - ORDER[b.t]))}</div>`).join('')}</div>` : '<div class="empty">Rien de prévu dans les 30 prochains jours.</div>'}`;
  }
  return `${top('Agenda')}${seg}
  <div class="mnav"><button data-m="-1" aria-label="Mois précédent">‹</button><b>${first.toLocaleDateString('fr-CH', { month: 'long', year: 'numeric' })}</b><button data-m="1" aria-label="Mois suivant">›</button></div>
  <div class="cal">${['L', 'M', 'M', 'J', 'V', 'S', 'D'].map(x => `<div class="dow">${x}</div>`).join('')}${cells}</div>
  ${legend()}
  <p class="mute small" style="margin-top:6px">Glisse le calendrier vers la gauche ou la droite pour changer de mois.</p>
  <h2 style="text-transform:capitalize">${fmt(selDay, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
  <div class="card">${dayE.length ? dayRows(dayE) : '<p class="mute">Rien ce jour-là.</p>'}</div>
  <div class="btns"><button class="btn" id="addNote">Ajouter une action ce jour</button>${selDay !== t ? '<button class="btn" id="goToday">Aujourd\'hui</button>' : ''}</div>`;
}

// photo de fond d'une culture : celle choisie dans le Journal (« Mettre en fond du pavé »), sinon la plus récente
const coverOf = c => { const ph = PH.filter(p => p.cid === c.id).sort((a, b) => b.at - a.at); return ph.find(p => p.id === c.cover) || ph[0] || null; };
function vCultures() {
  const t = today();
  const list = S.cultures.slice().sort((a, b) => (b.start || '').localeCompare(a.start || ''));
  return `${top('Cultures')}
  ${list.length ? `<div class="list">${list.map(c => {
    const total = Math.max(1, diff(c.start, c.end || c.start)), day = diff(c.start, t);
    const pct = Math.min(100, Math.max(0, day / total * 100));
    const fp = c.flo ? Math.min(100, Math.max(0, diff(c.start, c.flo) / total * 100)) : null;
    let st;
    if (day < 0) st = `Commence dans ${-day} j`;
    else if (cut(c) && realEnd(c) <= t) st = 'Récoltée';
    else if (due(c)) st = `Jour ${day + 1} · à récolter`;
    else if (c.flo && t < c.flo) st = `Jour ${day + 1} · floraison dans ${diff(t, c.flo)} j`;
    else if (c.flo) st = `Jour ${day + 1} · floraison semaine ${Math.floor(diff(c.flo, t) / 7) + 1}`;
    else st = `Jour ${day + 1}`;
    const names = (c.seeds || []).map(r => { const s = S.seeds.find(x => x.id === r.id); return s ? esc(s.name) + (s.variety ? ' ' + esc(s.variety) : '') + ' ×' + esc(r.n) : null; }).filter(Boolean);
    const cov = coverOf(c);
    return `<a class="card${cov ? ' jcard has' : ''}" href="#culture-${esc(c.id)}" style="${cov ? '' : 'display:block;'}text-decoration:none;color:inherit${cov ? `;background-image:linear-gradient(180deg,rgba(0,0,0,.35),rgba(0,0,0,.85)),url(${purl(cov, true)})` : ''}">
      <div class="row"><b class="grow" style="font-size:20px">${esc(c.name)}</b>${hw(c) || (waterNow(c) ? `<span class="pill">Arrosage ${esc(waterNow(c))} j</span>` : '')}</div>
      ${names.length ? `<p class="small"><b>${seedCount(c)} graine${seedCount(c) > 1 ? 's' : ''}</b> <span class="mute">· ${names.join(', ')}</span></p>` : ''}
      <div class="bar"><i style="width:${pct}%"></i>${fp !== null ? `<u style="left:${fp}%"></u>` : ''}</div>
      <div class="row small"><span class="grow">${st}</span><span class="mute">${fmt(c.start, { day: 'numeric', month: 'short' })} → ${c.end ? fmt(cut(c) ? realEnd(c) : c.end, { day: 'numeric', month: 'short' }) : '?'}</span></div>
    </a>`;
  }).join('')}</div>` : `<div class="empty">Aucune culture pour l'instant.<br>Appuie sur + pour en créer une.</div>`}
  <button class="fab" id="addCult" aria-label="Nouvelle culture">+</button>`;
}

// durée de floraison d'une culture : moyenne de toutes ses graines (pondérée par le nombre), sinon la durée actuelle
function floDaysOf(c) {
  let sum = 0, cnt = 0;
  for (const r of c.seeds || []) { const sd = S.seeds.find(x => x.id === r.id), fd = sd ? num(sd.floDays) : 0, n = num(r.n) || 1; if (fd) { sum += fd * n; cnt += n; } }
  if (cnt) return { days: Math.round(sum / cnt), from: 'graines', cnt };
  if (c.flo && c.end && c.end > c.flo) return { days: diff(c.flo, c.end), from: 'actuelle' };
  return { days: null };
}
// prolonger : on choisit la nouvelle date de récolte, les arrosages vont jusque-là et la floraison ne bouge pas
function extSheet(c) {
  const t = today(), base = c.end > t ? c.end : t, dow = pd(t).getDay();
  const near = n => addD(t, ((n - dow + 7) % 7) || 7); // prochain samedi ou dimanche
  const pick = [near(6), near(0), addD(base, 7)].filter((d, i, a) => d > t && d !== c.end && a.indexOf(d) === i).sort();
  const draw = () => {
    const d = val('xDate');
    const add = d >= t && d ? eventsFor({ ...c, end: d }).filter(e => e.t === 'water' && e.d > c.end).map(e => fmt(e.d, { day: 'numeric', month: 'short' })) : [];
    $('#xInfo').innerHTML = !d ? '' : d < t ? '<span style="color:var(--red)">Cette date est déjà passée.</span>'
      : `Récolte : <b style="color:var(--green)">${fmt(d, { weekday: 'long', day: 'numeric', month: 'long' })}</b> <span class="mute">(avant : ${fmt(c.end, { day: 'numeric', month: 'short' })})</span><br>
        Durée totale : <b>${diff(c.start, d)} j</b><br>Arrosages ajoutés : <b>${add.length ? add.join(', ') : 'aucun'}</b>`;
    $('#sheetIn').querySelectorAll('[data-xd]').forEach(b => b.classList.toggle('main', b.dataset.xd === d));
  };
  openSheet(`<h2>Prolonger la culture</h2><p class="mute small" style="margin-bottom:12px">${esc(c.name)}</p>
    <div class="btns" style="margin:0 0 12px">${pick.map(d => `<button type="button" class="btn" data-xd="${d}" style="flex:1;padding:0 8px;text-transform:capitalize">${fmt(d)}</button>`).join('')}</div>
    ${field('Nouvelle date de récolte', `<input type="date" id="xDate" value="${esc(pick[0])}" min="${t}">`)}
    <div class="card small" id="xInfo"></div>
    <p class="hint" style="margin-top:10px">Ce jour-là, Sticky te redemandera de noter la récolte.</p>
    <div class="btns"><button class="btn main" id="xSave">Prolonger</button><button class="btn" id="cancel">Annuler</button></div>`, () => {
    draw();
    $('#xDate').oninput = $('#xDate').onchange = draw;
    $('#sheetIn').querySelectorAll('[data-xd]').forEach(b => b.onclick = e => { e.stopPropagation(); $('#xDate').value = b.dataset.xd; draw(); });
    $('#cancel').onclick = () => closeSheet();
    $('#xSave').onclick = () => {
      const d = val('xDate');
      if (!d) return toast('Choisis une date');
      if (d < t) return toast('Cette date est déjà passée');
      if (c.flo && d <= c.flo) return toast('La récolte doit être après le début de floraison');
      const u = snap('Date remise comme avant');
      c.end = d; c.ext = 1; // date choisie à la main : la moyenne des graines ne l'écrase plus
      save(); closeSheet(); render(); toast(`Récolte le ${fmt(d, { day: 'numeric', month: 'short' })}`, u);
    };
  });
}
// changer le début de floraison : la fin se recalcule toute seule
function floSheet(c) {
  const t = today(), k = floDaysOf(c);
  const draw = () => {
    const f = val('fDate'), end = f && k.days !== null ? addD(f, k.days) : '';
    $('#fInfo').innerHTML = !f ? '' : f < c.start ? '<span style="color:var(--red)">Avant le début de la culture : impossible.</span>'
      : `Croissance : <b>${diff(c.start, f)} j</b> <span class="mute">(avant : ${c.flo ? diff(c.start, c.flo) + ' j' : '—'})</span><br>
        Floraison : <b>${k.days ?? '?'} j</b> <span class="mute">${k.from === 'graines' ? `(moyenne de tes ${k.cnt} graines)` : k.from === 'actuelle' ? '(durée actuelle, aucune graine n\'a de durée)' : ''}</span><br>
        Nouvelle fin prévue : <b style="color:var(--green)">${end ? fmt(end, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }) : '—'}</b> <span class="mute">(avant : ${c.end ? fmt(c.end, { day: 'numeric', month: 'short' }) : '—'})</span>`;
  };
  openSheet(`<h2>Début de floraison</h2>
    <p class="mute small" style="margin-bottom:12px">${esc(c.name)} · actuellement le ${c.flo ? fmt(c.flo, { weekday: 'long', day: 'numeric', month: 'long' }) : '—'}</p>
    <div class="btns" style="margin:0 0 12px">${[-7, -3, -1, 1, 3, 7].map(n => `<button type="button" class="btn" data-fs="${n}" style="flex:1;padding:0 8px">${n > 0 ? '+' : '−'}${Math.abs(n)} j</button>`).join('')}</div>
    ${field('Nouvelle date', `<input type="date" id="fDate" value="${esc(c.flo || t)}" min="${esc(c.start)}">`)}
    <button type="button" class="btn" id="fToday" style="width:100%;margin:-4px 0 14px">Lancer la floraison aujourd'hui</button>
    <div class="card small" id="fInfo"></div>
    <p class="hint" style="margin-top:10px">Les engrais « semaines de floraison » suivent la nouvelle date. Ce qui est déjà coché reste dans l'historique.</p>
    <div class="btns"><button class="btn main" id="fSave">Enregistrer</button><button class="btn" id="cancel">Annuler</button></div>`, () => {
    draw();
    $('#fDate').oninput = $('#fDate').onchange = draw;
    $('#fToday').onclick = e => { e.stopPropagation(); $('#fDate').value = t; draw(); };
    $('#sheetIn').querySelectorAll('[data-fs]').forEach(b => b.onclick = e => { e.stopPropagation(); $('#fDate').value = addD(val('fDate') || c.flo || t, +b.dataset.fs); draw(); });
    $('#cancel').onclick = () => closeSheet();
    $('#fSave').onclick = () => {
      const f = val('fDate');
      if (!f) return toast('Choisis une date');
      if (f < c.start) return toast('Avant le début de la culture');
      if (k.days === null) return toast('Aucune durée de floraison connue : mets-la dans Graines');
      const u = snap('Dates remises comme avant');
      c.flo = f; c.end = addD(f, k.days); delete c.ext;
      save(); closeSheet(); render(); toast(`Floraison le ${fmt(f, { day: 'numeric', month: 'short' })} · fin le ${fmt(c.end, { day: 'numeric', month: 'short' })}`, u);
    };
  });
}

// fiche détaillée d'une culture (lecture) ; la modification passe par le bouton « Modifier »
function vCultureOne(id) {
  const c = S.cultures.find(x => x.id === id);
  if (!c) { setTimeout(() => location.replace('#cultures')); return ''; }
  const t = today(), du = durations(c), dn = diff(c.start, t) + 1;
  const tot = c.end ? Math.max(1, diff(c.start, c.end)) : null;
  const inFlo = c.flo && t >= c.flo, fin = realEnd(c) && realEnd(c) < t, avant = c.start > t;
  const phase = avant ? `Commence dans ${diff(t, c.start)} j` : fin ? state(c) : inFlo ? `Floraison · semaine ${Math.floor(diff(c.flo, t) / 7) + 1}` : `Croissance · jour ${dn}`;
  const col = fin ? 'var(--mute)' : inFlo ? 'var(--violet)' : 'var(--green)';
  const pct = tot ? Math.min(100, Math.max(0, (dn - 1) / tot * 100)) : 0;
  const fp = c.flo && tot ? Math.min(100, diff(c.start, c.flo) / tot * 100) : null;
  const left = c.end ? diff(t, c.end) : null;
  // graines regroupées par variété
  const vars = {};
  for (const r of c.seeds || []) { const nm = seedName(r.id); vars[nm] = (vars[nm] || 0) + num(r.n); }
  // prochaines tâches de cette culture (7 jours)
  const ev = byDay(allEvents().filter(e => e.c === c && e.d >= t && e.d <= addD(t, 7) && e.t !== 'start'));
  const days = Object.keys(ev).sort();
  const ph = PH.filter(p => p.cid === c.id).sort((a, b) => b.at - a.at);
  const cov = ph.find(p => p.id === c.cover) || ph[0];
  const ferts = S.ferts.filter(f => !(f.only && f.only.length) || f.only.includes(c.id));
  const jars = Object.entries(c.cure || {});
  return `${top(esc(c.name))}
  <div class="hero chero"${cov ? ` style="background-image:linear-gradient(180deg,rgba(0,0,0,.35),rgba(0,0,0,.9)),url(${purl(cov, true)});background-size:cover;background-position:center"` : ''}>
    <div class="row"><span class="small grow" style="color:${col};font-weight:700">${phase}</span>${hw(c) || `<span class="pill">${state(c)}</span>`}</div>
    ${avant ? '' : `<p style="font-size:44px;font-weight:750;line-height:1;margin:14px 0 2px;letter-spacing:-.02em">Jour ${fin ? du.total : dn}${tot ? `<span class="mute" style="font-size:20px;font-weight:600"> / ${tot}</span>` : ''}</p>`}
    <p class="mute small">${left === null ? 'Pas de date de fin' : fin ? 'Culture terminée le ' + fmt(realEnd(c), { day: 'numeric', month: 'long', year: 'numeric' }) : left > 0 ? `Récolte prévue dans ${left} j` : left === 0 ? 'Récolte prévue aujourd\'hui' : `Récolte en retard de ${-left} j`}</p>
    ${tot ? `<div class="prog" style="margin-top:14px"><i style="width:${pct}%;background:${col}"></i>${fp !== null ? `<s style="left:${fp}%"></s>` : ''}</div>
    <div class="row small mute"><span class="grow">${fmt(c.start, { day: 'numeric', month: 'short' })}</span>${c.flo ? `<span class="grow" style="text-align:center;color:var(--violet)">Flo ${fmt(c.flo, { day: 'numeric', month: 'short' })}</span>` : ''}<span>${fmt(c.end, { day: 'numeric', month: 'short' })}</span></div>` : ''}
    ${!locked(c) && !fin ? `<button class="btn floBtn" data-flo="${esc(c.id)}">${c.flo && c.flo <= t ? 'Corriger le début de floraison' : 'Changer le début de floraison'}</button>${c.flo && c.flo <= t && c.end ? `<button class="btn floBtn" data-ext="${esc(c.id)}">Prolonger la culture</button>` : ''}` : ''}
  </div>
  <div class="btns" style="margin-top:14px">${locked(c) ? `<button class="btn main" data-share="${esc(c.id)}" style="flex:1">Partager</button><button class="btn" data-redo="${esc(c.id)}" style="flex:1">Refaire</button>` : `<button class="btn main" data-cult="${esc(c.id)}" style="flex:1">Modifier</button>`}<a class="btn" href="#journal-${esc(c.id)}" style="flex:1">Journal</a>${c.start <= t ? `<button class="btn" data-harv="${esc(c.id)}" style="flex:1">Récolte</button>` : ''}</div>
  <div class="stats3" style="margin-top:14px">
    <div><span>Croissance</span><b>${jours(du.grow)}</b></div><div><span>Floraison</span><b>${jours(du.flo)}</b></div><div><span>Arrosage</span><b>tous les ${esc(waterNow(c))} j</b></div>
  </div>
  ${locked(c) ? m2Card(c) : ''}
  <h2>Graines <span class="mute small" style="font-weight:400">· ${seedCount(c)} plant${seedCount(c) > 1 ? 's' : ''}</span></h2>
  ${Object.keys(vars).length ? `<div class="card">${Object.entries(vars).map(([nm, n]) => { const pp = c.harvest && c.harvest.per ? (c.seeds || []).filter(r => seedName(r.id) === nm).reduce((a, r) => a + num(c.harvest.per[r.id]), 0) : 0;
    return `<div class="row" style="padding:5px 0"><span class="grow">${withType(nm)}</span>${pp ? `<span class="small" style="color:var(--green);margin-inline-end:10px">${nf(pp)} ${esc(c.harvest.unit || '')}</span>` : ''}<b>×${n}</b></div>`; }).join('')}</div>` : '<p class="mute">Aucune graine.</p>'}
  ${!fin ? `<h2>À venir</h2>${days.length ? `<div class="list">${days.map(d => `<div class="card"><p style="font-weight:600;text-transform:capitalize;margin-bottom:4px">${d === t ? 'Aujourd\'hui' : fmt(d, { weekday: 'long', day: 'numeric', month: 'long' })}</p>${dayRows(ev[d])}</div>`).join('')}</div>` : '<p class="mute">Rien dans les 7 prochains jours.</p>'}` : ''}
  ${ferts.length ? `<h2>Engrais</h2><div class="card small">${ferts.map(f => `<button data-fview="${esc(f.id)}" style="display:block;width:100%;text-align:start;padding:7px 0"><b>${esc(f.name)}</b><br><span class="mute">${fertLine(f)}</span></button>`).join('')}</div>` : ''}
  ${jars.length ? `<h2>Curing</h2><a class="card small" href="#curing" style="display:block;text-decoration:none;color:inherit">${jars.map(([sid, j]) => `<div class="row" style="padding:3px 0"><span class="grow">${esc(seedName(sid))}</span><span class="mute">${jarState(j)}${j.start ? ' · ' + opensTot(j) + ' ouverture' + (opensTot(j) > 1 ? 's' : '') : ''}</span></div>`).join('')}</a>` : ''}
  ${ph.length ? `<div class="row" style="margin:28px 0 12px"><h2 class="grow" style="margin:0">Photos <span class="mute small" style="font-weight:400">· ${ph.length}</span></h2><a class="pill" href="#journal-${esc(c.id)}" style="text-decoration:none">Tout voir</a></div>${thumbs(ph.slice(0, 6))}` : ''}
  ${c.notes ? `<h2>Notes</h2><div class="card">${esc(c.notes)}</div>` : ''}
  ${locked(c) ? `<p class="mute small" style="margin-top:28px">Culture terminée : elle n'est plus modifiable. La récolte et le curing restent modifiables.</p><div class="btns"><button class="btn danger" data-cdel="${esc(c.id)}">Supprimer la culture</button></div>` : ''}`;
}
// terminée = récolte notée et date de récolte passée (une culture en retard sur sa fin prévue reste modifiable)
const locked = c => !!(c.harvest && num(c.harvest.total) > 0 && (c.harvest.d || '') <= today());

// ---------- Image à partager (Instagram, messages) ----------
async function shareCard(c) {
  const W = 1080, H = 1350, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d'), F = 'system-ui,-apple-system,"Segoe UI",Roboto,sans-serif';
  const img = src => new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = src; });
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  const ph = PH.filter(p => p.cid === c.id).sort((a, b) => b.at - a.at), cov = ph.find(p => p.id === c.cover) || ph[0];
  if (cov) { try { const i = await img(purl(cov, true)), k = Math.max(W / i.width, H / i.height); g.drawImage(i, (W - i.width * k) / 2, (H - i.height * k) / 2, i.width * k, i.height * k); } catch (e) {} }
  let gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, cov ? 'rgba(0,0,0,.6)' : '#0b0b0b'); gr.addColorStop(.25, cov ? 'rgba(0,0,0,.3)' : '#090909'); gr.addColorStop(.5, 'rgba(0,0,0,.82)'); gr.addColorStop(1, 'rgba(0,0,0,.96)');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  if (!cov) { gr = g.createRadialGradient(W, 0, 0, W, 0, 900); gr.addColorStop(0, 'rgba(95,211,141,.22)'); gr.addColorStop(1, 'rgba(95,211,141,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, H); }
  // logo
  try { const r = await img('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(ICO.robot.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" '))); g.fillStyle = '#000'; rr(g, 72, 72, 104, 104, 30); g.fill(); g.drawImage(r, 76, 76, 96, 96); } catch (e) {}
  g.fillStyle = '#f4f4f4'; g.font = `800 30px ${F}`; g.letterSpacing = '10px'; g.fillText('STICKY', 204, 136); g.letterSpacing = '0px';
  const h = c.harvest, u = h.unit || 'g', du = durations(c), n = seedCount(c), tot = num(h.total);
  const vars = {}; for (const r of c.seeds || []) { const nm = seedName(r.id); vars[nm] = (vars[nm] || 0) + num(r.n); }
  let y = H - 730;
  g.fillStyle = '#f4f4f4'; g.font = `750 84px ${F}`; y = wrap(g, c.name, 72, y, W - 144, 92, 2);
  g.fillStyle = '#b5b5b5'; g.font = `500 34px ${F}`;
  g.fillText(`${fmt(c.start, { day: 'numeric', month: 'short', year: 'numeric' })}  →  ${fmt(realEnd(c), { day: 'numeric', month: 'short', year: 'numeric' })}`, 72, y + 8);
  y += 110;
  g.fillStyle = '#5fd38d'; g.font = `800 150px ${F}`; const big = nf(tot); g.fillText(big, 66, y + 90);
  const bw = g.measureText(big).width; g.font = `700 60px ${F}`; g.fillText(u, 66 + bw + 18, y + 90);
  y += 150;
  const box = (x, lab, v) => { g.fillStyle = 'rgba(255,255,255,.08)'; rr(g, x, y, 296, 132, 28); g.fill(); g.fillStyle = '#9a9a9a'; g.font = `500 28px ${F}`; g.fillText(lab, x + 28, y + 48); g.fillStyle = '#f4f4f4'; g.font = `750 44px ${F}`; g.fillText(v, x + 28, y + 104); };
  box(72, 'Durée', du.total + ' j'); box(392, 'Plants', String(n)); box(712, 'Par plant', nf(tot / Math.max(1, n)) + ' ' + u);
  y += 200;
  g.fillStyle = '#d8d8d8'; g.font = `500 34px ${F}`;
  const vtxt = Object.entries(vars).map(([nm, k]) => `${nm} ×${k}`).join('  ·  ');
  y = wrap(g, vtxt, 72, y, W - 144, 46, 2);
  g.fillStyle = '#8d8d8d'; g.font = `500 28px ${F}`;
  g.fillText(`Croissance ${du.grow ?? '—'} j · Floraison ${du.flo ?? '—'} j`, 72, H - 64);
  const blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.92));
  const name = `${safeName(c.name)}-sticky.jpg`, file = new File([blob], name, { type: 'image/jpeg' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
  }
  dlBlob(name, blob); toast('Image enregistrée dans les téléchargements');
}
function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function wrap(g, txt, x, y, maxW, lh, maxL) {
  const words = String(txt).split(' '); let line = '', n = 0;
  for (let i = 0; i < words.length; i++) {
    const test = line ? line + ' ' + words[i] : words[i];
    if (g.measureText(test).width > maxW && line) { if (++n >= maxL) { line += '…'; break; } g.fillText(line, x, y); y += lh; line = words[i]; } else line = test;
  }
  g.fillText(line, x, y); return y + lh;
}

const everyTxt = n => +n > 1 ? '1 arrosage sur ' + (+n) : 'chaque arrosage';
// résumé d'un engrais en une ligne ; toutes les règles restent enregistrées et visibles dans sa fiche
function fertLine(f) {
  const rs = (f.rules || []).filter(r => parseWeeks(r.weeks).length).map(r => ({ ...r, w: parseWeeks(r.weeks) })).sort((a, b) => (a.phase === 'flo') - (b.phase === 'flo') || a.w[0] - b.w[0]);
  if (!rs.length) return 'Pas mis automatiquement dans l\'agenda';
  const ph = (p, l) => { const w = [...new Set(rs.filter(r => (r.phase === 'flo') === p).flatMap(r => r.w))].sort((a, b) => a - b); return w.length ? `${l} ${weeksTxt(w)}` : ''; };
  const ds = rs.map(r => num(r.dose)), up = ds.every((d, i) => !i || d >= ds[i - 1]), dn = ds.every((d, i) => !i || d <= ds[i - 1]), a = ds[0], z = ds[ds.length - 1];
  const dose = ds.some(d => !d) ? 'dose ?' : (a === z && up ? nf(a) : up || dn ? `${nf(a)} → ${nf(z)}` : `${nf(Math.min(...ds))} à ${nf(Math.max(...ds))}`) + ' ' + doseU(f);
  const ns = [...new Set(rs.map(r => Math.max(1, +r.n || 1)))];
  return esc([ph(false, 'Croiss.'), ph(true, 'Flo')].filter(Boolean).join(', ') + ' · ' + dose + ' · ' + (ns.length > 1 ? 'rythme variable' : ns[0] > 1 ? '1 sur ' + ns[0] : 'à chaque fois'));
}
function fertView(f) {
  const only = (f.only || []).map(id => S.cultures.find(c => c.id === id)).filter(Boolean).map(c => esc(c.name));
  const block = (p, l) => { const rs = (f.rules || []).filter(r => (r.phase === 'flo') === p).map(r => ({ ...r, w: parseWeeks(r.weeks) })).sort((a, b) => (a.w[0] || 0) - (b.w[0] || 0));
    return rs.length ? `<h2>${l}</h2><div class="card">${rs.map(r => `<div class="row" style="padding:6px 0"><span class="grow">Sem. ${esc(weeksTxt(r.w))}<br><span class="small mute">${everyTxt(r.n)}</span></span><b>${num(r.dose) ? esc(nf(num(r.dose)) + ' ' + doseU(f)) : 'dose ?'}</b></div>`).join('')}</div>` : ''; };
  openSheet(`<h2>${esc(f.name)}</h2><p class="mute small">${only.length ? 'Pour : ' + only.join(', ') : 'Pour toutes les cultures'}</p>
    ${block(false, 'Croissance') + block(true, 'Floraison') || '<p class="mute" style="margin-top:12px">Pas mis automatiquement dans l\'agenda.</p>'}
    <div class="btns"><button class="btn main" id="fvEdit">Modifier</button><button class="btn" id="cancel">Fermer</button></div>`, () => {
    $('#cancel').onclick = () => closeSheet(); $('#fvEdit').onclick = () => closeAnd(() => fertForm(f));
  });
}
function stockList(kind) {
  const arr = kind === 'seed' ? byAge() : S.ferts;
  if (!arr.length) return `<div class="empty">Rien en stock pour l'instant.<br>Appuie sur + pour ajouter ${kind === 'seed' ? 'des graines' : 'un engrais'}.</div>`;
  return `<div class="list">${arr.map(x => {
    let sub = '';
    if (kind === 'seed') sub = [x.variety, x.type, num(x.year) ? 'achat ' + num(x.year) : '', num(x.floDays) ? 'floraison ' + num(x.floDays) + ' j' : 'floraison : durée non renseignée', x.notes].filter(Boolean).map(esc).join(' · ');
    else sub = fertLine(x);
    const low = num(x.qty) <= 0;
    return `<div class="card"><div class="row">
      <button class="grow" ${kind === 'fert' ? `data-fview="${esc(x.id)}"` : `data-edit="${kind}:${esc(x.id)}"`} style="text-align:start"><b style="font-size:18px">${esc(x.name)}</b><br><span class="mute small">${sub}</span></button>
      ${kind === 'fert' ? '' : `<div class="qty"><button data-q="${kind}:${esc(x.id)}:-1" aria-label="Moins">−</button><b style="${low ? 'color:var(--red)' : ''}">${esc(x.qty)}<br><span class="mute" style="font-size:12px;font-weight:400">${esc(x.unit || (kind === 'seed' ? 'graines' : ''))}</span></b><button data-q="${kind}:${esc(x.id)}:1" aria-label="Plus">+</button></div>`}
    </div></div>`;
  }).join('')}</div>`;
}
const vGraines = () => `${top('Graines')}${seedBanner()}<p class="mute small" style="margin-bottom:14px">Total : <b style="color:var(--ink)">${seedTotal()} graines</b>, toutes variétés. Alerte quand il repasse sous ${seedLimit()} (réglable).</p>${stockList('seed')}<button class="fab" id="addSeed" aria-label="Ajouter des graines">+</button>`;
const vEngrais = () => `${top('Engrais')}<p class="mute small" style="margin-bottom:14px">Sur chaque ligne : les semaines, la dose, et 1 arrosage sur combien. Touche un engrais pour le détail semaine par semaine.</p>${stockList('fert')}<button class="fab" id="addFert" aria-label="Ajouter un engrais">+</button>`;

function vReglages() {
  return `${top('Réglages')}
  <div class="tiles"><a class="tile wide" href="#apparence" style="--glow:#ff8fcf"><div class="tic"><svg viewBox="0 0 48 48" fill="none" stroke="#f4f4f4" stroke-width="3"><path d="M24 6a18 18 0 1 0 0 36c4 0 4-3 3-5-2-4 1-7 5-7h4c4 0 6-3 6-7C42 13 34 6 24 6z"/><g stroke="none"><circle cx="15" cy="22" r="3" fill="#5fd38d"/><circle cx="22" cy="14" r="3" fill="#f2c94c"/><circle cx="32" cy="16" r="3" fill="#ff8fcf"/></g></svg></div><div><b>Apparence</b><span>Couleurs, onglets, fonds d'écran, écran de code</span></div><i class="go">›</i></a></div>
  <h2>Pour une nouvelle culture</h2>
  <div class="card">
    <label style="margin:0"><span>Arrosage proposé tous les (jours, 0 = aucun)</span><input type="number" inputmode="numeric" id="sWater" value="${esc(S.set.water)}"></label>
    <p class="hint" style="margin:8px 0 0">Les durées de croissance et de floraison se règlent dans chaque culture : la floraison se calcule toute seule d'après les graines choisies.</p>
  </div>
  <h2>Jarvis</h2>
  <div class="card"><p class="small mute">Envoie à ton panneau de contrôle le planning complet des cultures en cours, par un mail à toi-même. À refaire quand tu changes une date, l'arrosage ou un engrais.</p>
    <p class="small" style="margin-top:8px">Dernier envoi : <b>${dayTxt(S.set.lastJarvis)}</b></p>
    <div class="btns"><button class="btn" id="jarvis" style="flex:1">Envoyer à Jarvis</button></div></div>
  <h2>Copie de secours</h2>
  <div class="card"><p class="small mute">Tout est enregistré dans le téléphone, nulle part ailleurs. Si tu effaces les données de Chrome pour l'appli ou changes de téléphone, tout part. Fais souvent une copie légère, et de temps en temps une complète avec les photos.</p>
    <p class="small" style="margin-top:8px">Dernière légère : <b>${dayTxt(S.set.lastLight)}</b><br>Dernière complète : <b>${dayTxt(S.set.lastBackup)}</b></p>
    <p class="hint" style="margin:6px 0 0">Rappel sur l'accueil après 30 jours sans copie, ou 90 jours sans copie complète si tu as des photos.</p>
    <div class="btns"><button class="btn" id="exp">Faire une copie</button><button class="btn" id="imp">Restaurer une copie</button></div>
    <p class="hint" style="margin:8px 0 0">Version de l'appli : ${APP_V}</p></div>
  <h2>Code d'accès</h2>
  <div class="card"><p class="small mute">Une fois le code tapé, il n'est plus demandé pendant le délai choisi ci-dessous, même si tu rafraîchis ou quittes l'appli. Il ne chiffre pas les données : c'est un verrou d'écran, pas un coffre-fort.</p>
    <label style="margin:12px 0 0"><span>Redemander le code</span><select id="sLock">${[[0, 'À chaque fois (rafraîchir ou revenir dans l\'appli)'], [1, 'Après 1 minute'], [5, 'Après 5 minutes'], [15, 'Après 15 minutes'], [30, 'Après 30 minutes'], [60, 'Après 1 heure']].map(([v, l]) => `<option value="${v}" ${lockMin() === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <p class="hint" style="margin:6px 0 0">Compté depuis le moment où tu as tapé le code. Pendant ce temps, quelqu'un qui prend ton téléphone déverrouillé entre dans l'appli sans code.</p>
    <div class="btns"><button class="btn" id="chCode">Changer le code</button><button class="btn" id="chRecov">Changer la question de secours</button></div>
    <div id="bioBox" class="btns">${lockData && lockData.bio ? '<span class="pill">Empreinte activée</span><button class="btn" id="bioOff">Désactiver l\'empreinte</button>' : ''}</div>
    <p class="hint" id="bioHint" style="margin:8px 0 0"></p></div>
  <h2>Rendement au m²</h2>
  <div class="card">
    <div class="two"><label><span>Surface d'une culture (m²)</span><input type="number" inputmode="decimal" step="0.1" id="sArea" value="${esc(AREA())}"></label><label><span>Objectif (g/m²)</span><input type="number" inputmode="numeric" id="sGoal" value="${esc(GOAL())}"></label></div>
    <label style="margin:0"><span>Ramené à (jours de culture, début → récolte)</span><input type="number" inputmode="numeric" id="sRefD" value="${esc(REFD())}"></label>
    <p class="hint" style="margin:8px 0 0">Calcul : poids ÷ surface × ${REFD()} ÷ jours. Exemple : 600 g en 130 j donne ${nf(600 * REFD() / 130)} g/m².</p>
  </div>
  <h2>Alerte stock de graines</h2>
  <div class="card"><label style="margin:0"><span>M'avertir quand le total repasse sous</span><input type="number" inputmode="numeric" id="sSeedMin" value="${esc(seedLimit())}"></label>
    <p class="hint" style="margin:8px 0 0">L'alerte s'active une fois que le total a dépassé ce seuil. Un bandeau rouge s'affiche alors sur l'accueil.</p></div>
  <h2>Agenda du téléphone</h2>
  <div class="card"><p class="small mute">Sticky te rappelle quoi faire quand tu l'ouvres. Pour une alarme même appli fermée, envoie les tâches des 60 prochains jours dans l'agenda du téléphone : un rendez-vous par jour, à l'heure choisie, avec les arrosages et les doses d'engrais. Si tu changes le planning, renvoie-le.</p>
    <label style="margin-top:12px"><span>Heure du rappel</span><input type="time" id="icsH" value="${esc(S.set.icsH || '18:00')}"></label>
    <div class="btns" style="margin-top:0"><button class="btn" id="ics">Envoyer vers l'agenda du téléphone</button></div></div>
  ${deferredInstall ? `<div class="btns"><button class="btn main" id="install">Installer l'appli sur le téléphone</button></div>` : ''}`;
}

// ---------- Photos (gardées dans le téléphone, base IndexedDB) ----------
const DB = (() => {
  let p;
  const open = () => p || (p = new Promise((res, rej) => {
    const r = indexedDB.open('mes-cultures', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('photos', { keyPath: 'id' });
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  }));
  const tx = (mode, fn) => open().then(db => new Promise((res, rej) => {
    const t = db.transaction('photos', mode), req = fn(t.objectStore('photos'));
    t.oncomplete = () => res(req && req.result); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
  }));
  return { put: o => tx('readwrite', s => s.put(o)), del: id => tx('readwrite', s => s.delete(id)), all: () => tx('readonly', s => s.getAll()), clear: () => tx('readwrite', s => s.clear()),
    // tout remplacer d'un coup : si une seule photo refuse d'entrer, la base revient toute seule comme avant
    replace: list => open().then(db => new Promise((res, rej) => {
      const t = db.transaction('photos', 'readwrite'), s = t.objectStore('photos');
      t.oncomplete = () => res(); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error || new Error('écriture annulée'));
      try { s.clear(); list.forEach(p => s.put(p)); } catch (e) { t.abort(); rej(e); }
    })) };
})();
let PH = []; // métadonnées + images en mémoire
const URLS = {};
const purl = (p, big) => { const k = p.id + (big ? 'b' : 't'); return URLS[k] || (URLS[k] = URL.createObjectURL(big ? p.blob : (p.thumb || p.blob))); };
function loadPhotos() { return DB.all().then(a => { PH = a || []; render(); }).catch(() => {}); }
async function shrink(file, max) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise(r => c.toBlob(r, 'image/jpeg', 0.82));
}
async function addPhotos(cid, files, day) {
  let n = 0; const bad = [];
  for (const f of files) {
    try {
      const when = day ? new Date(pd(day).getTime() + (Date.now() - pd(today()).getTime()) + n) : f.lastModified ? new Date(f.lastModified) : new Date();
      const rec = { id: uid(), cid, d: day || ds(when), at: when.getTime(), blob: await shrink(f, 1800), thumb: await shrink(f, 420), text: '' };
      await DB.put(rec); PH.push(rec); n++;
    } catch (e) { bad.push(f); }
  }
  render(); const cc = S.cultures.find(x => x.id === cid); toast(n ? `${n} photo${n > 1 ? 's' : ''} ajoutée${n > 1 ? 's' : ''}${bad.length ? `, ${bad.length} illisible${bad.length > 1 ? 's' : ''}` : cc ? ' à ' + cc.name : ''}` : 'Photo impossible à lire');
  return bad; // celles qui n'ont pas pu être ajoutées
}

// ---------- « Partager » de la Galerie vers Sticky ----------
// sw.js range les photos reçues dans le cache « sticky-partage » ; elles y restent tant qu'elles ne sont pas ajoutées ou refusées.
const SHARE = 'sticky-partage';
let shared = [], shareCid = '', shareUrls = [];
async function loadShared() {
  try {
    const c = await caches.open(SHARE), out = [];
    for (const k of await c.keys()) { const r = await c.match(k), b = await r.blob(); out.push(new File([b], 'photo', { type: b.type, lastModified: +r.headers.get('x-date') || Date.now() })); }
    if (out.length) shared = out;
  } catch (e) {}
  if (shared.length && route() !== 'partage') location.hash = 'partage'; else if (route() === 'partage') render();
}
async function clearShared() { shared = []; shareUrls.forEach(u => URL.revokeObjectURL(u)); shareUrls = []; try { await caches.delete(SHARE); } catch (e) {} }
function vPartage() {
  const list = cultSort().filter(c => c.start <= today()), run = runningC(), n = shared.length;
  if (!n) return `${top('Photos reçues')}<div class="empty">Aucune photo en attente.<br>Dans la Galerie : Partager, puis Sticky.</div>`;
  if (!list.length) return `${top('Photos reçues')}<div class="empty">${n} photo${n > 1 ? 's' : ''} en attente. Crée d'abord une culture pour les ranger.</div><div class="btns"><a class="btn main" href="#cultures" style="flex:1">Voir les cultures</a><button class="btn" id="shNo" style="flex:1">Ne pas les ajouter</button></div>`;
  if (!list.some(c => c.id === shareCid)) shareCid = (run[run.length - 1] || list[0]).id;
  shareUrls.forEach(u => URL.revokeObjectURL(u)); shareUrls = shared.slice(0, 6).map(f => URL.createObjectURL(f));
  return `${top('Photos reçues')}<p class="mute" style="margin-bottom:10px">${n} photo${n > 1 ? 's' : ''} de la Galerie</p>
    <div class="grid3">${shareUrls.map(u => `<img src="${u}" alt="Photo reçue">`).join('')}</div>${n > 6 ? `<p class="mute small" style="margin-top:6px">et ${n - 6} de plus</p>` : ''}
    <h2>Dans quelle culture ?</h2><div class="list">${list.map(c => `<button class="card row pick" data-shc="${esc(c.id)}" aria-pressed="${c.id === shareCid}"><span class="chk">${c.id === shareCid ? '✓' : ''}</span><b class="grow">${esc(c.name)}</b><span class="mute small">${state(c)}</span></button>`).join('')}</div>
    <div style="margin-top:18px">${field('Jour', `<input type="date" id="shD" value="${today()}" max="${today()}">`)}</div>
    <div class="btns" style="margin-top:0"><button class="btn main" id="shOk" style="flex:1 1 100%">Ajouter ${n > 1 ? `les ${n} photos` : 'la photo'}</button><button class="btn" id="shNo" style="flex:1 1 100%">Ne pas ${n > 1 ? 'les' : 'l\''} ajouter</button></div>
    <p class="hint" style="margin-top:12px">Les photos restent aussi dans ta Galerie.</p>`;
}

// ---------- Durées et résultats d'une culture ----------
const hw = c => c.harvest && num(c.harvest.total) > 0 ? `<b style="color:var(--green);font-size:20px;white-space:nowrap">${nf(num(c.harvest.total))} <span style="font-size:13px">${esc(c.harvest.unit || '')}</span></b>` : '';
const cut = c => !!(c && c.harvest && num(c.harvest.total) > 0);
// date prévue arrivée, récolte pas encore notée : la culture reste en cours jusqu'à la réponse
const due = c => !cut(c) && !!c.end && c.end <= today();
const realEnd = c => (cut(c) && c.harvest.d) || (due(c) ? today() : c.end || '');
function durations(c) {
  const e = realEnd(c), t = today(), stop = e && e <= t ? e : t;
  const grow = c.flo ? diff(c.start, c.flo < stop ? c.flo : stop) : null;
  const flo = c.flo && stop > c.flo ? diff(c.flo, stop) : null;
  return { grow, flo, total: diff(c.start, stop), finished: cut(c) && e <= t, harvested: !!(c.harvest && num(c.harvest.total) > 0) };
}
const jours = n => n === null || n === undefined ? '—' : `${n} j${n >= 14 ? ' <span class="mute">(' + (Math.round(n / 7 * 10) / 10).toString().replace('.', ',') + ' sem.)</span>' : ''}`;
const nf = n => (Math.round(n * 10) / 10).toLocaleString('fr-CH');
const byAge = () => S.seeds.slice().sort((a, b) => (num(a.year) || 9999) - (num(b.year) || 9999) || a.name.localeCompare(b.name));
const TYPES = ['Indica', 'Sativa', 'Hybride'];
// type de la variété (Indica / Sativa / Hybride), d'après un sachet qui porte ce nom
const typeOfName = nm => { const s = S.seeds.find(x => (x.name + (x.variety ? ' ' + x.variety : '')) === nm && x.type); return s ? s.type : ''; };
const withType = nm => { const t = typeOfName(nm); return esc(nm) + (t ? ` <span class="mute" style="font-weight:400">(${esc(t)})</span>` : ''); };
const seedName = id => { const s = S.seeds.find(x => x.id === id); return s ? s.name + (s.variety ? ' ' + s.variety : '') : 'Graine supprimée'; };
const cultSort = () => S.cultures.slice().sort((a, b) => (b.start || '').localeCompare(a.start || ''));
const state = c => { const t = today(); if (c.start > t) return 'À venir'; if (due(c)) return 'À récolter'; return cut(c) && realEnd(c) <= t ? 'Récoltée' : 'En cours'; };

// ---------- Journal ----------
function vJournal() {
  const list = cultSort();
  return `${top('Journal')}
  <p class="mute small" style="margin-bottom:14px">Choisis une culture pour revoir tout ce qui s'est passé, jour par jour.</p>
  ${S.cultures.length ? `<div class="btns" style="margin:0 0 14px"><button class="btn main" data-qphoto-open="" style="flex:1">${ICO.cam} Ajouter une photo</button><button class="btn" data-qact="1" style="flex:1">+ Action</button></div>` : ''}
  ${list.length ? `<div class="list">${list.map(c => {
    const ph = PH.filter(p => p.cid === c.id).sort((a, b) => b.at - a.at);
    const cov = ph.find(p => p.id === c.cover) || ph[0], du = durations(c);
    return `<a class="card jcard${cov ? ' has' : ''}" href="#journal-${esc(c.id)}"${cov ? ` style="background-image:linear-gradient(180deg,rgba(0,0,0,.25),rgba(0,0,0,.82)),url(${purl(cov, true)})"` : ''}>
      <div class="row"><b class="grow" style="font-size:22px">${esc(c.name)}</b>${hw(c) || `<span class="pill">${state(c)}</span>`}</div>
      <p class="small jsub">${du.total} j${du.finished ? '' : ' (en cours)'} · ${ph.length} photo${ph.length > 1 ? 's' : ''} · ${fmt(c.start, { day: 'numeric', month: 'short', year: 'numeric' })}</p>
    </a>`;
  }).join('')}</div>` : `<div class="empty">Pas encore de culture.<br>Crée-en une dans Cultures.</div>`}`;
}

function vJournalOne(id) {
  const c = S.cultures.find(x => x.id === id);
  if (!c) return `${top('Journal')}<div class="empty">Cette culture n'existe plus.</div>`;
  const items = [];
  const add = (d, h, kind) => items.push({ d, h, kind });
  for (const e of allEvents().filter(x => x.c === c && x.t !== 'note')) {
    if (e.t === 'start' || e.t === 'flo') { if (e.d <= today()) add(e.d, `<span class="sq ${e.t}"></span>${LABEL[e.t]}`, 0); }
    else if (e.t === 'end') { if (!c.harvest && e.d <= today()) add(e.d, `<span class="sq end"></span>Fin prévue`, 0); }
    else if (S.done[keyOf(e)]) add(e.d, `<span class="sq ${e.t}"></span>${e.t === 'water' ? 'Arrosé' : esc(e.f.name) + '<b>' + esc(doseTxt(e)) + '</b>' + (e.w ? ` <span class="mute">sem. ${e.w} ${e.ph === 'flo' ? 'flo' : 'croissance'}</span>` : '')}`, 1);
  }
  for (const n of S.notes.filter(n => n.cid === c.id)) add(n.d, `<span class="sq note"></span><span>${noteTitle(n)} <button class="pill" data-note="${esc(n.id)}">Modifier</button></span>`, 2);
  for (const [sid, j] of Object.entries(c.cure || {})) {
    for (const [d, n] of Object.entries(j.opens || {})) if (num(n) > 0) add(d, `<span class="sq cure"></span>Bocal ${esc(seedName(sid))} ouvert ${num(n)}×`, 3);
    if (j.start) add(j.start, `<span class="sq cure"></span>Début de cure · ${esc(seedName(sid))}`, 3);
    if (j.end && j.end <= today()) add(j.end, `<span class="sq cure"></span>Fin de cure · ${esc(seedName(sid))} <span class="mute">(${diff(j.start, j.end)} j, ${opensTot(j)} ouvertures)</span>`, 3);
  }
  if (c.harvest && c.harvest.d) add(c.harvest.d, `<span class="sq end"></span>Récolte : <b>${esc(c.harvest.total)} ${esc(c.harvest.unit || '')}</b>`, 3);
  const ph = PH.filter(p => p.cid === c.id);
  const days = [...new Set(items.map(i => i.d).concat(ph.map(p => p.d)))].sort();
  const du = durations(c);
  return `${top(esc(c.name))}
  ${hw(c) ? `<p style="margin:-2px 0 12px">Récolte : ${hw(c)}</p>` : ''}
  <div class="stats3">
    <div><span>Croissance</span><b>${jours(du.grow)}</b></div><div><span>Floraison</span><b>${jours(du.flo)}</b></div><div><span>Total</span><b>${jours(du.total)}</b></div>
  </div>
  <div class="btns" style="margin-top:14px">
    <label class="btn main" style="margin:0;flex:1">Photo<input type="file" accept="image/*" capture="environment" data-photo="${esc(c.id)}" hidden></label>
    <button class="btn" data-addact="${esc(c.id)}" style="flex:1">Action</button>
    <label class="btn" style="margin:0;flex:1">Galerie<input type="file" accept="image/*" multiple data-photo="${esc(c.id)}" hidden></label>
  </div>
  <h2>Récap</h2>
  ${days.length ? `<div class="tline">${days.map(d => {
    const its = items.filter(i => i.d === d).sort((a, b) => a.kind - b.kind);
    const ps = ph.filter(p => p.d === d).sort((a, b) => a.at - b.at);
    return `<div class="tday"><p class="tdate"><b style="text-transform:capitalize">${fmt(d, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' })}</b> <span class="mute">· jour ${diff(c.start, d) + 1}</span></p>
      ${its.map(i => `<p class="titem">${i.h}</p>`).join('')}
      ${ps.length ? `<div class="grid3">${ps.map(p => `<button data-ph="${esc(p.id)}"><img src="${purl(p)}" alt="Photo du ${esc(p.d)}"></button>`).join('')}</div>` : ''}
    </div>`;
  }).join('')}</div>` : '<p class="mute">Rien encore. Les arrosages et engrais cochés dans l\'agenda, les notes et les photos apparaissent ici.</p>'}`;
}

function photoView(id) {
  const p = PH.find(x => x.id === id); if (!p) return;
  openSheet(`<img src="${purl(p, true)}" alt="" style="width:100%;border-radius:16px;display:block;margin-bottom:14px">
    ${field('Date de la photo', `<input type="date" id="pDay" value="${esc(p.d)}">`)}
    ${field('Commentaire', `<input id="pText" value="${esc(p.text || '')}" placeholder="Ex. premières fleurs">`)}
    <div class="btns"><button class="btn main" id="pSave">Enregistrer</button><button class="btn" id="cancel">Fermer</button><button class="btn" id="pCover">Mettre en fond du pavé</button><button class="btn" id="pDl">Récupérer la photo</button><button class="btn danger" id="pDel">Supprimer</button></div>`,
    () => {
      $('#pCover').onclick = () => { const c = S.cultures.find(x => x.id === p.cid); if (c) { c.cover = p.id; save(); closeSheet(); render(); toast('Photo de fond choisie'); } };
      $('#pDl').onclick = () => dlBlob(`${p.d}_${safeName(cname(p.cid))}.jpg`, p.blob);
      $('#pSave').onclick = () => { p.d = val('pDay') || p.d; p.text = val('pText'); DB.put(p).then(() => { closeSheet(); render(); toast('Enregistré'); }).catch(() => toast('Échec de l\'enregistrement')); };
      $('#cancel').onclick = () => closeSheet();
      $('#pDel').onclick = () => askDelete('cette photo', () => { DB.del(p.id); PH = PH.filter(x => x !== p); });
    });
}

// ---------- Recherche ----------
let lastQ = '';
function vSearch() {
  return `${top('Recherche')}
  <input id="q" type="search" placeholder="Variété, note, action, culture…" value="${esc(lastQ)}" autocomplete="off" style="margin-bottom:14px">
  <div id="qRes">${searchRes(lastQ)}</div>`;
}
function searchRes(q) {
  const n = norm(q); if (n.length < 2) return '<p class="mute small">Tape au moins 2 lettres. On cherche dans les cultures, graines, notes, actions, récoltes et bocaux.</p>';
  const hit = (...t) => t.some(x => norm(x).includes(n)), R = [];
  for (const c of S.cultures) {
    if (hit(c.name, c.notes, ...(c.seeds || []).map(r => seedName(r.id)))) R.push([`#culture-${c.id}`, 'Culture', c.name, (c.seeds || []).map(r => seedName(r.id)).join(', ')]);
    if (c.harvest && hit(c.harvest.notes)) R.push([`#recolte-${c.id}`, 'Récolte', c.name, c.harvest.notes]);
    for (const [sid, j] of Object.entries(c.cure || {})) if (hit(j.notes)) R.push([`#bocal-${c.id}~${sid}`, 'Bocal', seedName(sid) + ' · ' + c.name, j.notes]);
  }
  for (const x of S.seeds) if (hit(x.name, x.variety, x.notes, x.type)) R.push(['#graines', 'Graines', x.name + (x.variety ? ' ' + x.variety : ''), [x.type, x.year, x.notes].filter(Boolean).join(' · ')]);
  for (const m of S.memos || []) if (hit(m.title, m.text)) R.push([null, 'Note', m.title || 'Sans titre', m.text, m.id]);
  for (const a of S.notes) if (hit(a.text, a.kind)) { const c = S.cultures.find(x => x.id === a.cid); R.push([c ? `#journal-${c.id}` : '#agenda', a.kind || 'Action', a.text, fmt(a.d, { day: 'numeric', month: 'short', year: 'numeric' }) + (c ? ' · ' + c.name : '')]); }
  for (const f of S.ferts) if (hit(f.name)) R.push(['#engrais', 'Engrais', f.name, '']);
  if (!R.length) return '<p class="mute">Rien trouvé.</p>';
  return `<p class="mute small" style="margin-bottom:8px">${R.length} résultat${R.length > 1 ? 's' : ''}</p><div class="list">${R.slice(0, 60).map(([h, k, t, sub, mid]) => `<${h ? `a href="${esc(h)}"` : `button data-memo="${esc(mid)}"`} class="card" style="display:block;text-align:start;width:100%;text-decoration:none;color:inherit"><span class="pill">${esc(k)}</span> <b>${esc(t)}</b>${sub ? `<p class="mute small" style="margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(sub)}</p>` : ''}</${h ? 'a' : 'button'}>`).join('')}</div>`;
}
document.addEventListener('input', e => { if (e.target.id === 'q') { lastQ = e.target.value; $('#qRes').innerHTML = searchRes(lastQ); } });

// ---------- Notes libres (pense-bêtes) ----------
function vMemos() {
  const list = (S.memos || []).slice().sort((a, b) => (b.pin || 0) - (a.pin || 0) || b.at - a.at);
  return `${top('Notes')}
  <p class="mute small" style="margin-bottom:14px">Tes pense-bêtes : ce qu'il faut retenir ou faire la prochaine fois.</p>
  ${list.length ? `<div class="list">${list.map(m => `<button class="card" data-memo="${esc(m.id)}" style="text-align:start;width:100%">
    <div class="row"><b class="grow" style="font-size:19px">${m.pin ? '📌 ' : ''}${esc(m.title || 'Sans titre')}</b><span class="mute small">${fmt(ds(new Date(m.at)), { day: 'numeric', month: 'short' })}</span></div>
    ${m.text ? `<p class="mute small" style="margin-top:4px;white-space:pre-line;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden">${esc(m.text)}</p>` : ''}
  </button>`).join('')}</div>` : `<div class="empty">Aucune note.<br>Appuie sur + pour en écrire une.</div>`}
  <button class="fab" id="addMemo" aria-label="Nouvelle note">+</button>`;
}
function memoForm(m) {
  const isNew = !m; m = m || {};
  openSheet(`<h2>${isNew ? 'Nouvelle note' : 'Note'}</h2>
    ${field('Titre', `<input id="mTitle" value="${esc(m.title || '')}" placeholder="Ex. Prochaine culture">`)}
    ${field('Note', `<textarea id="mText" style="min-height:220px" placeholder="Ex. Commencer la floraison une semaine plus tôt">${esc(m.text || '')}</textarea>`)}
    <label class="row" style="gap:10px;margin:0 0 6px"><input type="checkbox" id="mPin" ${m.pin ? 'checked' : ''} style="width:22px;min-height:22px"><span style="margin:0">Épingler en haut</span></label>
    <div class="btns"><button class="btn main" id="mSave">Enregistrer</button><button class="btn" id="cancel">Annuler</button>${isNew ? '' : '<button class="btn danger" id="mDel">Supprimer</button>'}</div>`,
    () => {
      $('#mSave').onclick = () => {
        const d = { title: val('mTitle'), text: $('#mText').value.trim(), pin: $('#mPin').checked ? 1 : 0, at: Date.now() };
        if (!d.title && !d.text) return toast('La note est vide');
        S.memos = S.memos || [];
        if (isNew) S.memos.push({ id: uid(), ...d }); else Object.assign(m, d);
        save(); closeSheet(); render(); toast('Enregistré');
      };
      $('#cancel').onclick = () => closeSheet();
      if (!isNew) $('#mDel').onclick = () => askDelete('cette note', () => { S.memos = S.memos.filter(x => x !== m); });
    });
}

// ---------- Album ----------
let albumMode = 'date';
const cname = id => { const c = S.cultures.find(x => x.id === id); return c ? c.name : 'Culture supprimée'; };
const safeName = t => (t || 'photo').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '') || 'photo';
const thumbs = ps => `<div class="grid3">${ps.map(p => `<button data-ph="${esc(p.id)}"><img src="${purl(p)}" alt="Photo du ${esc(p.d)}" loading="lazy"></button>`).join('')}</div>`;
function vAlbum() {
  const all = PH.slice().sort((a, b) => b.d.localeCompare(a.d) || b.at - a.at);
  let body = '';
  if (!all.length) body = `<div class="empty">Pas encore de photo.<br>Ajoute-les depuis le Journal d'une culture : elles apparaissent ici automatiquement.</div>`;
  else if (albumMode === 'date') {
    const months = {};
    for (const p of all) (months[p.d.slice(0, 7)] = months[p.d.slice(0, 7)] || []).push(p);
    body = Object.entries(months).map(([m, ps]) => `<h2 style="text-transform:capitalize">${fmt(m + '-01', { month: 'long', year: 'numeric' })} <span class="mute small" style="font-weight:400">· ${ps.length}</span></h2>${thumbs(ps)}`).join('');
  } else {
    const ids = [...new Set(all.map(p => p.cid))].sort((a, b) => { const A = S.cultures.find(c => c.id === a), B = S.cultures.find(c => c.id === b); return ((B && B.start) || '').localeCompare((A && A.start) || ''); });
    body = ids.map(id => { const ps = all.filter(p => p.cid === id).sort((a, b) => a.d.localeCompare(b.d) || a.at - b.at);
      return `<div class="row" style="margin:28px 0 12px"><h2 class="grow" style="margin:0">${esc(cname(id))} <span class="mute small" style="font-weight:400">· ${ps.length}</span></h2><button class="pill" data-zip="${esc(id)}">Récupérer</button></div>${thumbs(ps)}`; }).join('');
  }
  return `${top('Album')}
  <p class="mute small" style="margin-bottom:14px">Toutes les photos de tes journaux. Elles restent dans l'appli ; « Récupérer » les enregistre en un fichier .zip dans les téléchargements du téléphone.</p>
  <div class="aseg"><button data-amode="date" class="${albumMode === 'date' ? 'on' : ''}">Par date</button><button data-amode="cult" class="${albumMode === 'cult' ? 'on' : ''}">Par culture</button></div>
  ${all.length ? `<button class="btn" data-zip="all" style="width:100%;margin-top:12px">Récupérer toutes les photos (${all.length})</button>` : ''}
  ${body}`;
}
// fichier .zip sans compression (les JPEG sont déjà compressés) : un seul téléchargement au lieu de dizaines
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = u => { let c = 0xFFFFFFFF; for (let i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
async function makeZip(files) {
  const enc = new TextEncoder(), parts = [], cen = []; let off = 0;
  for (const f of files) {
    const data = new Uint8Array(await f.blob.arrayBuffer()), name = enc.encode(f.name), crc = crc32(data);
    const [y, mo, d] = f.d.split('-').map(Number), dd = ((y - 1980) << 9) | (mo << 5) | d;
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(12, dd, true);
    h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(14, dd, true);
    c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, name.length, true); c.setUint32(42, off, true);
    parts.push(h, name, data); cen.push(c, name); off += 30 + name.length + data.length;
  }
  const size = cen.reduce((a, x) => a + x.byteLength, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, off, true);
  return new Blob([...parts, ...cen, e], { type: 'application/zip' });
}
async function zipPhotos(which) {
  const ps = PH.filter(p => which === 'all' || p.cid === which).sort((a, b) => a.d.localeCompare(b.d) || a.at - b.at);
  if (!ps.length) return;
  toast('Préparation des photos…');
  const used = {};
  const files = ps.map(p => { const base = (which === 'all' ? safeName(cname(p.cid)) + '/' : '') + p.d + '_' + safeName(cname(p.cid)); used[base] = (used[base] || 0) + 1; return { name: `${base}_${used[base]}.jpg`, blob: p.blob, d: p.d }; });
  try { const z = await makeZip(files); dlBlob(`photos-${which === 'all' ? 'toutes' : safeName(cname(which))}-${today()}.zip`, z); toast(`${ps.length} photo${ps.length > 1 ? 's' : ''} enregistrée${ps.length > 1 ? 's' : ''} (.zip)`); }
  catch (e) { toast('Échec de la récupération'); }
}
// renvoie false si l'enregistrement a été refusé
async function dlBlob(name, blob) {
  if (window.claude && window.claude.use) { // aperçu Claude : les téléchargements passent par lui
    try { const d = await window.claude.use('downloads'); if (!d) return false; await d.save({ filename: name.replace(/\.sticky$/, '.sticky.txt'), data: blob }); return true; } catch (e) { return false; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  return true;
}
function vRecolte() {
  const list = cultSort().filter(c => c.start <= today());
  return `${top('Récolte')}
  <p class="mute small" style="margin-bottom:14px">Toutes tes cultures, même terminées. Touche-en une pour voir le détail de sa récolte.</p>
  ${list.length ? `<div class="list">${list.map(c => {
    const h = c.harvest;
    return `<a class="card" href="#recolte-${esc(c.id)}" style="display:block;text-decoration:none;color:inherit"><div class="row">
      <div class="grow"><b style="font-size:18px">${esc(c.name)}</b><br><span class="mute small">${seedCount(c)} graine${seedCount(c) > 1 ? 's' : ''} · ${state(c)}${realEnd(c) ? ' · fin ' + fmt(due(c) ? c.end : realEnd(c), { day: 'numeric', month: 'short' }) : ''}</span></div>
      ${h && num(h.total) > 0 ? `<b style="font-size:22px;color:var(--green)">${esc(h.total)} <span style="font-size:14px">${esc(h.unit || '')}</span></b>` : '<span class="pill">À remplir</span>'}
    </div></a>`;
  }).join('')}</div>` : `<div class="empty">Aucune culture commencée pour l'instant.</div>`}`;
}

function harvForm(c) {
  const h = c.harvest || { d: today(), total: '', unit: 'g', per: {}, notes: '' };
  const rows = c.seeds || [];
  const has = rows.length > 0;
  openSheet(`<h2>Récolte · ${esc(c.name)}</h2>
    ${field('Date de récolte', `<input type="date" id="hDay" value="${esc(h.d)}">`, 'C\'est cette date qui compte comme vraie fin dans les statistiques.')}
    ${field('Unité', `<input id="hUnit" value="${esc(h.unit || 'g')}">`)}
    ${has ? `<label><span>Poids par variété (obligatoire)</span></label><div class="list" style="margin:-6px 0 14px">${rows.map(r => `<div class="row"><span class="grow">${esc(seedName(r.id))} <span class="mute">×${esc(r.n)}</span></span><input data-per="${esc(r.id)}" inputmode="decimal" value="${esc((h.per || {})[r.id] ?? '')}" style="width:7.5em" placeholder="Ex. 350"></div>`).join('')}</div>
      <div class="card row" style="margin-bottom:16px"><span class="grow">Total de la culture</span><b id="hSum" style="font-size:22px;color:var(--green)"></b></div>`
    : field('Résultat total', `<input id="hTot" inputmode="decimal" value="${esc(h.total)}" placeholder="Ex. 350">`, 'Cette culture n\'a pas de graine enregistrée, donc pas de détail par variété.')}
    ${field('Commentaire', `<textarea id="hNotes" placeholder="Qualité, problèmes, à refaire ou pas…">${esc(h.notes || '')}</textarea>`)}
    <div class="btns"><button class="btn main" id="hSave">Enregistrer</button><button class="btn" id="cancel">Annuler</button>${c.harvest ? '<button class="btn danger" id="hDel">Effacer la récolte</button>' : ''}</div>`,
    () => {
      const ins = () => [...document.querySelectorAll('[data-per]')];
      const sum = () => ins().reduce((a, i) => a + num(i.value), 0);
      const show = () => { if ($('#hSum')) $('#hSum').textContent = nf(sum()) + ' ' + (val('hUnit') || ''); };
      show(); ins().forEach(i => i.oninput = show); $('#hUnit').oninput = show;
      $('#hSave').onclick = () => {
        const d = val('hDay');
        if (d && d < c.start) return toast('La récolte est avant le début');
        const per = {};
        if (has) {
          const empty = ins().filter(i => !i.value.trim());
          if (empty.length) { empty[0].focus(); return toast('Remplis le poids de chaque variété (0 si rien)'); }
          ins().forEach(i => per[i.dataset.per] = num(i.value));
        }
        const total = has ? sum() : num(val('hTot'));
        if (!total) return toast('Le total est à 0');
        c.harvest = { d, total: Math.round(total * 100) / 100, unit: val('hUnit'), per, notes: val('hNotes') };
        save(); closeSheet(); render(); toast('Récolte enregistrée');
      };
      $('#cancel').onclick = () => closeSheet();
      if (c.harvest) $('#hDel').onclick = () => askDelete('la récolte', () => { delete c.harvest; });
    });
}

// ---------- Statistiques ----------
// rendement par plant d'une graine dans une culture (si le détail est rempli)
const perPlant = (c, id) => { const r = (c.seeds || []).find(x => x.id === id), v = c.harvest && c.harvest.per && c.harvest.per[id]; return r && v && num(r.n) ? v / num(r.n) : null; };
// rentabilité = grammes par plant et par jour (sinon une culture avec plus de plants gagne toujours)
const rent = c => { const du = durations(c), n = seedCount(c); return c.harvest && num(c.harvest.total) > 0 && n && du.total ? num(c.harvest.total) / n / du.total : null; };
const rentSeed = (c, id) => { const pp = perPlant(c, id), t = durations(c).total; return pp !== null && t ? pp / t : null; };
const nf2 = n => (Math.round(n * 100) / 100).toLocaleString('fr-CH');
const harvested = () => S.cultures.filter(c => c.harvest && num(c.harvest.total) > 0);
const avgOf = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
// rendement au m², ramené à la durée de référence (60 j) : poids ÷ surface × 60 ÷ durée
const AREA = () => num(S.set.area) || 1, GOAL = () => num(S.set.goalG) || 600, REFD = () => num(S.set.refDays) || 120;
const refBase = () => 'total'; // toute la culture, du début à la récolte (référence : 600 g/m² en 120 j)
const grams = c => { const t = num(c.harvest && c.harvest.total), u = String((c.harvest && c.harvest.unit) || 'g').trim().toLowerCase(); return u === 'kg' ? t * 1000 : t; };
const areaOf = () => AREA(); // une seule surface, réglée dans les Réglages de l'appli
const refDur = c => { const du = durations(c); return refBase() === 'total' ? du.total : du.flo; };
const m2 = c => { const g = grams(c), d = refDur(c); return c.harvest && g > 0 && d ? g / areaOf(c) * REFD() / d : null; };
const m2Pct = v => Math.round((v - GOAL()) / GOAL() * 100);
const m2Badge = v => { const p = m2Pct(v); return `<span class="small" style="color:${p >= 0 ? 'var(--green)' : 'var(--red)'};font-weight:700">${p > 0 ? '▲ +' : p < 0 ? '▼ ' : '= '}${p} %</span> <span class="mute small">vs objectif ${nf(GOAL())} g</span>`; };
function m2Card(c) {
  const v = m2(c); if (v === null) return '';
  return `<div class="card" style="margin-top:12px"><span class="mute small">Rendement au m², ramené à ${REFD()} j de ${refBase() === 'total' ? 'culture' : 'floraison'}</span><br>
    <b style="font-size:34px;line-height:1.2;color:var(--green)">${nf(v)} g/m²</b> ${m2Badge(v)}
    <p class="mute small" style="margin-top:4px">${nf(grams(c))} g ÷ ${nf(areaOf(c))} m² × ${REFD()} ÷ ${refDur(c)} j</p></div>`;
}
// écart en % par rapport à la moyenne des AUTRES cultures
function vsAvg(v, others, betterHigh = true, neutral = false) {
  if (v === null || !others.length) return '<span class="mute small">pas encore de comparaison</span>';
  const m = avgOf(others); if (!m) return '';
  const pct = Math.round((v - m) / m * 100);
  if (pct === 0) return '<span class="mute small">comme ta moyenne</span>';
  const good = betterHigh ? pct > 0 : pct < 0;
  return `<span class="small" style="color:${neutral ? 'var(--ink)' : good ? 'var(--green)' : 'var(--red)'}">${pct > 0 ? '+' : ''}${pct} % vs ta moyenne</span> <span class="mute small">(${others.length} autre${others.length > 1 ? 's' : ''})</span>`;
}

// pour chaque variété : dans quelle culture elle a été la plus rentable
function varietyBlock(done) {
  const by = {};
  for (const c of done) for (const r of c.seeds || []) {
    const rs = rentSeed(c, r.id);
    if (rs !== null) (by[seedName(r.id)] = by[seedName(r.id)] || []).push({ c, rs, pp: perPlant(c, r.id), t: durations(c).total, n: r.n });
  }
  const ids = Object.keys(by);
  if (!ids.length) return '';
  return `<h2>Par variété</h2><div class="list" style="margin-bottom:8px">${ids.sort((a, b) => a.localeCompare(b)).map(id => {
    const a = by[id].sort((x, y) => y.rs - x.rs), best = a[0], u = esc(best.c.harvest.unit || '');
    return `<div class="card">
      <b style="font-size:18px">${withType(id)}</b>
      <p class="small" style="margin-top:4px">Meilleure culture : <a href="#stats-${esc(best.c.id)}" style="color:var(--green);font-weight:700">${esc(best.c.name)}</a> · <b>${nf2(best.rs)} ${u}/plant/j</b> <span class="mute">(${nf(best.pp)} ${u} ÷ ${best.t} j)</span></p>
      ${a.length > 1 ? `<div class="seedtab">${a.map((x, i) => `<a href="#stats-${esc(x.c.id)}" class="row small" style="color:inherit;text-decoration:none;padding:3px 0"><span style="width:1.6em" class="mute">${i + 1}.</span><span class="grow">${esc(x.c.name)} <span class="mute">×${esc(x.n)}</span></span><span class="mute" style="margin-inline-end:10px">${nf(x.pp)} ${u} en ${x.t} j</span><b style="min-width:4.5em;text-align:end;${i ? '' : 'color:var(--green)'}">${nf2(x.rs)}</b></a>`).join('')}</div>` : '<p class="mute small">Une seule culture pour l\'instant.</p>'}
    </div>`;
  }).join('')}</div>`;
}

// vue d'ensemble : moyennes de toutes les cultures récoltées + dernière récolte comparée aux précédentes
function trend(v, prev, fmt, u) {
  if (v === null || !prev.length) return '<span class="mute small">première récolte, pas encore de comparaison</span>';
  const m = avgOf(prev); if (!m) return '';
  const pct = Math.round((v - m) / m * 100);
  const col = pct > 0 ? 'var(--green)' : pct < 0 ? 'var(--red)' : 'var(--ink)';
  const arrow = pct > 0 ? '▲' : pct < 0 ? '▼' : '=';
  return `<span class="small" style="color:${col};font-weight:700">${arrow} ${pct > 0 ? '+' : ''}${pct} %</span> <span class="mute small">vs moyenne des ${prev.length} précédente${prev.length > 1 ? 's' : ''} (${fmt(m)} ${u})</span>`;
}
function overview(done) {
  if (!done.length) return '';
  const u = esc(done[0].harvest.unit || 'g');
  const byDate = done.slice().sort((a, b) => (a.harvest.d || a.end || '').localeCompare(b.harvest.d || b.end || ''));
  const last = byDate[byDate.length - 1], prev = byDate.slice(0, -1);
  const w = c => num(c.harvest.total), rs = done.map(rent).filter(x => x !== null);
  const prevR = prev.map(rent).filter(x => x !== null);
  return `<div class="card" style="margin-bottom:12px">
    <b style="font-size:18px">Vue d'ensemble</b> <span class="mute small">· ${done.length} culture${done.length > 1 ? 's' : ''} récoltée${done.length > 1 ? 's' : ''}</span>
    <div class="stats3" style="margin:10px 0 4px">
      <div><span>Moy. par culture</span><b>${nf(avgOf(done.map(w)))} ${u}</b></div>
      <div><span>Rentabilité moy.</span><b>${rs.length ? nf2(avgOf(rs)) : '—'}</b></div>
      <div><span>Durée moyenne</span><b>${jours(Math.round(avgOf(done.map(c => durations(c).total))))}</b></div>
    </div>
    ${(() => { const ms = done.map(m2).filter(x => x !== null); return ms.length ? `<p style="margin:6px 0 8px"><span class="small mute">Au m² sur ${REFD()} j, en moyenne :</span> <b style="white-space:nowrap">${nf(avgOf(ms))} g/m²</b> ${m2Badge(avgOf(ms))}</p>` : ''; })()}
    <p class="mute small">Rentabilité en ${u} par plant et par jour · moy. par plant : ${nf(avgOf(done.map(c => w(c) / Math.max(1, seedCount(c)))))} ${u} · total récolté : ${nf(done.reduce((x, c) => x + w(c), 0))} ${u}</p>
    <div class="seedtab" style="margin-top:10px">
      <p class="small">Dernière culture : <a href="#stats-${esc(last.id)}" style="color:inherit;font-weight:700">${esc(last.name)}</a> <span class="mute">${last.harvest.d ? '· récoltée le ' + esc(fmt(last.harvest.d, { day: 'numeric', month: 'long', year: 'numeric' })) : ''}</span></p>
      <p style="margin-top:6px"><b style="font-size:20px">${nf(w(last))} ${u}</b> ${trend(w(last), prev.map(w), nf, u)}</p>
      ${rent(last) !== null ? `<p style="margin-top:4px"><b>${nf2(rent(last))} ${u}/plant/j</b> ${trend(rent(last), prevR, nf2, u + '/plant/j')}</p>` : ''}
      ${m2(last) !== null ? `<p style="margin-top:4px"><b>${nf(m2(last))} g/m²</b> <span class="mute small">sur ${REFD()} j ·</span> ${m2Badge(m2(last))}</p>` : ''}
      ${prev.length ? `<p class="mute small" style="margin-top:6px">Le poids total dépend du nombre de plants (${seedCount(last)} cette fois). La rentabilité, elle, compare à nombre de plants et durée égaux.</p>` : ''}
    </div>
  </div>`;
}

// graphique : une barre par culture récoltée, dans l'ordre des récoltes
let chartMode = 'poids';
function chart(done) {
  if (done.length < 2) return '';
  const list = done.slice().sort((a, b) => (a.harvest.d || realEnd(a) || '').localeCompare(b.harvest.d || realEnd(b) || '')).slice(-10);
  const val = c => chartMode === 'm2' ? m2(c) : grams(c), vals = list.map(val);
  const goal = chartMode === 'm2' ? GOAL() : null, avg = avgOf(vals.filter(v => v !== null));
  const max = Math.max(1, ...vals.filter(v => v !== null), goal || 0) * 1.15, W = 340, H = 180, bw = W / list.length;
  const y = v => H - v / max * H;
  return `<div class="card" style="margin-bottom:12px">
    <div class="row" style="margin-bottom:10px"><b class="grow">Progression</b><div class="aseg mini">${[['poids', 'Poids'], ['m2', 'Au m²']].map(([k, l]) => `<button data-chm="${k}" class="${chartMode === k ? 'on' : ''}">${l}</button>`).join('')}</div></div>
    <svg viewBox="0 0 ${W} ${H + 34}" style="width:100%;display:block" role="img" aria-label="Récolte de chaque culture">
      ${list.map((c, i) => { const v = vals[i]; if (v === null) return ''; const last = i === list.length - 1;
        return `<rect x="${i * bw + bw * .18}" y="${y(v)}" width="${bw * .64}" height="${H - y(v)}" rx="5" fill="${last ? '#5fd38d' : 'rgba(95,211,141,.45)'}"/>
        <text x="${i * bw + bw / 2}" y="${y(v) - 6}" text-anchor="middle" font-size="11" fill="#f4f4f4" font-weight="700">${Math.round(v)}</text>
        <text x="${i * bw + bw / 2}" y="${H + 16}" text-anchor="middle" font-size="10" fill="#8d8d8d">${esc(c.name.length > 9 ? c.name.slice(0, 8) + '…' : c.name)}</text>`; }).join('')}
      ${avg !== null ? `<line x1="0" x2="${W}" y1="${y(avg)}" y2="${y(avg)}" stroke="#f4f4f4" stroke-dasharray="4 4" stroke-width="1" opacity=".5"/>` : ''}
      ${goal ? `<line x1="0" x2="${W}" y1="${y(goal)}" y2="${y(goal)}" stroke="#f2c94c" stroke-width="1.5"/>` : ''}
    </svg>
    <p class="mute small">${chartMode === 'm2' ? `g/m² sur ${REFD()} j · ligne jaune = objectif ${nf(GOAL())} g` : 'Poids total en g'} · pointillés = ta moyenne · la plus récente en vert vif</p>
  </div>`;
}
function vStats() {
  const list = cultSort().filter(c => c.start <= today());
  const done = harvested();
  const maxT = Math.max(1, ...list.map(c => durations(c).total));
  return `${top('Statistiques')}
  ${overview(done)}
  ${chart(done)}
  ${done.length > 1 ? `<h2 style="margin-top:8px">Les plus rentables</h2><div class="card" style="margin-bottom:8px">${done.slice().sort((a, b) => rent(b) - rent(a)).map((c, i, arr) => `<a href="#stats-${esc(c.id)}" class="row small" style="color:inherit;text-decoration:none;padding:5px 0"><b style="width:1.6em">${i + 1}.</b><span style="width:38%">${esc(c.name)}<br><span class="mute" style="font-size:12px">${nf(num(c.harvest.total) / Math.max(1, seedCount(c)))} ${esc(c.harvest.unit || '')}/plant en ${durations(c).total} j</span></span><span class="grow"><span class="rbar" style="width:${rent(c) / rent(arr[0]) * 100}%"></span></span><b style="min-width:6.5em;text-align:end">${nf2(rent(c))} ${esc(c.harvest.unit || '')}</b></a>`).join('')}<p class="mute small" style="margin-top:6px">Par plant et par jour de culture</p></div>` : ''}
  ${varietyBlock(done)}
  ${done.length > 1 || varietyBlock(done) ? '<h2>Toutes les cultures</h2>' : ''}
  ${list.length ? `<div class="list">${list.map(c => {
    const du = durations(c), h = c.harvest, ok = h && num(h.total) > 0;
    const names = [...new Set((c.seeds || []).map(r => seedName(r.id)))];
    return `<a class="card" href="#stats-${esc(c.id)}" style="text-decoration:none;color:inherit;display:block">
      <div class="row"><b class="grow" style="font-size:20px">${esc(c.name)}</b>${ok ? `<b style="color:var(--green);font-size:20px">${nf(num(h.total))} <span style="font-size:13px">${esc(h.unit || '')}</span></b>` : `<span class="pill">${state(c)}</span>`}</div>
      <p class="mute small">${names.length ? names.map(esc).join(', ') : 'Aucune graine'}</p>
      <div class="dur" style="width:${du.total / maxT * 100}%"><i style="flex:${du.grow ?? du.total}"></i>${du.flo ? `<u style="flex:${du.flo}"></u>` : ''}</div>
      ${m2(c) !== null ? `<p class="small" style="margin-top:8px"><b>${nf(m2(c))} g/m²</b> <span class="mute">sur ${REFD()} j ·</span> ${m2Badge(m2(c))}</p>` : ''}
      ${rent(c) !== null ? `<p class="small" style="margin-top:8px"><b>${nf2(rent(c))} ${esc(h.unit || '')}/plant/j</b> <span class="mute">= ${nf(num(h.total) / seedCount(c))} ${esc(h.unit || '')} par plant ÷ ${du.total} j</span></p>` : ''}
      <div class="row small"><span class="grow">${du.total} j au total${du.finished ? '' : ' (en cours)'}</span><span class="mute">croiss. ${du.grow === null ? '—' : du.grow + ' j'} · flo ${du.flo === null ? '—' : du.flo + ' j'}</span></div>
    </a>`;
  }).join('')}</div>` : `<div class="empty">Les statistiques apparaîtront dès ta première culture.</div>`}`;
}

function vStatsOne(id) {
  const c = S.cultures.find(x => x.id === id);
  if (!c) return `${top('Statistiques')}<div class="empty">Cette culture n'existe plus.</div>`;
  const du = durations(c), h = c.harvest, ok = h && num(h.total) > 0, n = seedCount(c), u = esc((h && h.unit) || '');
  const others = harvested().filter(x => x !== c);
  const perSeed = ok && n ? num(h.total) / n : null;
  return `${top(esc(c.name))}
  <p class="mute">${fmt(c.start, { day: 'numeric', month: 'short', year: 'numeric' })} → ${realEnd(c) ? fmt(realEnd(c), { day: 'numeric', month: 'short', year: 'numeric' }) : '?'} · ${state(c)}</p>
  <div class="dur" style="height:14px"><i style="flex:${du.grow ?? du.total}"></i>${du.flo ? `<u style="flex:${du.flo}"></u>` : ''}</div>
  <div class="stats3" style="margin-top:12px">
    <div><span>Croissance</span><b>${jours(du.grow)}</b></div><div><span>Floraison</span><b>${jours(du.flo)}</b></div><div><span>Total${du.finished ? '' : ' (en cours)'}</span><b>${jours(du.total)}</b></div>
  </div>
  ${du.finished ? `<p style="margin-top:8px">${vsAvg(du.total, others.map(x => durations(x).total), false, true)} <span class="mute small">sur la durée</span></p>` : ''}
  <h2>Résultat</h2>
  ${ok ? `<div class="card" style="margin-bottom:10px"><span class="mute small">Rentabilité (par plant et par jour)</span><br><b style="font-size:34px;line-height:1.2;color:var(--green)">${rent(c) !== null ? nf2(rent(c)) + ' ' + u : '—'}</b><br>${rent(c) !== null ? `<span class="small">= ${nf(perSeed)} ${u} par plant ÷ ${du.total} jours</span><br>` : ''}${vsAvg(rent(c), others.map(rent).filter(x => x !== null))}</div>
  <div class="stats3">
    <div><span>Total</span><b style="color:var(--green)">${nf(num(h.total))} ${u}</b></div>
    <div><span>Par graine</span><b>${perSeed !== null ? nf(perSeed) + ' ' + u : '—'}</b></div>
    <div><span>Par jour</span><b>${du.total ? nf(num(h.total) / du.total) + ' ' + u : '—'}</b></div>
  </div>
  <p style="margin-top:8px">${vsAvg(perSeed, others.filter(x => seedCount(x)).map(x => num(x.harvest.total) / seedCount(x)))} <span class="mute small">par graine</span></p>
  ${m2Card(c)}
  ${h.notes ? `<p class="card small" style="margin-top:12px">${esc(h.notes)}</p>` : ''}
  <div class="btns"><button class="btn" data-harv="${esc(c.id)}">Modifier la récolte</button></div>`
  : `<div class="card"><p class="mute">Pas encore de récolte notée.</p><div class="btns" style="margin-top:10px"><button class="btn main" data-harv="${esc(c.id)}">Noter la récolte</button></div></div>`}
  <h2>Par variété</h2>
  ${(c.seeds || []).length ? `<div class="list">${c.seeds.map(r => {
    const v = ok && h.per && h.per[r.id], pp = perPlant(c, r.id);
    const same = x => (x.seeds || []).filter(r2 => seedName(r2.id) === seedName(r.id)).map(r2 => r2.id);
    const hist = others.flatMap(x => same(x).map(id => perPlant(x, id))).filter(x => x !== null);
    const rs = rentSeed(c, r.id), rhist = others.flatMap(x => same(x).map(id => rentSeed(x, id))).filter(x => x !== null);
    return `<div class="card">
      <div class="row"><b class="grow" style="font-size:18px">${withType(seedName(r.id))}</b><span class="pill">×${esc(r.n)}</span></div>
      ${v ? `<div class="stats3 in"><div><span>Récolte</span><b>${nf(v)} ${u}</b></div><div><span>Par plant</span><b>${nf(pp)} ${u}</b></div><div><span>Ta moyenne</span><b>${hist.length ? nf(avgOf(hist)) + ' ' + u : '—'}</b></div></div>
      <p style="margin-top:8px">${vsAvg(pp, hist)} <span class="mute small">par plant</span></p>
      <p style="margin-top:4px">Rentabilité <b>${nf2(rs)} ${u}/plant/j</b> <span class="mute small">(${nf(pp)} ${u} ÷ ${durations(c).total} j)</span> · ${vsAvg(rs, rhist)}</p>`
      : `<p class="mute small" style="margin-top:6px">${ok ? 'Pas de détail pour cette variété. Ajoute-le dans « Modifier la récolte ».' : 'En attente de la récolte.'}</p>`}
    </div>`;
  }).join('')}</div>` : '<p class="mute">Aucune graine dans cette culture.</p>'}
  <div class="btns"><a class="btn" href="#journal-${esc(c.id)}">Voir le journal et les photos</a></div>`;
}

// ---------- Copie de secours : légère (sans photos ni images de fond) ou complète ----------
// Règle : une copie n'est notée comme faite qu'après avoir été relue en entier et comparée à ce qu'il y a dans l'appli.
const plur = (n, w) => `${n} ${w}${n > 1 ? 's' : ''}`;
const dayTxt = d => d ? fmt(d, { day: 'numeric', month: 'long', year: 'numeric' }) : 'jamais';
const toData = b => new Promise((res, rej) => { const f = new FileReader(); f.onload = () => res(f.result); f.onerror = () => rej(f.error); f.readAsDataURL(b); });
function fromData(u) {
  const m = /^data:([^;,]*);base64,(.+)$/.exec(u || ''); if (!m) throw new Error('image illisible');
  const bin = atob(m[2]), a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
  return new Blob([a], { type: m[1] || 'image/jpeg' });
}
const dataSize = u => { const i = u.indexOf(',') + 1; return (u.length - i) / 4 * 3 - (u.endsWith('==') ? 2 : u.endsWith('=') ? 1 : 0); };
// copie protégée : en-tête + sel + iv + données chiffrées (AES-256-GCM, clé tirée du mot de passe par PBKDF2)
const MAGIC = 'STICKY-PROTEGE-1\n', PBN = 600000;
async function pwKey(pw, salt, use) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: PBN }, k, { name: 'AES-GCM', length: 256 }, false, [use]);
}
async function sealBlob(blob, pw) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const out = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await pwKey(pw, salt, 'encrypt'), await blob.arrayBuffer());
  return new Blob([MAGIC, salt, iv, out], { type: 'application/octet-stream' });
}
// version texte (base64) pour la copie légère : elle voyage par e-mail en .txt, sans octets qu'une messagerie pourrait modifier
const MAGIC_T = 'STICKY-PROTEGE-T\n';
async function sealText(blob, pw) { return new Blob([MAGIC_T, (await toData(await sealBlob(blob, pw))).split(',')[1]], { type: 'text/plain' }); }
const isSealed = async blob => [MAGIC, MAGIC_T].includes(await blob.slice(0, MAGIC.length).text());
async function openSealed(blob, pw) {
  if (await blob.slice(0, MAGIC_T.length).text() === MAGIC_T) blob = fromData('data:;base64,' + (await blob.slice(MAGIC_T.length).text()).replace(/\s/g, ''));
  const a = await blob.slice(MAGIC.length).arrayBuffer(), k = await pwKey(pw, a.slice(0, 16), 'decrypt');
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: a.slice(16, 28) }, k, a.slice(28)));
}
// copie légère : tout sauf les photos et les images de fond. Sans les clés « photos » et « fonds », la restauration laisse celles du téléphone.
async function makeLight(pw) {
  const st = { ...S, set: { ...S.set, lastLight: today() } }; delete st.set.backupSnooze; delete st.photos; delete st.fonds;
  const head = JSON.stringify(st); let blob = new Blob([head], { type: 'text/plain' });
  if (pw) blob = await sealText(blob, pw);
  if ((pw ? await openSealed(blob, pw) : await blob.text()) !== head) throw new Error('les données relues sont différentes');
  // .txt : Android refuse de partager un .json depuis une appli web
  return { light: true, blob, name: `sticky-legere-${today()}${pw ? '-protegee' : ''}.txt`, bad: 0 };
}
// fabrique la copie complète puis la relit ; renvoie le fichier et les photos qui n'ont pas pu y entrer
async function makeBackup(pw) {
  const rows = await DB.all(), parts = [], sizes = {}; let bad = 0;
  const state0 = { ...S, set: { ...S.set, lastBackup: today() } }; delete state0.set.backupSnooze; delete state0.photos; delete state0.fonds;
  const head = JSON.stringify(state0);
  for (const p of rows) {
    try { parts.push((parts.length ? ',' : '') + JSON.stringify({ ...p, blob: await toData(p.blob), thumb: p.thumb ? await toData(p.thumb) : null })); sizes[p.id] = p.blob.size; }
    catch (e) { bad++; }
  }
  const fonds = []; for (const o of await FD.all()) { try { fonds.push({ id: o.id, blob: await toData(o.blob) }); } catch (e) { bad++; } }
  const fTxt = JSON.stringify(fonds);
  let blob = new Blob([head.slice(0, -1), ',"fonds":', fTxt, ',"photos":[', ...parts, ']}'], { type: 'application/json' });
  if (pw) blob = await sealBlob(blob, pw);
  // relecture complète
  const back = JSON.parse(pw ? await openSealed(blob, pw) : await blob.text()), { photos, fonds: fb, ...rest } = back;
  if (JSON.stringify(rest) !== head || JSON.stringify(fb) !== fTxt) throw new Error('les données relues sont différentes');
  const ids = Object.keys(sizes);
  if (photos.length !== ids.length || photos.some(p => !p.blob || dataSize(p.blob) !== sizes[p.id])) throw new Error('les photos relues sont différentes');
  return { blob, name: `sticky-complete-${today()}${pw ? '-protegee.sticky' : '.json'}`, total: rows.length + (bad - (rows.length - ids.length)), ok: ids.length, bad };
}
const lastTxt = () => lastAny() ? `Ta dernière copie notée reste celle du ${dayTxt(lastAny())}.` : 'Tu n\'as encore aucune copie.';
const closeBtn = '<button class="btn" id="cancel" style="flex:1">Fermer</button>';
let bkRun = 0; // une fabrication abandonnée (feuille fermée) ne doit pas rouvrir ou modifier la feuille suivante
function backupSheet(full) {
  const my = ++bkRun, due = backupDue(); if (full === undefined) full = !!(due && due.full);
  const kind = (v, t, sub) => `<label class="card row bkkind"><input type="radio" name="bkK" value="${v}"${(v === 'full') === full ? ' checked' : ''}><span class="grow"><b>${t}</b><small>${sub}</small></span></label>`;
  openSheet(`<h2>Copie de secours</h2>
    ${kind('light', 'Légère', 'Cultures, historique, graines, engrais, notes. Sans les photos : toute petite, elle s\'envoie par e-mail.')}
    ${kind('full', 'Complète', `La même chose, avec ${PH.length ? plur(PH.length, 'photo') : 'les photos'} et tes images de fond. Plus lourde : à faire de temps en temps, et pour changer de téléphone.`)}
    <label class="card row" style="margin:16px 0 14px"><input type="checkbox" id="bkP" style="width:24px;min-height:24px;height:24px;flex:none"><span class="grow" style="margin:0;color:var(--ink);font-size:16px">Protéger par un mot de passe</span></label>
    <div id="bkPw" hidden>${field('Mot de passe (8 caractères au moins)', '<input type="password" id="bk1" autocomplete="new-password">')}${field('Encore une fois', '<input type="password" id="bk2" autocomplete="new-password">')}
      <div class="card small bkcard" style="margin:0 0 14px"><b>Note-le quelque part.</b> Sans lui, personne ne pourra ouvrir cette copie. Il n'est enregistré nulle part.</div></div>
    <p class="small" id="bkMsg" role="status" style="color:var(--red)"></p>
    <div class="btns"><button class="btn main" id="bkGo" style="flex:1">Faire la copie</button><button class="btn" id="cancel" style="flex:1">Annuler</button></div>`, () => {
    $('#cancel').onclick = () => closeSheet();
    $('#bkP').onchange = e => { $('#bkPw').hidden = !e.target.checked; };
    $('#bkGo').onclick = async () => {
      const pw = $('#bkP').checked ? $('#bk1').value : '', isFull = $('[name=bkK]:checked').value === 'full';
      if ($('#bkP').checked) {
        if (pw.length < 8) return void ($('#bkMsg').textContent = 'Il faut au moins 8 caractères.');
        if (pw !== $('#bk2').value) return void ($('#bkMsg').textContent = 'Les deux mots de passe ne sont pas pareils.');
      }
      $('#sheetIn').innerHTML = '<h2>Copie en cours…</h2><p class="mute">Je la fabrique, puis je la relis pour vérifier que tout y est.</p>';
      let r = null, err = null;
      try { r = await (isFull ? makeBackup : makeLight)(pw); } catch (e) { err = e; }
      if (my !== bkRun || !sheetOpen) return;
      if (err) return backupFail(err, isFull);
      r.bad ? backupPart(r) : backupOk(r, !!pw);
    };
  });
}
function backupFail(err, full) {
  $('#sheetIn').innerHTML = `<h2 style="color:var(--red)">Copie ratée</h2><p>Aucun fichier n'a été enregistré. ${lastTxt()}</p><p class="mute small" style="margin-top:8px">Raison : ${esc(err.message || err)}</p>
    <div class="btns"><button class="btn main" id="bkRe" style="flex:1">Réessayer</button>${closeBtn}</div>`;
  $('#bkRe').onclick = e => { e.stopPropagation(); backupSheet(full); }; $('#cancel').onclick = () => closeSheet();
}
function backupPart(r) {
  $('#sheetIn').innerHTML = `<h2 style="color:var(--red)">Copie incomplète</h2><p>${plur(r.bad, 'photo')} sur ${r.total} ${r.bad > 1 ? 'sont illisibles' : 'est illisible'}. ${lastTxt()}</p>
    <p class="mute small" style="margin-top:8px">Tu peux garder cette copie sans ${r.bad > 1 ? 'elles' : 'elle'}, mais elle ne comptera pas comme une copie complète.</p>
    <div class="btns"><button class="btn main" id="bkRe" style="flex:1 1 100%">Réessayer</button><button class="btn" id="bkAny" style="flex:1 1 100%">Enregistrer quand même</button>${closeBtn}</div>`;
  $('#bkRe').onclick = e => { e.stopPropagation(); backupSheet(true); }; $('#cancel').onclick = () => closeSheet();
  $('#bkAny').onclick = async () => { if (await dlBlob(r.name.replace('complete', 'INCOMPLETE'), r.blob) === false) return toast('Enregistrement refusé'); closeSheet(); toast('Copie incomplète enregistrée'); };
}
function backupOk(r, sealed) {
  const mo = r.blob.size / 1048576, nDone = Object.keys(S.done).length;
  const file = r.light ? new File([r.blob], r.name, { type: 'text/plain' }) : null, canSend = !!(file && navigator.canShare && navigator.canShare({ files: [file] }));
  $('#sheetIn').innerHTML = `<h2 style="color:var(--green)">Copie ${r.light ? 'légère' : 'complète'} vérifiée</h2><div class="card"><p>${plur(S.cultures.length, 'culture')}</p><p>${r.light ? 'Sans les photos' : `${r.ok} photo${r.ok > 1 ? 's' : ''} sur ${r.total}`}</p><p>${plur(nDone, 'tâche')} cochée${nDone > 1 ? 's' : ''}</p><p>${sealed ? 'Protégée par ton mot de passe' : 'Sans mot de passe'} · ${mo < 0.1 ? 'moins de 0,1' : nf(mo)} Mo</p></div>
    <p class="small mute" style="margin-top:12px">${canSend ? '« Envoyer » ouvre le partage du téléphone : choisis Gmail et envoie-la à toi-même.' : 'Touche le bouton pour la ranger dans les téléchargements.'} Fichier : <b>${esc(r.name)}</b></p>
    <div class="btns">${canSend ? '<button class="btn main" id="bkSend" style="flex:1 1 100%">Envoyer</button>' : ''}<button class="btn${canSend ? '' : ' main'}" id="bkSave" style="flex:1 1 100%">Enregistrer dans le téléphone</button>${closeBtn}</div>`;
  const noted = msg => { S.set[r.light ? 'lastLight' : 'lastBackup'] = today(); delete S.set.backupSnooze; save(); closeSheet(); render(); toast(msg); };
  $('#cancel').onclick = () => closeSheet();
  if (canSend) $('#bkSend').onclick = async () => {
    try { await navigator.share({ files: [file], title: r.name }); } catch (e) { return e && e.name === 'AbortError' ? null : toast('Le partage n\'a pas marché : enregistre-la dans le téléphone'); }
    noted('Copie transmise. Vérifie qu\'elle est bien partie');
  };
  $('#bkSave').onclick = async () => {
    if (await dlBlob(r.name, r.blob) === false) return toast('Enregistrement refusé : la copie n\'est pas faite');
    noted('Copie envoyée dans les téléchargements');
  };
}
// restauration : tout est décodé AVANT de toucher à quoi que ce soit, et l'état actuel revient si l'écriture rate
function readBackup(d) {
  const { photos, fonds, ...rest } = d, list = Array.isArray(photos) ? [] : null, fl = Array.isArray(fonds) ? [] : null; let bad = 0;
  for (const o of fl ? fonds : []) { try { fl.push({ id: String(o.id), blob: fromData(o.blob) }); } catch (e) { bad++; } }
  for (const p of list ? photos : []) { try { if (!p.id) throw 0; list.push({ ...p, blob: fromData(p.blob), thumb: p.thumb ? fromData(p.thumb) : null }); } catch (e) { bad++; } }
  return { rest, list, fl, bad };
}
async function importAll({ rest, list, fl }) {
  const oldF = fl ? await FD.all() : null;
  const b = blank(), keepS = S, keepTxt = JSON.stringify(S);
  try {
    S = { ...b, ...rest, set: { ...b.set, ...(rest.set || {}) } }; migrate();
    localStorage.setItem(KEY, JSON.stringify(S));
    if (fl) await FD.replace(fl);
    if (list) await DB.replace(list);
  } catch (e) { if (oldF) await FD.replace(oldF).catch(() => {}); S = keepS; localStorage.setItem(KEY, keepTxt); throw e; }
  for (const k in URLS) { URL.revokeObjectURL(URLS[k]); delete URLS[k]; }
  delete S.set.notif; // réglage de l'essai 0.94
  save(); await loadPhotos(); await loadFonds();
}

// ---------- Curing (un bocal par variété de chaque culture finie) ----------
const finished = c => cut(c) || Object.keys(c.cure || {}).length > 0;
const jar = (c, id) => { c.cure = c.cure || {}; return c.cure[id] = c.cure[id] || { start: '', end: '', notes: '', opens: {} }; };
const jarState = j => !j || !j.start ? 'À démarrer' : j.end && j.end <= today() ? 'Terminé' : 'En cure';
const jarDays = j => j && j.start ? diff(j.start, j.end && j.end < today() ? j.end : today()) : 0;
const opensTot = j => Object.values((j && j.opens) || {}).reduce((a, b) => a + num(b), 0);
function vCuring() {
  const list = cultSort().filter(finished);
  return `${top('Curing')}
  <p class="mute small" style="margin-bottom:14px">Chaque culture finie arrive ici toute seule, avec un bocal par variété. Touche un bocal pour voir son résumé.</p>
  ${list.length ? `<div class="list">${list.map(c => {
    const h = c.harvest;
    return `<div class="card">
      <div class="row"><b class="grow" style="font-size:20px">${esc(c.name)}</b>${hw(c)}</div>
      <p class="mute small">Récoltée le ${fmt(realEnd(c), { day: 'numeric', month: 'short', year: 'numeric' })}</p>
      <div class="list" style="margin-top:10px">${(c.seeds || []).map(r => {
        const j = c.cure && c.cure[r.id], st = jarState(j), w = h && h.per && h.per[r.id];
        return `<a class="jar" href="#bocal-${esc(c.id)}~${esc(r.id)}" style="text-decoration:none;color:inherit">
          <span class="jardot ${st === 'En cure' ? 'on' : st === 'Terminé' ? 'done' : ''}"></span>
          <span class="grow" style="text-align:start"><b>${withType(seedName(r.id))}</b><br><span class="mute small">×${esc(r.n)}${w ? ' · ' + nf(num(w)) + ' ' + esc(h.unit || '') : ''}</span></span>
          <span class="small" style="text-align:end">${st}${j && j.start ? `<br><span class="mute">${jarDays(j)} j · ${opensTot(j)} ouv.</span>` : ''}</span>
        </a>`;
      }).join('') || '<p class="mute small">Aucune graine enregistrée pour cette culture.</p>'}</div>
    </div>`;
  }).join('')}</div>` : '<div class="empty">Aucune culture finie pour l\'instant.<br>Elles apparaîtront ici dès qu\'elles seront récoltées.</div>'}`;
}
// fiche résumé d'une récolte (lecture) ; « Modifier la récolte » ouvre le formulaire
const heroBg = c => { const cov = coverOf(c); return cov ? ` style="background-image:linear-gradient(180deg,rgba(0,0,0,.35),rgba(0,0,0,.9)),url(${purl(cov, true)});background-size:cover;background-position:center"` : ''; };
function vRecolteOne(id) {
  const c = S.cultures.find(x => x.id === id);
  if (!c) { setTimeout(() => location.replace('#recolte')); return ''; }
  const h = c.harvest, ok = h && num(h.total) > 0, u = esc((h && h.unit) || 'g'), du = durations(c), n = seedCount(c);
  if (!ok) return `${top(esc(c.name))}
    <div class="hero chero"${heroBg(c)}><span class="pill">${state(c)}</span><p style="font-size:30px;font-weight:750;margin:14px 0 4px">Pas encore de récolte</p>
    <p class="mute small">${c.end ? 'Fin prévue le ' + fmt(c.end, { day: 'numeric', month: 'long', year: 'numeric' }) : ''}</p></div>
    <div class="btns" style="margin-top:14px"><button class="btn main" data-harv="${esc(c.id)}" style="flex:1">Noter la récolte</button><a class="btn" href="#culture-${esc(c.id)}" style="flex:1">Voir la culture</a></div>`;
  const tot = num(h.total);
  // par variété (tous les sachets de même nom regroupés)
  const vars = {};
  for (const r of c.seeds || []) { const nm = seedName(r.id), v = vars[nm] = vars[nm] || { n: 0, w: 0 }; v.n += num(r.n); v.w += num(h.per && h.per[r.id]); }
  const rows = Object.entries(vars).sort((a, b) => b[1].w - a[1].w), maxW = Math.max(1, ...rows.map(x => x[1].w));
  const best = rows.filter(x => x[1].w > 0).sort((a, b) => b[1].w / b[1].n - a[1].w / a[1].n)[0];
  return `${top(esc(c.name))}
  <div class="hero chero"${heroBg(c)}>
    <div class="row"><span class="small grow mute">Récoltée le ${fmt(h.d || realEnd(c), { day: 'numeric', month: 'long', year: 'numeric' })}</span>${locked(c) ? '<span class="pill">Terminée</span>' : ''}</div>
    <p style="font-size:56px;font-weight:800;line-height:1;margin:16px 0 4px;color:var(--green);letter-spacing:-.02em">${nf(tot)}<span style="font-size:24px"> ${u}</span></p>
    <p class="mute small">${n} plant${n > 1 ? 's' : ''} · ${du.total} jours de culture</p>
  </div>
  <div class="btns" style="margin-top:14px"><button class="btn main" data-harv="${esc(c.id)}" style="flex:1">Modifier la récolte</button>${locked(c) ? `<button class="btn" data-share="${esc(c.id)}" style="flex:1">Partager</button>` : ''}<a class="btn" href="#culture-${esc(c.id)}" style="flex:1">Culture</a></div>
  <div class="stats3" style="margin-top:14px">
    <div><span>Par plant</span><b>${nf(tot / Math.max(1, n))} ${u}</b></div>
    <div><span>Par jour</span><b>${du.total ? nf(tot / du.total) + ' ' + u : '—'}</b></div>
    <div><span>Rentabilité</span><b>${rent(c) !== null ? nf2(rent(c)) : '—'}</b></div>
  </div>
  ${m2Card(c)}
  <h2>Par variété</h2>
  <div class="list">${rows.map(([nm, v]) => `<div class="card">
    <div class="row"><b class="grow" style="font-size:18px">${withType(nm)}</b><b style="color:var(--green);font-size:20px">${v.w ? nf(v.w) + ' <span style="font-size:13px">' + u + '</span>' : '—'}</b></div>
    <div class="prog" style="margin:10px 0 8px"><i style="width:${v.w / maxW * 100}%;background:var(--green)"></i></div>
    <div class="row small"><span class="grow mute">×${v.n} plant${v.n > 1 ? 's' : ''} · ${v.w ? Math.round(v.w / tot * 100) + ' % du total' : 'pas de poids'}</span>${v.w ? `<span><b>${nf(v.w / v.n)} ${u}</b> <span class="mute">par plant</span></span>` : ''}</div>
  </div>`).join('')}</div>
  ${best && rows.length > 1 ? `<p class="small" style="margin-top:10px">Meilleure variété par plant : <b style="color:var(--green)">${esc(best[0])}</b> (${nf(best[1].w / best[1].n)} ${u} par plant)</p>` : ''}
  ${h.notes ? `<h2>Notes</h2><div class="card">${esc(h.notes)}</div>` : ''}
  ${Object.keys(c.cure || {}).length ? `<h2>Curing</h2><div class="list">${Object.entries(c.cure).map(([sid, j]) => `<a class="jar" href="#bocal-${esc(c.id)}~${esc(sid)}" style="text-decoration:none;color:inherit"><span class="jardot ${jarState(j) === 'En cure' ? 'on' : jarState(j) === 'Terminé' ? 'done' : ''}"></span><span class="grow"><b>${esc(seedName(sid))}</b></span><span class="small mute">${jarState(j)}${j.start ? ' · ' + jarDays(j) + ' j' : ''}</span></a>`).join('')}</div>` : ''}`;
}

// fiche résumé d'un bocal (lecture) ; « Modifier » ouvre le formulaire
function vBocal(key) {
  const [cid, sid] = key.split('~'), c = S.cultures.find(x => x.id === cid);
  if (!c) { setTimeout(() => location.replace('#curing')); return ''; }
  const j = (c.cure && c.cure[sid]) || {}, st = jarState(j), t = today(), h = c.harvest, w = h && h.per && num(h.per[sid]);
  const r = (c.seeds || []).find(x => x.id === sid), sisters = (c.seeds || []).filter(x => x.id !== sid);
  const days = Object.keys(j.opens || {}).filter(d => num(j.opens[d]) > 0).sort();
  const span = j.start ? Math.max(1, jarDays(j)) : 0, per = num(j.per);
  const plan = j.start && j.end ? Math.max(1, diff(j.start, j.end)) : null;
  const full = per ? days.filter(d => num(j.opens[d]) >= per).length : 0;
  const col = st === 'En cure' ? 'var(--pink)' : st === 'Terminé' ? 'var(--green)' : 'var(--mute)';
  return `${top('Bocal')}
  <div class="hero chero"${heroBg(c)}>
    <div class="row"><span class="small grow" style="color:${col};font-weight:700">${st}</span>${w ? `<b style="color:var(--green);font-size:20px">${nf(w)} <span style="font-size:13px">${esc(h.unit || 'g')}</span></b>` : ''}</div>
    <p style="font-size:34px;font-weight:750;line-height:1.1;margin:14px 0 4px">${withType(seedName(sid))}</p>
    <p class="mute small">De <a href="#culture-${esc(c.id)}" style="color:inherit">${esc(c.name)}</a>${r ? ` · ×${esc(r.n)}` : ''} · récoltée le ${fmt(realEnd(c), { day: 'numeric', month: 'long', year: 'numeric' })}</p>
    ${plan ? `<div class="prog" style="margin-top:14px"><i style="width:${Math.min(100, span / plan * 100)}%;background:${col}"></i></div>
    <div class="row small mute"><span class="grow">${fmt(j.start, { day: 'numeric', month: 'short' })}</span><span>Jour ${Math.min(span, plan)} / ${plan}</span><span class="grow" style="text-align:end">${fmt(j.end, { day: 'numeric', month: 'short' })}</span></div>` : ''}
  </div>
  <div class="btns" style="margin-top:14px"><button class="btn main" data-jar="${esc(c.id)}:${esc(sid)}" style="flex:1">${j.start ? 'Modifier' : 'Commencer la cure'}</button>${st === 'En cure' && per ? `<button class="btn" data-open="${esc(c.id)}:${esc(sid)}:${t}" style="flex:1">Ouvert aujourd'hui : ${num((j.opens || {})[t])}/${per}</button>` : ''}</div>
  ${j.start ? `<div class="stats3" style="margin-top:14px">
    <div><span>Durée</span><b>${jours(span)}</b></div>
    <div><span>Ouvertures</span><b>${opensTot(j)}</b></div>
    <div><span>Par jour</span><b>${days.length ? nf(opensTot(j) / span) : '—'}</b></div>
  </div>
  ${per ? `<p class="small" style="margin-top:8px">Objectif ${per}× par jour : <b>${full}</b> jour${full > 1 ? 's' : ''} complet${full > 1 ? 's' : ''} sur ${span} <span class="mute">(${Math.round(full / span * 100)} %)</span></p>` : ''}
  ${days.length ? `<h2>Ouvertures</h2><div class="card"><div class="opgrid">${(() => { const out = []; for (let d = j.start, k = 0; d <= (j.end && j.end < t ? j.end : t) && k < 120; d = addD(d, 1), k++) { const v = num((j.opens || {})[d]); out.push(`<i title="${esc(d)} : ${v}" style="background:${!v ? 'var(--card2)' : per && v >= per ? 'var(--green)' : 'rgba(95,211,141,.4)'}"></i>`); } return out.join(''); })()}</div>
    <p class="mute small" style="margin-top:8px">Un carré par jour : vert plein = objectif atteint, vert clair = ouvert moins souvent, gris = pas ouvert.</p></div>` : ''}` : '<p class="mute" style="margin-top:14px">Cure pas encore commencée.</p>'}
  ${j.notes ? `<h2>Notes</h2><div class="card">${esc(j.notes)}</div>` : ''}
  ${sisters.length ? `<h2>Même culture</h2><div class="list">${sisters.map(x => { const jj = c.cure && c.cure[x.id]; return `<a class="jar" href="#bocal-${esc(c.id)}~${esc(x.id)}" style="text-decoration:none;color:inherit"><span class="jardot ${jarState(jj) === 'En cure' ? 'on' : jarState(jj) === 'Terminé' ? 'done' : ''}"></span><span class="grow"><b>${withType(seedName(x.id))}</b> <span class="mute small">×${esc(x.n)}</span></span><span class="small mute">${jarState(jj)}</span></a>`; }).join('')}</div>` : ''}`;
}

function jarForm(c, id) {
  const j = { ...jar(c, id) }; j.opens = { ...(j.opens || {}) };
  const sisters = (c.seeds || []).filter(r => r.id !== id);
  const h = c.harvest, w = h && h.per && h.per[id], t = today();
  const draw = () => {
    const days = Object.keys(j.opens).filter(d => num(j.opens[d]) > 0).sort().reverse();
    const n = days.length;
    $('#jOpens').innerHTML = `<div class="row" style="gap:10px"><span class="grow">Aujourd'hui</span>
        <div class="qty"><button type="button" data-o="-1" aria-label="Moins">−</button><b>${num(j.opens[t])}</b><button type="button" data-o="1" aria-label="Plus">+</button></div></div>
      <p class="small mute" style="margin-top:8px">${opensTot(j)} ouverture${opensTot(j) > 1 ? 's' : ''} au total${n ? ` sur ${n} jour${n > 1 ? 's' : ''}, soit ${nf(opensTot(j) / Math.max(1, jarDays(j) || n))} par jour en moyenne` : ''}</p>
      ${days.length ? `<div class="seedtab">${days.slice(0, 14).map(d => `<div class="row small"><span class="grow" style="text-transform:capitalize">${fmt(d)}</span><b>${num(j.opens[d])}×</b></div>`).join('')}</div>` : ''}`;
  };
  openSheet(`<h2>Bocal · ${withType(seedName(id))}</h2>
    <div class="card small" style="margin-bottom:16px">
      De la culture <b>${esc(c.name)}</b>, récoltée le ${fmt(realEnd(c), { day: 'numeric', month: 'long', year: 'numeric' })}${w ? `, <b>${nf(num(w))} ${esc(h.unit || '')}</b>` : ''}.<br>
      ${sisters.length ? `Dans la même culture : ${sisters.map(r => `${withType(seedName(r.id))} ×${esc(r.n)}`).join(', ')}.` : 'Seule variété de cette culture.'}
      ${j.start ? `<br>En cure du ${fmt(j.start, { day: 'numeric', month: 'long' })} ${j.end ? 'au ' + fmt(j.end, { day: 'numeric', month: 'long' }) : 'à aujourd\'hui'} : <b>${jarDays(j)} jours</b>.` : ''}
    </div>
    <div class="two">${field('Début de la cure', `<input type="date" id="jStart" value="${esc(j.start || '')}">`)}${field('Fin de la cure', `<input type="date" id="jEnd" value="${esc(j.end || '')}">`)}</div>
    ${!j.start ? `<div class="btns" style="margin:-4px 0 16px"><button type="button" class="btn" id="jToday">Commencer aujourd'hui</button></div>` : ''}
    <div class="two">${field('Durée (jours)', `<input id="jDur" type="number" inputmode="numeric" min="1" value="${j.start && j.end ? diff(j.start, j.end) : ''}" placeholder="Ex. 21">`)}${field('Ouvertures par jour', `<input id="jPer" type="number" inputmode="numeric" min="0" value="${esc(j.per || '')}" placeholder="Ex. 2">`)}</div>
    <p class="hint" style="margin-top:-8px">Avec une durée et un nombre d'ouvertures, l'agenda te rappelle chaque jour d'ouvrir ce bocal.</p>
    <label><span>Ouvertures du bocal</span></label>
    <div class="card" id="jOpens" style="margin:-6px 0 16px"></div>
    ${field('Notes', `<textarea id="jNotes" placeholder="Humidité, odeur, couleur…">${esc(j.notes || '')}</textarea>`)}
    <div class="btns"><button class="btn main" id="jSave">Enregistrer</button><button class="btn" id="cancel">Annuler</button></div>`,
    () => {
      draw();
      $('#jOpens').onclick = e => { const b = e.target.closest('[data-o]'); if (!b) return; e.stopPropagation(); j.opens[t] = Math.max(0, num(j.opens[t]) + +b.dataset.o); if (!j.opens[t]) delete j.opens[t]; draw(); };
      const syncEnd = () => { const s0 = val('jStart'), n0 = num(val('jDur')); if (s0 && n0 > 0) $('#jEnd').value = addD(s0, n0); };
      $('#jDur').oninput = syncEnd; $('#jStart').onchange = syncEnd;
      $('#jEnd').onchange = () => { const s0 = val('jStart'), e0 = val('jEnd'); if (s0 && e0 && e0 > s0) $('#jDur').value = diff(s0, e0); };
      if ($('#jToday')) $('#jToday').onclick = e => { e.stopPropagation(); $('#jStart').value = t; syncEnd(); };
      $('#jSave').onclick = () => {
        const s = val('jStart'), en = val('jEnd');
        if (en && !s) return toast('Indique d\'abord le début');
        if (en && en < s) return toast('La fin est avant le début');
        Object.assign(jar(c, id), { start: s, end: en, per: num(val('jPer')) || '', notes: val('jNotes'), opens: j.opens });
        save(); closeSheet(); render(); toast('Bocal enregistré');
      };
      $('#cancel').onclick = () => closeSheet();
    });
}

const VIEWS = { plus: vPlus, apparence: vApparence, partage: vPartage, recherche: vSearch, '': vHome, agenda: vAgenda, cultures: vCultures, journal: vJournal, recolte: vRecolte, curing: vCuring, album: vAlbum, memos: vMemos, stats: vStats, graines: vGraines, engrais: vEngrais, reglages: vReglages };
// barre du bas : toujours là, sauf sur l'écran de code
function drawNav(r) {
  let n = $('#bnav');
  if (!n) { n = document.createElement('nav'); n.id = 'bnav'; n.className = 'bnav'; document.body.appendChild(n); }
  const sec = r.split('-')[0], items = [['', 'home', 'Accueil'], ['agenda', 'agenda', 'Agenda'], ['cultures', 'cultures', 'Cultures'], ['journal', 'journal', 'Journal']];
  const inMore = !['', 'agenda', 'cultures', 'culture', 'journal'].includes(sec);
  n.innerHTML = items.map(([h, i, t]) => `<a href="#${h}" class="${(sec === h || (h === 'cultures' && sec === 'culture')) ? 'on' : ''}">${ICO[i]}<span>${t}</span></a>`).join('') + `<a href="#plus" class="${inMore ? 'on' : ''}">${ICO.more}<span>Plus</span></a>`;
}
function route() { return (location.hash || '').slice(1); }
function render() {
  if (seedTotal() > seedLimit() && !S.set.seedArmed) { S.set.seedArmed = 1; save(); }
  const r = route(), y = scrollY;
  $('#app').innerHTML = r.startsWith('journal-') ? vJournalOne(r.slice(8)) : r.startsWith('stats-') ? vStatsOne(r.slice(6)) : r.startsWith('culture-') ? vCultureOne(r.slice(8)) : r.startsWith('recolte-') ? vRecolteOne(r.slice(8)) : r.startsWith('bocal-') ? vBocal(r.slice(6)) : r.startsWith('jour-') ? vJour(r.slice(5)) : (VIEWS[r] || vHome)();
  scrollTo(0, y);
  drawNav(r);
  document.body.style.zoom = num(S.set.fs) > 1 ? S.set.fs : '';
  if (r === 'reglages') bioCheck();
  if (seedPopup) { seedPopup = false; setTimeout(seedWarn, 400); }
}
function seedWarn() {
  const low = S.seeds.filter(s => num(s.qty) > 0).sort((a, b) => num(a.qty) - num(b.qty));
  openSheet(`<div class="warn"><div class="warnic">!</div><h2 style="margin:0">Attention, stock de graines bas</h2></div>
    <p style="margin:12px 0">Il te reste <b style="color:var(--red)">${seedTotal()} graine${seedTotal() > 1 ? 's' : ''}</b>, toutes variétés confondues. Ton seuil est à ${seedLimit()}.</p>
    ${S.seeds.length ? `<div class="card small">${S.seeds.map(s => `<div class="row" style="padding:3px 0"><span class="grow">${esc(s.name)}${s.variety ? ' · ' + esc(s.variety) : ''}</span><b style="${num(s.qty) ? '' : 'color:var(--red)'}">${esc(num(s.qty))}</b></div>`).join('')}</div>` : ''}
    <div class="btns"><a class="btn main" href="#graines" id="warnGo">Voir mes graines</a><button class="btn" id="cancel">Plus tard</button></div>`,
    () => { $('#cancel').onclick = () => closeSheet(); });
}

// ---------- Feuilles de saisie ----------
let sheetOpen = false;
function openSheet(html, onReady) {
  $('#sheetIn').innerHTML = html;
  $('#sheet').classList.add('on'); $('#veil').classList.add('on');
  if (!sheetOpen) { sheetOpen = true; history.pushState({ sheet: 1 }, ''); }
  onReady && onReady();
}
// ferme la feuille ouverte puis en ouvre une autre
function closeAnd(fn) { if (!sheetOpen) return fn(); addEventListener('popstate', () => setTimeout(fn, 30), { once: true }); closeSheet(); }
function closeSheet(fromPop) {
  if (!sheetOpen) return;
  sheetOpen = false;
  $('#sheet').classList.remove('on'); $('#veil').classList.remove('on');
  if (!fromPop) history.back();
}
addEventListener('popstate', () => { if (sheetOpen) closeSheet(true); });
const field = (lab, inner, hint) => `<label><span>${lab}</span>${inner}</label>${hint ? `<p class="hint">${hint}</p>` : ''}`;
const val = id => $('#' + id).value.trim();

const GROW = 60; // croissance proposée à la création (modifiable dans chaque culture)
function cultForm(c, tpl) {
  const isNew = !c, t = today();
  // « Refaire cette culture » : mêmes graines, même croissance, à partir d'aujourd'hui
  if (!c && tpl) c = { name: tpl.name + ' (bis)', start: t, flo: addD(t, tpl.flo ? diff(tpl.start, tpl.flo) : GROW), end: '', water: waterNow(tpl), seeds: (tpl.seeds || []).filter(r => S.seeds.some(x => x.id === r.id)).map(r => ({ ...r })) };
  c = c || { start: t, flo: addD(t, GROW), end: addD(t, GROW), water: S.set.water };
  openSheet(`<h2>${isNew ? 'Nouvelle culture' : 'Modifier la culture'}</h2>
    ${field('Nom', `<input id="cName" value="${esc(c.name)}" placeholder="Ex. Tomates serre 1">`)}
    <label><span>Graines de cette culture <b id="cTot" style="color:var(--ink)"></b></span></label>
    <div id="cRows" class="list" style="margin:-6px 0 10px"></div>
    ${S.seeds.length ? '<button class="btn" id="cAddRow" style="width:100%;margin-bottom:6px">+ Ajouter une graine</button>' : ''}
    <p class="hint" style="margin:4px 0 18px">${S.seeds.length ? 'Les dates ci-dessous valent pour toutes les graines de la culture. Les graines ajoutées sont retirées du stock (et remises si tu les enlèves).' : 'Ajoute d\'abord tes graines dans la section Graines pour pouvoir les choisir ici.'}</p>
    <div class="two">${field('Début', `<input id="cStart" type="date" value="${esc(c.start)}">`)}${field('Début de la floraison', `<input id="cFlo" type="date" value="${esc(c.flo || '')}">`)}</div>
    <div class="card" id="cAvg" style="margin:-4px 0 16px"></div>
    <input type="hidden" id="cEnd" value="${esc(c.end || '')}">
    ${field('Arroser tous les (jours)', `<input id="cWater" type="number" inputmode="numeric" min="0" value="${esc(isNew ? (c.water ?? '') : waterNow(c))}">`, isNew || waterPlan(c).length < 2 ? '0 ou vide : pas d\'arrosage automatique.' : 'Historique : ' + waterPlan(c).map((p, i) => (i ? 'dès le ' + fmt(p.from, { day: 'numeric', month: 'short' }) + ' : ' : 'au départ : ') + (p.every || 'aucun') + (p.every ? ' j' : '')).join(', '))}
    <div id="cFromW" style="display:none">${field('Nouveau rythme à partir du', `<input id="cFrom" type="date" value="${today()}">`, 'Avant cette date, rien ne change : les arrosages déjà prévus ou cochés restent comme ils étaient.')}</div>
    ${field('Notes', `<textarea id="cNotes">${esc(c.notes || '')}</textarea>`)}
    <div class="btns"><button class="btn main" id="cSave">Enregistrer</button><button class="btn" id="cancel">Annuler</button>${isNew ? '' : '<button class="btn danger" id="cDel">Supprimer</button>'}</div>`,
    () => {
      const before = isNew ? [] : (c.seeds || []).map(r => ({ ...r }));
      let rows = (c.seeds || []).map(r => ({ ...r }));
      if (isNew && !rows.length && S.seeds.length) { const o = byAge(); rows.push({ id: (o.find(x => num(x.qty) > 0) || o[0]).id, n: 1 }); }
      const opts = sel => byAge().map(s => `<option value="${esc(s.id)}" ${s.id === sel ? 'selected' : ''}>${esc(s.name)}${s.variety ? ' · ' + esc(s.variety) : ''}${s.type ? ' (' + esc(s.type) + ')' : ''}${num(s.year) ? ' · ' + num(s.year) : ''} · ${num(s.floDays) ? num(s.floDays) + ' j' : '? j'} (${esc(s.qty)})</option>`).join('');
      let draw = () => {
        $('#cRows').innerHTML = rows.map((r, i) => `<div class="row" style="gap:8px">
          <select class="grow" data-ri="${i}">${opts(r.id)}</select>
          <div class="qty"><button type="button" data-rq="${i}:-1" aria-label="Moins">−</button><b style="min-width:2em">${esc(r.n)}</b><button type="button" data-rq="${i}:1" aria-label="Plus">+</button></div>
          <button type="button" class="back" data-rx="${i}" aria-label="Retirer" style="font-size:18px">×</button></div>`).join('');
        const tot = rows.reduce((a, r) => a + num(r.n), 0);
        $('#cTot').textContent = tot ? `· ${tot} au total` : '';
      };
      // dates : début + croissance = début floraison ; + floraison = fin. Ce qui est saisi dans la culture fait foi.
      let avg0; // moyenne au moment d'ouvrir
      const calc = () => {
        // moyenne de TOUTES les graines de la culture (pondérée par le nombre de graines)
        let sum = 0, cnt = 0, mn = Infinity, mx = 0; const missV = new Set();
        for (const r of rows) { const s = S.seeds.find(x => x.id === r.id), fd = s ? num(s.floDays) : 0, n = num(r.n) || 1; if (fd) { sum += fd * n; cnt += n; mn = Math.min(mn, fd); mx = Math.max(mx, fd); } else missV.add(r.id); }
        const miss = missV.size;
        return { avg: cnt ? Math.round(sum / cnt) : null, cnt, mn, mx, miss };
      };
      // la fin n'est pas saisie : début de floraison + moyenne des graines (une graine sans durée n'est pas comptée)
      function recalc() {
        const k = calc(), fl = val('cFlo'), st = val('cStart');
        let floD = k.avg;
        if (floD === null && $('#cFloD')) floD = num(val('cFloD')) || null;
        if (floD === null && !$('#cFloD') && !isNew && fl && c.end && c.end > fl) floD = diff(fl, c.end); // ancienne culture sans durées
        if (avg0 === undefined) avg0 = k.avg;
        const kept = !isNew && c.ext && c.end && fl === c.flo && k.avg === avg0; // culture prolongée
        const end = kept ? c.end : fl && floD !== null ? addD(fl, floD) : '';
        $('#cEnd').value = end;
        $('#cAvg').innerHTML = `<div class="row"><span class="grow">Fin prévue</span><b style="font-size:20px">${end ? fmt(end, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }) : '—'}</b></div>
          <p class="small mute" style="margin-top:4px">${kept ? `Date prolongée par toi · floraison ${diff(fl, end)} j` : k.avg !== null ? `Floraison <b style="color:var(--ink)">${k.avg} j</b> = moyenne de ${k.miss ? 'tes' : 'tes'} ${k.cnt} graine${k.cnt > 1 ? 's' : ''}${k.miss ? ' qui ont une durée' : ''}${k.mn !== k.mx ? ` (de ${k.mn} à ${k.mx} j)` : ''}` : 'Aucune graine choisie n\'a de durée de floraison.'}${st && fl ? ` · croissance ${diff(st, fl)} j` : ''}${end && st ? ` · ${diff(st, end)} j au total` : ''}</p>
          ${k.miss ? `<p class="small mute">${k.miss} variété${k.miss > 1 ? 's' : ''} sans durée de floraison, pas comptée${k.miss > 1 ? 's' : ''} : ajoute la durée dans Graines.</p>` : ''}
          ${k.avg === null ? `<label style="margin:10px 0 0"><span>Floraison (jours), en attendant</span><input id="cFloD" type="number" inputmode="numeric" min="0" value="${floD ?? ''}"></label>` : ''}`;
        if ($('#cFloD')) $('#cFloD').oninput = () => { const x = $('#cFloD'), pos = x.selectionStart; recalc(); const y = $('#cFloD'); if (y) { y.focus(); try { y.setSelectionRange(pos, pos); } catch (e) {} } };
      }
      const seedsChanged = () => recalc();
      draw = (orig => () => { orig(); seedsChanged(); })(draw);
      if (isNew && !c.name) $('#cFlo').value = addD(val('cStart') || t, GROW);
      draw();
      $('#cStart').onchange = () => { if (isNew) $('#cFlo').value = addD(val('cStart'), GROW); recalc(); };
      $('#cFlo').onchange = () => recalc();
      $('#cRows').onclick = e => {
        const b = e.target.closest('button'); if (!b) return;
        e.stopPropagation();
        if (b.dataset.rq) { const [i, d] = b.dataset.rq.split(':'); rows[i].n = Math.max(1, num(rows[i].n) + +d); }
        if (b.dataset.rx) rows.splice(+b.dataset.rx, 1);
        draw();
      };
      $('#cRows').onchange = e => { const i = e.target.dataset.ri; if (i !== undefined) { rows[i].id = e.target.value; seedsChanged(); } };
      if ($('#cAddRow')) $('#cAddRow').onclick = e => { e.stopPropagation(); const used = rows.map(r => r.id); const o = byAge(); const s = o.find(x => !used.includes(x.id) && num(x.qty) > 0) || o.find(x => !used.includes(x.id)) || o[0]; rows.push({ id: s.id, n: 1 }); draw(); };
      if (!isNew && c.start < today()) $('#cWater').oninput = () => { $('#cFromW').style.display = num(val('cWater')) !== waterNow(c) ? '' : 'none'; };
      $('#cSave').onclick = () => {
        // même graine choisie deux fois : on additionne
        const merged = []; for (const r of rows) { const m = merged.find(x => x.id === r.id); if (m) m.n += num(r.n); else merged.push({ id: r.id, n: num(r.n) }); }
        const d = { name: val('cName') || 'Culture', seeds: merged, start: val('cStart'), end: val('cEnd'), flo: val('cFlo'), water: val('cWater'), notes: val('cNotes') };
        if (!d.start) return toast('Il faut une date de début');
        if (d.end && d.end < d.start) return toast('La fin est avant le début');
        if (d.flo && (d.flo < d.start || (d.end && d.flo > d.end))) return toast('La floraison doit être entre début et fin');
        // stock : on retire la différence entre avant et après
        const delta = {};
        for (const r of before) delta[r.id] = (delta[r.id] || 0) + num(r.n);
        for (const r of merged) delta[r.id] = (delta[r.id] || 0) - num(r.n);
        for (const [id, v] of Object.entries(delta)) { const s = S.seeds.find(x => x.id === id); if (s && v) s.qty = Math.max(0, num(s.qty) + v); }
        if (isNew) S.cultures.push({ id: uid(), ...d });
        else {
          const nw = num(d.water); delete d.water;
          if (nw !== waterNow(c)) {
            const from = $('#cFromW').style.display === 'none' ? d.start : (val('cFrom') || today());
            if (from <= d.start) { c.water = nw; c.waterChanges = []; }
            else { c.waterChanges = (c.waterChanges || []).filter(w => w.from < from).concat({ from, every: nw }); }
          }
          if (d.end !== c.end) delete c.ext;
          Object.assign(c, d);
        }
        save(); closeSheet(); render(); toast('Enregistré');
      };
      $('#cancel').onclick = () => closeSheet();
      if (!isNew) $('#cDel').onclick = () => askDelete(`la culture « ${c.name} »`, () => { S.cultures = S.cultures.filter(x => x !== c); S.notes = S.notes.filter(n => n.cid !== c.id); PH.filter(p => p.cid === c.id).forEach(p => DB.del(p.id).catch(() => {})); PH = PH.filter(p => p.cid !== c.id); });
    });
}

function seedForm(s) {
  const isNew = !s; s = s || { qty: 0, unit: 'graines' };
  openSheet(`<h2>${isNew ? 'Nouvelles graines' : 'Modifier'}</h2>
    ${field('Nom', `<input id="gName" value="${esc(s.name)}" placeholder="Ex. Tomate">`)}
    ${field('Variété', `<input id="gVar" value="${esc(s.variety)}" placeholder="Ex. Cœur de bœuf">`)}
    <div class="two">${field('Quantité', `<input id="gQty" type="number" inputmode="decimal" value="${esc(s.qty)}">`)}${field('Unité', `<input id="gUnit" value="${esc(s.unit)}">`)}</div>
    <label><span>Type</span></label>
    <div class="seg" id="gType" style="margin:-6px 0 16px">${TYPES.map(t => `<label><input type="radio" name="gType" value="${t}" ${s.type === t ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div>
    ${field('Année d\'achat', `<input id="gYear" type="number" inputmode="numeric" value="${esc(s.year || new Date().getFullYear())}">`, 'Les graines les plus vieilles sont proposées en premier quand tu crées une culture. Même variété achetée une autre année : ajoute-la comme un nouveau sachet.')}
    ${field('Durée de floraison (jours)', `<input id="gFlo" type="number" inputmode="numeric" min="0" value="${esc(s.floDays || '')}" placeholder="Ex. 56">`, 'Indiquée sur le sachet. Sert à calculer la fin de la culture.')}
    ${field('Notes', `<textarea id="gNotes" placeholder="Fournisseur, date d'achat…">${esc(s.notes || '')}</textarea>`)}
    <div class="btns"><button class="btn main" id="gSave">Enregistrer</button><button class="btn" id="cancel">Annuler</button>${isNew ? '' : '<button class="btn danger" id="gDel">Supprimer</button>'}</div>`,
    () => {
      $('#gSave').onclick = () => {
        const d = { name: val('gName') || 'Graines', variety: val('gVar'), type: (document.querySelector('[name=gType]:checked') || {}).value || '', year: num(val('gYear')) || '', qty: num(val('gQty')), unit: val('gUnit'), floDays: num(val('gFlo')) || '', notes: val('gNotes') };
        if (isNew) S.seeds.push({ id: uid(), ...d }); else Object.assign(s, d);
        save(); closeSheet(); render(); toast('Enregistré');
      };
      $('#cancel').onclick = () => closeSheet();
      if (!isNew) $('#gDel').onclick = () => askDelete(`« ${s.name} »`, () => { S.seeds = S.seeds.filter(x => x !== s); });
    });
}

function fertForm(f) {
  const isNew = !f; f = f || { qty: 0, unit: 'ml', doseUnit: 'mlL', rules: [{ phase: 'cul', weeks: '', dose: '', n: 1 }], only: [] };
  let rules = (f.rules || []).map(r => ({ ...r }));
  openSheet(`<h2>${isNew ? 'Nouvel engrais' : 'Modifier l\'engrais'}</h2>
    ${field('Nom', `<input id="fName" value="${esc(f.name)}" placeholder="Ex. Engrais floraison">`)}
    ${field('La dose est donnée en', `<select id="fDU"><option value="mlL" ${f.doseUnit !== 'ml' ? 'selected' : ''}>Par litre d'eau (ex. 4 ml/L)</option><option value="ml" ${f.doseUnit === 'ml' ? 'selected' : ''}>Par arrosage entier (ex. 8 ml dans l'arrosoir)</option></select>`, '')}
    ${field('Unité de la dose', `<select id="fUnit"><option value="ml" ${f.unit !== 'cuil.' ? 'selected' : ''}>Millilitres (liquide)</option><option value="cuil." ${f.unit === 'cuil.' ? 'selected' : ''}>Cuillerées (poudre)</option></select>`, '')}
    <label><span>Règles (chaque période peut avoir sa dose et sa fréquence)</span></label>
    <div id="fRules" class="list" style="margin:-6px 0 10px"></div>
    <button type="button" class="btn" id="fAddRule" style="width:100%;margin-bottom:6px">+ Ajouter une règle</button>
    <p class="hint" style="margin:4px 0 18px">Semaine 1 = les 7 premiers jours de la phase (croissance : dès le début de la culture ; floraison : dès le début de la floraison). Aucune règle = juste le stock.</p>
    ${S.cultures.length ? field('Pour quelles cultures', `<div class="checks" id="fOnly">${S.cultures.map(c => `<label><input type="checkbox" value="${esc(c.id)}" ${(f.only || []).includes(c.id) ? 'checked' : ''}>${esc(c.name)}</label>`).join('')}</div>`, 'Rien de coché = toutes les cultures.') : ''}
    <div class="btns"><button class="btn main" id="fSave">Enregistrer</button><button class="btn" id="cancel">Annuler</button>${isNew ? '' : '<button class="btn danger" id="fDel">Supprimer</button>'}</div>`,
    () => {
      const unitLbl = () => { const u = $('#fUnit').value || 'ml'; return $('#fDU').value !== 'ml' ? u + '/L' : u; };
      const draw = () => {
        $('#fRules').innerHTML = rules.map((r, i) => `<div class="card rule">
          <div class="row" style="margin-bottom:10px"><b class="grow">Règle ${i + 1}</b><button type="button" class="back" data-rdel="${i}" aria-label="Retirer la règle" style="font-size:18px">×</button></div>
          <div class="two">
            <label><span>Phase</span><select data-rf="phase:${i}"><option value="cul" ${r.phase !== 'flo' ? 'selected' : ''}>Croissance</option><option value="flo" ${r.phase === 'flo' ? 'selected' : ''}>Floraison</option></select></label>
            <label><span>Semaines</span><input data-rf="weeks:${i}" value="${esc(r.weeks)}" placeholder="Ex. 1-2 ou 5, 6"></label>
            <label><span>Dose (${esc(unitLbl())})</span><input data-rf="dose:${i}" inputmode="decimal" value="${esc(r.dose)}" placeholder="Ex. 8"></label>
            <label><span>Arrosages</span><select data-rf="n:${i}">${[1, 2, 3, 4, 5, 6, 8, 10].map(n => `<option value="${n}" ${(+r.n || 1) === n ? 'selected' : ''}>${n === 1 ? 'Tous' : '1 sur ' + n}</option>`).join('')}</select></label>
          </div></div>`).join('');
      };
      draw();
      $('#fRules').oninput = $('#fRules').onchange = e => { const t = e.target.dataset.rf; if (!t) return; const [k, i] = t.split(':'); rules[i][k] = e.target.value; };
      $('#fRules').onclick = e => { const b = e.target.closest('[data-rdel]'); if (!b) return; e.stopPropagation(); rules.splice(+b.dataset.rdel, 1); draw(); };
      $('#fAddRule').onclick = e => { e.stopPropagation(); const l = rules[rules.length - 1]; rules.push({ phase: l ? l.phase : 'cul', weeks: '', dose: l ? l.dose : '', n: l ? l.n : 1 }); draw(); };
      $('#fDU').onchange = $('#fUnit').onchange = draw;
      $('#fSave').onclick = () => {
        const bad = rules.findIndex(r => !parseWeeks(r.weeks).length);
        if (bad >= 0) return toast(`Règle ${bad + 1} : indique les semaines, ex. 1-2`);
        const d = { name: val('fName') || 'Engrais', unit: val('fUnit') || 'ml', doseUnit: val('fDU'), rules: rules.map(r => ({ phase: r.phase === 'flo' ? 'flo' : 'cul', weeks: r.weeks, dose: r.dose, n: +r.n || 1 })),
          only: [...document.querySelectorAll('#fOnly input:checked')].map(i => i.value) };
        if (isNew) S.ferts.push({ id: uid(), ...d }); else Object.assign(f, d);
        save(); closeSheet(); render(); toast('Enregistré');
      };
      $('#cancel').onclick = () => closeSheet();
      if (!isNew) $('#fDel').onclick = () => askDelete(`« ${f.name} »`, () => { S.ferts = S.ferts.filter(x => x !== f); });
    });
}

const KINDS = ['Taille', 'Rempotage', 'Traitement', 'Tuteurage', 'Observation', 'Autre'];
const noteTitle = n => (n.kind && n.kind !== 'Autre' ? `<b>${esc(n.kind)}</b>${n.text ? ' · ' : ''}` : '') + esc(n.text || '');
function noteForm(n, day, cid) {
  const isNew = !n;
  const dd = isNew ? day : n.d;
  const active = S.cultures.filter(c => c.start <= dd && (realEnd(c) || c.start) >= dd);
  n = n || { d: day, text: '', kind: 'Taille', cid: cid || (active.length === 1 ? active[0].id : '') };
  const list = active.concat(cultSort().filter(c => !active.includes(c)));
  openSheet(`<h2>${isNew ? 'Ajouter une action' : 'Modifier l\'action'}</h2>
    ${field('Jour', `<input id="nDay" type="date" value="${esc(n.d)}">`)}
    ${field('Pour quelle culture', `<select id="nCult">${S.cultures.length ? (n.cid ? '' : '<option value="">Choisir…</option>') : '<option value="">Aucune culture</option>'}${list.map(c => `<option value="${esc(c.id)}" ${c.id === n.cid ? 'selected' : ''}>${esc(c.name)}${active.includes(c) ? ' (en cours)' : ''}</option>`).join('')}</select>`, active.length === 1 && isNew ? 'Une seule culture en cours ce jour-là : choisie automatiquement.' : '')}
    <label><span>Ce que tu as fait</span></label>
    <div class="checks" id="nKinds" style="margin:-6px 0 14px">${KINDS.map(k => `<label><input type="radio" name="nKind" value="${k}" ${(n.kind || 'Autre') === k ? 'checked' : ''}>${k}</label>`).join('')}</div>
    ${field('Détails', `<textarea id="nText" placeholder="Ex. taille des gourmands sur les tomates">${esc(n.text)}</textarea>`)}
    <div class="btns"><button class="btn main" id="nSave">Enregistrer</button><button class="btn" id="cancel">Annuler</button>${isNew ? '' : '<button class="btn danger" id="nDel">Supprimer</button>'}</div>`,
    () => {
      $('#nSave').onclick = () => {
        const kind = (document.querySelector('[name=nKind]:checked') || {}).value || 'Autre';
        const d = { d: val('nDay') || day, cid: val('nCult'), kind, text: val('nText') };
        if (S.cultures.length && !d.cid) return toast('Choisis la culture concernée');
        if (kind === 'Autre' && !d.text) return toast('Écris ce que tu as fait');
        if (isNew) S.notes.push({ id: uid(), ...d }); else Object.assign(n, d);
        selDay = d.d; save(); closeSheet(); render(); toast('Ajouté au récap');
      };
      $('#cancel').onclick = () => closeSheet();
      if (!isNew) $('#nDel').onclick = () => askDelete('cette action', () => { S.notes = S.notes.filter(x => x !== n); });
    });
}

function askDelete(what, doIt) {
  openSheet(`<h2>Supprimer ${esc(what)} ?</h2><p class="mute">Ce n'est pas récupérable, sauf depuis une copie de secours.</p>
    <div class="btns"><button class="btn main" id="yes" style="background:var(--red)">Supprimer</button><button class="btn" id="cancel">Annuler</button></div>`,
    () => { $('#yes').onclick = () => { const u = snap('Remis comme avant'); doIt(); save(); closeSheet(); render(); toast('Supprimé', u); }; $('#cancel').onclick = () => closeSheet(); });
}

// ---------- Copie de secours et agenda du téléphone ----------
const download = (name, text, type) => dlBlob(name, new Blob([text], { type }));
// ---------- Résumé pour Jarvis (panneau de contrôle) ----------
// Un mail à soi-même : quelques lignes lisibles, puis un bloc STICKY-JARVIS-1 (JSON, deflate-raw, base64url) que Jarvis décode.
// Jamais de photos, de variétés, de stock ni de notes. Format décrit dans README.md.
function jarvisData() {
  const t = today(), cs = S.cultures.filter(c => c.start && !cut(c)), taches = [];
  const ev = byDay(allEvents().filter(e => cs.includes(e.c) && e.d >= addD(t, -7)));
  for (const d of Object.keys(ev).sort()) for (const c of cs) {
    const es = ev[d].filter(e => e.c === c), rows = taskState(es);
    const lien = d + '~' + c.id, arr = rows.filter(x => x.e.t !== 'cure'), cure = rows.filter(x => x.e.t === 'cure');
    if (arr.length) {
      const o = { id: 'a~' + lien, d, c: c.id, quoi: es.some(e => e.t === 'water') ? 'Arroser' : 'Engrais', fait: arr.every(x => x.ok) };
      const fs = es.filter(e => e.t === 'fert').map(e => e.f.name + doseTxt(e).replace(' · ', ' '));
      if (fs.length) o.engrais = fs;
      taches.push(o);
    }
    if (cure.length && d <= addD(t, 60)) taches.push({ id: 'b~' + lien, d, c: c.id, quoi: 'Ouvrir les bocaux', fait: cure.every(x => x.ok) });
  }
  return { v: 1, envoi: new Date().toISOString(), jour: t, appli: APP_V, cultures: cs.map(c => ({ id: c.id, nom: c.name, debut: c.start, floraison: c.flo || null, fin: c.end || null })), taches };
}
async function jarvisText(o) {
  const z = new Uint8Array(await new Response(new Blob([JSON.stringify(o)]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
  let bin = ''; for (const b of z) bin += String.fromCharCode(b);
  const code = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const next = o.taches.filter(x => !x.fait && x.d >= o.jour).slice(0, 3);
  return [`Résumé Sticky du ${dayTxt(o.jour)}`, ...o.cultures.map(c => `${c.nom} : début ${dayTxt(c.debut)}${c.floraison ? ', floraison ' + dayTxt(c.floraison) : ''}${c.fin ? ', fin prévue ' + dayTxt(c.fin) : ''}`),
    ...next.map(x => `${fmt(x.d)} : ${x.quoi}${x.engrais ? ' + ' + x.engrais.join(', ') : ''}`), '', 'Ne modifie pas la suite, elle est pour Jarvis.', 'STICKY-JARVIS-1', ...code.match(/.{1,64}/g), 'FIN-STICKY'].join('\n');
}
async function jarvisSheet() {
  const o = jarvisData();
  if (!o.cultures.length) return toast('Aucune culture en cours à envoyer');
  let txt; try { txt = await jarvisText(o); } catch (e) { return say('Résumé impossible', e.message); }
  const todo = o.taches.filter(x => !x.fait).length, last = o.taches.length ? o.taches[o.taches.length - 1].d : null, title = 'Sticky pour Jarvis ' + o.jour, can = !!navigator.share;
  openSheet(`<h2>Envoyer à Jarvis</h2>
    <div class="card">${o.cultures.map(c => `<p><b>${esc(c.nom)}</b></p>`).join('')}<p>${plur(todo, 'tâche')} à venir ou en retard${last ? ', jusqu\'au ' + dayTxt(last) : ''}</p></div>
    <p class="small mute" style="margin-top:12px">${can ? 'Choisis Gmail et envoie le mail à toi-même, sans changer le texte.' : 'Copie le texte, puis colle-le dans un mail à toi-même.'} Dedans : le nom des cultures, les dates, les arrosages et les engrais avec leurs doses. Pas de photos, de variétés, de stock ni de notes.</p>
    <div class="btns">${can ? '<button class="btn main" id="jvSend" style="flex:1 1 100%">Envoyer par mail</button>' : ''}<button class="btn${can ? '' : ' main'}" id="jvCopy" style="flex:1 1 100%">Copier le texte</button><button class="btn" id="cancel" style="flex:1">Fermer</button></div>`, () => {
    $('#cancel').onclick = () => closeSheet();
    const noted = m => { S.set.lastJarvis = today(); save(); closeSheet(); render(); toast(m); };
    if (can) $('#jvSend').onclick = async () => {
      try { await navigator.share({ title, text: txt }); } catch (e) { return e && e.name === 'AbortError' ? null : toast('Le partage n\'a pas marché : copie le texte'); }
      noted('Résumé transmis. Vérifie que le mail est bien parti');
    };
    $('#jvCopy').onclick = async () => { try { await navigator.clipboard.writeText(txt); } catch (e) { return toast('Copie refusée par le téléphone'); } noted('Texte copié'); };
  });
}
// ouvert par Jarvis avec #jour-AAAA-MM-JJ : les tâches de ce jour, à cocher ici. Le lien ne coche jamais rien tout seul.
function vJour(d) {
  if (!/^\d{4}-\d\d-\d\d$/.test(d) || ds(pd(d)) !== d) return vHome();
  const es = (byDay(allEvents())[d] || []).slice().sort((a, b) => ORDER[a.t] - ORDER[b.t]);
  return `${top(d === today() ? 'Aujourd\'hui' : 'À valider')}<h2 style="text-transform:capitalize;margin-top:0">${fmt(d, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
  <div class="card">${es.length ? dayRows(es) : '<p class="mute">Rien ce jour-là.</p>'}</div>
  <p class="mute small" style="margin-top:12px">Coche ce que tu as fait. Dans Jarvis, enlève aussi la tâche : il ne voit pas ce que tu coches ici avant le prochain envoi.</p>
  <div class="btns"><a class="btn" href="#agenda">Voir l'agenda</a></div>`;
}
function exportIcs() {
  const h = (S.set.icsH || '18:00').replace(':', '') + '00', t = today(), lim = addD(t, 60);
  const ev = allEvents().filter(e => e.d >= t && e.d <= lim);
  const days = byDay(ev);
  const clean = s => String(s).replace(/[\\;,]/g, m => '\\' + m).replace(/\n/g, '\\n');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Mes cultures//FR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  for (const d of Object.keys(days).sort()) {
    const lines = days[d].sort((a, b) => ORDER[a.t] - ORDER[b.t]).map(e => {
      const cn = e.c ? e.c.name : '';
      if (e.t === 'fert') return `Engrais ${e.f.name}${doseTxt(e).replace(' · ', ' : ')} - ${cn}`;
      if (e.t === 'cure') return `Ouvrir le bocal ${seedName(e.sid)} (${e.j.per}x) - ${cn}`;
      if (e.t === 'note') return `${e.n.kind && e.n.kind !== 'Autre' ? e.n.kind + ' : ' : 'Note : '}${e.n.text}`;
      return `${LABEL[e.t]} - ${cn}`;
    });
    const sum = days[d].some(e => e.t === 'water' || e.t === 'fert') ? 'Plantes : ' + [...new Set(days[d].filter(e => e.t === 'water' || e.t === 'fert').map(e => e.t === 'water' ? 'arrosage' : 'engrais'))].join(' + ') : 'Plantes : ' + lines[0];
    const dt = d.replace(/-/g, '') + 'T' + h;
    L.push('BEGIN:VEVENT', `UID:mes-cultures-${d}@local`, `DTSTAMP:${stamp}`, `DTSTART:${dt}`, 'DURATION:PT15M', `SUMMARY:${clean(sum)}`, `DESCRIPTION:${clean(lines.join('\n'))}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${clean(sum)}`, 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT');
  }
  L.push('END:VCALENDAR');
  if (L.length < 7) return toast('Rien à envoyer sur 60 jours');
  download(`cultures-${t}.ics`, L.join('\r\n'), 'text/calendar');
  toast('Fichier créé : ouvre-le pour l\'ajouter');
}

// ---------- Fin de l'essai des notifications (0.94) ----------
// efface ce que l'essai a laissé sur le téléphone : réveil par Chrome, notification affichée, base et réglages
async function endNotifs() {
  if (S.set.notif) { delete S.set.notif; save(); }
  try { indexedDB.deleteDatabase('mes-cultures-notif'); } catch (e) {}
  try {
    const reg = await navigator.serviceWorker.ready;
    (await reg.getNotifications()).forEach(n => n.close());
    if (reg.periodicSync) await reg.periodicSync.unregister('taches');
  } catch (e) {}
}

// ---------- Code d'accès (verrouille l'écran ; ne chiffre pas les données) ----------
const LOCKK = 'mes-cultures-code';
const sha = async t => {
  try { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
  catch (e) { let h = 0; for (const c of t) h = (h * 31 + c.charCodeAt(0)) | 0; return 'x' + h; }
};
let lockData = (() => { try { return JSON.parse(localStorage.getItem(LOCKK)); } catch (e) { return null; } })();
let pin = '', stage = 'enter', first = '', changing = false, target = 'code', hiddenAt = 0, picking = false;
const norm = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, '');
const LT = { new1: 'Choisis un code à 4 chiffres', new2: 'Retape le code pour confirmer', enter: 'Entre ton code', forgot: '' };
// dessins à la place des chiffres (touche 0 à 9)
const SYM = ['<circle cx="24" cy="24" r="13"/>', '<path d="M24 6c8 11 13 17 13 23a13 13 0 0 1-26 0c0-6 5-12 13-23z"/>', '<path d="M10 38C8 18 22 8 40 9c1 18-9 32-30 29zM10 38l16-17"/>', '<circle cx="24" cy="24" r="8"/><path d="M24 5v6M24 37v6M5 24h6M37 24h6M11 11l4 4M33 33l4 4M37 11l-4 4M15 33l-4 4"/>', '<path d="M34 31A16 16 0 1 1 20 9a13 13 0 0 0 14 22z"/>', '<path d="M24 6l5.500 12 13 1.500-9.500 9 2.500 13L24 35l-11.500 6.500 2.500-13-9.500-9 13-1.500z"/>', '<path d="M27 5L11 27h11l-2 16 17-23H26z"/>', '<path d="M24 41C10 31 6 24 6 17a9 9 0 0 1 18-3 9 9 0 0 1 18 3c0 7-4 14-18 24z"/>', '<path d="M16 6h16M17 6v7c-5 2-7 5-7 9v14a6 6 0 0 0 6 6h16a6 6 0 0 0 6-6V22c0-4-2-7-7-9V6"/>', '<path d="M24 7l17 30H7z"/>'];
const keyFace = k => ui('pad') === 'symboles' && k !== '⌫' ? `<svg viewBox="0 0 48 48" width="34" height="34" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${SYM[k]}</svg>` : k;
let newKind = 'code';
const kindNow = () => stage === 'enter' ? (lockData && lockData.kind || 'code') : newKind;
const LTS = { new1: 'Dessine ton schéma', new2: 'Redessine-le pour confirmer', enter: 'Dessine ton schéma' };
function lockScreen(change, tgt, kind) {
  newKind = kind || (lockData && lockData.kind) || 'code';
  changing = !!change; target = tgt || 'code'; pin = ''; first = '';
  stage = lockData ? 'enter' : 'new1';
  drawLock(tgt === 'voir' ? 'Aperçu : ouvre-le, ou annule' : change ? (kindNow() === 'schema' ? 'Dessine d\'abord ton schéma actuel' : 'Entre d\'abord ton code actuel') : '');
  $('#lock').classList.add('on'); document.body.classList.add('lockd');
}
function drawLock(msg, bad) {
  if (stage === 'recov') {
    $('#lock').innerHTML = `<form class="lockin" id="lkRecov" style="text-align:start"><p class="locktitle" style="text-align:center">Question de secours</p>
      <p class="lockmsg" style="color:#bbb;text-align:center">Si tu oublies ton code : 2 indices s'afficheront, et tu devras taper le mot réponse. Rien de tout ça n'est envoyé nulle part.</p>
      <p class="lockmsg" style="text-align:center">${msg || '&nbsp;'}</p>
      <label><span>Indice 1</span><input id="lkQ1" autocomplete="off"></label>
      <label><span>Indice 2</span><input id="lkQ2" autocomplete="off"></label>
      <label><span>Mot réponse</span><input id="lkA" type="password" autocomplete="off"></label>
      <label><span>Mot réponse, encore une fois</span><input id="lkA2" type="password" autocomplete="off"></label>
      <div class="btns" style="justify-content:center"><button class="btn main" type="submit">Enregistrer</button>${changing ? '<button class="btn" type="button" data-k="cancel">Annuler</button>' : ''}</div></form>`;
    return;
  }
  if (stage === 'forgot') {
    const has = lockData && lockData.q1;
    $('#lock').innerHTML = `<form class="lockin" id="lkForgot"><img src="icon-192.png" alt="" class="lockic"><p class="locktitle">Code oublié</p>
      ${has ? `<div class="hints"><span>${esc(lockData.q1)}</span><span>${esc(lockData.q2)}</span></div>
        <p class="lockmsg">${msg || '&nbsp;'}</p>
        <input id="lkAns" autocomplete="off" placeholder="Le mot réponse" style="text-align:center">
        <div class="btns" style="justify-content:center"><button class="btn" type="button" id="lkBack">Retour</button><button class="btn main" type="submit">Valider</button></div>`
      : `<p class="lockmsg" style="color:#bbb">Aucune question de secours n'a été enregistrée.</p><div class="btns" style="justify-content:center"><button class="btn" type="button" id="lkBack">Retour</button></div>`}
      <p class="small mute" style="margin-top:28px">En dernier recours, tu peux tout effacer (cultures, graines, photos) et restaurer une copie de secours ensuite.</p>
      <button class="btn danger" type="button" id="lkWipe" style="margin-top:8px">Tout effacer</button></form>`;
    return;
  }
  const sch = kindNow() === 'schema';
  $('#lock').innerHTML = `<div class="lockin${bad ? ' shake' : ''}">${ui('lockLogo') === 'oui' ? '<img src="icon-192.png" alt="" class="lockic">' : ''}<p class="locktitle">${(sch ? LTS : LT)[stage]}</p><p class="lockmsg">${msg || '&nbsp;'}</p>
    ${sch ? `<svg id="schema" viewBox="0 0 300 300" role="img" aria-label="Schéma : relie au moins 4 points"><polyline points=""/>${[0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => `<circle cx="${50 + i % 3 * 100}" cy="${50 + Math.floor(i / 3) * 100}" r="11"/>`).join('')}</svg>${changing ? '<button class="btn" data-k="cancel">Annuler</button>' : ''}`
    : `<div class="dots">${[0, 1, 2, 3].map(i => `<i class="${i < pin.length ? 'on' : ''}"></i>`).join('')}</div>
    <div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 'x', 0, '⌫'].map(k => k === 'x' ? (changing ? '<button data-k="cancel" class="small">Annuler</button>' : '<span></span>') : `<button data-k="${k}" aria-label="${k === '⌫' ? 'Effacer' : 'Touche ' + k}">${keyFace(k)}</button>`).join('')}</div>`}
    ${stage === 'enter' && !changing && lockData && lockData.bio ? '<button class="btn" data-k="bio" style="margin-top:14px">Utiliser l\'empreinte</button>' : ''}
    ${stage === 'enter' && !changing ? `<button class="forgot" data-k="forgot">${sch ? 'Schéma' : 'Code'} oublié ?</button>` : ''}</div>`;
}
// schéma : on relie les points du doigt ; un point sauté en ligne droite est pris aussi, comme sur Android
let sPath = null, sBusy = false;
const sPt = e => { const v = $('#schema'), r = v.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 300, (e.clientY - r.top) / r.height * 300]; };
const sXY = i => [50 + i % 3 * 100, 50 + Math.floor(i / 3) * 100];
function sMove(e) {
  const p = sPt(e), hit = [0, 1, 2, 3, 4, 5, 6, 7, 8].find(i => { const [x, y] = sXY(i); return Math.hypot(x - p[0], y - p[1]) < 36; });
  if (hit !== undefined && !sPath.includes(hit)) {
    if (sPath.length) { const a = sPath[sPath.length - 1], mx = (a % 3 + hit % 3) / 2, my = (Math.floor(a / 3) + Math.floor(hit / 3)) / 2, m = my * 3 + mx; if (Number.isInteger(mx) && Number.isInteger(my) && !sPath.includes(m)) sPath.push(m); }
    sPath.push(hit); vib();
  }
  $('#schema polyline').setAttribute('points', [...sPath.map(sXY), p].map(q => q.join()).join(' '));
  $('#schema').querySelectorAll('circle').forEach((c, i) => c.classList.toggle('on', sPath.includes(i)));
}
$('#lock').addEventListener('pointerdown', e => { if (sBusy || !e.target.closest('#schema')) return; e.preventDefault(); sPath = []; $('#lock').setPointerCapture(e.pointerId); sMove(e); });
$('#lock').addEventListener('pointermove', e => { if (sPath && $('#schema')) sMove(e); });
$('#lock').addEventListener('pointercancel', () => { sPath = null; if ($('#schema')) drawLock(); });
$('#lock').addEventListener('pointerup', async () => {
  if (!sPath) return; const p = sPath; sPath = null;
  if (p.length < 4) return drawLock(p.length > 1 ? 'Relie au moins 4 points' : '');
  sBusy = true; pin = 's' + p.join(''); try { await entered(); } finally { sBusy = false; }
});
async function keyIn(k) {
  if (k === 'cancel') return unlock();
  if (k === 'forgot') { stage = 'forgot'; return drawLock(); }
  if (k === 'bio') return bioUnlock();
  if (k === '⌫') { pin = pin.slice(0, -1); return drawLock(); }
  if (pin.length >= 4) return;
  pin += k; drawLock();
  if (pin.length < 4) return;
  await new Promise(r => setTimeout(r, 150));
  return entered();
}
// code ou schéma complet : création, confirmation ou vérification
async function entered() {
  const sch = kindNow() === 'schema';
  if (stage === 'new1') { first = pin; pin = ''; stage = 'new2'; return drawLock(); }
  if (stage === 'new2') {
    if (pin !== first) { stage = 'new1'; pin = ''; first = ''; return drawLock(sch ? 'Les deux schémas ne sont pas pareils. Recommence.' : 'Les deux codes ne sont pas pareils. Recommence.', true); }
    const salt = uid() + uid();
    lockData = { ...(lockData || {}), salt, kind: newKind, h: await sha(salt + pin) }; // garde la question de secours
    try { localStorage.setItem(LOCKK, JSON.stringify(lockData)); } catch (e) {}
    toast(sch ? 'Schéma enregistré' : changing ? 'Code changé' : 'Code enregistré');
    if (!lockData.q1) { stage = 'recov'; return drawLock(); }
    unlock(); return render();
  }
  if (await sha(lockData.salt + pin) === lockData.h) {
    if (changing && target === 'voir') return unlock();
    if (changing) { pin = ''; stage = target === 'recov' ? 'recov' : 'new1'; return drawLock(); }
    if (!lockData.q1) { stage = 'recov'; return drawLock(); }
    return unlock();
  }
  pin = ''; drawLock(sch ? 'Schéma incorrect' : 'Code incorrect', true);
}
// ---------- Empreinte (WebAuthn, sur le téléphone seulement) ----------
// Le code reste toujours utilisable. L'empreinte n'est qu'un raccourci pour déverrouiller l'écran.
const b64 = u => btoa(String.fromCharCode(...new Uint8Array(u))), unb64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
const rnd = n => crypto.getRandomValues(new Uint8Array(n));
async function bioAvail() { try { return !!(window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()); } catch (e) { return false; } }
async function bioCheck() {
  const box = $('#bioBox'), hint = $('#bioHint'); if (!box || (lockData && lockData.bio)) return;
  if (await bioAvail()) box.innerHTML = '<button class="btn" id="bioOn">Activer l\'empreinte</button>';
  else if (hint) hint.textContent = 'Empreinte non disponible ici (elle marchera seulement sur l\'appli installée, si le téléphone le permet).';
}
async function bioSetup() {
  try {
    const cr = await navigator.credentials.create({ publicKey: { challenge: rnd(32), rp: { name: 'Sticky' }, user: { id: rnd(16), name: 'sticky', displayName: 'Sticky' },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], timeout: 60000,
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' } } });
    lockData.bio = b64(cr.rawId); localStorage.setItem(LOCKK, JSON.stringify(lockData)); render(); toast('Empreinte activée');
  } catch (e) { toast('Empreinte refusée ou indisponible'); }
}
async function bioUnlock() {
  if (!lockData || !lockData.bio) return;
  try {
    const a = await navigator.credentials.get({ publicKey: { challenge: rnd(32), allowCredentials: [{ type: 'public-key', id: unb64(lockData.bio) }], userVerification: 'required', timeout: 60000 } });
    const flags = new Uint8Array(a.response.authenticatorData)[32];
    if (flags & 4) return unlock(); // l'empreinte (ou le code du téléphone) a bien été vérifiée
    drawLock('Empreinte non vérifiée, utilise le code', true);
  } catch (e) { drawLock('Empreinte annulée, utilise le code'); }
}
// délai sans redemander le code, compté depuis la dernière saisie du code (réglable, 15 min par défaut ; 0 = à chaque fois)
const UNLK = 'mes-cultures-unlock';
const lockMin = () => S.set.lockMin === undefined || S.set.lockMin === '' ? 15 : num(S.set.lockMin);
const unlockedAt = () => { try { return +localStorage.getItem(UNLK) || 0; } catch (e) { return 0; } };
const stillOpen = () => { const m = lockMin(), t = unlockedAt(); return m > 0 && t && Date.now() - t >= 0 && Date.now() - t < m * 60000; };
// à l'ouverture et au retour dans l'appli : code seulement si le délai est passé
function lockIfNeeded() {
  if (lockData && stillOpen()) { $('#lock').classList.remove('on'); $('#lock').innerHTML = ''; document.body.classList.remove('lockd'); return; }
  lockScreen();
}
function unlock() { if (stage === 'enter' || stage === 'new2' || stage === 'recov') { try { localStorage.setItem(UNLK, String(Date.now())); } catch (e) {} } changing = false; $('#lock').classList.remove('on'); $('#lock').innerHTML = ''; document.body.classList.remove('lockd'); }
$('#lock').addEventListener('click', e => {
  e.stopPropagation();
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'lkBack') { stage = 'enter'; pin = ''; return drawLock(); }
  if (b.id === 'lkWipe') {
    if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Sûr ? Touche encore'; return; }
    try { localStorage.removeItem(KEY); localStorage.removeItem(LOCKK); } catch (e) {}
    FD.replace([]).catch(() => {}); DB.clear().catch(() => {}).then(() => location.reload());
    return;
  }
  if (b.dataset.k) keyIn(b.dataset.k);
});
$('#lock').addEventListener('submit', async e => {
  e.preventDefault();
  if (e.target.id === 'lkRecov') {
    const q1 = $('#lkQ1').value.trim(), q2 = $('#lkQ2').value.trim(), a = norm($('#lkA').value), a2 = norm($('#lkA2').value);
    if (!q1 || !q2 || !a) return drawLock('Remplis les 2 indices et le mot réponse');
    if (a !== a2) return drawLock('Les deux mots réponse ne sont pas pareils');
    const rs = uid() + uid();
    Object.assign(lockData, { q1, q2, rs, rh: await sha(rs + a) });
    try { localStorage.setItem(LOCKK, JSON.stringify(lockData)); } catch (err) {}
    toast('Question de secours enregistrée'); return unlock();
  }
  if (e.target.id === 'lkForgot') {
    const a = norm($('#lkAns').value);
    if (a && await sha(lockData.rs + a) === lockData.rh) { stage = 'new1'; pin = ''; changing = false; return drawLock('Bonne réponse. Choisis un nouveau code.'); }
    return drawLock('Ce n\'est pas le bon mot');
  }
});
document.addEventListener('keydown', e => { if (!$('#lock').classList.contains('on') || e.target.matches('input,textarea') || !$('#lock .pad')) return; if (/^[0-9]$/.test(e.key)) keyIn(e.key); else if (e.key === 'Backspace') keyIn('⌫'); });
// au retour dans l'appli : code redemandé si le délai réglé est passé, ou toujours en mode « à chaque fois » (sauf retour de l'appareil photo ou de la galerie)
document.addEventListener('click', e => { if (e.target.closest('label') && e.target.closest('label').querySelector('input[type=file]')) picking = true; }, true);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hiddenAt = Date.now(); return; }
  if (picking) { picking = false; return; }
  if (lockData && hiddenAt && !$('#lock').classList.contains('on') && !stillOpen()) lockScreen();
});

// ---------- Gestes ----------
// glisser une tâche vers la droite = la cocher ; glisser le calendrier = changer de mois ; glisser une fiche = fiche suivante
let sw = null;
document.addEventListener('touchstart', e => {
  if (e.touches.length !== 1 || sheetOpen || $('#lock').classList.contains('on')) { sw = null; return; }
  const f = e.touches[0], t = e.target;
  sw = { x: f.clientX, y: f.clientY, at: Date.now(), task: t.closest('.task'), cal: t.closest('.cal,.swipe-wk'), skip: !!t.closest('input,textarea,select,.opgrid') };
  if (sw.task) sw.task.style.transition = 'none';
}, { passive: true });
document.addEventListener('touchmove', e => {
  if (!sw || !sw.task) return;
  const dx = e.touches[0].clientX - sw.x, dy = e.touches[0].clientY - sw.y;
  if (dx > 0 && Math.abs(dy) < 40) sw.task.style.transform = `translateX(${Math.min(dx, 90)}px)`;
}, { passive: true });
document.addEventListener('touchend', e => {
  if (!sw) return;
  const s = sw; sw = null;
  const f = e.changedTouches[0], dx = f.clientX - s.x, dy = f.clientY - s.y;
  if (s.task) { s.task.style.transition = 'transform .2s'; s.task.style.transform = ''; }
  if (s.skip || Math.abs(dy) > 50 || Date.now() - s.at > 800 || Math.abs(dx) < 70) return;
  if (s.task) { if (dx > 0) { const b = s.task.querySelector('.chk'); if (b) b.click(); } return; }
  if (s.cal) {
    if (agMode === 'semaine') { selDay = addD(selDay, dx < 0 ? 7 : -7); month = new Date(pd(selDay).getFullYear(), pd(selDay).getMonth(), 1); }
    else month = new Date(month.getFullYear(), month.getMonth() + (dx < 0 ? 1 : -1), 1);
    return render();
  }
  if (Math.abs(dx) < 90) return;
  const r = route(), m = r.match(/^(culture|recolte|bocal)-(.+)$/);
  if (!m) return;
  let ids;
  if (m[1] === 'culture') ids = S.cultures.slice().sort((a, b) => (b.start || '').localeCompare(a.start || '')).map(c => c.id);
  else if (m[1] === 'recolte') ids = cultSort().filter(c => c.start <= today()).map(c => c.id);
  else ids = cultSort().filter(finished).flatMap(c => (c.seeds || []).map(x => c.id + '~' + x.id));
  const i = ids.indexOf(m[2]), j = i + (dx < 0 ? 1 : -1);
  if (i < 0 || j < 0 || j >= ids.length) return toast(dx < 0 ? 'C\'est la dernière' : 'C\'est la première');
  location.replace('#' + m[1] + '-' + ids[j]);
}, { passive: true });
$('#toast').addEventListener('click', e => { if (e.target.id === 'undoBtn' && undoFn) { const f = undoFn; undoFn = null; $('#toast').classList.remove('on', 'act'); f(); } });

// ---------- Clics ----------
document.addEventListener('click', e => {
  const el = e.target.closest('button,a,[data-day]');
  if (!el) return;
  const d = el.dataset;
  if (el.classList.contains('back')) { e.preventDefault(); if (history.length > 1 && route()) history.back(); else location.hash = ''; return; }
  if (d.done) return toggleDone(d.done);
  if (d.group) { const u = snap(), ks = d.group.split(','), all = ks.every(k => S.done[k]); ks.forEach(k => { if (all || !S.done[k]) toggleDone(k, true); }); save(); render(); vib(); return toast(all ? 'Décoché' : 'Arrosage fait', u); }
  if (d.hide) {
    const u = snap(d.hide === 'graines' ? 'Alerte remise' : 'Retard remis');
    if (d.hide === 'graines') S.set.seedHide = seedTotal(); else S.set.lateHide = [...(S.set.lateHide || []).filter(x => x >= addD(today(), -7)), d.hide];
    save(); render(); return toast(d.hide === 'graines' ? 'Alerte enlevée' : 'Retard enlevé, toujours visible dans l\'agenda', u);
  }
  if (d.day) { selDay = d.day; return render(); }
  if (d.m) { month = new Date(month.getFullYear(), month.getMonth() + +d.m, 1); return render(); }
  if (d.agm) { agMode = d.agm; return render(); }
  if (d.chm) { chartMode = d.chm; return render(); }
  if (d.wk) { selDay = addD(selDay, 7 * +d.wk); month = new Date(pd(selDay).getFullYear(), pd(selDay).getMonth(), 1); return render(); }
  if (d.addday) return noteForm(null, d.addday);
  if (d.addact) return noteForm(null, today(), d.addact);
  if (d.open) {
    const [cid, sid, day] = d.open.split(':'), c = S.cultures.find(x => x.id === cid), j = c && c.cure && c.cure[sid];
    if (j) { const u = snap(); j.opens = j.opens || {}; const v = num(j.opens[day]); j.opens[day] = v >= num(j.per) ? 0 : v + 1; if (!j.opens[day]) delete j.opens[day]; save(); render(); vib(); toast(`Bocal ouvert ${num(j.opens[day])}/${num(j.per)}`, u); }
    return;
  }
  if (d.jar) { const [cid, sid] = d.jar.split(':'), c = S.cultures.find(x => x.id === cid); return c && jarForm(c, sid); }
  if (d.qphotoOpen !== undefined) { e.preventDefault(); e.stopPropagation(); return sheetOpen ? (closeAnd(() => photoSheet(d.qphotoOpen))) : photoSheet(d.qphotoOpen); }
  if (d.qact) { const r = runningC(); return sheetOpen ? closeAnd(() => noteForm(null, today(), r.length === 1 ? r[0].id : undefined)) : noteForm(null, today(), r.length === 1 ? r[0].id : undefined); }
  if (d.qmemo) return closeAnd(() => memoForm());
  if (d.qwater) return closeAnd(() => waterSheet());
  if (d.go) return goAfterSheet(d.go);
  if (d.ui) { const i = d.ui.indexOf(':'); setUi(d.ui.slice(0, i), d.ui.slice(i + 1)); applyUi(); return render(); }
  if (d.look) { const [, c, t] = LOOKS[d.look], u = snap('Couleurs d\'avant remises'); setUi('cols', Object.keys(c).length ? c : undefined); setUi('tabs', typeof t === 'string' ? Object.fromEntries(Object.keys(TABS).map(k => [k, t])) : undefined); applyUi(); render(); return toast('Ambiance changée', u); }
  if (d.fdel) { const id = d.fdel; if (id === 'app' && ui('wall') === 'photo') setUi('wall'); if (id === 'lock' && ui('lockWall') === 'photo') setUi('lockWall'); FD.del(id).catch(() => {}).then(loadFonds); return; }

  if (d.lk) {
    if (d.lk === lockKind()) return;
    if (d.lk === 'schema') return lockScreen(true, 'code', 'schema');
    setUi('pad', d.lk); if (lockData && lockData.kind === 'schema') return lockScreen(true, 'code', 'code');
    return render();
  }
  if (d.shc) { const day = val('shD'); shareCid = d.shc; render(); $('#shD').value = day; return; }
  if (d.redo) { const c = S.cultures.find(x => x.id === d.redo); return c && cultForm(null, c); }
  if (d.ext) { const c = S.cultures.find(x => x.id === d.ext); return c && extSheet(c); }
  if (d.fview) { const f = S.ferts.find(x => x.id === d.fview); return f && fertView(f); }
  if (d.flo) { const c = S.cultures.find(x => x.id === d.flo); return c && floSheet(c); }
  if (d.ph) return photoView(d.ph);
  if (d.memo) return memoForm((S.memos || []).find(m => m.id === d.memo));
  if (d.amode) { albumMode = d.amode; return render(); }
  if (d.zip) return zipPhotos(d.zip);
  if (d.harv) return harvForm(S.cultures.find(c => c.id === d.harv));
  if (d.cult) { const c = S.cultures.find(x => x.id === d.cult); return c && locked(c) ? toast('Culture terminée : plus modifiable') : cultForm(c); }
  if (d.share) { const c = S.cultures.find(x => x.id === d.share); if (c) shareCard(c).catch(() => toast('Image impossible à créer')); return; }
  if (d.cdel) { const c = S.cultures.find(x => x.id === d.cdel); if (c) askDelete(`la culture « ${c.name} »`, () => { S.cultures = S.cultures.filter(x => x !== c); S.notes = S.notes.filter(n => n.cid !== c.id); PH.filter(p => p.cid === c.id).forEach(p => DB.del(p.id).catch(() => {})); PH = PH.filter(p => p.cid !== c.id); }); return; }
  if (d.note) return noteForm(S.notes.find(n => n.id === d.note));
  if (d.edit) { const [k, id] = d.edit.split(':'); return k === 'seed' ? seedForm(S.seeds.find(x => x.id === id)) : fertForm(S.ferts.find(x => x.id === id)); }
  if (d.q) {
    const [k, id, s] = d.q.split(':'), x = (k === 'seed' ? S.seeds : S.ferts).find(y => y.id === id);
    if (x) { x.qty = Math.max(0, Math.round((num(x.qty) + +s) * 100) / 100); save(); render(); }
    return;
  }
  switch (el.id) {
    case 'addCult': return cultForm();
    case 'addSeed': return seedForm();
    case 'addFert': return fertForm();
    case 'addNote': return noteForm(null, selDay);
    case 'quickAdd': return quickSheet();
    case 'bkLater': S.set.backupSnooze = today(); save(); return render();
    case 'bio': return bioUnlock();
    case 'bioOn': return bioSetup();
    case 'bioOff': delete lockData.bio; try { localStorage.setItem(LOCKK, JSON.stringify(lockData)); } catch (e) {} render(); return toast('Empreinte désactivée');
    case 'addMemo': return memoForm();
    case 'goToday': selDay = today(); month = new Date(pd(selDay).getFullYear(), pd(selDay).getMonth(), 1); return render();
    case 'shNo': return clearShared().then(() => { location.replace('#'); render(); });
    case 'shOk': { const files = shared.slice(), cid = shareCid, day = val('shD') || today(); el.disabled = true; return addPhotos(cid, files, day > today() ? today() : day).then(async bad => {
      await clearShared(); if (bad.length === files.length) { shared = bad; return render(); }
      location.replace('#culture-' + cid); }); }
    case 'fakeUpd': updReady = 'test'; location.hash = ''; return;
    case 'updGo': return applyUpdate();
    case 'lockSee': return lockScreen(true, 'voir');
    case 'uiReset': { const u = snap('Ton look est remis'), pad = ui('pad'); delete S.set.ui; delete S.set.fs; setUi('pad', pad); applyUi(); render(); return toast('Look d\'origine remis', u); }
    case 'exp': return backupSheet();
    case 'imp': filePick = true; picking = true; IMP.value = ''; return IMP.click();
    case 'ics': return exportIcs();
    case 'jarvis': return jarvisSheet();
    case 'chCode': return lockScreen(true);
    case 'chRecov': return lockScreen(true, 'recov');
    case 'install': deferredInstall && deferredInstall.prompt(); deferredInstall = null; return render();
  }
});
$('#veil').addEventListener('click', () => closeSheet());
document.addEventListener('change', e => {
  const id = e.target.id;
  if (e.target.dataset.qphoto && e.target.files.length) { const cid = val('qpC'), day = val('qpD') || today(), files = [...e.target.files]; closeSheet(); addPhotos(cid, files, day > today() ? today() : day); e.target.value = ''; return; }
  const D = e.target.dataset;
  if (D.fond && e.target.files.length) { setFond(D.fond, e.target.files[0]); return; }
  if (D.uir) { setUi(D.uir, num(e.target.value)); return; }
  if (D.col) { setUi('cols', { ...(ui('cols') || {}), [D.col]: e.target.value }); applyUi(); return render(); }
  if (D.tabcol) { setUi('tabs', { ...(ui('tabs') || {}), [D.tabcol]: e.target.value }); return render(); }
  if (id === 'fakeShare' && e.target.files.length) { shared = [...e.target.files]; location.hash = 'partage'; return; }
  if (id === 'sWater') { S.set.water = num(e.target.value); save(); toast('Enregistré'); }
  if (id === 'sLock') { S.set.lockMin = num(e.target.value); save(); toast('Enregistré'); }
  if (id === 'sFs') { S.set.fs = num(e.target.value) || 1; save(); render(); }
  if (['sArea', 'sGoal', 'sRefD', 'sRefB'].includes(id)) { const k = { sArea: 'area', sGoal: 'goalG', sRefD: 'refDays', sRefB: 'refBase' }[id]; S.set[k] = id === 'sRefB' ? e.target.value : (num(e.target.value) || ''); save(); render(); toast('Enregistré'); }
  if (e.target.dataset.photo && e.target.files.length) { addPhotos(e.target.dataset.photo, [...e.target.files]); e.target.value = ''; }
  if (id === 'sSeedMin') { S.set.seedMin = Math.max(1, num(e.target.value) || 9); S.set.seedArmed = seedTotal() > S.set.seedMin ? 1 : S.set.seedArmed; save(); render(); toast('Enregistré'); }
  if (id === 'icsH') { S.set.icsH = e.target.value || '18:00'; save(); }
});
document.addEventListener('input', e => { const D = e.target.dataset; if (!D || !D.uir) return; S.set.ui = { ...(S.set.ui || {}), [D.uir]: num(e.target.value) }; $('#v-' + D.uir).textContent = e.target.value + D.u; applyUi(); });
addEventListener('hashchange', () => { if (sheetOpen) { sheetOpen = false; $('#sheet').classList.remove('on'); $('#veil').classList.remove('on'); } scrollTo(0, 0); render(); });
addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredInstall = e; render(); });
// au retour du sélecteur de fichiers (Android), ne pas redessiner : ça remplacerait le champ fichier avant qu'il reçoive le fichier choisi
let filePick = false;
document.addEventListener('click', e => { if (e.target.matches && e.target.matches('input[type=file]')) filePick = true; }, true);
document.addEventListener('visibilitychange', () => { if (document.hidden) return; if (filePick) { filePick = false; return; } render(); });

if (!S.set.since) { S.set.since = today(); save(); }
// champ fichier de « Restaurer une copie » : créé une seule fois, hors de #app, pour qu'un nouvel affichage ne le remplace jamais
const IMP = document.createElement('input'); IMP.type = 'file'; IMP.hidden = true; document.body.appendChild(IMP);
IMP.addEventListener('change', async () => {
  const file = IMP.files && IMP.files[0]; if (!file) return;
  try {
    if (await isSealed(file)) return askPw(file);
    restoreText(await file.text(), file.name);
  } catch (e) { say('Fichier illisible', `Impossible de lire « ${file.name} » : ${e.message}`); }
});
// message simple dans une feuille
function say(title, txt) {
  openSheet(`<h2>${esc(title)}</h2><p style="white-space:pre-line;overflow-wrap:anywhere">${esc(txt)}</p><div class="btns">${closeBtn}</div>`, () => { $('#cancel').onclick = () => closeSheet(); });
}
function askPw(file) {
  openSheet(`<h2>Copie protégée</h2>${field('Mot de passe de cette copie', '<input type="password" id="rpw" autocomplete="off">')}<p class="small" id="rpMsg" role="status" style="color:var(--red)"></p>
    <div class="btns"><button class="btn main" id="rpGo" style="flex:1">Ouvrir</button><button class="btn" id="cancel" style="flex:1">Annuler</button></div>`, () => {
    $('#cancel').onclick = () => closeSheet();
    $('#rpGo').onclick = async e => {
      e.stopPropagation(); const b = $('#rpGo'), pw = $('#rpw').value; b.disabled = true; $('#rpMsg').textContent = '';
      let t; try { t = await openSealed(file, pw); } catch (err) { if ($('#rpMsg')) { $('#rpMsg').textContent = 'Mauvais mot de passe, ou fichier abîmé.'; b.disabled = false; } return; }
      if (sheetOpen && $('#rpGo') === b) restoreText(t, file.name);
    };
  });
}
function restoreText(t, nm) {
  let d; nm = nm || 'sans nom';
  try { d = JSON.parse(t); } catch (e) { return say('Ce n\'est pas une copie Sticky', `Fichier : ${nm}\nDébut du fichier : ${String(t).slice(0, 80)}`); }
  if (!d || !Array.isArray(d.cultures)) return say('Ce n\'est pas une copie Sticky', `« ${nm} » ne contient pas de données Sticky.`);
  const r = readBackup(d), known = new Set(d.cultures.map(c => c && c.id)), lost = r.list ? 0 : PH.filter(p => !known.has(p.cid)).length;
  openSheet(`<h2>Restaurer cette copie ?</h2><div class="card"><p>${plur(d.cultures.length, 'culture')}</p><p>${plur((d.seeds || []).length, 'sachet')} de graines</p><p>${(d.ferts || []).length} engrais</p><p>${r.list ? plur(r.list.length, 'photo') : PH.length ? `Copie sans photos : ${PH.length > 1 ? `les ${PH.length} de ce téléphone restent` : 'celle de ce téléphone reste'}` : 'Copie sans photos'}</p></div>
    ${r.bad ? `<p style="color:var(--red);margin-top:12px">${plur(r.bad, 'photo')} de cette copie ${r.bad > 1 ? 'sont illisibles et ne seront pas restaurées' : 'est illisible et ne sera pas restaurée'}.</p>` : ''}
    ${lost ? `<p style="color:var(--red);margin-top:12px">${plur(lost, 'photo')} de ce téléphone ${lost > 1 ? 'appartiennent' : 'appartient'} à une culture absente de cette copie : ${lost > 1 ? 'elles resteront' : 'elle restera'} dans l'Album, sans culture.</p>` : ''}
    <p class="small mute" style="margin-top:12px">Elle remplace ${r.list ? 'tout ce qu\'il y a' : 'tout, sauf les photos,'} dans l'appli. Si quelque chose rate, tes données actuelles restent.</p>
    <div class="btns"><button class="btn main" id="rsGo" style="flex:1">Restaurer</button><button class="btn" id="cancel" style="flex:1">Annuler</button></div>`, () => {
    $('#cancel').onclick = () => closeSheet();
    $('#rsGo').onclick = async e => {
      e.stopPropagation(); $('#rsGo').disabled = true;
      try { await importAll(r); } catch (err) { return say('Restauration ratée', 'Rien n\'a changé dans l\'appli.\nRaison : ' + (err && err.message || err)); }
      goAfterSheet(''); render(); toast('Copie restaurée');
    };
  });
}
if (IMPORT_LINK) (async () => {
  try {
    const b64 = IMPORT_LINK.replace(/-/g, '+').replace(/_/g, '/'), bin = atob(b64 + '==='.slice((b64.length + 3) % 4));
    const bytes = Uint8Array.from(bin, ch => ch.charCodeAt(0));
    const t = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
    restoreText(t, 'lien');
  } catch (e) { say('Lien de restauration abîmé', e.message); }
})();
applyUi();
render();
lockIfNeeded();
loadPhotos();
loadFonds();
loadShared();
endNotifs();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
  const seen = () => {
    const w = reg.waiting; if (!w || !navigator.serviceWorker.controller) return;
    // cette page est peut-être déjà la nouvelle version (passage depuis la 0.91) : alors pas de bandeau
    const ch = new MessageChannel();
    ch.port1.onmessage = e => { if (e.data === 'sticky-' + APP_V) w.postMessage('activer'); else { updReady = w; if (!route()) render(); } };
    w.postMessage('version', [ch.port2]);
  };
  const watch = w => w && w.addEventListener('statechange', () => { if (w.state === 'installed') seen(); });
  seen(); watch(reg.installing); reg.addEventListener('updatefound', () => watch(reg.installing));
  let asked = Date.now();
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - asked > 36e5) { asked = Date.now(); reg.update().catch(() => {}); } });
}).catch(() => {});
}
