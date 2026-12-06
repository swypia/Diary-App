import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { Capacitor } from '@capacitor/core';

/* Diary: the whole app UI. Everything is saved on the device with localStorage. */
(function () {
  'use strict';

  const L = window.DiaryLogic;
  const app = document.getElementById('app');
  const toastEl = document.getElementById('toast');
  const mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : { matches: false };

  const KEYS = { settings: 'diary.settings', entries: 'diary.entries', pin: 'diary.pin' };
  const APP_VERSION = '1.0.0';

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
    { id: 'typewriter', name: 'Typewriter', css: '"Courier New", ui-monospace, monospace' }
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
    name: '', mode: 'system', theme: 'pink', font: 'soft', pinEnabled: false,
    custom: { bg: '#FFF4F8', card: '#FFFFFF', accent: '#FF8FB1' }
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
  function saveEntries() { store(KEYS.entries, state.entries); }

  const now0 = new Date();
  const state = {
    settings: Object.assign({}, DEFAULT_SETTINGS, load(KEYS.settings, {})),
    entries: load(KEYS.entries, {}),
    view: 'home',
    sub: null,
    cal: { y: now0.getFullYear(), m: now0.getMonth() },
    editor: null,
    pin: null,
    enter: false
  };
  state.settings.custom = Object.assign({}, DEFAULT_SETTINGS.custom, state.settings.custom);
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
    if (s.theme === 'custom') return L.customPalette(s.custom.bg, s.custom.card, s.custom.accent);
    const t = THEMES[s.theme] || THEMES.pink;
    return isDark() ? t.dark : t.light;
  }
  function applyTheme() {
    const p = palette();
    const r = document.documentElement.style;
    r.setProperty('--bg', p.bg);
    r.setProperty('--surface', p.surface);
    r.setProperty('--text', p.text);
    r.setProperty('--muted', p.muted);
    r.setProperty('--accent', p.accent);
    r.setProperty('--accent-soft', p.accentSoft);
    r.setProperty('--border', p.border);
    r.setProperty('--on-accent', p.onAccent);
    r.setProperty('--font', fontOf(state.settings.font).css);
    r.colorScheme = isDark() ? 'dark' : 'light';
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', p.bg);
  }
  if (mq.addEventListener) mq.addEventListener('change', function () { if (state.settings.mode === 'system') applyTheme(); });

  // ---------- icons & faces ----------
  const ICONS = {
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
    return '<svg viewBox="0 0 40 40"' + px + ' aria-label="' + m.label + '" role="img"><circle cx="20" cy="20" r="18.5" fill="' + m.color + '"/>' + cheeks + inner + '</svg>';
  }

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
        '<div><h2>Today\'s entry</h2><p>' + (e.text && e.text.trim() ? esc(snippet(e.text, 110)) : 'Mood saved. Tap to add a few words.') + '</p></div></button>';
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
        '<div class="snippet">' + esc(snippet(en.text, 70) || 'Mood only') + '</div></div></button>';
    }).join('');
    return '<div class="screen">' +
      '<header class="hero"><div><p class="hello">Hello, ' + esc(state.settings.name) + '</p><h1>' + g.text + '</h1>' +
      '<p class="date">' + esc(longDate(now)) + '</p></div><div class="hero-icon">' + greetIcon(g.key) + '</div></header>' +
      today + chips +
      (rows ? '<h3 class="section-title">Recent days</h3>' + rows : '<p class="note">Your past days will show up here.</p>') +
      '</div>';
  }

  function calendarView() {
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
      const color = has && en.mood ? MOOD[en.mood].color : 'var(--accent-soft)';
      return '<button class="day' + (has ? ' has' : '') + (cell.key === todayKey ? ' today' : '') + (future ? ' future' : '') + '"' +
        (has ? ' style="--mood:' + color + '"' : '') + (future ? ' disabled' : '') +
        ' data-action="open-editor" data-key="' + cell.key + '">' + cell.day + '</button>';
    }).join('');
    const legend = MOODS.map(function (m) { return '<span><i style="background:' + m.color + '"></i>' + m.label + '</span>'; }).join('');
    return '<div class="screen">' +
      '<div class="cal-head"><button class="round-btn" data-action="cal-prev" aria-label="Previous month">' + icon('back') + '</button>' +
      '<h1>' + esc(title) + '</h1>' +
      '<button class="round-btn" data-action="cal-next" aria-label="Next month"' + (atCurrent ? ' disabled' : '') + '>' + icon('next') + '</button></div>' +
      '<div class="card"><div class="cal-grid">' + dows + cells + '</div></div>' +
      '<div class="legend">' + legend + '</div></div>';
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
      listRow('general', 'user', 'General', 'Profile and passcode') +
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
      '<div class="group"><h3 class="section-title">Privacy</h3>' +
      '<div class="list-row" style="cursor:default"><span class="grow"><b>Passcode lock</b><small>Ask for a 4-digit code when Diary opens</small></span>' +
      '<label class="switch"><input type="checkbox" data-action="toggle-pin"' + (s.pinEnabled ? ' checked' : '') + ' aria-label="Passcode lock"><span></span></label></div>' +
      (s.pinEnabled ? '<button class="btn ghost block" data-action="change-pin">Change passcode</button>' : '') +
      '</div></div>';
  }

  function settingsPersonal() {
    const s = state.settings;
    const modes = [['light', 'Light'], ['dark', 'Dark'], ['system', 'System']].map(function (m) {
      return '<button data-action="set-mode" data-mode="' + m[0] + '" class="' + (s.mode === m[0] ? 'selected' : '') + '">' + m[1] + '</button>';
    }).join('');
    const themeTiles = Object.keys(THEMES).map(function (id) {
      const t = THEMES[id];
      return '<button class="theme' + (s.theme === id ? ' selected' : '') + '" data-action="set-theme" data-theme="' + id + '">' +
        '<span class="dots">' + t.swatch.map(function (c) { return '<i style="background:' + c + '"></i>'; }).join('') + '</span><b>' + t.name + '</b></button>';
    }).join('') +
      '<button class="theme' + (s.theme === 'custom' ? ' selected' : '') + '" data-action="set-theme" data-theme="custom">' +
      '<span class="dots"><i style="background:' + esc(s.custom.bg) + '"></i><i style="background:' + esc(s.custom.card) + '"></i><i style="background:' + esc(s.custom.accent) + '"></i></span><b>Custom</b></button>';
    const custom = s.theme === 'custom'
      ? '<div class="group"><h3 class="section-title">Your colors</h3><div class="card">' +
        '<label class="color-row"><span>Background</span><input type="color" data-input="c-bg" value="' + esc(s.custom.bg) + '"></label>' +
        '<label class="color-row"><span>Cards</span><input type="color" data-input="c-card" value="' + esc(s.custom.card) + '"></label>' +
        '<label class="color-row"><span>Accent</span><input type="color" data-input="c-accent" value="' + esc(s.custom.accent) + '"></label>' +
        '</div><p class="note">Custom colors replace Light and Dark.</p></div>'
      : '';
    const fonts = FONTS.map(function (f) {
      return '<button class="font-opt' + (s.font === f.id ? ' selected' : '') + '" data-action="set-font" data-font="' + f.id + '" style="font-family:' + esc(f.css) + '">' +
        '<b>' + f.name + '</b><small>Dear diary, today was lovely</small></button>';
    }).join('');
    return '<div class="screen">' + subHeader('Personalisation') +
      '<div class="group"><h3 class="section-title">Appearance</h3><div class="seg">' + modes + '</div></div>' +
      '<div class="group"><h3 class="section-title">Theme</h3><div class="themes">' + themeTiles + '</div></div>' +
      custom +
      '<div class="group"><h3 class="section-title">Font</h3>' + fonts + '</div></div>';
  }

  function settingsBackup() {
    return '<div class="screen">' + subHeader('Backup & restore') +
      '<div class="group"><p class="note">Create a backup file, then choose where to save it. On Android, use the share sheet and select a destination app. Diary does not upload backups.</p>' +
      '<div class="card"><button class="btn block" data-action="backup-export">Create backup</button>' +
      '<button class="btn ghost block" data-action="backup-import" style="margin-top:10px">Restore backup</button>' +
      '<input id="backup-file" type="file" accept=".diarybackup,.json,application/json" hidden>' +
      '</div><p class="note">A backup contains your diary entries, moods, settings, and passcode lock record. Keep the file somewhere private. Restoring replaces the current diary data after confirmation.</p></div></div>';
  }

  function settingsAbout() {
    return '<div class="screen about">' + subHeader('About') +
      '<img src="assets/logo.svg" alt="">' +
      '<h1>Diary</h1><p class="ver">Version ' + APP_VERSION + '</p>' +
      '<div class="card" style="text-align:left">' +
      '<p>Diary is a cute, minimal journaling app made for slowing down. Each day you can write a few lines, pick a little face that matches your mood, and see your days fill the calendar with soft colors.</p>' +
      '<ul><li>Daily entries with a mood picker</li><li>Calendar of your days</li><li>Light, dark, system and custom themes</li><li>Optional passcode lock</li><li>Everything stays on your phone</li></ul></div>' +
      '<p class="made">Created by <b>Swypia</b></p></div>';
  }

  function settingsView() {
    if (state.sub === 'general') return settingsGeneral();
    if (state.sub === 'personal') return settingsPersonal();
    if (state.sub === 'backup') return settingsBackup();
    if (state.sub === 'private') return settingsPrivate();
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
    const moods = MOODS.map(function (m) {
      return '<button class="mood' + (ed.mood === m.id ? ' selected' : '') + '" data-action="pick-mood" data-mood="' + m.id + '">' + face(m.id) + '<span>' + m.label + '</span></button>';
    }).join('');
    const exists = L.hasEntry(state.entries, ed.key);
    return '<div class="overlay"><div class="overlay-inner">' +
      '<div class="topbar"><button class="round-btn" data-action="close-editor" aria-label="Back">' + icon('back') + '</button>' +
      '<h2>' + esc(longDate(L.parseKey(ed.key), true)) + '</h2><button class="btn small" data-action="save-entry">Save</button></div>' +
      '<div class="moods">' + moods + '</div>' +
      '<textarea id="entry-text" class="paper" data-input="entry" placeholder="Dear diary…">' + esc(ed.text) + '</textarea>' +
      '<div class="editor-actions">' +
      (exists ? '<button class="btn ghost small danger" data-action="delete-entry" id="del-btn">' + (ed.confirmDelete ? 'Tap again to delete' : 'Delete entry') + '</button>' : '<span></span>') +
      '</div></div></div>';
  }

  function pinView() {
    const p = state.pin;
    const titles = {
      unlock: 'Enter your passcode', set: 'Create a passcode', confirm: 'Confirm your passcode',
      disable: 'Enter passcode to turn off', 'verify-change': 'Enter your current passcode'
    };
    const dots = [0, 1, 2, 3].map(function (i) { return '<i class="' + (i < p.buf.length ? 'on' : '') + '"></i>'; }).join('');
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(function (d) {
      return '<button class="key" data-action="pin-digit" data-digit="' + d + '">' + d + '</button>';
    }).join('') + '<span class="key blank"></span>' +
      '<button class="key" data-action="pin-digit" data-digit="0">0</button>' +
      '<button class="key" data-action="pin-back" aria-label="Delete digit">⌫</button>';
    const defaultMsg = p.mode === 'set' ? 'There is no way to recover a forgotten passcode, so pick one you will remember.' : '';
    return '<div class="overlay" style="z-index:60"><div class="overlay-inner pin">' +
      '<img src="assets/logo.svg" alt=""><h2>' + titles[p.mode] + '</h2>' +
      '<p class="msg">' + esc(p.msg || defaultMsg) + '</p>' +
      '<div class="pin-dots' + (p.error ? ' shake' : '') + '">' + dots + '</div>' +
      '<div class="keypad">' + keys + '</div>' +
      (p.mode !== 'unlock' ? '<button class="cancel" data-action="pin-cancel">Cancel</button>' : '') +
      '</div></div>';
  }

  // ---------- render ----------
  function render() {
    const s = state.settings;
    let html = '';
    if (!s.name) {
      html = onboarding();
    } else if (state.pin && state.pin.mode === 'unlock') {
      html = '';
    } else {
      html = state.view === 'calendar' ? calendarView() : state.view === 'settings' ? settingsView() : homeView();
      html += tabBar();
      if (state.editor) html += editorView();
    }
    if (state.pin) html += pinView();
    app.innerHTML = html;
    if (state.enter) app.querySelectorAll('.screen, .overlay').forEach(function (el) { el.classList.add('enter'); });
    state.enter = false;
    if (state.pin) state.pin.error = false;
  }

  // ---------- editor ----------
  function openEditor(key) {
    const en = state.entries[key] || {};
    state.editor = { key: key, mood: en.mood || '', text: en.text || '', confirmDelete: false };
    history.pushState({ diary: 'editor' }, '');
    state.enter = true;
    render();
  }
  function persistEditor() {
    const ed = state.editor;
    if (!ed) return;
    if (!ed.mood && !ed.text.trim()) delete state.entries[ed.key];
    else state.entries[ed.key] = { mood: ed.mood, text: ed.text, updated: Date.now() };
    saveEntries();
  }

  // ---------- passcode ----------
  function openPin(mode) {
    state.pin = { mode: mode, buf: '', first: '', msg: '', error: false, busy: false };
    state.enter = true;
    render();
  }
  async function verifyPin(pin) {
    const rec = load(KEYS.pin, null);
    if (!rec || !rec.salt) return false;
    return (await L.hashPin(pin, rec.salt)) === rec.hash;
  }
  async function storePin(pin) {
    const salt = L.newSalt();
    store(KEYS.pin, { salt: salt, hash: await L.hashPin(pin, salt) });
  }
  function pinFail(p, msg) { p.buf = ''; p.msg = msg; p.error = true; }

  async function onPinDigit(d) {
    const p = state.pin;
    if (!p || p.busy || p.buf.length >= 4) return;
    p.buf += d;
    if (p.buf.length < 4) { render(); return; }
    render();
    p.busy = true;
    const pin = p.buf;
    try {
      if (p.mode === 'unlock') {
        if (await verifyPin(pin)) state.pin = null; else pinFail(p, 'Not quite. Try again.');
      } else if (p.mode === 'disable') {
        if (await verifyPin(pin)) {
          state.settings.pinEnabled = false; saveSettings();
          try { localStorage.removeItem(KEYS.pin); } catch (e) { /* ignore */ }
          state.pin = null; toast('Passcode turned off');
        } else pinFail(p, 'Not quite. Try again.');
      } else if (p.mode === 'verify-change') {
        if (await verifyPin(pin)) { p.mode = 'set'; p.buf = ''; p.msg = ''; } else pinFail(p, 'Not quite. Try again.');
      } else if (p.mode === 'set') {
        p.first = pin; p.mode = 'confirm'; p.buf = ''; p.msg = '';
      } else if (p.mode === 'confirm') {
        if (pin === p.first) {
          await storePin(pin);
          state.settings.pinEnabled = true; saveSettings();
          state.pin = null; toast('Passcode is on');
        } else { p.mode = 'set'; p.first = ''; pinFail(p, 'Those did not match. Start again.'); }
      }
    } finally { p.busy = false; }
    render();
  }

  // Lock again when the app goes to the background, so the screen is hidden in the app switcher
  document.addEventListener('visibilitychange', function () {
    if (document.hidden && state.settings.pinEnabled && !state.pin) {
      persistEditor();
      openPin('unlock');
    }
  });

  // ---------- backup and restore ----------
  function backupPayload() {
    return {
      format: 'diary-backup',
      version: 1,
      createdAt: new Date().toISOString(),
      data: {
        settings: localStorage.getItem(KEYS.settings),
        entries: localStorage.getItem(KEYS.entries),
        pin: localStorage.getItem(KEYS.pin)
      }
    };
  }

  async function exportBackup() {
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

  function validBackup(payload) {
    if (!payload || payload.format !== 'diary-backup' || payload.version !== 1 || !payload.data) return false;
    const d = payload.data;
    if (typeof d.settings !== 'string' || typeof d.entries !== 'string') return false;
    try {
      const settings = JSON.parse(d.settings);
      const entries = JSON.parse(d.entries);
      if (!settings || typeof settings !== 'object' || !entries || typeof entries !== 'object' || Array.isArray(entries)) return false;
      if (d.pin !== null && d.pin !== undefined) {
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
      localStorage.setItem(KEYS.settings, payload.data.settings);
      localStorage.setItem(KEYS.entries, payload.data.entries);
      if (payload.data.pin) localStorage.setItem(KEYS.pin, payload.data.pin);
      else localStorage.removeItem(KEYS.pin);
      toast('Backup restored. Restart Diary to apply all settings.');
      window.setTimeout(function () { window.location.reload(); }, 900);
    } catch (e) {
      toast('Could not read this backup file');
    }
  }

  // ---------- actions (clicks) ----------
  const actions = {
    onboard: function () {
      const name = document.getElementById('ob-name').value.trim();
      if (!name) { document.getElementById('ob-hint').textContent = 'Please tell me your name first.'; return; }
      state.settings.name = name; delete state.settings.username; saveSettings();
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
    'save-entry': function () { persistEditor(); toast('Saved'); history.back(); },
    'pick-mood': function (t) {
      const ed = state.editor;
      ed.mood = ed.mood === t.dataset.mood ? '' : t.dataset.mood;
      document.querySelectorAll('.mood').forEach(function (b) { b.classList.toggle('selected', b.dataset.mood === ed.mood); });
    },
    'delete-entry': function (t) {
      const ed = state.editor;
      if (!ed.confirmDelete) { ed.confirmDelete = true; t.textContent = 'Tap again to delete'; return; }
      delete state.entries[ed.key]; saveEntries();
      state.editor.mood = ''; state.editor.text = '';
      toast('Entry deleted'); history.back();
    },
    'cal-prev': function () { const c = state.cal; c.m--; if (c.m < 0) { c.m = 11; c.y--; } render(); },
    'cal-next': function () { const c = state.cal; c.m++; if (c.m > 11) { c.m = 0; c.y++; } render(); },
    'settings-open': function (t) { state.sub = t.dataset.sub; history.pushState({ diary: 'sub' }, ''); window.scrollTo(0, 0); state.enter = true; render(); },
    'settings-back': function () { history.back(); },
    'backup-export': function () { exportBackup(); },
    'backup-import': function () { const input = document.getElementById('backup-file'); if (input) { input.value = ''; input.click(); } },
    'set-mode': function (t) { state.settings.mode = t.dataset.mode; saveSettings(); applyTheme(); render(); },
    'set-theme': function (t) { state.settings.theme = t.dataset.theme; saveSettings(); applyTheme(); render(); },
    'set-font': function (t) { state.settings.font = t.dataset.font; saveSettings(); applyTheme(); render(); },
    'toggle-pin': function (t, ev) {
      ev.preventDefault();
      openPin(state.settings.pinEnabled ? 'disable' : 'set');
    },
    'change-pin': function () { openPin('verify-change'); },
    'pin-digit': function (t) { onPinDigit(t.dataset.digit); },
    'pin-back': function () { if (state.pin && !state.pin.busy) { state.pin.buf = state.pin.buf.slice(0, -1); render(); } },
    'pin-cancel': function () { state.pin = null; render(); }
  };

  document.addEventListener('click', function (ev) {
    const t = ev.target.closest('[data-action]');
    if (!t) return;
    const fn = actions[t.dataset.action];
    if (fn) fn(t, ev);
  });

  document.addEventListener('change', function (ev) {
    if (ev.target && ev.target.id === 'backup-file') {
      const file = ev.target.files && ev.target.files[0];
      importBackup(file);
    }
  });

  // ---------- inputs (typing, color pickers) ----------
  document.addEventListener('input', function (ev) {
    const t = ev.target;
    const kind = t.dataset && t.dataset.input;
    if (!kind) return;
    const s = state.settings;
    if (kind === 'entry') { if (state.editor) state.editor.text = t.value; return; }
    if (kind === 'name') { if (t.value.trim()) { s.name = t.value.trim(); saveSettings(); } return; }
    const map = { 'c-bg': 'bg', 'c-card': 'card', 'c-accent': 'accent' };
    if (map[kind]) { s.custom[map[kind]] = t.value; saveSettings(); applyTheme(); }
  });

  // Phone back button / swipe: close the editor or settings page, saving first
  window.addEventListener('popstate', function () {
    if (state.editor) { persistEditor(); state.editor = null; render(); return; }
    if (state.sub) { state.sub = null; state.enter = true; render(); }
  });

  // ---------- start ----------
  applyTheme();
  if (state.settings.name && state.settings.pinEnabled) state.pin = { mode: 'unlock', buf: '', first: '', msg: '', error: false, busy: false };
  state.enter = true;
  render();
})();
