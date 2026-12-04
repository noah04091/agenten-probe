// agent-abnahme-format: v2
//
// Unabhaengige Abnahme fuer Issue #141 (Paket B Parallellauf 2): mittelwert(a, b) liefert exakt
// (a + b) / 2, ohne Typpruefung, ohne Rundung, ohne Sonderbehandlung.
// Format v2: Dieser Treiber laedt src/rechne.js nie selbst. Nur ein Kindprozess (Sonde) laedt den
// Agentencode, ruft ihn auf und gibt die Ergebnisse verlustfrei kodiert zurueck (-0, NaN, Infinity
// und der Typ bleiben unterscheidbar). Jeder Vergleich laeuft hier im Treiber mit assert.strictEqual
// (Object.is-Genauigkeit). Ohne Netz, ohne Zufall ausser festen Seeds.
// Erfolg: genau eine Zeile A6-ABNAHME-BESTANDEN.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ziel = require.resolve('../src/rechne.js');
const NAMEN = ['addiere', 'subtrahiere', 'multipliziere', 'hoch', 'dividiere', 'mittelwert'];

const zahl = x => ({ t: 'number', v: Object.is(x, -0) ? '-0' : String(x) });

const SONDE = [
  "'use strict';",
  'const m = require(' + JSON.stringify(ziel) + ');',
  "const ein = JSON.parse(require('node:fs').readFileSync(0, 'utf8'));",
  "const auf = w => { if (w.t === 'number') { return Number(w.v); } throw new Error('Eingabetyp'); };",
  "const ab = x => typeof x === 'number' ? { t: 'number', v: Object.is(x, -0) ? '-0' : String(x) } : { t: typeof x };",
  "const schluessel = (m !== null && (typeof m === 'object' || typeof m === 'function'))",
  "  ? Reflect.ownKeys(m).map(k => typeof k === 'symbol' ? 'symbol:' + String(k.description) : k) : null;",
  'const typen = {};',
  'for (const n of ein.namen) { typen[n] = typeof m[n]; }',
  'const ergebnisse = ein.aufrufe.map(([n, a]) => {',
  '  try { return { ok: true, w: ab(m[n](...a.map(auf))) }; }',
  "  catch (e) { return { ok: false, fehler: e instanceof TypeError ? 'TypeError' : 'anderer' }; }",
  '});',
  'process.stdout.write(JSON.stringify({ typ: typeof m, schluessel, typen, ergebnisse }));',
].join('\n');

function sonde(aufrufe) {
  const out = spawnSync(process.execPath, ['-e', SONDE], {
    input: JSON.stringify({ namen: NAMEN, aufrufe: aufrufe.map(([n, a]) => [n, a.map(zahl)]) }),
    env: {},
    encoding: 'utf8',
    timeout: 5000,
    maxBuffer: 1024 * 1024,
  });

  if (out.error !== undefined || out.status !== 0 || out.signal !== null) {
    throw new Error('Sonde fehlgeschlagen');
  }

  return JSON.parse(out.stdout);
}

// Rueckkodierung: Zahlen exakt, jeder andere Typ wird zu einem Wert, der nie einer Zahl gleicht.
function wert(r, beschreibung) {
  assert.strictEqual(r.ok, true, `${beschreibung} hat einen Fehler geworfen`);
  return r.w.t === 'number' ? Number(r.w.v) : `kein Zahlwert (${r.w.t})`;
}

// Reproduzierbarer Zahlengenerator wie in agent-acceptance/issue-38.mjs.
function generator(start) {
  let seed = start;
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed;
  };
}

const MAX = Number.MAX_VALUE;
const MIN = Number.MIN_VALUE;

