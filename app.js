'use strict';

/* ---------- Lova: what I have, what came in, where it went ----------
 * Data (localStorage, this device only):
 *   opening: { at, date, wallet, piggy, set }   what the user had at that moment
 *   jobs:    [{ id, name, hours, amount, color, archived? }]          one-tap income
 *   cats:    [{ id, dir: 'in' | 'out', name, icon, color, archived? }]
 *   tx:      [{ id, dir: 'in' | 'out', cat, amount, date: 'YYYY-MM-DD', at, hours?, note? }]
 *   goal:    { name, amount, date? } or null                      what the piggy bank is for
 * tx.cat is the id of a job, of a category, or 'piggy'. The piggy bank is a second account:
 * 'out' to it leaves the wallet and lands there, 'in' from it comes back.
 *
 * Balances are never stored. They are the opening amounts plus every entry that is newer than
 * the opening, so older entries stay in the analysis without counting money twice.
 *
 * Files: icons.js, i18n.js (texts), migrate.js (data from the old timer app), app.js.
 */
const APP_VERSION = '21'; // bump on every release; must match VERSION in service-worker.js
const KEY = 'lova.v1';
const SETTINGS_KEY = 'lova.settings';
const DATA_VERSION = 1;
const PIGGY = 'piggy';
const DAY_MS = 86400000;

// Colors of jobs and categories. White icons and text are readable on all of them. The first five,
// in this order, also stay distinct for color-blind eyes (jobs are told apart by color in the calendar).
const COLORS = ['#2f6bea', '#c2570c', '#00826a', '#7a55dc', '#c2367a', '#c93434', '#0f7ea8', '#8a6500', '#5b6475'];
const JOB_COLORS = COLORS.slice(0, 5);
const PIGGY_COLOR = '#c2367a';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const esc = (x) => String(x).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = (n) => String(n).padStart(2, '0');
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const round2 = (n) => Math.round(n * 100) / 100;

/* ---------- Settings ---------- */
const CHOICES = { theme: ['system', 'light', 'dark'], lang: ['bs', 'en'], currency: ['KM', '€', '$'], weekStart: [1, 0] };
function loadSettings() {
  let s = {};
  try {
    s = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null');
    if (!s) s = { ...JSON.parse(localStorage.getItem(TIMER_SETTINGS_KEY) || '{}'), currency: 'KM' }; // first run after the timer app
  } catch (e) { s = {}; }
  const pick = (key, fallback) => (CHOICES[key].includes(s[key]) ? s[key] : fallback);
  return {
    theme: pick('theme', 'system'),
    lang: pick('lang', /^(bs|hr|sr)\b/i.test(navigator.language || '') ? 'bs' : 'en'),
    currency: pick('currency', 'KM'),
    weekStart: pick('weekStart', 1),
    backupAt: Number.isFinite(s.backupAt) ? s.backupAt : Date.now(), // last backup, or when we last stopped asking
  };
}
let settings = loadSettings();
function saveSettings() {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (e) { /* not critical */ }
}

function applyTheme() {
  const root = document.documentElement;
  if (settings.theme === 'system') delete root.dataset.theme;
  else root.dataset.theme = settings.theme;
  const dark = settings.theme === 'dark' || (settings.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.querySelector('meta[name="theme-color"]').content = dark ? '#0b0f0e' : '#f3f6f4';
}
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyTheme);

// Translate the fixed parts of the page (elements tagged with data-i18n*).
function applyI18n() {
  document.documentElement.lang = settings.lang;
  $$('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  $$('[data-i18n-placeholder]').forEach((el) => { el.placeholder = t(el.dataset.i18nPlaceholder); });
  $$('[data-i18n-aria]').forEach((el) => { el.setAttribute('aria-label', t(el.dataset.i18nAria)); });
  $('#keypad [data-key="point"]').textContent = settings.lang === 'bs' ? ',' : '.';
  $('#app-version').textContent = t('version', APP_VERSION);
}

/* ---------- Dates, numbers, money ---------- */
const dateKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => dateKey(new Date());
const keyToDate = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const monthKey = (y, m) => `${y}-${pad(m + 1)}`;
const thisMonth = () => { const d = new Date(); return { y: d.getFullYear(), m: d.getMonth() }; };
const monthName = (m) => cap(DATE_NAMES[settings.lang].months[m]);
function shortDay(key) { // 25. nov / Nov 25
  const d = keyToDate(key);
  const m = DATE_NAMES[settings.lang].months[d.getMonth()].slice(0, 3);
  return settings.lang === 'bs' ? `${d.getDate()}. ${m}` : `${m} ${d.getDate()}`;
}
function dayLabel(key) {
  const d = new Date();
  if (key === dateKey(d)) return t('today');
  d.setDate(d.getDate() - 1);
  if (key === dateKey(d)) return t('yesterday');
  const year = key.slice(0, 4) === today().slice(0, 4) ? '' : ` ${key.slice(0, 4)}`;
  return `${cap(DATE_NAMES[settings.lang].weekdays[keyToDate(key).getDay()])}, ${shortDay(key)}${year}`;
}

const localNumber = (s) => (settings.lang === 'bs' ? s.replace(/[.,]/g, (c) => (c === ',' ? '.' : ',')) : s); // 1.020,50
const num = (n) => localNumber(String(round2(n)));
const hoursText = (n) => `${num(n)}h`;
// 60 KM, 12,50 KM, −5 KM
function money(x) {
  const v = round2(x);
  const digits = Number.isInteger(v) ? 0 : 2;
  const n = localNumber(Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits }));
  return `${v < 0 ? '−' : ''}${settings.currency === 'KM' ? `${n} KM` : `${settings.currency}${n}`}`;
}
const signed = (x) => `${x > 0 ? '+' : ''}${money(x)}`;
// Accepts "7,5" and "7.5"; null when it isn't a plain number.
function parseNum(v) {
  const x = String(v).trim().replace(',', '.');
  return /^\d{1,9}(\.\d+)?$/.test(x) ? round2(Number(x)) : null;
}
const joinDot = (...parts) => parts.filter(Boolean).join(' · ');

/* ---------- Data ---------- */
function firstCats() {
  const names = FIRST_CATS[settings.lang];
  const make = (dir, list) => list.map(([ic, color]) => ({ id: uid(), dir, name: names[ic], icon: ic, color }));
  return [
    ...make('out', [['food', '#c2570c'], ['fuel', '#c93434'], ['bills', '#0f7ea8'], ['drinks', '#7a55dc'], ['clothes', '#2f6bea'], ['other', '#5b6475']]),
    ...make('in', [['gift', '#c2367a'], ['sale', '#8a6500'], ['refund', '#0f7ea8'], ['cash', '#5b6475']]),
  ];
}
const nextJobColor = (jobs) => JOB_COLORS.find((c) => !jobs.some((j) => j.color === c)) || JOB_COLORS[jobs.length % JOB_COLORS.length];
const freshState = () => ({
  version: DATA_VERSION, jobs: [], cats: firstCats(), tx: [], goal: null,
  opening: { at: Date.now(), date: today(), wallet: 0, piggy: 0, set: false },
});

const isWallet = (s) => !!s && Array.isArray(s.tx) && Array.isArray(s.jobs) && Array.isArray(s.cats) && !!s.opening;

// Drops anything unusable, so the rest of the app never has to check.
function normalize(s) {
  const ok = (n) => Number.isFinite(n) && n >= 0;
  s.jobs = s.jobs.filter((j) => j && j.id && typeof j.name === 'string' && ok(j.hours) && ok(j.amount));
  for (const j of s.jobs) if (!COLORS.includes(j.color)) { j.color = null; j.color = nextJobColor(s.jobs); }
  s.cats = s.cats.filter((c) => c && c.id && typeof c.name === 'string' && ['in', 'out'].includes(c.dir));
  s.cats.forEach((c, i) => {
    if (!COLORS.includes(c.color)) c.color = COLORS[i % COLORS.length];
    if (!CAT_ICONS[c.icon]) c.icon = 'other';
  });
  const known = { in: new Set([PIGGY, ...s.jobs.map((j) => j.id)]), out: new Set([PIGGY]) };
  s.cats.forEach((c) => known[c.dir].add(c.id));
  s.tx = s.tx.filter((x) => x && x.id && known[x.dir]?.has(x.cat) && ok(x.amount) && /^\d{4}-\d{2}-\d{2}$/.test(x.date) && Number.isFinite(x.at));
  const o = s.opening;
  s.opening = {
    at: Number.isFinite(o.at) ? o.at : Date.now(), date: /^\d{4}-\d{2}-\d{2}$/.test(o.date) ? o.date : today(),
    wallet: Number.isFinite(o.wallet) ? o.wallet : 0, piggy: Number.isFinite(o.piggy) ? o.piggy : 0, set: o.set === true,
  };
  const g = s.goal;
  s.goal = g && typeof g.name === 'string' && Number.isFinite(g.amount) && g.amount > 0
    ? { name: g.name, amount: g.amount, ...(/^\d{4}-\d{2}-\d{2}$/.test(g.date) ? { date: g.date } : {}) } : null;
  s.version = DATA_VERSION;
  return s;
}

