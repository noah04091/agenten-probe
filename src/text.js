// Textgeruest fuer das Profil js-text (A6.3-1). Spielcode, kein Bezug zu Contract AI.

// Zaehlt die Unicode-Codepoints einer primitiven Zeichenkette. Nicht die UTF-16-Einheiten
// (text.length) und nicht die sichtbaren Graphem-Cluster. Keine Normalisierung, keine
// Typumwandlung: Alles ausser einer primitiven Zeichenkette loest einen TypeError aus.
function zeichenzahl(text) {
  if (typeof text !== 'string') {
    throw new TypeError('zeichenzahl erwartet eine primitive Zeichenkette');
  }

  // Der String-Iterator liefert je Durchlauf genau einen Codepoint.
  let anzahl = 0;

  for (const _codepoint of text) {
    anzahl += 1;
  }

  return anzahl;
}

// Kehrt die Reihenfolge der Unicode-Codepoints um. Keine Normalisierung, keine Typumwandlung.
function umkehren(text) {
  if (typeof text !== 'string') {
    throw new TypeError('umkehren erwartet eine primitive Zeichenkette');
  }

  // Array.from iteriert per String-Iterator (Codepoints) und ist auch bei langen Eingaben sicher.
  return Array.from(text).reverse().join('');
}

// Prueft, ob die Codepoint-Folge vorwaerts und rueckwaerts gleich ist. Keine Normalisierung,
// keine Gross-/Kleinschreibung-Umwandlung, kein Entfernen von Zeichen.
function istPalindrom(text) {
  if (typeof text !== 'string') {
    throw new TypeError('istPalindrom erwartet eine primitive Zeichenkette');
  }

  const codepoints = Array.from(text);

  for (let i = 0, j = codepoints.length - 1; i < j; i += 1, j -= 1) {
    if (codepoints[i] !== codepoints[j]) {
      return false;
    }
  }

  return true;
}

module.exports = { zeichenzahl, umkehren, istPalindrom };