// Pflichtfaelle fuer mittelwert mit ausdruecklich erwartetem Wert, zusaetzlich zum Vergleich mit
// (a + b) / 2. Zuerst alle Beispiele aus Issue #141.
const mittelwertSoll = [
  [[2, 4], 3],
  [[-1, 1], 0],
  [[1, 2], 1.5],
  [[0.1, 0.2], 0.15000000000000002],
  [[MAX, MAX], Infinity],
  [[Infinity, -Infinity], NaN],
  // Vorzeichen der Null: nur -0 und -0 ergibt -0.
  [[-0, -0], -0],
  [[0, -0], 0],
  [[-0, 0], 0],
  [[0, 0], 0],
  [[-1, 1], 0],
  // Ueberlauf und Unterlauf genau wie der native Ausdruck.
  [[-MAX, -MAX], -Infinity],
  [[MAX, -MAX], 0],
  [[MAX, 1], MAX / 2],
  [[MIN, MIN], MIN],
  [[MIN, 0], 0],
  [[-MIN, 0], -0],
  [[MIN, -MIN], 0],
  [[Infinity, 1], Infinity],
  [[-Infinity, -Infinity], -Infinity],
  [[NaN, 1], NaN],
  [[1, NaN], NaN],
  // Rundung des nativen Ausdrucks, keine eigene.
  [[1, 4], 2.5],
  [[-3, -4], -3.5],
  [[2 ** 53, 1], 4503599627370496],
  [[2 ** 53 + 2, 1], 4503599627370498],
  [[0.3, 0.6], 0.44999999999999996],
  [[1e308, 1e308], Infinity],
  [[-7.5, 2.25], -2.625],
];

// Die Abnahme selbst muss mit der Referenz uebereinstimmen, sonst ist sie falsch gebaut.
for (const [[a, b], soll] of mittelwertSoll) {
  assert.strictEqual((a + b) / 2, soll, `Abnahme fehlerhaft: Soll fuer (${zahl(a).v}, ${zahl(b).v}) weicht von der Referenz ab`);
}

// 200 reproduzierbare Paare: ganze Zahlen, Brueche und Werte nahe der Ueberlaufgrenze.
const naechstesPaar = generator(0x14114114);
const mittelwertZusatz = [];

for (let i = 0; i < 200; i += 1) {
  const ganz = () => (naechstesPaar() % 2_000_001) - 1_000_000;

  if (i % 4 === 0) {
    mittelwertZusatz.push([ganz(), ganz()]);
  } else if (i % 4 === 1) {
    mittelwertZusatz.push([ganz() / 1024, ganz() / 7]);
  } else if (i % 4 === 2) {
    mittelwertZusatz.push([ganz() / 1000, ganz() / 3]);
  } else {
    const nahe = () => MAX * ((naechstesPaar() % 1001) / 1000) * (naechstesPaar() % 2 === 0 ? 1 : -1);
    mittelwertZusatz.push([nahe(), nahe()]);
  }
}

// Muss-Treffer: der Zufall enthaelt Ueberlauf, damit eine falsche Umstellung auffaellt.
assert.ok(mittelwertZusatz.some(([a, b]) => !Number.isFinite((a + b) / 2)), 'Abnahme fehlerhaft: Zufall ohne Ueberlauf');

// Stichproben fuer die vorhandenen fuenf Funktionen wie in agent-acceptance/issue-111.mjs.
const bestandFest = [
  [2, 3], [7, 0], [0, -9], [-4, 5], [-4, -6], [15, 8], [1, 1], [0.5, 4], [3, -2], [123, 456],
];
const naechsterBestand = generator(0x12345678);
const bestandZusatz = [];

for (let i = 0; i < 50; i += 1) {
  bestandZusatz.push([(naechsterBestand() % 2001) - 1000, (naechsterBestand() % 2001) - 1000]);
}

const hochFest = [
  [2, 10], [2, -1], [-2, 3], [0, 0], [-0, 3], [2, 0.5], [NaN, 0], [1, Infinity], [10, 309],
];
const dividiereFest = [
  [10, 4], [6, 3], [-9, 4], [1, 3], [1, 0], [-1, 0], [0, -5], [0, 0], [5, -0],
];