// Adds the jobs and shifts of the timer app that are not in `s` yet. Returns how many shifts.
function addTimerData(s, old) {
  const { jobs, shifts } = readTimerData(old);
  const idOf = {};
  for (const j of jobs) {
    const have = s.jobs.find((x) => x.id === j.id || x.name.trim().toLowerCase() === j.name.trim().toLowerCase());
    if (have) { idOf[j.id] = have.id; continue; }
    if (j.archived && !shifts.some((x) => x.jobId === j.id)) continue;
    idOf[j.id] = j.id;
    s.jobs.push({ ...j, color: JOB_COLORS.includes(j.color) && !s.jobs.some((x) => x.color === j.color) ? j.color : nextJobColor(s.jobs) });
  }
  let added = 0;
  shifts.forEach((x, i) => {
    const cat = idOf[x.jobId];
    // The one shift version 17 wrote by itself got a different id on every device.
    const twin = x.id.startsWith('maja-') && s.tx.some((y) => y.cat === cat && y.date === x.date);
    if (!cat || twin || s.tx.some((y) => y.id === x.id)) return;
    s.tx.push({ id: x.id, dir: 'in', cat, amount: x.amount, hours: x.hours, date: x.date, at: i + 1 }); // `at` before any opening: never counts
    added += 1;
  });
  return added;
}

function load() {
  let raw = null;
  try {
    raw = localStorage.getItem(KEY);
    if (raw) {
      const s = JSON.parse(raw);
      if (isWallet(s)) return normalize(s);
    }
  } catch (e) { console.error('Load failed', e); }
  // Unreadable data: keep a copy, because the next save() overwrites it.
  if (raw) try { localStorage.setItem(`${KEY}.unreadable`, raw); } catch (e) { console.error(e); }

  const s = freshState();
  try {
    const old = JSON.parse(localStorage.getItem(TIMER_KEY) || 'null'); // only read, never changed
    if (isTimerData(old)) addTimerData(s, old);
  } catch (e) { console.error('Reading the timer data failed', e); }
  return normalize(s);
}

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); }
  catch (e) { ask({ title: t('couldNotSave'), message: e.message, cancel: false }); }
}

let state; // loaded in Startup

const job = (id) => state.jobs.find((j) => j.id === id);
const activeJobs = () => state.jobs.filter((j) => !j.archived);
const cat = (id) => state.cats.find((c) => c.id === id);
const isShift = (x) => x.dir === 'in' && !!job(x.cat);
// Name, icon and color of whatever an entry points at.
function look(x) {
  if (x.cat === PIGGY) return { name: t(x.dir === 'out' ? 'toPiggy' : 'fromPiggy'), icon: 'piggy', color: PIGGY_COLOR };
  const j = job(x.cat);
  return j ? { name: j.name, icon: 'job', color: j.color } : cat(x.cat);
}

// Does the entry come after the opening balance? Only then does it move the balance.
const counts = (x) => x.at > state.opening.at && x.date >= state.opening.date;
const effect = (x) => (x.dir === 'in' ? x.amount : -x.amount);
const walletBalance = () => round2(state.tx.reduce((n, x) => n + (counts(x) ? effect(x) : 0), state.opening.wallet));
const piggyBalance = () => round2(state.tx.reduce((n, x) => n - (x.cat === PIGGY && counts(x) ? effect(x) : 0), state.opening.piggy));
// How far the savings goal is, 0 to 1; null without a goal.
const goalPart = (piggy = piggyBalance()) => (state.goal ? Math.min(1, Math.max(0, piggy / state.goal.amount)) : null);
const newAt = () => Math.max(Date.now(), state.opening.at + 1, ...state.tx.slice(-1).map((x) => x.at + 1)); // always after the last one

const txIn = (prefix) => state.tx.filter((x) => x.date.startsWith(prefix));
const sum = (list, dir = null) => round2(list.reduce((n, x) => n + (!dir || x.dir === dir ? x.amount : 0), 0));
const hoursOf = (list) => round2(list.reduce((n, x) => n + (x.hours || 0), 0));
const newestFirst = (list) => [...list].sort((a, b) => b.date.localeCompare(a.date) || b.at - a.at);

/* ---------- In-app dialogs ----------
 * Replaces confirm()/alert(): some browsers and embedded web views block those.
 *   await ask({ title, message, ok, danger })   -> true / false
 *   await ask({ title, message, cancel: false }) -> plain message
 */
function ask({ title, message = '', ok = t('ok'), danger = false, cancel = true }) {
  const d = $('#ask-dialog');
  $('#ask-title').textContent = title;
  $('#ask-message').textContent = message;
  $('#ask-message').hidden = !message;
  $('#ask-ok').textContent = ok;
  $('#ask-ok').className = `btn ${danger ? 'danger-fill' : 'primary'}`;
  $('#ask-cancel').hidden = !cancel;
  return new Promise((resolve) => {
    const finish = (value) => {
      $('#ask-form').onsubmit = $('#ask-cancel').onclick = d.oncancel = null;
      if (d.open) d.close();
      resolve(value);
    };
    $('#ask-form').onsubmit = (e) => { e.preventDefault(); finish(true); };
    $('#ask-cancel').onclick = () => finish(false);
    d.oncancel = (e) => { e.preventDefault(); finish(false); }; // Esc key
    d.showModal();
  });
}

function formError(sel, msg) {
  const p = $(sel);
  p.textContent = msg;
  p.hidden = !msg;
  if (msg) anim(p, [{ transform: 'translateX(-6px)' }, { transform: 'translateX(5px)' }, { transform: 'none' }], { duration: 220 });
}

let toastTimer = null;
function toast(text, onUndo = null) {
  const el = $('#toast');
  const hide = () => { clearTimeout(toastTimer); el.hidden = true; };
  hide();
  $('#toast-text').textContent = text;
  $('#toast-undo').hidden = !onUndo;
  $('#toast-undo').onclick = () => { hide(); onUndo(); };
  el.hidden = false;
  anim(el, [{ opacity: 0, transform: 'translate(-50%, 24px) scale(.94)' }, { opacity: 1, transform: 'translate(-50%, 0)' }], { duration: 380, easing: SPRING });
  toastTimer = setTimeout(hide, 6000);
}

/* ---------- Motion ----------
 * Purely decorative: every effect starts after the data is saved and the page rendered, and
 * nothing waits for one to finish. All of it is off when the phone asks for reduced motion.
 */
const SPRING = 'cubic-bezier(.34, 1.7, .5, 1)';
const motionOk = () => !matchMedia('(prefers-reduced-motion: reduce)').matches;

function anim(el, frames, opts) {
  if (!el || !el.animate || !motionOk()) return null;
  return el.animate(frames, { duration: 300, easing: 'cubic-bezier(.2, .8, .2, 1)', ...opts });
}
const pop = (el, from = .92) => anim(el, [{ transform: `scale(${from})` }, { transform: 'scale(1)' }], { duration: 420, easing: SPRING });
const slideIn = (el, dir) => anim(el, [{ opacity: 0, transform: `translateX(${dir * 14}px)` }, { opacity: 1, transform: 'none' }], { duration: 260 });
const centerOf = (el) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };

// A short-lived element on the layer above the page, centered on (x, y). Removes itself.
function spark(cls, { x, y, color, text = '', size = null }, frames, opts) {
  if (!motionOk()) return null;
  const el = document.createElement('span');
  el.className = `spark ${cls}`;
  el.textContent = text;
  el.style.cssText = `left:${x}px;top:${y}px;${size ? `width:${size}px;height:${size}px;` : ''}`;
  el.style.setProperty('--c', color);
  $('#fx').append(el);
  const a = anim(el, frames.map((f) => ({ ...f, transform: `translate(-50%, -50%) ${f.transform}` })), { fill: 'both', ...opts });
  if (!a) { el.remove(); return null; }
  a.onfinish = a.oncancel = () => el.remove();
  return a;
}

function burst({ x, y }, color, n = 14) {
  for (let i = 0; i < n; i++) {
    const angle = (i / n) * Math.PI * 2 + Math.random() * .5;
    const far = 45 + Math.random() * 55;
    const dx = Math.cos(angle) * far, dy = Math.sin(angle) * far;
    spark('bit', { x, y, color, size: 5 + Math.random() * 6 }, [
      { transform: 'translate(0, 0) scale(1)', opacity: 1 },
      { transform: `translate(${dx}px, ${dy}px) scale(.9)`, opacity: 1, offset: .55 },
      { transform: `translate(${dx * 1.15}px, ${dy * 1.15 + 26}px) scale(0)`, opacity: 0 },
    ], { duration: 550 + Math.random() * 250 });
  }
}

// An amount travelling from one place to another. Calls `land` when it arrives, or at once
// when there is no motion.
function fly(from, to, text, color, land = () => {}) {
  const dx = to.x - from.x, dy = to.y - from.y;
  const a = spark('fly', { ...from, color, text }, [
    { transform: 'translate(0, 0) scale(.4)', opacity: 0 },
    { transform: `translate(0, ${dy > 0 ? -18 : -46}px) scale(1.2)`, opacity: 1, offset: .35, easing: 'cubic-bezier(.5, 0, .8, .5)' },
    { transform: `translate(${dx}px, ${dy}px) scale(.6)`, opacity: .9 },
  ], { duration: 650 });
  if (a) a.finished.then(land, land);
  else land();
}

