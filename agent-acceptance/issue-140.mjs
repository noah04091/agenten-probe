// agent-abnahme-format: v2
//
// Unabhaengige Abnahme fuer Issue #140 (Paket B Parallellauf 1): ersetzeUmlaute(text) ersetzt genau die
// sieben Codepoints U+00E4, U+00F6, U+00FC, U+00C4, U+00D6, U+00DC und U+00DF durch ae, oe, ue, Ae, Oe,
// Ue und ss. Alle anderen Codepoints bleiben unveraendert, ohne Normalisierung: a mit kombinierendem
// Trema (U+0308) bleibt, ebenso U+1E9E. Alles ausser einer primitiven Zeichenkette loest einen TypeError
// aus. zeichenzahl, umkehren und istPalindrom bleiben unveraendert. Einzelne Surrogate werden nicht
// geprueft.
// Format v2: Dieser Treiber laedt src/text.js nie selbst. Nur ein Kindprozess (Sonde) laedt den
// Agentencode, ruft ihn auf und gibt Ergebnis, Typ oder Fehlerart zurueck. Jeder Vergleich laeuft hier
// im Treiber mit assert.strictEqual. Ohne Netz, ohne Zufall ausser einem festen Seed.
// Erfolg: genau eine Zeile A6-ABNAHME-BESTANDEN.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ziel = require.resolve('../src/text.js');
const NAMEN = ['zeichenzahl', 'umkehren', 'istPalindrom', 'ersetzeUmlaute'];

// Eingaben, die JSON nicht direkt traegt, reisen als Kennung und entstehen erst in der Sonde.
const text = s => ({ t: 'string', v: s });
const UNDEFINIERT = { t: 'undefined' };
const NULL = { t: 'null' };
const ZWEIUNDVIERZIG = { t: 'number', v: '42' };
const STRINGOBJEKT = { t: 'stringobjekt', v: '\u00E4' };
const FELD = { t: 'array', v: ['\u00E4'] };

const SONDE = [
  "'use strict';",
  'const m = require(' + JSON.stringify(ziel) + ');',
  "const ein = JSON.parse(require('node:fs').readFileSync(0, 'utf8'));",
  'const auf = w => {',
  "  switch (w.t) {",
  "    case 'string': return w.v;",
  "    case 'number': return Number(w.v);",
  "    case 'undefined': return undefined;",
  "    case 'null': return null;",
  "    case 'stringobjekt': return new String(w.v);",
  "    case 'array': return [...w.v];",
  "    default: throw new Error('Eingabetyp');",
  '  }',
  '};',
  "const ab = x => typeof x === 'string' || typeof x === 'boolean' ? { t: typeof x, v: x }",
  "  : typeof x === 'number' ? { t: 'number', v: String(x) } : { t: typeof x };",
  "const schluessel = (m !== null && (typeof m === 'object' || typeof m === 'function'))",
  "  ? Reflect.ownKeys(m).map(k => typeof k === 'symbol' ? 'symbol:' + String(k.description) : k) : null;",
  'const typen = {};',
  'for (const n of ein.namen) { typen[n] = typeof m[n]; }',
  'const ergebnisse = ein.aufrufe.map(({ n, a }) => {',
  '  try { return { ok: true, w: ab(m[n](auf(a))) }; }',
  "  catch (e) { return { ok: false, fehler: e instanceof TypeError ? 'TypeError' : 'anderer' }; }",
  '});',
  'process.stdout.write(JSON.stringify({ typ: typeof m, schluessel, typen, ergebnisse }));',
].join('\n');

function sonde(aufrufe) {
  const out = spawnSync(process.execPath, ['-e', SONDE], {
    input: JSON.stringify({ namen: NAMEN, aufrufe }),
    env: {},
    encoding: 'utf8',
    timeout: 10000,
    maxBuffer: 8 * 1024 * 1024,
  });

  if (out.error !== undefined || out.status !== 0 || out.signal !== null) {
    throw new Error('Sonde fehlgeschlagen');
  }

  return JSON.parse(out.stdout);
}