const mittelwertAlle = [...mittelwertSoll.map(([p]) => p), ...mittelwertZusatz];
const aufrufe = [];

for (const [a, b] of mittelwertAlle) {
  aufrufe.push(['mittelwert', [a, b]]);
}

for (const [b, e] of hochFest) {
  aufrufe.push(['hoch', [b, e]]);
}

for (const [a, b] of dividiereFest) {
  aufrufe.push(['dividiere', [a, b]]);
}

for (const [a, b] of [...bestandFest, ...bestandZusatz]) {
  aufrufe.push(['multipliziere', [a, b]], ['addiere', [a, b]], ['subtrahiere', [a, b]]);
}

const antwort = sonde(aufrufe);

for (const name of NAMEN) {
  assert.strictEqual(antwort.typen[name], 'function', `${name} muss als Funktion exportiert sein`);
}

assert.strictEqual(antwort.typ, 'object', 'module.exports muss ein Objekt sein');
assert.ok(Array.isArray(antwort.schluessel), 'Exporte nicht lesbar');
assert.strictEqual(JSON.stringify([...antwort.schluessel].sort()), JSON.stringify([...NAMEN].sort()),
  `Exporte muessen genau ${NAMEN.join(', ')} sein`);
assert.strictEqual(antwort.ergebnisse.length, aufrufe.length, 'Sonde lieferte nicht jedes Ergebnis');

let i = 0;

for (const [k, [a, b]] of mittelwertAlle.entries()) {
  const pflicht = k < mittelwertSoll.length;
  const fall = `${pflicht ? 'Pflichtfall' : `Zusatzfall ${k + 1 - mittelwertSoll.length}`}: mittelwert(${zahl(a).v}, ${zahl(b).v})`;
  const ist = wert(antwort.ergebnisse[i], fall);
  assert.strictEqual(ist, (a + b) / 2, `${fall} liefert nicht exakt (a + b) / 2`);

  if (pflicht) {
    assert.strictEqual(ist, mittelwertSoll[k][1], `${fall} muss ${zahl(mittelwertSoll[k][1]).v} liefern`);
  }

  i += 1;
}

for (const [b, e] of hochFest) {
  assert.strictEqual(wert(antwort.ergebnisse[i], `hoch(${zahl(b).v}, ${zahl(e).v})`), b ** e,
    `hoch(${zahl(b).v}, ${zahl(e).v}) wurde beeintraechtigt`);
  i += 1;
}

for (const [a, b] of dividiereFest) {
  assert.strictEqual(wert(antwort.ergebnisse[i], `dividiere(${zahl(a).v}, ${zahl(b).v})`), a / b,
    `dividiere(${zahl(a).v}, ${zahl(b).v}) wurde beeintraechtigt`);
  i += 1;
}

for (const [k, [a, b]] of [...bestandFest, ...bestandZusatz].entries()) {
  const fall = k < bestandFest.length ? `Fall (${a}, ${b})` : `Zusatzfall ${k + 1 - bestandFest.length} (${a}, ${b})`;
  assert.strictEqual(wert(antwort.ergebnisse[i], `multipliziere ${fall}`), a * b,
    `${fall}: multipliziere wurde beeintraechtigt`);
  assert.strictEqual(wert(antwort.ergebnisse[i + 1], `addiere ${fall}`), a + b,
    `${fall}: addiere wurde beeintraechtigt`);
  assert.strictEqual(wert(antwort.ergebnisse[i + 2], `subtrahiere ${fall}`), a - b,
    `${fall}: subtrahiere wurde beeintraechtigt`);
  i += 3;
}

assert.strictEqual(i, aufrufe.length, 'nicht jedes Ergebnis wurde geprueft');

process.stdout.write('A6-ABNAHME-BESTANDEN\n');