// The wave that spreads from your finger inside a button. Keyboard clicks start in the middle.
function ripple(btn, e) {
  if (!btn || !motionOk()) return;
  const r = btn.getBoundingClientRect();
  const el = document.createElement('span');
  el.className = 'ripple';
  const mid = !e.detail; // 0 = not a real pointer click
  el.style.left = `${mid ? r.width / 2 : e.clientX - r.left}px`;
  el.style.top = `${mid ? r.height / 2 : e.clientY - r.top}px`;
  el.style.width = el.style.height = `${r.width * 2.2}px`;
  btn.append(el);
  const a = anim(el, [{ transform: 'translate(-50%, -50%) scale(0)', opacity: .45 }, { transform: 'translate(-50%, -50%) scale(1)', opacity: 0 }], { duration: 600 });
  a.onfinish = a.oncancel = () => el.remove();
}

// Runs an amount from its old to its new value, then shows the exact final text.
function countTo(el, from, to) {
  const final = money(to);
  el.textContent = final;
  if (from === to || !motionOk()) return;
  const t0 = performance.now();
  const run = el.dataset.run = String(t0); // a newer run takes over
  const step = (time) => {
    if (!el.isConnected || el.dataset.run !== run) return;
    const p = Math.min(1, Math.max(0, (time - t0) / 550));
    el.textContent = p === 1 ? final : money(Math.round(from + (to - from) * (1 - (1 - p) ** 3)));
    if (p < 1) requestAnimationFrame(step);
  };
  el.textContent = money(Math.round(from));
  requestAnimationFrame(step);
  pop(el, to > from ? 1.12 : .92);
}
const setNumber = (el, v) => { delete el.dataset.run; el.textContent = money(v); };