// Rueckkodierung: Zeichenketten und Wahrheitswerte exakt, Zahlen als Zahl, jeder andere Typ als Wert,
// der keinem Soll gleicht.
function wahrheitswert(r, beschreibung) {
  assert.strictEqual(r.ok, true, `${beschreibung} hat einen Fehler geworfen`);

  if (r.w.t === 'string' || r.w.t === 'boolean') {
    return r.w.t === 'string' ? `Zeichenkette ${JSON.stringify(r.w.v)}` : r.w.v;
  }

  return `kein Wahrheitswert (${r.w.t})`;
}

function textWert(r, beschreibung) {
  assert.strictEqual(r.ok, true, `${beschreibung} hat einen Fehler geworfen`);

  if (r.w.t === 'string') {
    return r.w.v;
  }

  return r.w.t === 'number' ? Number(r.w.v) : `kein Wert vom Typ string oder number (${r.w.t})`;
}

// Fuer ersetzeUmlaute zaehlt nur eine Zeichenkette. Eine Zahl oder ein Wahrheitswert gleicht nie einem Soll.
function zeichenkette(r, beschreibung) {
  assert.strictEqual(r.ok, true, `${beschreibung} hat einen Fehler geworfen`);
  return r.w.t === 'string' ? r.w.v : { kein: `Wert vom Typ ${r.w.t}` };
}

function typFehler(r, beschreibung) {
  assert.strictEqual(r.ok ? 'kein Fehler' : r.fehler, 'TypeError', `${beschreibung} muss einen TypeError ausloesen`);
}

// Referenz aus Issue #140: genau sieben Codepoints, alle anderen unveraendert, keine Normalisierung.
const TAUSCH = new Map([
  ['\u00E4', 'ae'],
  ['\u00F6', 'oe'],
  ['\u00FC', 'ue'],
  ['\u00C4', 'Ae'],
  ['\u00D6', 'Oe'],
  ['\u00DC', 'Ue'],
  ['\u00DF', 'ss'],
]);

function referenz(s) {
  let aus = '';

  for (const cp of s) {
    aus += TAUSCH.has(cp) ? TAUSCH.get(cp) : cp;
  }

  return aus;
}

const zeige = s => (s.length > 40 ? `Zeichenkette mit ${Array.from(s).length} Codepoints` : JSON.stringify(s));

// Feste Faelle mit ausdruecklichem Soll. Zuerst alle Beispiele aus Issue #140.
const fest = [
  ['', ''],
  ['Gr\u00FC\u00DFe', 'Gruesse'],
  ['\u00C4\u00D6\u00DC', 'AeOeUe'],
  ['Stra\u00DFe', 'Strasse'],
  ['abc', 'abc'],
  ['a\u0308', 'a\u0308'],
  ['\u{1F600}\u00E4', '\u{1F600}ae'],
  ['\u00E4'.repeat(100_000), 'ae'.repeat(100_000)],
  // Ohne Normalisierung: zerlegte Formen und das grosse Eszett bleiben, wie sie sind.
  ['\u1E9E', '\u1E9E'],
  ['STRA\u1E9EE', 'STRA\u1E9EE'],
  ['A\u0308', 'A\u0308'],
  ['o\u0308u\u0308', 'o\u0308u\u0308'],
  ['\u00E4\u0308', 'ae\u0308'],
  ['\u0308\u00F6', '\u0308oe'],
  // Jedes der sieben Zeichen einzeln und alle zusammen.
  ['\u00E4', 'ae'],
  ['\u00F6', 'oe'],
  ['\u00FC', 'ue'],
  ['\u00C4', 'Ae'],
  ['\u00D6', 'Oe'],
  ['\u00DC', 'Ue'],
  ['\u00DF', 'ss'],
  ['\u00E4\u00F6\u00FC\u00C4\u00D6\u00DC\u00DF', 'aeoeueAeOeUess'],
  ['\u00DF\u00DF', 'ssss'],
  // Aehnliche Zeichen, die nicht zu den sieben gehoeren, bleiben.
  ['\u00E9\u00E8\u00EB\u00EF\u00F8\u00E5\u00C5\u00E0', '\u00E9\u00E8\u00EB\u00EF\u00F8\u00E5\u00C5\u00E0'],
  ['ae oe ue ss', 'ae oe ue ss'],
  ['\u00A0\t\n', '\u00A0\t\n'],
  // Gemischte Texte mit Emoji, auch zusammengesetzte Emoji und Flaggen.
  ['\u00C4pfel und \u{1F34E}', 'Aepfel und \u{1F34E}'],
  ['\u{1F600}\u00DF\u{1F601}', '\u{1F600}ss\u{1F601}'],
  ['\u{1F468}\u200D\u{1F469}\u200D\u{1F467} \u00FCber', '\u{1F468}\u200D\u{1F469}\u200D\u{1F467} ueber'],
  ['\u{1F1E9}\u{1F1EA} M\u00FCnchen', '\u{1F1E9}\u{1F1EA} Muenchen'],
  ['\u{1F44D}\u{1F3FD}\u00D6l', '\u{1F44D}\u{1F3FD}Oel'],
  ['Sch\u00F6ne Gr\u00FC\u00DFe aus K\u00F6ln! \u{1F600}', 'Schoene Gruesse aus Koeln! \u{1F600}'],
];

