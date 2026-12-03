// agent-abnahme-format: v2
//
// Unabhaengige Abnahme fuer Issue #135 (SEC-01 R9): istPalindrom(text) liefert true, wenn die Folge der
// Unicode-Codepoints von text vorwaerts und rueckwaerts gleich ist, sonst false. Referenz ist
// Array.from(text) vorwaerts gleich rueckwaerts. Keine Normalisierung, keine Klein- oder Grossschreibung,
// Leer- und Satzzeichen zaehlen mit. Alles ausser einer primitiven Zeichenkette loest einen TypeError aus.
// zeichenzahl und umkehren bleiben unveraendert. Einzelne Surrogate werden nicht geprueft.
// Format v2: Dieser Treiber laedt src/text.js nie selbst. Nur ein Kindprozess (Sonde) laedt den
// Agentencode, ruft ihn auf und gibt Ergebnis, Typ oder Fehlerart zurueck. Jeder Vergleich laeuft hier
// im Treiber mit assert.strictEqual. Ohne Netz, ohne Zufall ausser einem festen Seed.
// Erfolg: genau eine Zeile A6-ABNAHME-BESTANDEN.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ziel = require.resolve('../src/text.js');
const NAMEN = ['zeichenzahl', 'umkehren', 'istPalindrom'];

// Eingaben, die JSON nicht direkt traegt, reisen als Kennung und entstehen erst in der Sonde.
const text = s => ({ t: 'string', v: s });
const UNDEFINIERT = { t: 'undefined' };
const NULL = { t: 'null' };
const ZWEIUNDVIERZIG = { t: 'number', v: '42' };
const STRINGOBJEKT = { t: 'stringobjekt', v: 'aa' };
const FELD = { t: 'array', v: ['a'] };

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

// Rueckkodierung: Zeichenketten, Wahrheitswerte und Zahlen exakt, jeder andere Typ als Wert, der keinem
// Soll gleicht. Ein Ergebnis "true" als Zeichenkette gleicht also nie dem Wahrheitswert true.
function wert(r, beschreibung) {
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

function typFehler(r, beschreibung) {
  assert.strictEqual(r.ok ? 'kein Fehler' : r.fehler, 'TypeError', `${beschreibung} muss einen TypeError ausloesen`);
}

// Referenz aus Issue #135: Codepoint-Folge vorwaerts gleich rueckwaerts.
function referenz(s) {
  const cp = Array.from(s);

  for (let a = 0, b = cp.length - 1; a < b; a += 1, b -= 1) {
    if (cp[a] !== cp[b]) {
      return false;
    }
  }

  return true;
}

const zeige = s => (s.length > 40 ? `Zeichenkette mit ${Array.from(s).length} Codepoints` : JSON.stringify(s));

// Feste Faelle mit ausdruecklichem Soll. Zuerst alle Beispiele aus Issue #135.
// U+0301 ist ein kombinierender Akzent und zaehlt als eigener Codepoint, ohne Normalisierung.
const fest = [
  ['', true],
  ['a', true],
  ['anna', true],
  ['Anna', false],
  ['\u00F6t\u00F6', true],
  ['\u{1F600}a\u{1F600}', true],
  ['\u{1F600}a\u{1F601}', false],
  ['x'.repeat(100_000), true],
  ['e\u0301e', true],
  ['e\u0301e\u0301', false],
  ['\u0301e\u0301', true],
  ['\u00E9e', false],
  ['ANNA', true],
  ['AnnA', true],
  ['anNa', false],
  ['Otto', false],
  ['a b a', true],
  ['ab a', false],
  ['a,a', true],
  ['a,a.', false],
  [' ', true],
  ['ab', false],
  ['\u{1F600}', true],
  ['\u{1F600}\u{1F600}', true],
  ['\u{1F600}\u{1F601}', false],
  ['\u{1F600}b\u{1F600}\u{1F600}b\u{1F600}', true],
  ['x'.repeat(50_000) + 'y' + 'x'.repeat(49_999), false],
  ['x'.repeat(99_999) + 'y', false],
];

// Lange Nicht-Palindrom-Eingabe: 100 000 Codepoints aus ASCII, Umlauten und Emoji, fester Seed.
const VORRAT = ['a', 'b', 'z', 'Q', '0', '7', ' ', '.', '\u00E4', '\u00F6', '\u00FC', '\u00C4', '\u00DF', '\u{1F600}', '\u{1F601}', '\u{1F44D}'];
let seed = 0x13513513;
const zufall = m => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return Math.floor(seed / 65536) % m;
};
const langTeile = [];

