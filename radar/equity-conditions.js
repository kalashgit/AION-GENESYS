// Provisional Genesis trade-condition policy for single-venue equity bars (issue #105).
// Modelled on the CTA/UTP consolidated last-sale eligibility principles (which prints may set high/low, last, and
// volume). It is NOT the official matrix and must be checked against it before any scientific use. Unknown codes
// are excluded from price and volume and counted, never guessed. Extended-hours prints ('T','U') set prices only
// inside the extended session, where they are labelled EXTENDED; during regular hours they add volume only.
export const CONDITION_POLICY = Object.freeze({
  version: 'genesis-equity-conditions/1',
  codes: Object.freeze({
    '@': 'HLV', ' ': 'HLV', E: 'HLV', F: 'HLV', O: 'HLV', 5: 'HLV', 6: 'HLV', B: 'HLV', X: 'HLV', Y: 'HLV', K: 'HLV', L: 'HLV', D: 'HLV', A: 'HLV', S: 'HLV', 1: 'HLV',
    Z: 'HV', 4: 'HV', P: 'HV', G: 'HV',
    I: 'V', W: 'V', C: 'V', N: 'V', R: 'V', H: 'V', V: 'V', 7: 'V',
    T: 'X', U: 'X', // extended-hours prints
    M: '', Q: '', 9: '', // official open/close summaries and corrected consolidated close: not trades
  }),
  note: 'H = may set high/low, L = may set open/close, V = adds volume, X = extended-session price print.',
});

// Combines a print's condition codes: a capability survives only if every code allows it.
export function conditionFlags(conditions, session) {
  // A print without condition codes is not assumed regular: it is excluded and counted.
  if (!Array.isArray(conditions) || !conditions.length) return { highLow: false, last: false, volume: false, unknown: ['NONE'] };
  const codes = conditions;
  let highLow = true, last = true, volume = true;
  const unknown = [];
  for (const code of codes) {
    const rule = CONDITION_POLICY.codes[code];
    if (rule === undefined) { unknown.push(String(code).slice(0, 2)); highLow = last = volume = false; continue; }
    if (rule === 'X') { const ext = session === 'EXTENDED'; highLow &&= ext; last &&= ext; continue; }
    highLow &&= rule.includes('H'); last &&= rule.includes('L'); volume &&= rule.includes('V');
  }
  return { highLow, last, volume, unknown };
}