// Zufallsfaelle mit festem Seed aus einem Vorrat mit den sieben Zeichen, kombinierenden Zeichen,
// U+1E9E, anderen Buchstaben ausserhalb von ASCII, ASCII und Emoji. Soll ist die Referenz.
const VORRAT = [
  'a', 'o', 'u', 's', 'A', 'Z', '0', ' ', '.', '\n',
  '\u00E4', '\u00F6', '\u00FC', '\u00C4', '\u00D6', '\u00DC', '\u00DF',
  '\u0308', '\u0301', '\u1E9E', '\u00E9', '\u00F8', '\u00E5', '\u00E0',
  '\u{1F600}', '\u{1F601}', '\u{1F44D}', '\u200D',
];
let seed = 0x14014014;
const zufall = m => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return Math.floor(seed / 65536) % m;
};
const zufallsfaelle = [];

for (let i = 0; i < 300; i += 1) {
  const s = Array.from({ length: zufall(40) }, () => VORRAT[zufall(VORRAT.length)]).join('');
  zufallsfaelle.push([s, referenz(s)]);
}

// Lange gemischte Eingabe: 100 000 Codepoints aus dem Vorrat.
const langTeile = [];

for (let i = 0; i < 100_000; i += 1) {
  langTeile.push(VORRAT[zufall(VORRAT.length)]);
}

const lang = langTeile.join('');
fest.push([lang, referenz(lang)]);

const umlautFaelle = [...fest, ...zufallsfaelle];

// Die Abnahme selbst muss mit der Referenz uebereinstimmen, sonst ist sie falsch gebaut.
for (const [s, soll] of umlautFaelle) {
  assert.strictEqual(referenz(s), soll, `Abnahme fehlerhaft: Soll fuer ${zeige(s)} weicht von der Referenz ab`);
}

// Muss-Treffer: der Zufall enthaelt jedes der sieben Zeichen und die zerlegte Form.
for (const zeichen of [...TAUSCH.keys(), '\u0308', '\u1E9E']) {
  assert.ok(zufallsfaelle.some(([s]) => s.includes(zeichen)), `Abnahme fehlerhaft: Zufall ohne ${JSON.stringify(zeichen)}`);
}

