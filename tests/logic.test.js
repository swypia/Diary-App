// Run with: node tests/logic.test.js
const assert = require('assert');
const L = require('../www/js/logic.js');

// greeting follows the time of day
assert.strictEqual(L.greetingFor(4).key, 'night');
assert.strictEqual(L.greetingFor(5).key, 'morning');
assert.strictEqual(L.greetingFor(11).key, 'morning');
assert.strictEqual(L.greetingFor(12).key, 'afternoon');
assert.strictEqual(L.greetingFor(16).key, 'afternoon');
assert.strictEqual(L.greetingFor(17).key, 'evening');
assert.strictEqual(L.greetingFor(20).key, 'evening');
assert.strictEqual(L.greetingFor(21).key, 'night');
assert.strictEqual(L.greetingFor(0).text, 'Good night');

// date keys use local time and zero padding
assert.strictEqual(L.dateKey(new Date(2026, 0, 5)), '2026-01-05');
assert.strictEqual(L.dateKey(L.parseKey('2026-12-06')), '2026-12-06');

// calendar: December 2026 starts on a Tuesday and has 31 days
const dec = L.monthGrid(2026, 11);
assert.strictEqual(dec.length % 7, 0);
assert.strictEqual(dec.findIndex(c => c && c.day === 1), 2);
assert.strictEqual(dec.filter(Boolean).length, 31);
assert.strictEqual(dec.filter(Boolean).pop().key, '2026-12-31');
// February 2028 is a leap month
assert.strictEqual(L.monthGrid(2028, 1).filter(Boolean).length, 29);

// streaks
const today = new Date(2026, 11, 6);
const entries = {
  '2026-12-06': { mood: 'happy', text: '' },
  '2026-12-05': { mood: '', text: 'hi' },
  '2026-12-04': { mood: 'calm', text: '' },
  '2026-12-02': { mood: 'calm', text: '' }
};
assert.strictEqual(L.streak(entries, today), 3);
delete entries['2026-12-06'];
assert.strictEqual(L.streak(entries, today), 2); // today still empty: counts back from yesterday
assert.strictEqual(L.streak({}, today), 0);
assert.strictEqual(L.streak({ '2026-12-06': { mood: '', text: '   ' } }, today), 0);

// colors
assert.strictEqual(L.mix('#000000', '#ffffff', 0.5), '#808080');
assert.strictEqual(L.readableText('#FFF5F8'), '#4A3B52');
assert.strictEqual(L.readableText('#1E2733'), '#F5ECFA');
const pal = L.customPalette('#FFF5F8', '#FFFFFF', '#FF8FB1');
['bg', 'surface', 'text', 'muted', 'accent', 'accentSoft', 'border', 'onAccent'].forEach(k =>
  assert.match(pal[k], /^#[0-9a-f]{6}$/i, k));

// passcode hashing: same input matches, different salt or pin does not
(async () => {
  const salt = L.newSalt();
  assert.strictEqual(salt.length, 32);
  const a = await L.hashPin('1234', salt);
  assert.strictEqual(a, await L.hashPin('1234', salt));
  assert.notStrictEqual(a, await L.hashPin('1235', salt));
  assert.notStrictEqual(a, await L.hashPin('1234', L.newSalt()));
  console.log('All logic tests passed');
})().catch(e => { console.error(e); process.exit(1); });

// encryption
(async () => {
  const assert = require('assert');
  const L = require('../www/js/logic.js');
  const entries = { '2026-12-07': { mood: 'calm', text: 'secret words' } };
  const session = await L.newSession('correct horse');
  const vault = await L.seal(session, entries);
  assert.ok(L.isVault(vault));
  assert.ok(!JSON.stringify(vault).includes('secret'));
  assert.deepStrictEqual((await L.open(vault, 'correct horse')).value, entries);
  await assert.rejects(L.open(vault, 'wrong horse'));
  console.log('All encryption tests passed');
})().catch((e) => { console.error(e); process.exit(1); });

// year stats, stickers, reminder time
(() => {
  const assert = require('assert');
  const L = require('../www/js/logic.js');
  assert.ok(L.hasEntry({ a: { mood: '', text: '', stickers: ['star'] } }, 'a'));
  assert.ok(!L.hasEntry({ a: { mood: '', text: ' ', stickers: [] } }, 'a'));
  const entries = {
    '2025-12-31': { mood: 'calm' },
    '2026-01-01': { mood: 'happy' },
    '2026-01-02': { text: 'words only' },
    '2026-01-04': { mood: 'sad' }
  };
  assert.deepStrictEqual(L.yearStats(entries, 2026), { days: 3, longest: 2, counts: { happy: 1, none: 1, sad: 1 } });
  assert.deepStrictEqual(L.yearStats({}, 2026), { days: 0, longest: 0, counts: {} });
  assert.deepStrictEqual(L.parseTime('07:05'), { hour: 7, minute: 5 });
  ['24:00', '7:05', '12:60', '', 'abc'].forEach((bad) => assert.strictEqual(L.parseTime(bad), null));
  console.log('All year, sticker and reminder tests passed');
})();

// custom font color
(() => {
  const assert = require('assert');
  const L = require('../www/js/logic.js');
  assert.strictEqual(L.customPalette('#ffffff', '#ffffff', '#ff8fb1', '#112233').text, '#112233');
  assert.strictEqual(L.customPalette('#ffffff', '#ffffff', '#ff8fb1').text, L.readableText('#ffffff'));
  console.log('Custom font color tests passed');
})();

// color wheel maths
(() => {
  const assert = require('assert');
  const L = require('../www/js/logic.js');
  ['#ff8fb1', '#000000', '#ffffff', '#5b4560', '#00ff00', '#4a3b52', '#f5ecfa', '#123456'].forEach((hex) => {
    const c = L.hexToHsv(hex);
    assert.strictEqual(L.hsvToHex(c.h, c.s, c.v), hex, hex);
  });
  assert.strictEqual(L.hsvToHex(0, 1, 1), '#ff0000');
  assert.strictEqual(L.hsvToHex(120, 1, 1), '#00ff00');
  assert.strictEqual(L.hsvToHex(240, 1, 0.5), '#000080');
  assert.strictEqual(L.hsvToHex(200, 0, 1), '#ffffff');
  console.log('Color wheel tests passed');
})();