// The Lova lettering: light runs over it, the coin turns over and its star flares.
function shineLogo() {
  anim($('#lw-shine'), [{ transform: 'translateX(0) skewX(-18deg)' }, { transform: 'translateX(330px) skewX(-18deg)' }], { duration: 1100, easing: 'ease-in-out' });
  anim($('#lw-coin'), [{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 520, delay: 620, easing: 'ease-in-out' });
  anim($('#lw-star'), [{ transform: 'scale(1)' }, { transform: 'scale(0) rotate(0)', offset: .3 }, { transform: 'scale(1.9) rotate(90deg)', offset: .7 }, { transform: 'scale(1) rotate(90deg)' }], { duration: 1300 });
}

// iOS Safari only shows :active (pressed) styles when the page listens for touches.
document.addEventListener('touchstart', () => {}, { passive: true });

/* ---------- Entry rows ---------- */
const tile = ({ icon: ic, color }) => `<span class="tile" style="--c:${color}">${icon(ic)}</span>`;

// In the piggy bank's own list the sign is the other way round: money put in is a plus.
function txRow(x, inPiggy = false) {
  const l = look(x);
  const plus = (x.dir === 'in') !== inPiggy;
  const sub = joinDot(x.hours ? hoursText(x.hours) : '', x.note ? esc(x.note) : '');
  return `<li><button class="item" data-tx="${esc(x.id)}">${tile(l)}
    <span class="main"><span class="title">${esc(l.name)}</span>${sub ? `<span class="sub">${sub}</span>` : ''}</span>
    <span class="amt ${plus ? 'in' : 'out'}">${signed(plus ? x.amount : -x.amount)}</span></button></li>`;
}

// Rows under a heading per day, newest first.
function dayGroups(list, inPiggy = false) {
  const groups = new Map();
  for (const x of newestFirst(list)) groups.set(x.date, [...(groups.get(x.date) || []), x]);
  return [...groups].map(([date, rows]) => `<div class="group" data-group="${date}"><h3>${dayLabel(date)}</h3>
    <ul class="list">${rows.map((x) => txRow(x, inPiggy)).join('')}</ul></div>`).join('');
}

/* ---------- Wallet (home) ---------- */
function renderHome() {
  const { y, m } = thisMonth();
  const month = txIn(monthKey(y, m));
  setNumber($('#balance'), walletBalance());
  $('#flow-month').textContent = monthName(m);
  $('#flow-in').textContent = money(sum(month, 'in'));
  $('#flow-out').textContent = money(sum(month, 'out'));
  setNumber($('#piggy-amount'), piggyBalance());
  $('#piggy-total').textContent = t('withWallet', money(walletBalance() + piggyBalance()));
  const g = state.goal;
  $('#home-goal').hidden = !g;
  if (g) {
    $('#home-goal').innerHTML = `${goalBar()}<span class="line sub"><span>${esc(g.name)}</span><span>${goalPart() === 1 ? t('goalDone') : t('goalLeft', money(g.amount - piggyBalance()))}</span></span>`;
  }

  const lateBackup = Date.now() - settings.backupAt > 30 * DAY_MS && state.tx.length > 0;
  $('#notice').innerHTML = !state.opening.set
    ? `<button class="notice" data-notice="opening">${icon('wallet')}<span>${t('openCta')}</span>${icon('next')}</button>`
    : lateBackup ? `<div class="notice"><span>${t('backupCta')}</span>
        <button class="btn small" data-notice="later">${t('later')}</button><button class="btn small primary" data-notice="backup">${t('backupNow')}</button></div>` : '';

  const jobs = activeJobs();
  $('#quick').innerHTML = jobs.map((j) => `<button class="job-btn" data-job-add="${esc(j.id)}" style="--c:${j.color}">
      <span class="name">${esc(j.name)}</span><span class="rate">+${money(j.amount)}</span></button>`).join('')
    || `<button class="job-btn empty" data-new-job>${icon('plus')}<span class="rate">${t('quickJob')}</span></button>`;

  const latest = newestFirst(state.tx).slice(0, 12);
  $('#home-list').innerHTML = latest.length ? dayGroups(latest)
    : `<div class="empty"><strong>${t('noEntries')}</strong><p>${t('startHint')}</p></div>`;
  $('#show-all').hidden = state.tx.length <= latest.length;
}

/* ---------- Piggy bank ---------- */
const goalBar = () => `<span class="goal-bar"><i style="width:${goalPart() * 100}%"></i></span>`;

// What to put aside to make the date: per month, per week, or the days left.
function goalPace() {
  const { amount, date } = state.goal;
  if (!date) return '';
  const days = Math.round((keyToDate(date) - keyToDate(today())) / DAY_MS);
  const by = `${shortDay(date)}${date.slice(0, 4) === today().slice(0, 4) ? '' : ` ${date.slice(0, 4)}`}`;
  if (days < 0) return t('goalLate', by);
  if (days <= 7) return days ? t('goalDays', plural(days, 'day')) : t('goalToday');
  const left = amount - piggyBalance();
  return days > 45 ? t('perMonth', money(Math.ceil(left / (days / 30.4375))), by) : t('perWeek', money(Math.ceil(left / (days / 7))), by);
}

function renderGoal() {
  const g = state.goal;
  if (!g) {
    $('#goal').innerHTML = `<button class="goal-new" data-goal>${icon('target')}<span>${t('setGoal')}</span></button>`;
    return;
  }
  const done = goalPart() === 1;
  $('#goal').innerHTML = `<button class="goal-card" data-goal>
    <span class="goal-head">${tile({ icon: done ? 'trophy' : 'target', color: PIGGY_COLOR })}
      <span class="main"><span class="title">${esc(g.name)}</span><span class="sub">${t('goalOf', money(piggyBalance()), money(g.amount))}</span></span>
      <strong>${Math.floor(goalPart() * 100)}%</strong></span>
    ${goalBar()}
    <span class="goal-foot"><strong>${done ? t('goalDone') : t('goalLeft', money(g.amount - piggyBalance()))}</strong><span>${done ? '' : goalPace()}</span></span></button>`;
}

function renderPiggy() {
  renderGoal();
  const list = state.tx.filter((x) => x.cat === PIGGY);
  setNumber($('#piggy-balance'), piggyBalance());
  $('#piggy-list').innerHTML = list.length ? dayGroups(list, true) : `<div class="empty"><p>${t('piggyHint')}</p></div>`;
}

/* ---------- All entries, with search ---------- */
const PAGE = 100;
let allFilter = null; // { cat, prefix, label } when opened from the analysis
let allShown = PAGE;

function renderAll() {
  const words = $('#all-search').value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const found = newestFirst(state.tx).filter((x) => {
    if (allFilter && !(x.cat === allFilter.cat && x.dir === allFilter.dir && x.date.startsWith(allFilter.prefix))) return false;
    const text = `${look(x).name} ${x.note || ''} ${num(x.amount)} ${dayLabel(x.date)}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });
  $('#all-filter').innerHTML = allFilter ? `<button class="chip" data-clear-filter>${esc(allFilter.label)} ${icon('close')}</button>` : '';
  $('#all-list').innerHTML = found.length ? dayGroups(found.slice(0, allShown)) : `<div class="empty"><strong>${t('noMatch')}</strong></div>`;
  $('#all-more').hidden = found.length <= allShown;
}

/* ---------- Periods (shared by the calendar and the analysis) ---------- */
let period = null;       // { y, m }; null = the current month, so it follows the calendar
let mode = 'month';      // analysis: 'month' | 'year'
let pickedDay = null;    // calendar: 'YYYY-MM-DD'; null = today, when it is on screen
let pickedMonth = null;  // analysis, year: 0-11
let split = 'out';       // analysis: which side the list shows

const periodNow = () => period || thisMonth();
function periodPrefix(m = currentView === 'stats' ? mode : 'month') {
  const p = periodNow();
  return m === 'year' ? String(p.y) : monthKey(p.y, p.m);
}
function movePeriod(step) {
  const { y, m } = periodNow();
  const d = currentView === 'stats' && mode === 'year' ? new Date(y + step, m, 1) : new Date(y, m + step, 1);
  setPeriod(d.getFullYear(), d.getMonth());
  showPeriod(step);
}
function setPeriod(y, m) {
  const cur = thisMonth();
  period = monthKey(y, m) >= monthKey(cur.y, cur.m) ? null : { y, m };
  pickedDay = pickedMonth = null;
}
function renderPeriodBar(view, yearly = false) {
  const cur = thisMonth();
  const { y, m } = periodNow();
  $(`#${view} .period strong`).textContent = yearly ? y : `${monthName(m)} ${y}`;
  $(`#${view} [data-step="1"]`).disabled = yearly ? y >= cur.y : monthKey(y, m) >= monthKey(cur.y, cur.m);
}

/* ---------- Calendar ---------- */
function renderCalendar() {
  const { y, m } = periodNow();
  renderPeriodBar('view-calendar');
  const list = txIn(monthKey(y, m));
  const shifts = list.filter(isShift);
  $('#cal-total').textContent = money(sum(shifts));
  $('#cal-note').textContent = shifts.length ? joinDot(plural(shifts.length, 'shift'), hoursOf(shifts) ? hoursText(hoursOf(shifts)) : '') : t('noShifts');

  const now = today();
  const picked = pickedDay || (now.startsWith(monthKey(y, m)) ? now : null);
  const letters = DATE_NAMES[settings.lang].letters;
  const lead = (new Date(y, m, 1).getDay() - settings.weekStart + 7) % 7;
  const days = new Date(y, m + 1, 0).getDate();
  const OTHER = 'var(--in)';
  let other = false, spent = false;
  let html = letters.map((_, i) => `<span class="wd" aria-hidden="true">${letters[(i + settings.weekStart) % 7]}</span>`).join('') + '<span></span>'.repeat(lead);
  for (let d = 1; d <= days; d++) {
    const key = `${monthKey(y, m)}-${pad(d)}`;
    const on = list.filter((x) => x.date === key);
    const got = on.filter((x) => x.dir === 'in' && x.cat !== PIGGY);
    const out = on.some((x) => x.dir === 'out');
    const colors = [...new Set(got.map((x) => (isShift(x) ? job(x.cat).color : OTHER)))];
    other ||= colors.includes(OTHER);
    spent ||= out;
    // Two sources on one day: the cell is split between their colors.
    const fill = colors.map((c, i) => `${c} ${(i / colors.length) * 100}% ${((i + 1) / colors.length) * 100}%`).join(', ');
    const cls = ['day', got.length && 'on', out && 'spent', key === now && 'today', key === picked && 'picked'].filter(Boolean).join(' ');
    const label = `${shortDay(key)}: ${on.map((x) => `${look(x).name} ${signed(effect(x))}`).join(', ') || t('noEntries')}`;
    html += `<button class="${cls}" data-day="${key}" aria-label="${esc(label)}" ${key > now ? 'disabled' : ''}${got.length ? ` style="background:linear-gradient(135deg, ${fill})"` : ''}>${d}</button>`;
  }
  $('#cal-days').innerHTML = html;
  $('#cal-legend').innerHTML = state.jobs.filter((j) => shifts.some((x) => x.cat === j.id))
    .map((j) => `<li style="--c:${j.color}"><span class="swatch"></span>${esc(j.name)}</li>`).join('')
    + (other ? `<li style="--c:${OTHER}"><span class="swatch"></span>${t('otherIncome')}</li>` : '')
    + (spent ? `<li style="--c:var(--out)"><span class="swatch round"></span>${t('expenseDay')}</li>` : '');

  $('#cal-list').innerHTML = picked ? `<h2>${dayLabel(picked)}</h2><ul class="list">
      ${newestFirst(list.filter((x) => x.date === picked)).map((x) => txRow(x)).join('')}
      <li><button class="item add-row" data-add-day="${picked}">${icon('plus')}<span class="main">${t('addFor', picked === now ? t('today').toLowerCase() : shortDay(picked))}</span></button></li></ul>` : '';
}

/* ---------- Analysis ---------- */
function renderStats() {
  const yearly = mode === 'year';
  renderPeriodBar('view-stats', yearly);
  $$('#stats-mode button').forEach((b) => markPressed(b, b.dataset.mode === mode));
  $$('#stats-split button').forEach((b) => markPressed(b, b.dataset.split === split));
  const list = txIn(periodPrefix());
  setTotals(list);
  $('#stats-chart').innerHTML = !list.length ? '' : yearly ? yearChart() : monthChart(list);
  renderPickedMonth();
  $('#split-title').textContent = t(split === 'out' ? 'whereOut' : 'whereIn');
  $('#split-list').innerHTML = splitRows(list);
}
function markPressed(b, on) { b.classList.toggle('active', on); b.setAttribute('aria-pressed', on); }

// The big number (what is left) and the two amounts it comes from.
function setTotals(list, note = null) {
  const got = sum(list, 'in'), gone = sum(list, 'out');
  $('#stats-total').textContent = signed(got - gone);
  $('#stats-note').textContent = note || (!list.length ? t('noData') : got >= gone ? t('left') : t('overspent'));
  $('#stats-in').textContent = money(got);
  $('#stats-out').textContent = money(gone);
}

/* Month: money in and money out adding up day by day. */
function monthChart(list) {
  const { y, m } = periodNow();
  const days = new Date(y, m + 1, 0).getDate();
  const now = today();
  const last = now.startsWith(monthKey(y, m)) ? Number(now.slice(8)) : days;
  const H = 100;
  const lines = ['in', 'out'].map((dir) => {
    let n = 0;
    return Array.from({ length: last + 1 }, (_, d) => (n += sum(list.filter((x) => x.date === `${monthKey(y, m)}-${pad(d)}`), dir)));
  });
  const max = Math.max(1, ...lines.flat());
  const px = (d) => ((d / days) * 300).toFixed(1);
  const py = (v) => (H - (v / max) * (H - 6)).toFixed(1);
  const path = (line) => line.map((v, d) => `${px(d)},${py(v)}`).join(' ');
  const stroke = (line, c) => `<polyline points="${path(line)}" fill="none" stroke="var(--${c})" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`;
  const dot = (line, c) => `<span class="end" style="left:${(last / days) * 100}%;top:${py(line[last])}%;--c:var(--${c})"></span>`;
  return `<div class="area" data-days="${days}" data-last="${last}" role="img" aria-label="${t('cameIn')} ${money(lines[0][last])}, ${t('wentOut').toLowerCase()} ${money(lines[1][last])}">
      <svg viewBox="0 0 300 ${H}" preserveAspectRatio="none" aria-hidden="true">
        <polygon points="${path(lines[0])} ${px(last)},${H} 0,${H}" fill="var(--in)" fill-opacity=".12"/>${stroke(lines[0], 'in')}${stroke(lines[1], 'out')}</svg>
      <span class="cursor" hidden></span>${dot(lines[0], 'in')}${dot(lines[1], 'out')}
    </div>
    <div class="x-days" aria-hidden="true">${[1, 10, 20, days].map((d) => `<span style="left:${(d / days) * 100}%">${d}</span>`).join('')}</div>`;
}

/* Year: a pair of columns per month, in and out. */
function yearChart() {
  const { y } = periodNow();
  const cur = thisMonth();
  const months = Array.from({ length: 12 }, (_, m) => { const l = txIn(monthKey(y, m)); return [sum(l, 'in'), sum(l, 'out')]; });
  const max = Math.max(1, ...months.flat());
  const picked = shownMonth();
  return `<div class="columns">${months.map(([a, b], m) => `<button data-month="${m}" class="${m === picked ? 'picked' : ''}" aria-pressed="${m === picked}"
      ${monthKey(y, m) > monthKey(cur.y, cur.m) ? 'disabled' : ''} aria-label="${monthName(m)}: ${t('cameIn').toLowerCase()} ${money(a)}, ${t('wentOut').toLowerCase()} ${money(b)}">
      <span class="track"><i style="height:${(a / max) * 100}%;background:var(--in)"></i><i style="height:${(b / max) * 100}%;background:var(--out)"></i></span>
      <span class="x">${monthName(m)[0]}</span></button>`).join('')}</div>`;
}
// The tapped month; before any tap the newest one with entries.
function shownMonth() {
  if (pickedMonth !== null) return pickedMonth;
  return Math.max(0, ...txIn(String(periodNow().y)).map((x) => Number(x.date.slice(5, 7)) - 1));
}
function renderPickedMonth() {
  const { y } = periodNow();
  const show = mode === 'year' && txIn(String(y)).length > 0;
  $('#stats-month').hidden = !show;
  if (!show) return;
  const m = shownMonth();
  const l = txIn(monthKey(y, m));
  const got = sum(l, 'in'), gone = sum(l, 'out');
  $('#stats-month').innerHTML = `<li><button class="item" data-open-month="${m}"><span class="main"><span class="title">${monthName(m)}</span>
    <span class="sub">${l.length ? joinDot(signed(got), signed(-gone)) : t('noData')}</span></span>
    <span class="amt">${l.length ? signed(got - gone) : ''}</span><span class="chev">${icon('next')}</span></button></li>`;
}

// Where the money went (or came from), largest first.
function splitRows(list) {
  const groups = new Map();
  for (const x of list) if (x.dir === split) groups.set(x.cat, [...(groups.get(x.cat) || []), x]);
  const rows = [...groups].map(([id, l]) => ({ id, l, amount: sum(l) })).sort((a, b) => b.amount - a.amount);
  if (!rows.length) return `<li><p class="empty">${t('noData')}</p></li>`;
  const total = rows.reduce((n, r) => n + r.amount, 0);
  return rows.map(({ id, l, amount }) => {
    const v = look(l[0]);
    const h = hoursOf(l);
    const sub = split === 'in' && job(id) ? joinDot(plural(l.length, 'shift'), h && hoursText(h), h && l.every((x) => x.hours) && t('perHour', money(amount / h))) : plural(l.length, 'entry');
    return `<li><button class="item split" data-cat="${esc(id)}">${tile(v)}
      <span class="main"><span class="line"><span class="title">${esc(v.name)}</span><span class="amt">${money(amount)}</span></span>
        <span class="meter"><i style="width:${(amount / rows[0].amount) * 100}%;background:var(--${split})"></i></span>
        <span class="line sub"><span>${sub}</span><span>${total ? Math.round((amount / total) * 100) : 0}%</span></span></span></button></li>`;
  }).join('');
}

/* ---------- Settings view ---------- */
function renderSettings() {
  $('#set-wallet').textContent = money(walletBalance());
  $('#set-piggy').textContent = money(piggyBalance());
  const row = (attr, id, v, sub) => `<li><button class="item" ${attr}="${esc(id)}">${tile(v)}<span class="main"><span class="title">${esc(v.name)}</span>${sub ? `<span class="sub">${sub}</span>` : ''}</span><span class="chev">${icon('next')}</span></button></li>`;
  const add = (attr, value, text) => `<li><button class="item add-row" ${attr}="${value}">${icon('plus')}<span class="main">${text}</span></button></li>`;
  $('#job-list').innerHTML = activeJobs().map((j) => row('data-job', j.id, { ...j, icon: 'job' }, joinDot(j.hours && hoursText(j.hours), money(j.amount)))).join('') + add('data-job', '', t('addJob'));
  for (const dir of ['out', 'in']) {
    $(`#cats-${dir}`).innerHTML = state.cats.filter((c) => c.dir === dir && !c.archived).map((c) => row('data-cat-edit', c.id, c)).join('') + add('data-cat-new', dir, t('addCat'));
  }
  $$('.seg[data-setting] button').forEach((b) => markPressed(b, b.dataset.value === String(settings[b.closest('.seg').dataset.setting])));
}

/* ---------- Navigation ---------- */
const VIEWS = { home: renderHome, all: renderAll, piggy: renderPiggy, calendar: renderCalendar, stats: renderStats, settings: renderSettings };
const ORDER = Object.keys(VIEWS);
const TAB_OF = { all: 'home', piggy: 'home' };
let currentView = 'home';
let backTo = 'home';

function render() { VIEWS[currentView](); }

function show(view) {
  const dir = Math.sign(ORDER.indexOf(view) - ORDER.indexOf(currentView));
  if (view === 'all') backTo = currentView;
  if (['calendar', 'stats'].includes(view) && view !== currentView && currentView !== 'all') { period = pickedDay = pickedMonth = null; mode = 'month'; } // open on the current month
  currentView = view;
  ORDER.forEach((v) => { $(`#view-${v}`).hidden = v !== view; });
  $$('.tabs [data-view]').forEach((b) => {
    const on = b.dataset.view === (TAB_OF[view] || view);
    b.classList.toggle('active', on);
    if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  window.scrollTo(0, 0);
  render();
  if (dir) slideIn($(`#view-${view}`), dir);
  growCharts();
}

// Shows another period: it slides in from the side you are moving to.
function showPeriod(dir) {
  render();
  $$(`#view-${currentView} .slides`).forEach((el) => slideIn(el, dir));
  growCharts();
}

// Draws the charts in: lines from left to right, columns and bars from their base.
function growCharts() {
  if (currentView === 'stats') {
    anim($('#stats-chart .area svg'), [{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: 800 });
    $$('#stats-chart .end').forEach((el) => anim(el, [{ transform: 'translate(-50%, -50%) scale(0)' }, { transform: 'translate(-50%, -50%) scale(1)' }], { duration: 350, delay: 650, fill: 'backwards', easing: SPRING }));
    $$('#stats-chart .track i').forEach((el, i) => anim(el, [{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }], { duration: 550, delay: i * 15, fill: 'backwards', easing: 'cubic-bezier(.3, 1.3, .5, 1)' }));
    $$('#split-list .meter i').forEach((el, i) => anim(el, [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 550, delay: 80 + i * 40, fill: 'backwards' }));
  }
  if (currentView === 'piggy') growGoal(0);
  if (currentView === 'calendar') {
    $$('#cal-days .day.on').forEach((el, i) => anim(el, [{ transform: 'scale(.3)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], { duration: 380, delay: 60 + i * 20, fill: 'backwards', easing: SPRING }));
  }
}

$('.tabs').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.id === 'add') { openTx(); return; }
  if (b.dataset.view === 'home') allFilter = null;
  show(b.dataset.view);
  pop(b.querySelector('svg'), .7);
});
document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); }); // the day may have changed
window.addEventListener('storage', (e) => { // another tab changed something
  if (e.key === KEY) { state = load(); render(); }
  if (e.key === SETTINGS_KEY) { settings = loadSettings(); applySettings(); }
});

// Moves the goal's bar from where it was to where it is now.
function growGoal(from, delay = 0) {
  if (goalPart() === null || from === null || from === goalPart()) return;
  $$('.goal-bar i').forEach((el) => anim(el, [{ width: `${from * 100}%` }, { width: `${goalPart() * 100}%` }], { duration: 700, delay, fill: 'backwards' }));
}
function celebrate(el) {
  const at = centerOf(el);
  burst(at, PIGGY_COLOR, 22);
  burst(at, '#ffc94d', 16);
  pop(el, 1.5);
}

/* ---------- Changing entries ---------- */
// Applies a change, saves, and shows what moved: money flies into or out of the wallet, the
// balances count, rows glide to their new place and the changed one lights up.
function changeTx(change, { tx = null, from = null } = {}) {
  const visible = (sel) => $$(sel).filter((el) => el.offsetParent !== null);
  const tops = (sel, key) => new Map(visible(sel).map((el) => [el.dataset[key], el.getBoundingClientRect().top]));
  const oldRows = tops('[data-tx]', 'tx'), oldGroups = tops('[data-group]', 'group');
  const was = { wallet: walletBalance(), piggy: piggyBalance(), goal: goalPart() };
  change();
  save();
  render();
  if (!motionOk()) return;

  const moves = new Map();
  for (const el of visible('[data-group]')) {
    const top = oldGroups.get(el.dataset.group);
    const d = top === undefined ? 0 : top - el.getBoundingClientRect().top;
    moves.set(el, d);
    if (d) anim(el, [{ transform: `translateY(${d}px)` }, { transform: 'none' }], { duration: 380 });
  }
  for (const el of visible('[data-tx]')) {
    const isNew = !oldRows.has(el.dataset.tx);
    if (tx && el.dataset.tx === tx.id) {
      const c = look(tx).color;
      anim(el, [{ backgroundColor: `${c}4d` }, { backgroundColor: `${c}00` }], { duration: 1400, easing: 'ease-out' });
      if (isNew) anim(el, [{ opacity: 0, transform: 'translateY(-14px) scale(.96)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: SPRING });
    }
    const group = moves.get(el.closest('[data-group]')) || 0;
    const d = isNew ? 0 : oldRows.get(el.dataset.tx) - el.getBoundingClientRect().top;
    if (!isNew && Math.abs(d - group) > 1) anim(el, [{ transform: `translateY(${d - group}px)` }, { transform: 'none' }], { duration: 380 });
  }

  const now = { wallet: walletBalance(), piggy: piggyBalance() };
  const reached = was.goal !== null && was.goal < 1 && goalPart() === 1;
  if (currentView === 'piggy') {
    countTo($('#piggy-balance'), was.piggy, now.piggy);
    growGoal(was.goal);
    if (reached) celebrate($('#goal .tile'));
    return;
  }
  if (currentView !== 'home') return;
  const wallet = $('#balance'), piggy = $('#piggy-amount');
  if (!tx || (was.wallet === now.wallet && was.piggy === now.piggy)) {
    countTo(wallet, was.wallet, now.wallet);
    countTo(piggy, was.piggy, now.piggy);
    return;
  }
  // The side that receives waits at its old value until the money lands.
  const seq = ++flightSeq;
  const l = look(tx);
  const landing = tx.dir === 'in' ? wallet : tx.cat === PIGGY ? piggy : null;
  growGoal(was.goal, landing === piggy ? 650 : 0); // 650 ms = the flight
  if (landing !== wallet) countTo(wallet, was.wallet, now.wallet); else setNumber(wallet, was.wallet);
  if (landing !== piggy) countTo(piggy, was.piggy, now.piggy); else setNumber(piggy, was.piggy);
  const row = visible('[data-tx]').find((el) => el.dataset.tx === tx.id);
  const start = tx.dir === 'out' ? centerOf(wallet) : tx.cat === PIGGY ? centerOf(piggy) : from || centerOf($('#add'));
  const end = landing ? centerOf(landing) : row ? centerOf(row.querySelector('.tile')) : { x: start.x, y: start.y + 160 };
  if (from) burst(from, l.color);
  fly(start, end, signed(effect(tx)), l.color, () => {
    if (seq !== flightSeq || currentView !== 'home') return; // a newer change owns the numbers
    if (landing === wallet) countTo(wallet, was.wallet, now.wallet);
    if (landing === piggy) { countTo(piggy, was.piggy, now.piggy); if (reached) celebrate($('#open-piggy .tile')); else pop($('#open-piggy .tile'), 1.35); }
  });
}
let flightSeq = 0;

function removeTx(id) {
  const x = state.tx.find((y) => y.id === id);
  if (!x) return;
  changeTx(() => { state.tx = state.tx.filter((y) => y.id !== id); });
  toast(t('deleted'), () => changeTx(() => { state.tx.push(x); }, { tx: x }));
}

$('#quick').addEventListener('click', (e) => {
  if (e.target.closest('[data-new-job]')) { openJob(null); return; }
  const b = e.target.closest('[data-job-add]');
  if (!b) return;
  const j = job(b.dataset.jobAdd);
  const x = { id: uid(), dir: 'in', cat: j.id, amount: j.amount, hours: j.hours, date: today(), at: newAt() };
  if (navigator.vibrate) navigator.vibrate(15);
  changeTx(() => { state.tx.push(x); }, { tx: x, from: centerOf(b) });
  const btn = $$('[data-job-add]').find((el) => el.dataset.jobAdd === j.id); // the buttons were just redrawn
  ripple(btn, e);
  pop(btn);
  toast(t('added', j.name), () => changeTx(() => { state.tx = state.tx.filter((y) => y.id !== x.id); }));
});
$('#notice').addEventListener('click', (e) => {
  const what = e.target.closest('[data-notice]')?.dataset.notice;
  if (what === 'opening') openOpening();
  if (what === 'backup') exportJson();
  if (what === 'later') { settings.backupAt = Date.now() - 23 * DAY_MS; saveSettings(); render(); } // again in a week
});
$('#wordmark').addEventListener('click', shineLogo);
$('#open-piggy').addEventListener('click', () => show('piggy'));
$('#show-all').addEventListener('click', () => { allFilter = null; $('#all-search').value = ''; allShown = PAGE; show('all'); });
$$('[data-back]').forEach((b) => b.addEventListener('click', () => show(b.dataset.back || backTo)));
$('#all-search').addEventListener('input', () => { allShown = PAGE; renderAll(); });
$('#all-more').addEventListener('click', () => { allShown += PAGE; renderAll(); });
$('#all-filter').addEventListener('click', () => { allFilter = null; renderAll(); });
$('#piggy-put').addEventListener('click', () => openTx({ dir: 'out', cat: PIGGY }));
$('#piggy-take').addEventListener('click', () => openTx({ dir: 'in', cat: PIGGY }));
document.addEventListener('click', (e) => {
  const row = e.target.closest('[data-tx]');
  if (row) openTx({ id: row.dataset.tx });
  const step = e.target.closest('[data-step]');
  if (step) movePeriod(Number(step.dataset.step));
});

$('#cal-days').addEventListener('click', (e) => {
  const b = e.target.closest('[data-day]');
  if (!b) return;
  pickedDay = b.dataset.day;
  render();
  pop($(`#cal-days [data-day="${pickedDay}"]`), .8);
  slideIn($('#cal-list'), 1);
});
$('#cal-list').addEventListener('click', (e) => {
  const b = e.target.closest('[data-add-day]');
  if (b) openTx({ date: b.dataset.addDay, dir: activeJobs().length ? 'in' : 'out' });
});

$('#stats-mode').addEventListener('click', (e) => {
  const b = e.target.closest('[data-mode]');
  if (!b || b.dataset.mode === mode) return;
  mode = b.dataset.mode;
  pickedMonth = null;
  showPeriod(mode === 'year' ? 1 : -1);
});
$('#stats-split').addEventListener('click', (e) => {
  const b = e.target.closest('[data-split]');
  if (!b || b.dataset.split === split) return;
  split = b.dataset.split;
  render();
  slideIn($('#split-list'), split === 'in' ? 1 : -1);
});
$('#split-list').addEventListener('click', (e) => {
  const b = e.target.closest('[data-cat]');
  if (!b) return;
  const prefix = periodPrefix();
  const { y, m } = periodNow();
  const id = b.dataset.cat;
  allFilter = { cat: id, dir: split, prefix, label: `${look({ cat: id, dir: split }).name} · ${mode === 'year' ? y : `${monthName(m)} ${y}`}` };
  $('#all-search').value = '';
  allShown = PAGE;
  show('all');
});
$('#stats-chart').addEventListener('click', (e) => {
  const b = e.target.closest('[data-month]');
  if (!b) return;
  pickedMonth = Number(b.dataset.month);
  // Move the mark instead of redrawing, so the keyboard focus stays on the column.
  $$('#stats-chart [data-month]').forEach((x) => { x.classList.toggle('picked', x === b); x.setAttribute('aria-pressed', x === b); });
  renderPickedMonth();
  slideIn($('#stats-month'), 1);
});
$('#stats-month').addEventListener('click', (e) => {
  const b = e.target.closest('[data-open-month]');
  if (!b) return;
  mode = 'month';
  setPeriod(periodNow().y, Number(b.dataset.openMonth));
  window.scrollTo(0, 0);
  showPeriod(-1);
});

// Sliding a finger (or the mouse) along the month chart shows the amounts up to that day.
function scrub(e) {
  const area = e.target.closest('.area');
  if (!area) return;
  const r = area.getBoundingClientRect();
  const days = Number(area.dataset.days);
  const d = Math.min(Number(area.dataset.last), Math.max(1, Math.ceil(((e.clientX - r.left) / r.width) * days)));
  const key = `${periodPrefix()}-${pad(d)}`;
  setTotals(txIn(periodPrefix()).filter((x) => x.date <= key), d === 1 ? shortDay(key) : `1 – ${shortDay(key)}`);
  const line = area.querySelector('.cursor');
  line.hidden = false;
  line.style.left = `${(d / days) * 100}%`;
}
function endScrub() {
  const line = $('#stats-chart .cursor');
  if (!line || line.hidden) return;
  line.hidden = true;
  setTotals(txIn(periodPrefix()));
}
['pointerdown', 'pointermove'].forEach((n) => $('#stats-chart').addEventListener(n, scrub));
['pointerup', 'pointercancel', 'pointerleave'].forEach((n) => $('#stats-chart').addEventListener(n, endScrub));

/* ---------- Entry form (add and edit) ---------- */
const txDlg = $('#tx-dialog');
// piggyOnly: opened from the piggy bank (or for one of its entries). The form then only asks
// put in or take out, because expense / income reads the wrong way round from there.
let form = null; // { id, dir, cat, amount (typed text), typed, hours, piggyOnly }

function openTx({ id = null, dir = 'out', cat: preset = null, date = today() } = {}) {
  const x = id && state.tx.find((y) => y.id === id);
  if (id && !x) return;
  form = x ? { id: x.id, dir: x.dir, cat: x.cat, amount: num(x.amount), typed: false, hours: x.hours || 0 }
    : { id: null, dir, cat: preset, amount: '', typed: true, hours: 0 };
  form.piggyOnly = form.cat === PIGGY;
  const names = form.piggyOnly ? { out: 'putIn', in: 'takeOut' } : { out: 'expense', in: 'income' };
  $$('#tx-dir button').forEach((b) => { b.textContent = t(names[b.dataset.dir]); });
  $('#tx-date').max = today();
  $('#tx-date').value = x ? x.date : date;
  $('#tx-note').value = x ? x.note || '' : '';
  $('#tx-delete').hidden = !x;
  formError('#tx-error', '');
  renderTx();
  $('#tx-cats').scrollLeft = 0;
  txDlg.showModal();
  $('#tx-cats .active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

// What the form offers on each side. A deleted job or category shows only on its own entries.
function txChoices() {
  const alive = (c) => !c.archived || c.id === form.cat;
  const piggy = { id: PIGGY, name: t(form.dir === 'out' ? 'piggy' : 'fromPiggyTile'), icon: 'piggy', color: PIGGY_COLOR };
  const cats = state.cats.filter((c) => c.dir === form.dir && alive(c));
  return form.dir === 'out' ? [...cats, piggy] : [...state.jobs.filter(alive).map((j) => ({ ...j, icon: 'job' })), ...cats, piggy];
}

function renderTx() {
  $$('#tx-dir button').forEach((b) => markPressed(b, b.dataset.dir === form.dir));
  $('#tx-cats').hidden = form.piggyOnly;
  $('#tx-currency').textContent = settings.currency;
  $('#tx-cats').innerHTML = txChoices().map((c) => `<button type="button" class="cat${c.id === form.cat ? ' active' : ''}" data-pick="${esc(c.id)}" aria-pressed="${c.id === form.cat}" style="--c:${c.color}">
      <span class="tile">${icon(c.icon)}</span><span class="cap">${esc(c.name)}</span></button>`).join('')
    + `<button type="button" class="cat new" data-pick-new><span class="tile">${icon('plus')}</span><span class="cap">${t('newCat')}</span></button>`;
  $('#tx-hours').hidden = !(form.dir === 'in' && job(form.cat));
  $('#hours-value').textContent = form.hours ? hoursText(form.hours) : t('noHours');
  renderTxAmount();
}
// The amount and everything that depends on it or on the date.
function renderTxAmount() {
  const plus = (form.dir === 'in') !== form.piggyOnly; // seen from the piggy bank, putting in is a plus
  txDlg.dataset.sign = plus ? 'plus' : 'minus';
  $('#tx-amount').textContent = `${plus ? '+' : '−'} ${form.amount || '0'}`;
  $('#tx-amount').classList.toggle('zero', !form.amount);

  const old = form.id && state.tx.find((y) => y.id === form.id);
  const date = $('#tx-date').value;
  // Entries from before the opening balance are already inside it.
  const early = !!date && (date < state.opening.date || (!!old && old.at <= state.opening.at));
  $('#tx-hint').hidden = !(state.opening.set && early);

  // Both balances as they will be after saving.
  $('#tx-move').hidden = form.cat !== PIGGY;
  $('#tx-move').dataset.dir = form.dir;
  const was = old && counts(old) ? effect(old) : 0;
  const now = early ? 0 : (parseNum(form.amount.replace(/[.,]$/, '')) || 0) * (form.dir === 'in' ? 1 : -1);
  $('#move-wallet').textContent = money(walletBalance() - was + now);
  $('#move-piggy').textContent = money(piggyBalance() + (old && old.cat === PIGGY ? was : 0) - now);
}
$('#tx-date').addEventListener('change', renderTxAmount);

$('#tx-dir').addEventListener('click', (e) => {
  const b = e.target.closest('[data-dir]');
  if (!b || b.dataset.dir === form.dir) return;
  form.dir = b.dataset.dir;
  if (!form.piggyOnly) form.cat = null;
  formError('#tx-error', '');
  renderTx();
  slideIn($('#tx-cats'), form.dir === 'in' ? 1 : -1);
});
$('#tx-cats').addEventListener('click', (e) => {
  if (e.target.closest('[data-pick-new]')) { openCat(null, form.dir); return; }
  const b = e.target.closest('[data-pick]');
  if (!b) return;
  pickCat(b.dataset.pick);
});
function pickCat(id) {
  form.cat = id;
  const j = form.dir === 'in' && job(id);
  if (j) { // a job brings its usual hours and pay; an amount you typed stays
    form.hours = j.hours;
    if (!form.amount || !form.typed) { form.amount = num(j.amount); form.typed = false; }
  }
  formError('#tx-error', '');
  renderTx();
  pop($('#tx-cats .active .tile'), .7);
}
$('#tx-hours').addEventListener('click', (e) => {
  const b = e.target.closest('[data-hours]');
  if (!b) return;
  form.hours = Math.min(24, Math.max(0, form.hours + Number(b.dataset.hours)));
  renderTx();
});

// Keypad. The first key after opening an existing amount starts a new one.
function pressKey(k) {
  let a = form.typed ? form.amount : '';
  const point = settings.lang === 'bs' ? ',' : '.';
  if (k === 'erase') a = (form.typed ? a : form.amount).slice(0, -1);
  else if (k === 'point') { if (!a.includes(point)) a = `${a || '0'}${point}`; }
  else if (a === '0') a = k;
  else {
    const [whole, cents] = a.split(point);
    if (cents === undefined ? whole.length < 7 : cents.length < 2) a += k;
  }
  form.amount = a;
  form.typed = true;
  formError('#tx-error', '');
  renderTxAmount();
  pop($('#tx-amount'), .96);
}
$('#keypad').addEventListener('click', (e) => {
  const b = e.target.closest('[data-key]');
  if (b) pressKey(b.dataset.key);
});
txDlg.addEventListener('keydown', (e) => { // a real keyboard works too
  if (e.target.matches('input') || e.metaKey || e.ctrlKey || e.altKey) return;
  if (/^\d$/.test(e.key)) pressKey(e.key);
  else if (e.key === ',' || e.key === '.') pressKey('point');
  else if (e.key === 'Backspace') pressKey('erase');
});

$('#tx-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const amount = parseNum(form.amount.replace(/[.,]$/, ''));
  const date = $('#tx-date').value;
  if (!amount) return formError('#tx-error', t('errAmount'));
  if (!form.cat) return formError('#tx-error', t(form.dir === 'out' ? 'errCatOut' : 'errCatIn'));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return formError('#tx-error', t('errDate'));
  if (date > today()) return formError('#tx-error', t('errFuture'));
  const old = form.id && state.tx.find((y) => y.id === form.id);
  const x = { id: form.id || uid(), dir: form.dir, cat: form.cat, amount, date, at: old ? old.at : newAt() };
  if (form.dir === 'in' && job(form.cat)) x.hours = form.hours;
  const note = $('#tx-note').value.trim();
  if (note) x.note = note;
  // You can't take out more than the piggy bank holds.
  if (x.cat === PIGGY && x.dir === 'in' && counts(x)) {
    const have = round2(piggyBalance() + (old && old.cat === PIGGY && counts(old) ? effect(old) : 0));
    if (amount > have) return formError('#tx-error', t('piggyShort', money(Math.max(0, have))));
  }
  txDlg.close();
  if (navigator.vibrate) navigator.vibrate(15);
  if (currentView === 'calendar' && date.startsWith(periodPrefix())) pickedDay = date;
  const wasPart = goalPart();
  changeTx(() => {
    if (old) state.tx[state.tx.indexOf(old)] = x;
    else state.tx.push(x);
  }, { tx: x });
  const reached = wasPart !== null && wasPart < 1 && goalPart() === 1;
  toast(reached ? t('goalReached', state.goal.name) : old ? t('saved') : t('added', look(x).name), () => changeTx(() => {
    state.tx = old ? state.tx.map((y) => (y.id === x.id ? old : y)) : state.tx.filter((y) => y.id !== x.id);
  }));
});
$('#tx-delete').addEventListener('click', () => { txDlg.close(); removeTx(form.id); });
$$('[data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));

/* ---------- Opening balance ---------- */
function openOpening() {
  const set = state.opening.set;
  $('#op-title').textContent = t(set ? 'fixBalance' : 'openTitle');
  $('#op-msg').textContent = t(set ? 'fixMsg' : 'openMsg');
  $('#op-wallet').value = set ? num(walletBalance()) : '';
  $('#op-piggy').value = num(piggyBalance());
  formError('#op-error', '');
  $('#opening-dialog').showModal();
}
$('#opening-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const read = (v) => { const minus = /^[-−]/.test(v.trim()); const n = parseNum(v.trim().replace(/^[-−]\s*/, '')); return n === null ? null : minus ? -n : n; };
  const wallet = read($('#op-wallet').value), piggy = read($('#op-piggy').value || '0');
  if (wallet === null || piggy === null) return formError('#op-error', t('errAmount'));
  $('#opening-dialog').close();
  changeTx(() => { state.opening = { at: Math.max(Date.now(), ...state.tx.map((x) => x.at)), date: today(), wallet, piggy, set: true }; });
});
$('#fix-balance').addEventListener('click', openOpening);

/* ---------- Savings goal ---------- */
$('#goal').addEventListener('click', (e) => {
  if (!e.target.closest('[data-goal]')) return;
  const g = state.goal;
  $('#gd-title').textContent = t(g ? 'editGoal' : 'setGoal');
  $('#gd-name').value = g ? g.name : '';
  $('#gd-amount').value = g ? num(g.amount) : '';
  $('#gd-amount-label').textContent = `${t('goalAmount')} (${settings.currency})`;
  $('#gd-date').value = g?.date || '';
  $('#gd-delete').hidden = !g;
  formError('#gd-error', '');
  $('#goal-dialog').showModal();
});
function setGoal(goal) {
  const from = goalPart() ?? 0;
  state.goal = goal;
  save();
  render();
  growGoal(from);
}
$('#goal-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('#gd-name').value.trim();
  const amount = parseNum($('#gd-amount').value);
  const date = $('#gd-date').value;
  if (!name) return formError('#gd-error', t('badName'));
  if (!amount) return formError('#gd-error', t('errAmount'));
  if (date && date <= today() && date !== state.goal?.date) return formError('#gd-error', t('errGoalDate'));
  $('#goal-dialog').close();
  setGoal({ name, amount, ...(date ? { date } : {}) });
});
$('#gd-delete').addEventListener('click', () => {
  const old = state.goal;
  $('#goal-dialog').close();
  setGoal(null);
  toast(t('goalDeleted'), () => setGoal(old));
});

/* ---------- Jobs ---------- */
let editingJob = null;
function openJob(id) {
  const j = id ? job(id) : null;
  editingJob = j ? j.id : null;
  $('#jd-title').textContent = t(j ? 'editJob' : 'addJob');
  $('#jd-name').value = j ? j.name : '';
  $('#jd-hours').value = j ? num(j.hours) : '';
  $('#jd-amount').value = j ? num(j.amount) : '';
  $('#jd-amount-label').textContent = `${t('amountPerShift')} (${settings.currency})`;
  $('#jd-hint').hidden = $('#jd-delete').hidden = !j;
  formError('#jd-error', '');
  $('#job-dialog').showModal();
}
$('#job-list').addEventListener('click', (e) => {
  const b = e.target.closest('[data-job]');
  if (b) openJob(b.dataset.job || null);
});
$('#job-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('#jd-name').value.trim();
  const hours = parseNum($('#jd-hours').value || '0');
  const amount = parseNum($('#jd-amount').value);
  if (!name) return formError('#jd-error', t('badName'));
  if (hours === null || hours > 24) return formError('#jd-error', t('badHours'));
  if (amount === null) return formError('#jd-error', t('badAmount'));
  const j = (editingJob && job(editingJob)) || reviveByName(state.jobs, name);
  if (j) Object.assign(j, { name, hours, amount, archived: false });
  else state.jobs.push({ id: uid(), name, hours, amount, color: nextJobColor(state.jobs) });
  save();
  $('#job-dialog').close();
  render();
});
// Adding something that was deleted earlier brings it back, together with its old entries.
const reviveByName = (list, name) => list.find((x) => x.archived && x.name.trim().toLowerCase() === name.toLowerCase());

// Deleting a job or category keeps its entries; it is only no longer offered.
async function removeSource(listName, id) {
  const item = state[listName].find((x) => x.id === id);
  const n = state.tx.filter((x) => x.cat === id).length;
  if (!await ask({ title: t('deleteQ', item.name), message: n ? t('keepMsg', plural(n, 'entry')) : '', ok: t('delete'), danger: true })) return false;
  if (n) item.archived = true;
  else state[listName] = state[listName].filter((x) => x.id !== id);
  save();
  render();
  return true;
}
$('#jd-delete').addEventListener('click', async () => { if (await removeSource('jobs', editingJob)) $('#job-dialog').close(); });

/* ---------- Categories ---------- */
let editingCat = null; // { id, dir, icon, color }
function openCat(id, dir) {
  const c = id ? cat(id) : null;
  const free = COLORS.find((x) => !state.cats.some((y) => y.dir === dir && !y.archived && y.color === x)) || COLORS[state.cats.length % COLORS.length];
  editingCat = c ? { id: c.id, dir: c.dir, icon: c.icon, color: c.color } : { id: null, dir, icon: 'shopping', color: free };
  $('#cd-title').textContent = t(c ? 'editCat' : 'addCat');
  $('#cd-name').value = c ? c.name : '';
  $('#cd-delete').hidden = !c;
  formError('#cd-error', '');
  renderCatForm();
  $('#cat-dialog').showModal();
}
function renderCatForm() {
  const { icon: ic, color } = editingCat;
  $('#cat-dialog').style.setProperty('--c', color);
  $('#cd-icons').innerHTML = Object.keys(CAT_ICONS).filter((k) => !['piggy', 'job'].includes(k))
    .map((k) => `<button type="button" data-icon="${k}" aria-label="${k}" aria-pressed="${k === ic}" class="${k === ic ? 'active' : ''}">${icon(k)}</button>`).join('');
  $('#cd-colors').innerHTML = COLORS.map((c, i) => `<button type="button" data-color="${c}" aria-label="${t('colorLabel')} ${i + 1}" aria-pressed="${c === color}" class="${c === color ? 'active' : ''}" style="--c:${c}"></button>`).join('');
}
$('#cat-form').addEventListener('click', (e) => {
  const ic = e.target.closest('[data-icon]'), co = e.target.closest('[data-color]');
  if (!ic && !co) return;
  if (ic) editingCat.icon = ic.dataset.icon;
  if (co) editingCat.color = co.dataset.color;
  renderCatForm();
  pop($(ic ? '#cd-icons .active' : '#cd-colors .active'), .7);
});
$('#cat-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('#cd-name').value.trim();
  if (!name) return formError('#cd-error', t('badName'));
  const { id, dir, icon: ic, color } = editingCat;
  let c = id ? cat(id) : reviveByName(state.cats.filter((x) => x.dir === dir), name);
  if (c) Object.assign(c, { name, icon: ic, color, archived: false });
  else state.cats.push(c = { id: uid(), dir, name, icon: ic, color });
  save();
  $('#cat-dialog').close();
  render();
  if (txDlg.open) pickCat(c.id); // made from inside the entry form
});
$('#cd-delete').addEventListener('click', async () => { if (await removeSource('cats', editingCat.id)) $('#cat-dialog').close(); });
$('#view-settings').addEventListener('click', (e) => {
  const edit = e.target.closest('[data-cat-edit]'), add = e.target.closest('[data-cat-new]');
  if (edit) openCat(edit.dataset.catEdit);
  if (add) openCat(null, add.dataset.catNew);
  const b = e.target.closest('.seg[data-setting] button');
  if (!b) return;
  const key = b.closest('.seg').dataset.setting;
  settings[key] = key === 'weekStart' ? Number(b.dataset.value) : b.dataset.value;
  saveSettings();
  applySettings();
});
function applySettings() { applyTheme(); applyI18n(); render(); }

/* ---------- Export / import ---------- */
async function saveFile(name, text, type) {
  const file = new File([text], name, { type });
  // On phones, the share sheet is the most reliable way to save a file ("Save to Files").
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return true; }
    catch (e) { if (e.name === 'AbortError') return false; }
  }
  const url = URL.createObjectURL(file);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
async function exportJson() {
  if (!await saveFile(`lova-${today()}.json`, JSON.stringify(state, null, 2), 'application/json')) return;
  settings.backupAt = Date.now();
  saveSettings();
  render();
}
$('#export-json').addEventListener('click', exportJson);
$('#export-csv').addEventListener('click', () => {
  const cell = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  const rows = [['date', 'category', 'amount', 'hours', 'note']];
  for (const x of newestFirst(state.tx).reverse()) rows.push([x.date, look(x).name, effect(x), x.hours || '', x.note || '']);
  saveFile(`lova-${today()}.csv`, `\ufeff${rows.map((r) => r.map(cell).join(',')).join('\n')}`, 'text/csv'); // BOM: Excel reads č, š, ž right
});

$('#import-json').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (isTimerData(data)) { // a backup of the timer app: only adds what is missing
      const copy = JSON.parse(JSON.stringify(state));
      const n = addTimerData(copy, data);
      if (!n) { ask({ title: t('nothingNew'), cancel: false }); return; }
      if (!await ask({ title: t('mergeQ'), message: t('mergeMsg', plural(n, 'shift')), ok: t('add') })) return;
      state = normalize(copy);
    } else {
      if (!isWallet(data)) throw new Error(t('notBackup'));
      const next = normalize(data);
      if (!await ask({ title: t('restoreQ'), message: t('restoreMsg', plural(next.tx.length, 'entry')), ok: t('replace'), danger: true })) return;
      state = next;
    }
    save();
    render();
    ask({ title: t('restored'), cancel: false });
  } catch (err) {
    ask({ title: t('importFailed'), message: err instanceof SyntaxError ? t('notBackup') : err.message, cancel: false });
  }
});

/* ---------- Updates ----------
 * iPhone home-screen apps are usually resumed from memory, not reloaded, so they would keep
 * running an old version. Every time the app comes back to the foreground we ask for a new
 * service worker; when one takes over, the page reloads itself (after any open dialog closes).
 */
function setupUpdates() {
  if (!('serviceWorker' in navigator)) return;
  const hadController = !!navigator.serviceWorker.controller;
  let reloading = false;
  const reloadWhenIdle = () => {
    if (document.querySelector('dialog[open]')) { setTimeout(reloadWhenIdle, 1500); return; }
    location.reload();
  };
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloading) return; // first install: nothing old to replace
    reloading = true;
    reloadWhenIdle();
  });
  navigator.serviceWorker.register('service-worker.js', { updateViaCache: 'none' })
    .then((reg) => {
      const check = () => reg.update().catch(() => {});
      document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
      window.addEventListener('focus', check);
      setInterval(check, 30 * 60 * 1000);
    })
    .catch(console.error);
}

/* ---------- Startup ---------- */
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
const firstRun = !localStorage.getItem(KEY);
state = load();
save(); // persist what was read from the timer app
saveSettings();
setupUpdates();
applyTheme();
applyI18n();
$$('[data-icon-ui]').forEach((el) => { el.innerHTML = icon(el.dataset.iconUi); });
show('home');
shineLogo();
stopOldReminders();
if (firstRun) openOpening(); // later the card on the home screen asks