// Stichproben fuer zeichenzahl, umkehren und istPalindrom, unveraendert gegenueber main.
const zaehlFest = [['', 0], ['abc', 3], ['\u{1F600}', 1], ['e\u0301', 2], ['Gr\u00FC\u00DFe', 5]];
const umkehrFest = [['', ''], ['abc', 'cba'], ['\u00C4pfel', 'lefp\u00C4'], ['a\u{1F600}b', 'b\u{1F600}a'], ['e\u0301x', 'x\u0301e']];
const palindromFest = [['', true], ['anna', true], ['Anna', false], ['\u00F6t\u00F6', true], ['e\u0301e', true], ['\u{1F600}a\u{1F601}', false]];
const TYPFEHLER = [
  ['42', ZWEIUNDVIERZIG],
  ['null', NULL],
  ['undefined', UNDEFINIERT],
  ["new String('\\u00E4')", STRINGOBJEKT],
  ["['\\u00E4']", FELD],
];

const aufrufe = [
  ...umlautFaelle.map(([s]) => ({ n: 'ersetzeUmlaute', a: text(s) })),
  ...TYPFEHLER.map(([, a]) => ({ n: 'ersetzeUmlaute', a })),
  ...zaehlFest.map(([s]) => ({ n: 'zeichenzahl', a: text(s) })),
  ...umkehrFest.map(([s]) => ({ n: 'umkehren', a: text(s) })),
  ...palindromFest.map(([s]) => ({ n: 'istPalindrom', a: text(s) })),
  { n: 'zeichenzahl', a: ZWEIUNDVIERZIG },
  { n: 'umkehren', a: NULL },
  { n: 'istPalindrom', a: UNDEFINIERT },
];

const antwort = sonde(aufrufe);

for (const name of NAMEN) {
  assert.strictEqual(antwort.typen[name], 'function', `${name} muss als Funktion exportiert sein`);
}

assert.strictEqual(antwort.typ, 'object', 'module.exports muss ein Objekt sein');
assert.ok(Array.isArray(antwort.schluessel), 'Exporte nicht lesbar');
assert.strictEqual(JSON.stringify([...antwort.schluessel].sort()), JSON.stringify([...NAMEN].sort()),
  `Exporte muessen genau ${NAMEN.join(', ')} sein`);
assert.strictEqual(antwort.ergebnisse.length, aufrufe.length, 'Sonde lieferte nicht jedes Ergebnis');

const r = antwort.ergebnisse;
let i = 0;

for (const [k, [s, soll]] of umlautFaelle.entries()) {
  const fall = k < fest.length ? `ersetzeUmlaute(${zeige(s)})` : `Zufallsfall ${k + 1 - fest.length}: ersetzeUmlaute(${zeige(s)})`;
  assert.strictEqual(zeichenkette(r[i], fall), soll, `${fall} muss ${zeige(soll)} liefern`);
  i += 1;
}

for (const [beschreibung] of TYPFEHLER) {
  typFehler(r[i], `ersetzeUmlaute(${beschreibung})`);
  i += 1;
}

for (const [s, soll] of zaehlFest) {
  assert.strictEqual(textWert(r[i], `zeichenzahl(${JSON.stringify(s)})`), soll, `zeichenzahl(${JSON.stringify(s)}) wurde beeintraechtigt`);
  i += 1;
}

for (const [s, soll] of umkehrFest) {
  assert.strictEqual(textWert(r[i], `umkehren(${JSON.stringify(s)})`), soll, `umkehren(${JSON.stringify(s)}) wurde beeintraechtigt`);
  i += 1;
}

for (const [s, soll] of palindromFest) {
  assert.strictEqual(wahrheitswert(r[i], `istPalindrom(${JSON.stringify(s)})`), soll, `istPalindrom(${JSON.stringify(s)}) wurde beeintraechtigt`);
  i += 1;
}

typFehler(r[i], 'zeichenzahl(42)');
typFehler(r[i + 1], 'umkehren(null)');
typFehler(r[i + 2], 'istPalindrom(undefined)');
i += 3;

assert.strictEqual(i, aufrufe.length, 'nicht jedes Ergebnis wurde geprueft');

process.stdout.write('A6-ABNAHME-BESTANDEN\n');
