import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

/* Diary: the whole app UI. Everything is saved on the device with localStorage. */
(function () {
  'use strict';

  const L = window.DiaryLogic;
  const app = document.getElementById('app');
  const toastEl = document.getElementById('toast');
  const mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : { matches: false };

  const KEYS = { settings: 'diary.settings', entries: 'diary.entries', pin: 'diary.pin', vault: 'diary.vault' };
  const APP_VERSION = '1.2.0';

  // ---------- data tables ----------
  const MOODS = [
    { id: 'happy', label: 'Happy', color: '#FFE08A' },
    { id: 'calm', label: 'Calm', color: '#B8E6C9' },
    { id: 'okay', label: 'Okay', color: '#BFD8FF' },
    { id: 'sad', label: 'Sad', color: '#D3C2F5' },
    { id: 'upset', label: 'Upset', color: '#FFB8B8' }
  ];
  const MOOD = {};
  MOODS.forEach(function (m) { MOOD[m.id] = m; });

  // These use fonts already on the phone, so the app works offline with nothing to download
  const FONTS = [
    { id: 'soft', name: 'Soft', css: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' },
    { id: 'playful', name: 'Playful', css: 'casual, "Comic Sans MS", "Chalkboard SE", cursive' },
    { id: 'script', name: 'Script', css: 'cursive' },
    { id: 'classic', name: 'Classic', css: 'Georgia, "Noto Serif", serif' },
    { id: 'typewriter', name: 'Typewriter', css: '"Courier New", ui-monospace, monospace' },
    { id: 'rounded', name: 'Rounded', css: 'ui-rounded, "SF Pro Rounded", "Varela Round", Nunito, system-ui, sans-serif' },
    { id: 'light', name: 'Light', css: 'sans-serif-light, "Helvetica Neue", system-ui, sans-serif' },
    { id: 'condensed', name: 'Condensed', css: 'sans-serif-condensed, "Arial Narrow", system-ui, sans-serif' },
    { id: 'elegant', name: 'Elegant', css: '"Palatino Linotype", Palatino, "Book Antiqua", "Noto Serif", serif' },
    { id: 'handwriting', name: 'Handwriting', css: '"Bradley Hand", "Segoe Print", "Noto Sans Handwriting", "Dancing Script", cursive' }
  ];

  const THEMES = {
    pink: {
      name: 'Pastel Pink', swatch: ['#FFE3EE', '#FF8FB1', '#B9A2F0'],
      light: { bg: '#FFF4F8', surface: '#FFFFFF', text: '#5B4560', muted: '#9C8AA3', accent: '#FF8FB1', accentSoft: '#FFE3EE', border: '#F8DDE8', onAccent: '#4D2B40' },
      dark: { bg: '#2A2030', surface: '#382C40', text: '#FBEAF3', muted: '#BBA5C4', accent: '#FF9DBD', accentSoft: '#4A3550', border: '#4B3A54', onAccent: '#3A1B2C' }
    },
    blue: {
      name: 'Pastel Blue', swatch: ['#DCEBFF', '#7DB7F5', '#A8E0D8'],
      light: { bg: '#F0F7FF', surface: '#FFFFFF', text: '#44566E', muted: '#8497AF', accent: '#7DB7F5', accentSoft: '#DCEBFF', border: '#D6E6F8', onAccent: '#1F3550' },
      dark: { bg: '#1E2733', surface: '#283443', text: '#E8F1FC', muted: '#9FB3CB', accent: '#8CC2FA', accentSoft: '#33465C', border: '#35485F', onAccent: '#12263B' }
    },
    violet: {
      name: 'Pastel Violet', swatch: ['#E8DEFF', '#A68BEF', '#FFC8DD'],
      light: { bg: '#F6F1FF', surface: '#FFFFFF', text: '#54476E', muted: '#9489AD', accent: '#A68BEF', accentSoft: '#E8DEFF', border: '#E3D8F8', onAccent: '#2E2150' },
      dark: { bg: '#231E33', surface: '#2F2843', text: '#F0EAFF', muted: '#AEA3C9', accent: '#B59CF5', accentSoft: '#403759', border: '#433A5C', onAccent: '#241846' }
    }
  };

  const DEFAULT_SETTINGS = {
    name: '', mode: 'system', theme: 'pink', font: 'soft',
    custom: { bg: '#FFF4F8', card: '#FFFFFF', accent: '#FF8FB1', text: '' },
    reminder: { enabled: false, time: '20:00' },
    cardOpacity: 100, entrySize: 17, lineSpacing: 'normal', roundness: 'soft'
  };

  // ---------- storage ----------
  function load(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      const val = raw ? JSON.parse(raw) : null;
      return val && typeof val === 'object' ? val : fallback;
    } catch (e) { return fallback; }
  }
  function store(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) { /* storage full or blocked */ }
  }
  function saveSettings() { store(KEYS.settings, state.settings); }

  // Entries are only ever written encrypted. Writes are queued so an older one can't overwrite a newer one.
  let writing = Promise.resolve();
  function saveEntries() {
    const session = state.session;
    if (!session) return writing;
    const snapshot = JSON.parse(JSON.stringify(state.entries));
    writing = writing.then(async function () {
      localStorage.setItem(KEYS.vault, JSON.stringify(await L.seal(session, snapshot)));
    }).catch(function () { toast('Could not save. Your phone storage may be full.'); });
    return writing;
  }

  const HEX = /^#[0-9a-fA-F]{6}$/;
  const LINE_SPACING = { tight: 1.7, normal: 1.9, roomy: 2.2 };
  const ROUNDNESS = { sharp: '12px', soft: '24px', round: '34px' };
  function clampNum(v, lo, hi, d) { const n = Number(v); return isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; }

  // Settings can come from an old version or a backup file, so anything odd is replaced by a safe value
  function sanitizeSettings(s) {
    ['bg', 'card', 'accent'].forEach(function (k) { if (!HEX.test(s.custom[k])) s.custom[k] = DEFAULT_SETTINGS.custom[k]; });
    if (!HEX.test(s.custom.text)) s.custom.text = '';
    delete s.moodColors; // an earlier test version stored mood colors here
    s.cardOpacity = Math.round(clampNum(s.cardOpacity, 30, 100, 100));
    s.entrySize = Math.round(clampNum(s.entrySize, 14, 24, 17));
    if (!LINE_SPACING[s.lineSpacing]) s.lineSpacing = 'normal';
    if (!ROUNDNESS[s.roundness]) s.roundness = 'soft';
  }

  const now0 = new Date();
  const state = {
    settings: Object.assign({}, DEFAULT_SETTINGS, load(KEYS.settings, {})),
    entries: {},          // filled only while unlocked
    session: null,
    view: 'home',
    sub: null,
    cal: { y: now0.getFullYear(), m: now0.getMonth() },
    calMode: 'month',
    editor: null,
    lock: null,
    picker: null,
    enter: false
  };
  state.settings.custom = Object.assign({}, DEFAULT_SETTINGS.custom, state.settings.custom);
  state.settings.reminder = Object.assign({}, DEFAULT_SETTINGS.reminder, state.settings.reminder);
  sanitizeSettings(state.settings);
  delete state.settings.username;

  // ---------- helpers ----------
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fontOf(id) { return FONTS.filter(function (f) { return f.id === id; })[0] || FONTS[0]; }
  function longDate(d, withYear) {
    const o = { weekday: 'long', day: 'numeric', month: 'long' };
    if (withYear) o.year = 'numeric';
    return d.toLocaleDateString(undefined, o);
  }
  function shortDate(d) { return d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }); }
  function snippet(text, n) {
    const t = String(text || '').trim().replace(/\s+/g, ' ');
    return t.length > n ? t.slice(0, n).trim() + '…' : t;
  }
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toast.t);
    toast.t = setTimeout(function () { toastEl.classList.remove('show'); }, 1800);
  }
  function entryKeys() {
    return Object.keys(state.entries).filter(function (k) { return L.hasEntry(state.entries, k); });
  }

  // ---------- theme ----------
  function isDark() {
    const s = state.settings;
    if (s.theme === 'custom') return L.luminance(s.custom.bg) < 0.4;
    return s.mode === 'dark' || (s.mode === 'system' && mq.matches);
  }
  function palette() {
    const s = state.settings;
    if (s.theme === 'custom') return L.customPalette(s.custom.bg, s.custom.card, s.custom.accent, s.custom.text);
    const t = THEMES[s.theme] || THEMES.pink;
    return isDark() ? t.dark : t.light;
  }
  function applyTheme() {
    const p = palette();
    const r = document.documentElement.style;
    r.setProperty('--bg', p.bg);
    const s = state.settings;
    r.setProperty('--surface', s.cardOpacity >= 100 ? p.surface : 'color-mix(in srgb, ' + p.surface + ' ' + s.cardOpacity + '%, transparent)');
    r.setProperty('--text', p.text);
    r.setProperty('--muted', p.muted);
    r.setProperty('--accent', p.accent);
    r.setProperty('--accent-soft', p.accentSoft);
    r.setProperty('--border', p.border);
    r.setProperty('--on-accent', p.onAccent);
    r.setProperty('--font', fontOf(s.font).css);
    r.setProperty('--entry-size', s.entrySize + 'px');
    r.setProperty('--lh', Math.round(s.entrySize * LINE_SPACING[s.lineSpacing]) + 'px');
    r.setProperty('--radius', ROUNDNESS[s.roundness]);
    r.colorScheme = isDark() ? 'dark' : 'light';
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', p.bg);
  }
  if (mq.addEventListener) mq.addEventListener('change', function () { if (state.settings.mode === 'system') applyTheme(); });

  // ---------- icons & faces ----------
  const ICONS = {
    edit: '<path d="M4 20l1-4.5L16.2 4.3a2.1 2.1 0 0 1 3 3L7.9 18.6z"/><path d="M14.5 6l3.5 3.5"/>',
    home: '<path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1z"/>',
    calendar: '<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M8 3v4M16 3v4M4 10h16"/>',
    settings: '<path d="M4 8h9M18 8h2M4 16h2M11 16h9"/><circle cx="15.5" cy="8" r="2.2"/><circle cx="8.5" cy="16" r="2.2"/>',
    morning: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4"/>',
    evening: '<path d="M5 17a7 7 0 0 1 14 0M3 17h18M12 5v2M5 9l1.5 1.5M19 9l-1.5 1.5"/>',
    night: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 20c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
    palette: '<path d="M12 4a8 8 0 1 0 0 16c1.3 0 2-.8 2-1.7 0-1-.9-1.4-.9-2.3 0-.9.7-1.5 1.7-1.5H17a3 3 0 0 0 3-3C20 7.1 16.4 4 12 4z"/><circle cx="8" cy="11" r="1"/><circle cx="12" cy="8" r="1"/><circle cx="16" cy="11" r="1"/>',
    info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8v.1"/>',
    back: '<path d="M15 6l-6 6 6 6"/>',
    next: '<path d="M9 6l6 6-6 6"/>'
  };
  function icon(name, cls) {
    return '<svg class="' + (cls || 'ico') + '" viewBox="0 0 24 24" aria-hidden="true">' + ICONS[name] + '</svg>';
  }
  function greetIcon(key) { return icon(key === 'afternoon' ? 'morning' : key); }

  function face(id, size) {
    const m = MOOD[id];
    if (!m) return '';
    const st = 'stroke="#5B4560" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none"';
    const dots = '<circle cx="14" cy="19" r="2" fill="#5B4560"/><circle cx="26" cy="19" r="2" fill="#5B4560"/>';
    let inner = '';
    if (id === 'happy') inner = '<path d="M11 18q3-4 6 0M23 18q3-4 6 0" ' + st + '/><path d="M14 24q6 8 12 0" ' + st + '/>';
    if (id === 'calm') inner = '<path d="M11 18q3 3 6 0M23 18q3 3 6 0" ' + st + '/><path d="M17 25q3 2.5 6 0" ' + st + '/>';
    if (id === 'okay') inner = dots + '<path d="M16 26h8" ' + st + '/>';
    if (id === 'sad') inner = dots + '<path d="M15 28q5-5 10 0" ' + st + '/><path d="M29 22q2 3 0 5q-2-2 0-5z" fill="#8EC5FF"/>';
    if (id === 'upset') inner = dots + '<path d="M10 14l7 3M30 14l-7 3" ' + st + '/><path d="M16 28q4-3 8 0" ' + st + '/>';
    const cheeks = '<ellipse cx="9" cy="24" rx="3" ry="2" fill="#FF9DBD" opacity=".45"/><ellipse cx="31" cy="24" rx="3" ry="2" fill="#FF9DBD" opacity=".45"/>';
    const px = size ? ' width="' + size + '" height="' + size + '"' : '';
    return '<svg viewBox="0 0 40 40"' + px + ' aria-label="' + m.label + '" role="img"><circle cx="20" cy="20" r="18.5" fill="' + moodHex(id) + '"/>' + cheeks + inner + '</svg>';
  }

  // ---------- stickers ----------
  const SK = 'stroke="#5B4560" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
  const STICKERS = [
    { id: 'star', name: 'Star', svg: '<path d="M20 5l4.6 9.6 10.4 1.4-7.6 7.3 1.9 10.4L20 28.8l-9.3 4.9 1.9-10.4L5 16l10.4-1.4z" fill="#FFE08A" ' + SK + '/>' },
    { id: 'heart', name: 'Heart', svg: '<path d="M20 34C9 27 5 20 7.5 14.5 10 9.5 16.5 9.5 20 14.5 23.5 9.5 30 9.5 32.5 14.5 35 20 31 27 20 34z" fill="#FF9DBD" ' + SK + '/>' },
    { id: 'flower', name: 'Flower', svg: '<g fill="#FFC8DD" ' + SK + '><circle cx="20" cy="11" r="6"/><circle cx="29" cy="17.5" r="6"/><circle cx="25.5" cy="28" r="6"/><circle cx="14.5" cy="28" r="6"/><circle cx="11" cy="17.5" r="6"/></g><circle cx="20" cy="20.5" r="5" fill="#FFE08A" ' + SK + '/>' },
    { id: 'sun', name: 'Sun', svg: '<path d="M20 4v4M20 32v4M4 20h4M32 20h4M8.7 8.7l2.8 2.8M28.5 28.5l2.8 2.8M8.7 31.3l2.8-2.8M28.5 11.5l2.8-2.8" fill="none" ' + SK + '/><circle cx="20" cy="20" r="8" fill="#FFE08A" ' + SK + '/>' },
    { id: 'moon', name: 'Moon', svg: '<path d="M30 25A12 12 0 1 1 17 8a9.5 9.5 0 0 0 13 17z" fill="#D3C2F5" ' + SK + '/>' },
    { id: 'cloud', name: 'Cloud', svg: '<path d="M12 30a6.5 6.5 0 0 1-.6-13A8.5 8.5 0 0 1 27.5 14.5 7.8 7.8 0 0 1 28 30z" fill="#BFD8FF" ' + SK + '/>' },
    { id: 'coffee', name: 'Coffee', svg: '<path d="M9 17h19v8a7 7 0 0 1-7 7h-5a7 7 0 0 1-7-7z" fill="#F5D5B8" ' + SK + '/><path d="M28 19h2.5a3.5 3.5 0 0 1 0 7H28" fill="none" ' + SK + '/><path d="M14 6c-1.5 2 1.5 3 0 5M20 6c-1.5 2 1.5 3 0 5" fill="none" ' + SK + '/>' },
    { id: 'book', name: 'Book', svg: '<path d="M20 11c-3-2.5-8-3-12-2v21c4-1 9-.5 12 2 3-2.5 8-3 12-2V9c-4-1-9-.5-12 2zM20 11v21" fill="#B8E6C9" ' + SK + '/>' },
    { id: 'music', name: 'Music', svg: '<path d="M16 28V9l14-3v19" fill="none" ' + SK + '/><circle cx="12.5" cy="28" r="4.5" fill="#D3C2F5" ' + SK + '/><circle cx="26.5" cy="25" r="4.5" fill="#D3C2F5" ' + SK + '/>' },
    { id: 'cake', name: 'Cake', svg: '<path d="M6 24h28v9H6z" fill="#FFC8DD" ' + SK + '/><path d="M10 16h20v8H10z" fill="#FFF4F8" ' + SK + '/><path d="M20 10v6" fill="none" ' + SK + '/><circle cx="20" cy="7.5" r="2.2" fill="#FFE08A" ' + SK + '/>' },
    { id: 'leaf', name: 'Leaf', svg: '<path d="M8 32C6 18 16 7 33 7c1 17-9 27-22 25z" fill="#B8E6C9" ' + SK + '/><path d="M8 32C15 24 21 18 27 13" fill="none" ' + SK + '/>' },
    { id: 'sparkle', name: 'Sparkle', svg: '<path d="M18 8c1 7 4 10 11 14-7 3-10 6-11 13-1-7-4-10-11-13 7-4 10-7 11-14z" fill="#FFE08A" ' + SK + '/><path d="M31 5v6M28 8h6" fill="none" ' + SK + '/>' }
  ];
  const STICKER = {};
  STICKERS.forEach(function (s) { STICKER[s.id] = s; });

  function stickerSvg(id, size) {
    const s = STICKER[id];
    if (!s) return '';
    return '<svg viewBox="0 0 40 40" width="' + size + '" height="' + size + '" aria-hidden="true">' + s.svg + '</svg>';
  }
  function stickerStrip(list, size) {
    if (!Array.isArray(list) || !list.length) return '';
    return '<div class="stk-strip">' + list.map(function (id) { return stickerSvg(id, size); }).join('') + '</div>';
  }
  function placedHtml(list) {
    if (!list.length) return '<span>Tap a sticker above to add it to this day</span>';
    return list.map(function (id, i) {
      const s = STICKER[id];
      return '<button data-action="remove-sticker" data-i="' + i + '" aria-label="Remove ' + (s ? s.name : '') + ' sticker">' + stickerSvg(id, 30) + '</button>';
    }).join('');
  }
  function moodHex(id) { return MOOD[id] ? MOOD[id].color : 'var(--accent-soft)'; }
  function moodColor(en) { return en ? moodHex(en.mood) : 'var(--accent-soft)'; }

  // ---------- views ----------
  function onboarding() {
    return '<div class="overlay"><div class="overlay-inner welcome">' +
      '<img src="assets/logo.svg" alt="">' +
      '<h1>Welcome to Diary</h1>' +
      '<p>A soft little place for your day.<br>What should I call you?</p>' +
      '<label class="field"><span>Your name</span><input id="ob-name" class="input" maxlength="30" autocomplete="off" placeholder="Name"></label>' +
      '<p class="hint" id="ob-hint"></p>' +
      '<button class="btn block" data-action="onboard">Start my diary</button>' +
      '</div></div>';
  }

  function homeView() {
    const now = new Date();
    const g = L.greetingFor(now.getHours());
    const key = L.dateKey(now);
    const e = state.entries[key];
    let today;
    if (L.hasEntry(state.entries, key)) {
      today = '<button class="card today" data-action="open-editor" data-key="' + key + '">' +
        '<div class="today-face">' + (e.mood ? face(e.mood, 52) : '<img src="assets/logo.svg" alt="">') + '</div>' +
        '<div><h2>Today\'s entry</h2><p>' + (e.text && e.text.trim() ? esc(snippet(e.text, 110)) : (e.mood ? 'Mood saved. Tap to add a few words.' : 'Tap to add a few words.')) + '</p>' + stickerStrip(e.stickers, 20) + '</div></button>';
    } else {
      today = '<button class="card today empty" data-action="open-editor" data-key="' + key + '">' +
        '<div class="today-face"><img src="assets/logo.svg" alt=""></div>' +
        '<div><h2>How was your day?</h2><p>Tap to write today\'s entry</p></div></button>';
    }
    const keys = entryKeys();
    const st = L.streak(state.entries, now);
    const chips = '<div class="chips"><span class="chip"><b>' + keys.length + '</b> ' + (keys.length === 1 ? 'entry' : 'entries') + '</span>' +
      (st > 0 ? '<span class="chip"><b>' + st + '</b> day streak</span>' : '') + '</div>';
    const recent = keys.filter(function (k) { return k !== key; }).sort().reverse().slice(0, 7);
    const rows = recent.map(function (k) {
      const en = state.entries[k];
      return '<button class="entry-row" data-action="open-editor" data-key="' + k + '">' +
        '<div class="face">' + (en.mood ? face(en.mood, 40) : '<img src="assets/logo.svg" width="40" height="40" alt="">') + '</div>' +
        '<div class="meta"><div class="when">' + esc(shortDate(L.parseKey(k))) + '</div>' +
        '<div class="snippet">' + esc(snippet(en.text, 70) || (en.mood ? 'Mood only' : 'Stickers only')) + '</div>' + stickerStrip(en.stickers, 16) + '</div></button>';
    }).join('');
    return '<div class="screen">' +
      '<header class="hero"><div><p class="hello">Hello, ' + esc(state.settings.name) + '</p><h1>' + g.text + '</h1>' +
      '<p class="date">' + esc(longDate(now)) + '</p></div><div class="hero-icon">' + greetIcon(g.key) + '</div></header>' +
      today + chips +
      (rows ? '<h3 class="section-title">Recent days</h3>' + rows : '<p class="note">Your past days will show up here.</p>') +
      '</div>';
  }

  function calModeSwitch() {
    return '<div class="seg cal-seg">' + [['month', 'Month'], ['year', 'Year']].map(function (m) {
      return '<button data-action="cal-mode" data-mode="' + m[0] + '" class="' + (state.calMode === m[0] ? 'selected' : '') + '">' + m[1] + '</button>';
    }).join('') + '</div>';
  }

  function calendarView() { return state.calMode === 'year' ? yearView() : monthView(); }

  function monthView() {
    const c = state.cal;
    const now = new Date();
    const todayKey = L.dateKey(now);
    const title = new Date(c.y, c.m, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    const atCurrent = c.y > now.getFullYear() || (c.y === now.getFullYear() && c.m >= now.getMonth());
    const dows = ['S', 'M', 'T', 'W', 'T', 'F', 'S'].map(function (d) { return '<div class="dow">' + d + '</div>'; }).join('');
    const cells = L.monthGrid(c.y, c.m).map(function (cell) {
      if (!cell) return '<div class="day empty"></div>';
      const en = state.entries[cell.key];
      const has = L.hasEntry(state.entries, cell.key);
      const future = cell.key > todayKey;
      const stk = has && Array.isArray(en.stickers) && en.stickers.length;
      return '<button class="day' + (has ? ' has' : '') + (stk ? ' stk' : '') + (cell.key === todayKey ? ' today' : '') + (future ? ' future' : '') + '"' +
        (has ? ' style="--mood:' + moodColor(en) + '"' : '') + (future ? ' disabled' : '') +
        ' data-action="open-editor" data-key="' + cell.key + '">' + cell.day + '</button>';
    }).join('');
    const legend = MOODS.map(function (m) { return '<span><i style="background:' + moodHex(m.id) + '"></i>' + m.label + '</span>'; }).join('');
    return '<div class="screen">' + calModeSwitch() +
      '<div class="cal-head"><button class="round-btn" data-action="cal-prev" aria-label="Previous month">' + icon('back') + '</button>' +
      '<h1>' + esc(title) + '</h1>' +
      '<button class="round-btn" data-action="cal-next" aria-label="Next month"' + (atCurrent ? ' disabled' : '') + '>' + icon('next') + '</button></div>' +
      '<div class="card"><div class="cal-grid">' + dows + cells + '</div></div>' +
      '<div class="legend">' + legend + '</div></div>';
  }

  function yearView() {
    const y = state.cal.y;
    const now = new Date();
    const todayKey = L.dateKey(now);
    const stats = L.yearStats(state.entries, y);
    const months = [];
    for (let m = 0; m < 12; m++) {
      const name = new Date(y, m, 1).toLocaleDateString(undefined, { month: 'short' });
      const dots = L.monthGrid(y, m).map(function (cell) {
        if (!cell) return '<i class="yd blank"></i>';
        const has = L.hasEntry(state.entries, cell.key);
        return '<i class="yd' + (has ? ' has' : '') + (cell.key === todayKey ? ' today' : '') + '"' +
          (has ? ' style="--mood:' + moodColor(state.entries[cell.key]) + '"' : '') + '></i>';
      }).join('');
      months.push('<button class="ymonth" data-action="year-month" data-m="' + m + '" aria-label="' + esc(name + ' ' + y) + '"><b>' + esc(name) + '</b><span class="ygrid">' + dots + '</span></button>');
    }
    const most = Math.max(1, ...MOODS.map(function (m) { return stats.counts[m.id] || 0; }));
    const bars = MOODS.map(function (m) {
      const n = stats.counts[m.id] || 0;
      return '<div class="mstat" style="--mood:' + moodHex(m.id) + '">' + face(m.id, 28) +
        '<span class="bar"><i style="width:' + Math.round(n / most * 100) + '%"></i></span><span class="num">' + n + '</span></div>';
    }).join('');
    const body = stats.days
      ? '<div class="chips"><span class="chip"><b>' + stats.days + '</b> ' + (stats.days === 1 ? 'day' : 'days') + ' written</span>' +
        (stats.longest > 1 ? '<span class="chip"><b>' + stats.longest + '</b> day best streak</span>' : '') + '</div>' +
        '<div class="card"><h3 class="section-title" style="margin-top:0">How you felt</h3><div class="mstats">' + bars + '</div></div>'
      : '<p class="note">Nothing written in ' + y + ' yet.</p>';
    return '<div class="screen">' + calModeSwitch() +
      '<div class="cal-head"><button class="round-btn" data-action="cal-prev" aria-label="Previous year">' + icon('back') + '</button>' +
      '<h1>' + y + '</h1>' +
      '<button class="round-btn" data-action="cal-next" aria-label="Next year"' + (y >= now.getFullYear() ? ' disabled' : '') + '>' + icon('next') + '</button></div>' +
      '<div class="ymonths">' + months.join('') + '</div>' + '<div style="height:16px"></div>' + body + '</div>';
  }

  function listRow(sub, ic, title, small) {
    return '<button class="list-row" data-action="settings-open" data-sub="' + sub + '">' +
      '<span class="badge">' + icon(ic) + '</span><span class="grow"><b>' + title + '</b><small>' + small + '</small></span>' +
      '<svg class="chev" viewBox="0 0 24 24" aria-hidden="true">' + ICONS.next + '</svg></button>';
  }

  function settingsRoot() {
    const s = state.settings;
    const initial = esc((s.name || '?').trim().charAt(0).toUpperCase());
    return '<div class="screen"><h1 class="page-title">Settings</h1>' +
      '<div class="profile"><div class="avatar">' + initial + '</div><div><h2>' + esc(s.name) + '</h2><p>Your personal diary</p></div></div>' +
      listRow('general', 'user', 'General', 'Profile and password') +
      listRow('personal', 'palette', 'Personalisation', 'Theme, colors and font') +
      listRow('backup', 'calendar', 'Backup & restore', 'Save or restore your diary') +
      listRow('about', 'info', 'About', 'About Diary') + '</div>';
  }

  function subHeader(title) {
    return '<div class="topbar"><button class="round-btn" data-action="settings-back" aria-label="Back">' + icon('back') + '</button>' +
      '<h2></h2><span style="width:42px"></span></div><h1 class="page-title">' + title + '</h1>';
  }

  function settingsGeneral() {
    const s = state.settings;
    return '<div class="screen">' + subHeader('General') +
      '<div class="group"><h3 class="section-title">Profile</h3><div class="card">' +
      '<label class="field"><span>Name</span><input class="input" data-input="name" maxlength="30" value="' + esc(s.name) + '" autocomplete="off"></label>' +
      '</div></div>' +
      '<div class="group"><h3 class="section-title">Reminders</h3>' +
      '<div class="list-row" style="cursor:default"><span class="grow"><b>Daily reminder</b><small>A gentle nudge to write</small></span>' +
      '<label class="switch"><input type="checkbox" data-action="toggle-reminder"' + (s.reminder.enabled ? ' checked' : '') + ' aria-label="Daily reminder"><span></span></label></div>' +
      (s.reminder.enabled
        ? '<div class="card"><label class="color-row"><span>Remind me at</span><input type="time" data-input="r-time" value="' + esc(s.reminder.time) + '"></label></div>' +
          '<p class="note">The notification never shows what you wrote. It may arrive a few minutes late.</p>'
        : '') +
      '</div>' +
      '<div class="group"><h3 class="section-title">Privacy</h3>' +
      '<p class="note">Your entries are encrypted with your password. A forgotten password cannot be recovered.</p>' +
      '<button class="btn ghost block" data-action="change-password">Change password</button>' +
      '<button class="btn block" data-action="lock-now" style="margin-top:10px">Lock now</button>' +
      '</div></div>';
  }

  function settingsPersonal() {
    const s = state.settings;
    const isCustom = s.theme === 'custom';
    const modes = [['light', 'Light'], ['dark', 'Dark'], ['system', 'System']].map(function (m) {
      return '<button data-action="set-mode" data-mode="' + m[0] + '" class="' + (s.mode === m[0] ? 'selected' : '') + '"' + (isCustom ? ' disabled' : '') + '>' + m[1] + '</button>';
    }).join('');
    const themeTiles = Object.keys(THEMES).map(function (id) {
      const t = THEMES[id];
      return '<button class="theme' + (s.theme === id ? ' selected' : '') + '" data-action="set-theme" data-theme="' + id + '">' +
        '<span class="dots">' + t.swatch.map(function (c) { return '<i style="background:' + c + '"></i>'; }).join('') + '</span><b>' + t.name + '</b></button>';
    }).join('') +
      '<button class="theme' + (isCustom ? ' selected' : '') + '" data-action="set-theme" data-theme="custom">' +
      '<span class="dots"><i style="background:' + esc(s.custom.bg) + '"></i><i style="background:' + esc(s.custom.card) + '"></i><i style="background:' + esc(s.custom.accent) + '"></i></span><b>Custom</b></button>';
    const colorRow = function (label, key, hex) {
      return '<div class="color-row"><span>' + label + '</span><button class="swatch" data-action="pick-color" data-key="' + key + '" style="background:' + esc(hex) + '" aria-label="Choose ' + label.toLowerCase() + '"></button></div>';
    };
    const custom = isCustom
      ? '<div class="group"><h3 class="section-title">Your colors</h3><div class="card">' +
        colorRow('Background', 'bg', s.custom.bg) + colorRow('Cards', 'card', s.custom.card) + colorRow('Accent', 'accent', s.custom.accent) +
        colorRow('Font color', 'text', s.custom.text || L.readableText(s.custom.bg)) +
        '<button class="btn ghost small" data-action="c-text-auto" style="margin-top:6px">' + (s.custom.text ? 'Pick the font color for me' : 'Font color is automatic') + '</button>' +
        '</div><p class="note">Tap a color to open the color wheel. Custom colors replace Light and Dark.</p></div>'
      : '';
    const seg = function (action, attr, current, options) {
      return '<div class="seg">' + options.map(function (o) {
        return '<button data-action="' + action + '" data-' + attr + '="' + o[0] + '" class="' + (current === o[0] ? 'selected' : '') + '">' + o[1] + '</button>';
      }).join('') + '</div>';
    };
    const look = '<div class="group"><h3 class="section-title">Look</h3><div class="card">' +
      '<div class="range-row"><span>Card opacity</span><b id="lbl-opacity">' + s.cardOpacity + '%</b></div>' +
      '<input type="range" data-input="opacity" min="30" max="100" step="5" value="' + s.cardOpacity + '" aria-label="Card opacity">' +
      '</div><h3 class="section-title">Corners</h3>' + seg('set-round', 'round', s.roundness, [['sharp', 'Sharp'], ['soft', 'Soft'], ['round', 'Round']]) + '</div>';
    const fonts = FONTS.map(function (f) {
      return '<button class="font-opt' + (s.font === f.id ? ' selected' : '') + '" data-action="set-font" data-font="' + f.id + '" style="font-family:' + esc(f.css) + '">' +
        '<b>' + f.name + '</b><small>Dear diary, today was lovely</small></button>';
    }).join('');
    const text = '<div class="card"><div class="range-row"><span>Entry text size</span><b id="lbl-size">' + s.entrySize + ' px</b></div>' +
      '<input type="range" data-input="size" min="14" max="24" step="1" value="' + s.entrySize + '" aria-label="Entry text size">' +
      '<h3 class="section-title" style="margin-top:14px">Line spacing</h3>' + seg('set-spacing', 'spacing', s.lineSpacing, [['tight', 'Tight'], ['normal', 'Normal'], ['roomy', 'Roomy']]) +
      '<div class="paper sample">Dear diary, today I wrote a few lines and felt calm.</div></div>';
    return '<div class="screen">' + subHeader('Personalisation') +
      '<div class="group"><h3 class="section-title">Appearance</h3><div class="seg' + (isCustom ? ' disabled' : '') + '">' + modes + '</div>' +
      (isCustom ? '<p class="note">Not used while Custom is on.</p>' : '') + '</div>' +
      '<div class="group"><h3 class="section-title">Theme</h3><div class="themes">' + themeTiles + '</div></div>' +
      custom + look +
      '<div class="group"><h3 class="section-title">Font</h3>' + fonts + text + '</div>' +
      '<button class="btn ghost block" data-action="reset-look">Reset personalisation</button></div>';
  }

  function settingsBackup() {
    return '<div class="screen">' + subHeader('Backup & restore') +
      '<div class="group"><p class="note">Create a backup file, then choose where to save it. On Android, use the share sheet and select a destination app. Diary does not upload backups.</p>' +
      '<div class="card"><button class="btn block" data-action="backup-export">Create backup</button>' +
      '<button class="btn ghost block" data-action="backup-import" style="margin-top:10px">Restore backup</button>' +
      '</div><p class="note">Your entries and moods are encrypted in the backup. You need the password you had when you made it. Your name and theme are not encrypted. Restoring replaces the current diary data after confirmation.</p></div></div>';
  }

  function settingsAbout() {
    return '<div class="screen about">' + subHeader('About') +
      '<img src="assets/logo.svg" alt="">' +
      '<h1>Diary</h1><p class="ver">Version ' + APP_VERSION + '</p>' +
      '<div class="card" style="text-align:left">' +
      '<p>Diary is a cute, minimal journaling app made for slowing down. Each day you can write a few lines, pick a little face that matches your mood, and see your days fill the calendar with soft colors.</p>' +
      '<ul><li>Daily entries with a mood picker</li><li>Calendar of your days and a year-in-moods view</li><li>Stickers for your entries</li><li>Optional daily reminder</li><li>Light, dark, system and custom themes, fonts, text size and transparency</li><li>Entries encrypted with your password</li><li>Everything stays on your phone</li></ul></div>' +
      '<p class="made">Created by <b>Swypia</b></p></div>';
  }

  function settingsView() {
    if (state.sub === 'general') return settingsGeneral();
    if (state.sub === 'personal') return settingsPersonal();
    if (state.sub === 'backup') return settingsBackup();
    if (state.sub === 'about') return settingsAbout();
    return settingsRoot();
  }

  function tabBar() {
    const tabs = [['home', 'Home'], ['calendar', 'Calendar'], ['settings', 'Settings']];
    return '<nav class="tabbar">' + tabs.map(function (t) {
      return '<button class="tab' + (state.view === t[0] ? ' active' : '') + '" data-action="nav" data-view="' + t[0] + '">' + icon(t[0]) + '<span>' + t[1] + '</span></button>';
    }).join('') + '</nav>';
  }

  function editorView() {
    const ed = state.editor;
    if (!ed.editing) {
      const m = MOOD[ed.mood];
      return '<div class="overlay"><div class="overlay-inner">' +
        '<div class="topbar"><button class="round-btn" data-action="close-editor" aria-label="Back">' + icon('back') + '</button>' +
        '<h2>' + esc(longDate(L.parseKey(ed.key), true)) + '</h2>' +
        '<button class="round-btn" data-action="edit-entry" aria-label="Edit entry">' + icon('edit') + '</button></div>' +
        (m ? '<div class="mood-view">' + face(m.id, 52) + '<span>' + m.label + '</span></div>' : '') +
        (ed.stickers.length ? '<div class="view-stickers">' + stickerStrip(ed.stickers, 32) + '</div>' : '') +
        '<div class="paper preview" id="entry-view">' + (ed.text.trim() ? esc(ed.text) : '<span class="empty-txt">No words yet. Tap the pencil to add some.</span>') + '</div>' +
        '</div></div>';
    }
    const moods = MOODS.map(function (m) {
      return '<button class="mood' + (ed.mood === m.id ? ' selected' : '') + '" data-action="pick-mood" data-mood="' + m.id + '">' + face(m.id) + '<span>' + m.label + '</span></button>';
    }).join('');
    const exists = L.hasEntry(state.entries, ed.key);
    return '<div class="overlay"><div class="overlay-inner">' +
      '<div class="topbar"><button class="round-btn" data-action="close-editor" aria-label="Back">' + icon('back') + '</button>' +
      '<h2>' + esc(longDate(L.parseKey(ed.key), true)) + '</h2><button class="btn small" data-action="save-entry">Save</button></div>' +
      '<div class="moods">' + moods + '</div>' +
      '<div class="stickers" role="group" aria-label="Stickers">' + STICKERS.map(function (s) {
        return '<button data-action="add-sticker" data-sticker="' + s.id + '" aria-label="Add ' + s.name + ' sticker">' + stickerSvg(s.id, 30) + '</button>';
      }).join('') + '</div>' +
      '<div class="placed" id="placed">' + placedHtml(ed.stickers) + '</div>' +
      '<textarea id="entry-text" class="paper" data-input="entry" placeholder="Dear diary…">' + esc(ed.text) + '</textarea>' +
      '<div class="editor-actions">' +
      (exists ? '<button class="btn ghost small danger" data-action="delete-entry" id="del-btn">' + (ed.confirmDelete ? 'Tap again to delete' : 'Delete entry') + '</button>' : '<span></span>') +
      '</div></div></div>';
  }

  function lockView() {
    const k = state.lock;
    const titles = {
      unlock: 'Enter your password', create: 'Protect your diary',
      change: 'Change your password', oldpin: 'Enter your old passcode'
    };
    function field(id, label) {
      return '<label class="field"><span>' + label + '</span><input id="' + id + '" class="input" type="password" autocomplete="off"' +
        (id === 'pw-old' ? ' inputmode="numeric" maxlength="4"' : '') + '></label>';
    }
    let fields = '';
    if (k.mode === 'unlock') fields = field('pw', 'Password');
    if (k.mode === 'oldpin') fields = field('pw-old', '4-digit passcode');
    if (k.mode === 'change') fields = field('pw-current', 'Current password');
    if (k.mode === 'create' || k.mode === 'change') fields += field('pw', 'New password') + field('pw-again', 'Type it again');
    const intro = k.mode === 'create'
      ? 'Your password encrypts everything you write. Use at least ' + L.MIN_PASSWORD + ' characters. <b>If you forget it, nobody can get your diary back.</b>'
      : '';
    return '<div class="overlay" style="z-index:60"><form class="overlay-inner welcome" id="lock-form">' +
      '<img src="assets/logo.svg" alt=""><h2>' + titles[k.mode] + '</h2>' +
      (intro ? '<p>' + intro + '</p>' : '') + fields +
      '<p class="hint" id="lock-hint" role="alert"></p>' +
      '<button class="btn block" type="submit">' + (k.mode === 'unlock' ? 'Unlock' : 'Continue') + '</button>' +
      (k.mode === 'change' ? '<button class="btn ghost block" type="button" data-action="lock-cancel">Cancel</button>' : '') +
      (k.mode === 'unlock' || k.mode === 'create' ? '<button class="btn ghost block" type="button" data-action="backup-import" style="margin-top:10px">Restore backup</button>' : '') +
      '</form></div>';
  }

  // ---------- color wheel ----------
  const WHEEL = 220; // size in CSS pixels
  const PICKER_TITLES = { bg: 'Background', card: 'Cards', accent: 'Accent', text: 'Font color' };
  let wheelDrag = false;

  function pickerHex() { const k = state.picker; return L.hsvToHex(k.h, k.s, k.v); }

  function pickerView() {
    const k = state.picker;
    return '<div class="picker-back" data-action="picker-close"><div class="picker-sheet" role="dialog" aria-label="' + PICKER_TITLES[k.key] + '">' +
      '<h2>' + PICKER_TITLES[k.key] + '</h2>' +
      '<div class="wheel" id="wheel"><canvas id="wheel-canvas"></canvas><i class="knob" id="knob"></i></div>' +
      '<label class="field"><span>Brightness</span><input type="range" id="pk-v" data-input="pk-v" min="0" max="100" value="' + Math.round(k.v * 100) + '"></label>' +
      '<div class="pk-row"><i class="pk-prev" id="pk-prev"></i><input id="pk-hex" data-input="pk-hex" class="input" maxlength="7" autocomplete="off" spellcheck="false" aria-label="Color code" value="' + pickerHex() + '"></div>' +
      (k.key === 'text' ? '<button class="btn ghost block" data-action="c-text-auto">Pick it for me</button>' : '') +
      '<button class="btn block" data-action="picker-close">Done</button></div></div>';
  }

  // Draws the hue and saturation disc once. Brightness is applied on top with a CSS filter.
  function drawWheel() {
    const cv = document.getElementById('wheel-canvas');
    if (!cv) return;
    const N = Math.round(WHEEL * Math.min(2, window.devicePixelRatio || 1)), R = N / 2;
    cv.width = N; cv.height = N;
    const ctx = cv.getContext('2d');
    const img = ctx.createImageData(N, N);
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const dx = x + 0.5 - R, dy = y + 0.5 - R, d = Math.sqrt(dx * dx + dy * dy);
        if (d > R) continue;
        let h = Math.atan2(dy, dx) * 180 / Math.PI;
        if (h < 0) h += 360;
        const c = L.hsvToRgb(h, d / R, 1), i = (y * N + x) * 4;
        img.data[i] = c[0]; img.data[i + 1] = c[1]; img.data[i + 2] = c[2];
        img.data[i + 3] = Math.round(255 * Math.min(1, R - d)); // soft edge
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  // Moves the dot, preview, brightness and code to match the chosen color. `skip` is the control being used.
  function pickerSync(skip) {
    const k = state.picker;
    if (!k) return;
    const hex = pickerHex(), R = WHEEL / 2, a = k.h * Math.PI / 180;
    const el = function (id) { return document.getElementById(id); };
    if (el('wheel-canvas')) el('wheel-canvas').style.filter = 'brightness(' + k.v + ')';
    if (el('knob')) { el('knob').style.left = (R + Math.cos(a) * k.s * R) + 'px'; el('knob').style.top = (R + Math.sin(a) * k.s * R) + 'px'; el('knob').style.background = hex; }
    if (el('pk-prev')) el('pk-prev').style.background = hex;
    if (el('pk-hex') && skip !== 'pk-hex') el('pk-hex').value = hex;
    if (el('pk-v') && skip !== 'pk-v') el('pk-v').value = Math.round(k.v * 100);
  }

  function pickerApply(skip) {
    state.settings.custom[state.picker.key] = pickerHex();
    saveSettings(); applyTheme(); pickerSync(skip);
  }

  function wheelPoint(ev) {
    const w = document.getElementById('wheel');
    if (!w || !state.picker) return;
    const r = w.getBoundingClientRect();
    const dx = ev.clientX - (r.left + r.width / 2), dy = ev.clientY - (r.top + r.height / 2);
    let h = Math.atan2(dy, dx) * 180 / Math.PI;
    if (h < 0) h += 360;
    state.picker.h = h;
    state.picker.s = Math.min(1, Math.sqrt(dx * dx + dy * dy) / (r.width / 2));
    pickerApply();
  }
  document.addEventListener('pointerdown', function (ev) {
    const w = ev.target.closest && ev.target.closest('#wheel');
    if (!w || !state.picker) return;
    wheelDrag = true;
    try { w.setPointerCapture(ev.pointerId); } catch (e) { /* not needed */ }
    wheelPoint(ev);
  });
  document.addEventListener('pointermove', function (ev) { if (wheelDrag) wheelPoint(ev); });
  ['pointerup', 'pointercancel'].forEach(function (n) { document.addEventListener(n, function () { wheelDrag = false; }); });

  // ---------- render ----------
  function render() {
    const s = state.settings;
    let html = '';
    if (!s.name) {
      html = onboarding();
    } else if (state.session) {
      html = state.view === 'calendar' ? calendarView() : state.view === 'settings' ? settingsView() : homeView();
      html += tabBar();
      if (state.editor) html += editorView();
    }
    if (s.name && state.lock) html += lockView();
    if (state.session && state.picker) html += pickerView();
    app.innerHTML = html;
    if (state.picker) { drawWheel(); pickerSync(); }
    if (state.enter) app.querySelectorAll('.screen, .overlay').forEach(function (el) { el.classList.add('enter'); });
    state.enter = false;
  }

  // ---------- editor ----------
  function openEditor(key) {
    const en = state.entries[key] || {};
    state.editor = { key: key, mood: en.mood || '', text: en.text || '', stickers: Array.isArray(en.stickers) ? en.stickers.filter(function (id) { return STICKER[id]; }).slice(0, L.MAX_STICKERS) : [], confirmDelete: false,
      editing: !L.hasEntry(state.entries, key) }; // saved days open as a read-only preview
    history.pushState({ diary: 'editor' }, '');
    state.enter = true;
    render();
  }
  function persistEditor() {
    const ed = state.editor;
    if (!ed || !ed.editing) return;
    if (!ed.mood && !ed.text.trim() && !ed.stickers.length) delete state.entries[ed.key];
    else state.entries[ed.key] = { mood: ed.mood, text: ed.text, stickers: ed.stickers, updated: Date.now() };
    saveEntries();
  }

  // ---------- lock, unlock, password ----------
  function vaultRecord() { return load(KEYS.vault, null); }

  function startLock() {
    if (vaultRecord()) return { mode: 'unlock' };
    return { mode: load(KEYS.pin, null) ? 'oldpin' : 'create' }; // version 1.0.0 data
  }

  // Forget the key and the readable entries
  function lockNow() {
    if (!state.session) return;
    persistEditor();
    state.session = null;
    state.entries = {};
    state.editor = null;
    state.picker = null;
    state.lock = { mode: 'unlock' };
    render();
  }

  // Encrypt, check the result opens again, and only then remove any unencrypted copy
  async function setPassword(password, entries) {
    const session = await L.newSession(password);
    const vault = await L.seal(session, entries);
    await L.open(vault, password);
    localStorage.setItem(KEYS.vault, JSON.stringify(vault));
    localStorage.removeItem(KEYS.entries);
    localStorage.removeItem(KEYS.pin);
    delete state.settings.pinEnabled; saveSettings();
    return session;
  }

  let busy = false;
  async function submitLock() {
    const k = state.lock;
    if (!k || busy) return;
    const val = function (id) { const el = document.getElementById(id); return el ? el.value : ''; };
    const say = function (msg) { const el = document.getElementById('lock-hint'); if (el) el.textContent = msg; };
    const pw = val('pw');
    busy = true;
    try {
      if (k.mode === 'oldpin') {
        const rec = load(KEYS.pin, null);
        if ((await L.hashPin(val('pw-old'), rec.salt)) !== rec.hash) { say('Not quite. Try again.'); return; }
        state.lock = { mode: 'create' };
      } else if (k.mode === 'unlock') {
        say('Unlocking…');
        let result;
        try { result = await L.open(vaultRecord(), pw); } catch (e) { say('Not quite. Try again.'); return; }
        if (document.hidden) return;
        state.session = result.session;
        state.entries = result.value;
        state.lock = null;
      } else {
        if (pw.length < L.MIN_PASSWORD) { say('Use at least ' + L.MIN_PASSWORD + ' characters.'); return; }
        if (pw !== val('pw-again')) { say('Those did not match.'); return; }
        say('Encrypting…');
        if (k.mode === 'change') {
          await writing;
          try { await L.open(vaultRecord(), val('pw-current')); } catch (e) { say('Current password is wrong.'); return; }
          const session = await setPassword(pw, state.entries);
          if (state.session) state.session = session; // stay locked if the app was left meanwhile
          else return;
          toast('Password changed');
        } else {
          const entries = load(KEYS.entries, {});
          const session = await setPassword(pw, entries);
          if (document.hidden) { state.lock = { mode: 'unlock' }; render(); return; }
          state.session = session;
          state.entries = entries;
        }
        state.lock = null;
      }
      state.enter = true;
      render();
    } catch (e) {
      say('Something went wrong. Nothing was deleted.');
    } finally { busy = false; }
  }

  document.addEventListener('submit', function (ev) {
    if (ev.target.id === 'lock-form') { ev.preventDefault(); submitLock(); }
  });

  // Lock when the app goes to the background
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) lockNow();
  });

  // ---------- backup and restore ----------
  function backupPayload() {
    return {
      format: 'diary-backup',
      version: 2,
      createdAt: new Date().toISOString(),
      data: {
        settings: localStorage.getItem(KEYS.settings),
        vault: localStorage.getItem(KEYS.vault)
      }
    };
  }

  async function exportBackup() {
    await writing;
    const payload = backupPayload();
    const filename = 'Diary-backup-' + L.dateKey(new Date()) + '.diarybackup';
    const json = JSON.stringify(payload, null, 2);
    const blob = new Blob([json], { type: 'application/json' });

    // Native Android: write the backup to the app cache and share its file URI.
    if (Capacitor.isNativePlatform()) {
      try {
        const result = await Filesystem.writeFile({
          path: filename,
          data: json,
          directory: Directory.Cache,
          encoding: 'utf8'
        });

        await Share.share({
          title: 'Save Diary backup',
          text: 'Choose an app or destination to save your Diary backup.',
          files: [result.uri],
          dialogTitle: 'Save Diary backup'
        });
        return;
      } catch (error) {
        console.error('Native backup export failed:', error);
        toast('Could not open the backup share menu. Please try again.');
        return;
      }
    }

    // Browser fallback: use file sharing when supported.
    try {
      const file = new File([blob], filename, { type: 'application/json' });
      if (
        navigator.share &&
        navigator.canShare &&
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share({
          title: 'Save Diary backup',
          text: 'Choose where to save your Diary backup.',
          files: [file]
        });
        return;
      }
    } catch (error) {
      if (error && error.name === 'AbortError') return;
    }

    // Last-resort browser download.
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();

    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 1000);

    toast('Download requested. If it does not appear, try opening Diary in your browser.');
  }

  // Accepts encrypted (version 2) backups and old unencrypted (version 1) ones
  function validBackup(payload) {
    if (!payload || payload.format !== 'diary-backup' || !payload.data) return false;
    const d = payload.data;
    const isObject = function (v) { return !!v && typeof v === 'object' && !Array.isArray(v); };
    try {
      if (!isObject(JSON.parse(d.settings))) return false;
      if (payload.version === 2) return L.isVault(JSON.parse(d.vault));
      if (payload.version !== 1 || !isObject(JSON.parse(d.entries))) return false;
      if (d.pin) {
        const pin = JSON.parse(d.pin);
        if (!pin || typeof pin.salt !== 'string' || typeof pin.hash !== 'string') return false;
      }
      return true;
    } catch (e) { return false; }
  }

  async function importBackup(file) {
    if (!file) return;
    try {
      const payload = JSON.parse(await file.text());
      if (!validBackup(payload)) { toast('That backup file is not valid'); return; }
      if (!window.confirm('Restore this backup? Your current diary entries and settings will be replaced. This cannot be undone.')) return;
      await writing;
      state.session = null; // nothing may overwrite the restored data
      const d = payload.data;
      const put = function (key, value) { if (value) localStorage.setItem(key, value); else localStorage.removeItem(key); };
      put(KEYS.settings, d.settings);
      put(KEYS.vault, payload.version === 2 ? d.vault : null);
      put(KEYS.entries, payload.version === 1 ? d.entries : null);
      put(KEYS.pin, payload.version === 1 ? d.pin : null);
      toast('Backup restored');
      window.setTimeout(function () { window.location.reload(); }, 900);
    } catch (e) {
      toast('Could not read this backup file');
    }
  }

  // ---------- daily reminder ----------
  const REMINDER_ID = 1;
  const REMINDER_MSG = {
    denied: 'Notifications are off for Diary. Turn them on in your phone settings.',
    unsupported: 'Reminders work in the Android app.',
    'bad-time': 'Pick a valid time.',
    error: 'Could not set the reminder.'
  };

  // Schedules (or cancels) the repeating notification. Returns 'on', 'off' or a REMINDER_MSG key.
  async function applyReminder(askPermission) {
    if (!Capacitor.isNativePlatform()) return 'unsupported';
    const r = state.settings.reminder;
    try {
      await LocalNotifications.cancel({ notifications: [{ id: REMINDER_ID }] });
      if (!r.enabled) return 'off';
      const t = L.parseTime(r.time);
      if (!t) return 'bad-time';
      let perm = await LocalNotifications.checkPermissions();
      if (perm.display !== 'granted' && askPermission) perm = await LocalNotifications.requestPermissions();
      if (perm.display !== 'granted') return 'denied';
      await LocalNotifications.schedule({
        notifications: [{
          id: REMINDER_ID,
          title: 'Diary',
          body: 'A quiet moment for your day. Want to write a few lines?',
          schedule: { on: { hour: t.hour, minute: t.minute }, allowWhileIdle: true }
        }]
      });
      return 'on';
    } catch (e) { return 'error'; }
  }

  // ---------- actions (clicks) ----------
  const actions = {
    onboard: function () {
      const name = document.getElementById('ob-name').value.trim();
      if (!name) { document.getElementById('ob-hint').textContent = 'Please tell me your name first.'; return; }
      state.settings.name = name; delete state.settings.username; saveSettings();
      state.lock = startLock();
      render();
    },
    nav: function (t) {
      const hadSub = !!state.sub;
      state.view = t.dataset.view; state.sub = null;
      if (hadSub) history.back();
      window.scrollTo(0, 0); state.enter = true; render();
    },
    'open-editor': function (t) { openEditor(t.dataset.key); },
    'close-editor': function () { history.back(); },
    'save-entry': function () {
      persistEditor();
      const ed = state.editor;
      if (!L.hasEntry(state.entries, ed.key)) { history.back(); return; } // nothing was written
      ed.editing = false; ed.confirmDelete = false;
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); // closes the keyboard
      toast('Saved'); window.scrollTo(0, 0); render();
    },
    'edit-entry': function () {
      state.editor.editing = true; render();
      const ta = document.getElementById('entry-text');
      if (ta) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }
    },
    'pick-mood': function (t) {
      const ed = state.editor;
      ed.mood = ed.mood === t.dataset.mood ? '' : t.dataset.mood;
      document.querySelectorAll('.mood').forEach(function (b) { b.classList.toggle('selected', b.dataset.mood === ed.mood); });
    },
    'delete-entry': function (t) {
      const ed = state.editor;
      if (!ed.confirmDelete) { ed.confirmDelete = true; t.textContent = 'Tap again to delete'; return; }
      delete state.entries[ed.key]; saveEntries();
      state.editor.mood = ''; state.editor.text = ''; state.editor.stickers = [];
      toast('Entry deleted'); history.back();
    },
    'set-round': function (t) { if (ROUNDNESS[t.dataset.round]) { state.settings.roundness = t.dataset.round; saveSettings(); applyTheme(); render(); } },
    'set-spacing': function (t) { if (LINE_SPACING[t.dataset.spacing]) { state.settings.lineSpacing = t.dataset.spacing; saveSettings(); applyTheme(); render(); } },
    'c-text-auto': function () {
      state.settings.custom.text = ''; saveSettings(); applyTheme();
      if (state.picker && state.picker.key === 'text') { Object.assign(state.picker, L.hexToHsv(L.readableText(state.settings.custom.bg))); pickerSync(); }
      else render();
    },
    'pick-color': function (t) {
      const key = t.dataset.key, c = state.settings.custom;
      if (!PICKER_TITLES[key]) return;
      const hsv = L.hexToHsv(key === 'text' ? (c.text || L.readableText(c.bg)) : c[key]);
      state.picker = { key: key, h: hsv.h, s: hsv.s, v: hsv.v };
      history.pushState({ diary: 'picker' }, '');
      render();
    },
    'picker-close': function (t, ev) {
      if (t.classList.contains('picker-back') && ev.target !== t) return; // a tap inside the sheet is not a tap outside
      history.back();
    },
    'reset-look': function (t) {
      if (t.dataset.armed !== '1') { t.dataset.armed = '1'; t.textContent = 'Tap again to reset'; return; }
      const keep = { name: state.settings.name, reminder: state.settings.reminder };
      state.settings = Object.assign(JSON.parse(JSON.stringify(DEFAULT_SETTINGS)), keep);
      saveSettings(); applyTheme(); render(); toast('Back to the original look');
    },
    'cal-prev': function () { const c = state.cal; if (state.calMode === 'year') c.y--; else { c.m--; if (c.m < 0) { c.m = 11; c.y--; } } render(); },
    'cal-next': function () { const c = state.cal; if (state.calMode === 'year') c.y++; else { c.m++; if (c.m > 11) { c.m = 0; c.y++; } } render(); },
    'cal-mode': function (t) { state.calMode = t.dataset.mode === 'year' ? 'year' : 'month'; render(); },
    'year-month': function (t) { state.cal.m = Number(t.dataset.m); state.calMode = 'month'; render(); },
    'add-sticker': function (t) {
      const ed = state.editor;
      if (!STICKER[t.dataset.sticker]) return;
      if (ed.stickers.length >= L.MAX_STICKERS) { toast('Eight stickers is the limit for one day.'); return; }
      ed.stickers.push(t.dataset.sticker);
      document.getElementById('placed').innerHTML = placedHtml(ed.stickers);
    },
    'remove-sticker': function (t) {
      const ed = state.editor;
      ed.stickers.splice(Number(t.dataset.i), 1);
      document.getElementById('placed').innerHTML = placedHtml(ed.stickers);
    },
    'toggle-reminder': function (t, ev) {
      ev.preventDefault();
      const r = state.settings.reminder;
      if (r.enabled) { r.enabled = false; saveSettings(); applyReminder(false); render(); return; }
      r.enabled = true;
      applyReminder(true).then(function (res) {
        if (res === 'on') toast('Reminder is on');
        else { r.enabled = false; toast(REMINDER_MSG[res] || REMINDER_MSG.error); }
        saveSettings(); render();
      });
    },
    'settings-open': function (t) { state.sub = t.dataset.sub; history.pushState({ diary: 'sub' }, ''); window.scrollTo(0, 0); state.enter = true; render(); },
    'settings-back': function () { history.back(); },
    'backup-export': function () { exportBackup(); },
    'backup-import': function () { const input = document.getElementById('backup-file'); if (input) { input.value = ''; input.click(); } },
    'set-mode': function (t) { state.settings.mode = t.dataset.mode; saveSettings(); applyTheme(); render(); },
    'set-theme': function (t) { state.settings.theme = t.dataset.theme; saveSettings(); applyTheme(); render(); },
    'set-font': function (t) { state.settings.font = t.dataset.font; saveSettings(); applyTheme(); render(); },
    'change-password': function () { state.lock = { mode: 'change' }; state.enter = true; render(); },
    'lock-now': function () { lockNow(); },
    'lock-cancel': function () { state.lock = null; render(); }
  };

  document.addEventListener('click', function (ev) {
    const t = ev.target.closest('[data-action]');
    if (!t) return;
    const fn = actions[t.dataset.action];
    if (fn) fn(t, ev);
  });

  document.getElementById('backup-file').addEventListener('change', function (ev) {
    importBackup(ev.target.files && ev.target.files[0]);
  });

  // ---------- inputs (typing, color pickers) ----------
  document.addEventListener('input', function (ev) {
    const t = ev.target;
    const kind = t.dataset && t.dataset.input;
    if (!kind) return;
    const s = state.settings;
    if (kind === 'entry') { if (state.editor) state.editor.text = t.value; return; }
    if (kind === 'name') { if (t.value.trim()) { s.name = t.value.trim(); saveSettings(); } return; }
    if (kind === 'r-time') {
      if (L.parseTime(t.value)) { s.reminder.time = t.value; saveSettings(); if (s.reminder.enabled) applyReminder(false); }
      return;
    }
    const setText = function (id, txt) { const el = document.getElementById(id); if (el) el.textContent = txt; };
    if (kind === 'pk-v') { if (state.picker) { state.picker.v = clampNum(t.value, 0, 100, 100) / 100; pickerApply('pk-v'); } return; }
    if (kind === 'pk-hex') { if (state.picker && HEX.test(t.value)) { Object.assign(state.picker, L.hexToHsv(t.value)); pickerApply('pk-hex'); } return; }
    if (kind === 'opacity') { s.cardOpacity = Math.round(clampNum(t.value, 30, 100, 100)); saveSettings(); applyTheme(); setText('lbl-opacity', s.cardOpacity + '%'); return; }
    if (kind === 'size') { s.entrySize = Math.round(clampNum(t.value, 14, 24, 17)); saveSettings(); applyTheme(); setText('lbl-size', s.entrySize + ' px'); return; }

  });

  // Phone back button / swipe: close the editor or settings page, saving first
  window.addEventListener('popstate', function () {
    if (state.picker) { state.picker = null; render(); return; }
    if (state.editor) { persistEditor(); state.editor = null; render(); return; }
    if (state.sub) { state.sub = null; state.enter = true; render(); }
  });

  // ---------- start ----------
  applyTheme();
  if (state.settings.name) state.lock = startLock();
  state.enter = true;
  render();
  applyReminder(false); // keeps the schedule right after an update or a restored backup
})();