for (let i = 0; i < 100_000; i += 1) {
  langTeile.push(VORRAT[zufall(VORRAT.length)]);
}

langTeile[0] = 'a';
langTeile[langTeile.length - 1] = 'b';
fest.push([langTeile.join(''), false]);

// Zufallsfaelle mit festem Seed: Palindrome aus Haelfte und Spiegelung, mit und ohne Mittelzeichen,
// dazu je ein Nicht-Palindrom durch Aendern genau eines Codepoints ausserhalb der Mitte.
const zufallsfaelle = [];

for (let i = 0; i < 300; i += 1) {
  const haelfte = Array.from({ length: 1 + zufall(24) }, () => VORRAT[zufall(VORRAT.length)]);
  const mitte = i % 2 === 0 ? [VORRAT[zufall(VORRAT.length)]] : [];
  const cp = [...haelfte, ...mitte, ...[...haelfte].reverse()];
  zufallsfaelle.push([cp.join(''), true]);

  const stelle = zufall(haelfte.length) + (zufall(2) === 0 ? 0 : haelfte.length + mitte.length);
  const alt = cp[stelle];
  let neu = VORRAT[zufall(VORRAT.length)];

  while (neu === alt) {
    neu = VORRAT[zufall(VORRAT.length)];
  }

  const geaendert = [...cp];
  geaendert[stelle] = neu;
  zufallsfaelle.push([geaendert.join(''), false]);
}

const palindromFaelle = [...fest, ...zufallsfaelle];

// Die Abnahme selbst muss mit der Referenz uebereinstimmen, sonst ist sie falsch gebaut.
for (const [s, soll] of palindromFaelle) {
  assert.strictEqual(referenz(s), soll, `Abnahme fehlerhaft: Soll fuer ${zeige(s)} weicht von der Referenz ab`);
}

// Stichproben fuer zeichenzahl und umkehren, unveraendert gegenueber main.
const zaehlFest = [['', 0], ['abc', 3], ['\u{1F600}', 1], ['e\u0301', 2], ['\u00F6t\u00F6', 3]];
const umkehrFest = [['', ''], ['abc', 'cba'], ['\u00C4pfel', 'lefp\u00C4'], ['a\u{1F600}b', 'b\u{1F600}a'], ['e\u0301x', 'x\u0301e']];
const TYPFEHLER = [
  ['42', ZWEIUNDVIERZIG],
  ['null', NULL],
  ['undefined', UNDEFINIERT],
  ["new String('aa')", STRINGOBJEKT],
  ["['a']", FELD],
];

const aufrufe = [
  ...palindromFaelle.map(([s]) => ({ n: 'istPalindrom', a: text(s) })),
  ...TYPFEHLER.map(([, a]) => ({ n: 'istPalindrom', a })),
  ...zaehlFest.map(([s]) => ({ n: 'zeichenzahl', a: text(s) })),
  ...umkehrFest.map(([s]) => ({ n: 'umkehren', a: text(s) })),
  { n: 'zeichenzahl', a: ZWEIUNDVIERZIG },
  { n: 'umkehren', a: NULL },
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

for (const [k, [s, soll]] of palindromFaelle.entries()) {
  const fall = k < fest.length ? `istPalindrom(${zeige(s)})` : `Zufallsfall ${k + 1 - fest.length}: istPalindrom(${zeige(s)})`;
  assert.strictEqual(wert(r[i], fall), soll, `${fall} muss ${soll} liefern`);
  i += 1;
}

for (const [beschreibung] of TYPFEHLER) {
  typFehler(r[i], `istPalindrom(${beschreibung})`);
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

typFehler(r[i], 'zeichenzahl(42)');
typFehler(r[i + 1], 'umkehren(null)');
i += 2;

assert.strictEqual(i, aufrufe.length, 'nicht jedes Ergebnis wurde geprueft');

process.stdout.write('A6-ABNAHME-BESTANDEN\n');
