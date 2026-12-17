'use strict';
// Keyboard-wedge barcode detection, independent of where the key events come from (the app window, or an optional global hook).
// A scan = characters arriving less than `gapMs` apart, ending with Enter. Anything slower is a human typing and is ignored.
const SPECIAL = { Minus: '-', NumpadSubtract: '-', Period: '.', NumpadDecimal: '.', Slash: '/', NumpadDivide: '/', Space: ' ' };
// Normalises both Electron's `input.key` ("A", "1", "Enter") and a physical key code ("KeyA", "Digit1", "NumpadEnter") to one character, 'ENTER', or null.
function keyChar(k) {
  if (typeof k !== 'string' || !k) return null;
  if (k === 'Enter' || k === 'NumpadEnter' || k === 'Return') return 'ENTER';
  let m = /^Key([A-Z])$/.exec(k); if (m) return m[1];
  m = /^(?:Digit|Numpad)([0-9])$/.exec(k); if (m) return m[1];
  if (SPECIAL[k]) return SPECIAL[k];
  if (k.length === 1) return k.toUpperCase();
  return null; // Shift, Control, arrows... never part of a code, and never break one either
}
function createDetector({ gapMs = 30, minLen = 4, maxLen = 40, dedupeMs = 3000, now = Date.now } = {}) {
  let buf = '', last = 0, lastCode = '', lastAt = -Infinity;
  return {
    // returns the code when this key completes a scan (not a duplicate), otherwise null
    push(key, at = now()) {
      const c = keyChar(key); if (c === null) return null;
      if (c === 'ENTER') {
        const code = buf; buf = ''; last = 0;
        if (code.length < minLen || code.length > maxLen) return null;
        if (code === lastCode && at - lastAt < dedupeMs) return null; // same barcode again within 3 s
        lastCode = code; lastAt = at; return code;
      }
      if (buf && at - last > gapMs) buf = ''; // too slow: a person typing, start over
      buf += c; last = at; if (buf.length > maxLen) buf = buf.slice(-maxLen); return null;
    },
    reset() { buf = ''; last = 0; }
  };
}
module.exports = { createDetector, keyChar };
