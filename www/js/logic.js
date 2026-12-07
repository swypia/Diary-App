/* Diary: small pure helpers (dates, greetings, colors, passcode hashing).
   Kept separate from the UI so they can be tested with plain Node: `node tests/logic.test.js` */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.DiaryLogic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  var pad = function (n) { return String(n).padStart(2, '0'); };

  // "2026-12-06" in the device's local time (not UTC, so late-night entries land on the right day)
  function dateKey(d) {
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function parseKey(key) {
    var p = key.split('-').map(Number);
    return new Date(p[0], p[1] - 1, p[2]);
  }

  // Greeting changes with the time of day
  function greetingFor(hour) {
    if (hour >= 5 && hour < 12) return { key: 'morning', text: 'Good morning' };
    if (hour >= 12 && hour < 17) return { key: 'afternoon', text: 'Good afternoon' };
    if (hour >= 17 && hour < 21) return { key: 'evening', text: 'Good evening' };
    return { key: 'night', text: 'Good night' };
  }

  // Cells for a month calendar, Sunday first. null = empty slot.
  function monthGrid(year, month) {
    var lead = new Date(year, month, 1).getDay();
    var days = new Date(year, month + 1, 0).getDate();
    var cells = [];
    for (var i = 0; i < lead; i++) cells.push(null);
    for (var d = 1; d <= days; d++) cells.push({ day: d, key: dateKey(new Date(year, month, d)) });
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }

  function hasEntry(entries, key) {
    var e = entries[key];
    return !!(e && (e.mood || (e.text || '').trim() || (e.stickers && e.stickers.length)));
  }

  // Totals for a year: days written, best run of days in a row, and entries per mood ('none' = no mood picked)
  function yearStats(entries, year) {
    var counts = {}, days = 0, longest = 0, run = 0;
    var d = new Date(year, 0, 1);
    while (d.getFullYear() === year) {
      var k = dateKey(d);
      if (hasEntry(entries, k)) {
        days++; run++;
        if (run > longest) longest = run;
        var m = entries[k].mood || 'none';
        counts[m] = (counts[m] || 0) + 1;
      } else run = 0;
      d.setDate(d.getDate() + 1);
    }
    return { days: days, longest: longest, counts: counts };
  }

  // "08:30" -> { hour: 8, minute: 30 }, or null when it is not a valid time
  function parseTime(text) {
    var m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(text));
    return m ? { hour: Number(m[1]), minute: Number(m[2]) } : null;
  }

  // Consecutive days with an entry. If today is still empty, the streak counts back from yesterday.
  function streak(entries, today) {
    var d = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    if (!hasEntry(entries, dateKey(d))) d.setDate(d.getDate() - 1);
    var n = 0;
    while (hasEntry(entries, dateKey(d))) {
      n++;
      d.setDate(d.getDate() - 1);
    }
    return n;
  }

  // ---- colors ----
  function hexToRgb(hex) {
    var h = String(hex).replace('#', '');
    if (h.length === 3) h = h.split('').map(function (c) { return c + c; }).join('');
    var n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function rgbToHex(r, g, b) {
    return '#' + [r, g, b].map(function (v) {
      return Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
    }).join('');
  }

  // Color wheel maths. h is 0-360, s and v are 0-1.
  function hsvToRgb(h, s, v) {
    h = ((h % 360) + 360) % 360;
    var c = v * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = v - c, r = 0, g = 0, b = 0;
    if (h < 60) { r = c; g = x; } else if (h < 120) { r = x; g = c; } else if (h < 180) { g = c; b = x; }
    else if (h < 240) { g = x; b = c; } else if (h < 300) { r = x; b = c; } else { r = c; b = x; }
    return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
  }
  function hsvToHex(h, s, v) { var c = hsvToRgb(h, s, v); return rgbToHex(c[0], c[1], c[2]); }
  function hexToHsv(hex) {
    var c = hexToRgb(hex).map(function (n) { return n / 255; });
    var r = c[0], g = c[1], b = c[2], max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, h = 0;
    if (d) {
      if (max === r) h = 60 * (((g - b) / d) % 6);
      else if (max === g) h = 60 * ((b - r) / d + 2);
      else h = 60 * ((r - g) / d + 4);
    }
    if (h < 0) h += 360;
    return { h: h, s: max ? d / max : 0, v: max };
  }

  // t = 0 gives a, t = 1 gives b
  function mix(a, b, t) {
    var A = hexToRgb(a), B = hexToRgb(b);
    return rgbToHex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t);
  }

  function luminance(hex) {
    var c = hexToRgb(hex).map(function (v) {
      v /= 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }

  // Dark text on light backgrounds, light text on dark ones
  function readableText(bg) {
    return luminance(bg) > 0.4 ? '#4A3B52' : '#F5ECFA';
  }

  // Builds the full set of color variables for the "Custom" theme from three picked colors
  function customPalette(bg, card, accent, textColor) {
    var text = textColor || readableText(bg);
    return {
      bg: bg,
      surface: card,
      text: text,
      muted: mix(text, bg, 0.45),
      accent: accent,
      accentSoft: mix(accent, card, 0.75),
      border: mix(text, bg, 0.88),
      onAccent: readableText(accent) === '#4A3B52' ? '#4A3B52' : '#FFFFFF'
    };
  }

  // ---- passcode ----
  function toHex(bytes) {
    return Array.prototype.map.call(bytes, function (b) { return b.toString(16).padStart(2, '0'); }).join('');
  }

  function newSalt() {
    var a = new Uint8Array(16);
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(a);
    else for (var i = 0; i < 16; i++) a[i] = Math.floor(Math.random() * 256);
    return toHex(a);
  }

  // SHA-256 of salt + passcode (falls back to a simple hash where Web Crypto is unavailable)
  function hashPin(pin, salt) {
    var data = salt + ':' + pin;
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      return crypto.subtle.digest('SHA-256', new TextEncoder().encode(data)).then(function (buf) {
        return toHex(new Uint8Array(buf));
      });
    }
    var h = 2166136261;
    for (var i = 0; i < data.length; i++) {
      h ^= data.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return Promise.resolve('f' + h.toString(16));
  }

  // ---- encryption (AES-256-GCM, key derived from the password with PBKDF2) ----
  var ITERATIONS = 600000;
  var MIN_PASSWORD = 8;

  function fromHex(hex) {
    return new Uint8Array((hex.match(/../g) || []).map(function (h) { return parseInt(h, 16); }));
  }

  function deriveKey(password, salt, iterations) {
    return crypto.subtle.importKey('raw', new TextEncoder().encode(password.normalize('NFC')), 'PBKDF2', false, ['deriveKey'])
      .then(function (base) {
        return crypto.subtle.deriveKey(
          { name: 'PBKDF2', hash: 'SHA-256', salt: fromHex(salt), iterations: iterations },
          base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
      });
  }

  // A "session" holds the key while the diary is unlocked. The password itself is never kept.
  function newSession(password) {
    var salt = newSalt();
    return deriveKey(password, salt, ITERATIONS).then(function (key) {
      return { key: key, salt: salt, iterations: ITERATIONS };
    });
  }

  function seal(session, value) {
    var iv = crypto.getRandomValues(new Uint8Array(12));
    var data = new TextEncoder().encode(JSON.stringify(value));
    return crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, session.key, data).then(function (buf) {
      return { v: 1, salt: session.salt, iterations: session.iterations, iv: toHex(iv), data: toHex(new Uint8Array(buf)) };
    });
  }

  function isVault(v) {
    return !!(v && v.v === 1 && typeof v.salt === 'string' && typeof v.iv === 'string' &&
      typeof v.data === 'string' && v.iterations > 0 && v.iterations <= 5000000);
  }

  // Rejects if the password is wrong or the data was changed
  function open(vault, password) {
    return deriveKey(password, vault.salt, vault.iterations).then(function (key) {
      return crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromHex(vault.iv) }, key, fromHex(vault.data)).then(function (buf) {
        return {
          session: { key: key, salt: vault.salt, iterations: vault.iterations },
          value: JSON.parse(new TextDecoder().decode(buf))
        };
      });
    });
  }

  return {
    hsvToRgb: hsvToRgb, hsvToHex: hsvToHex, hexToHsv: hexToHsv,
    MAX_STICKERS: 8, yearStats: yearStats, parseTime: parseTime,
    MIN_PASSWORD: MIN_PASSWORD, newSession: newSession, seal: seal, open: open, isVault: isVault,
    dateKey: dateKey, parseKey: parseKey, greetingFor: greetingFor, monthGrid: monthGrid,
    hasEntry: hasEntry, streak: streak, hexToRgb: hexToRgb, mix: mix, luminance: luminance,
    readableText: readableText, customPalette: customPalette, newSalt: newSalt, hashPin: hashPin
  };
});
