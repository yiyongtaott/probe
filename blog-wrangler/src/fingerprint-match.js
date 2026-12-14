// Rules are deliberately conservative. Missing values are never evidence.
export const STRONG_GROUPS = ['canvas', 'webgl', 'audio', 'fonts'];
export function matchesFingerprint(reference, candidate) {
  if (!reference || !candidate || reference.version !== candidate.version) return false;
  if (!reference.browser || !reference.platform || reference.browser !== candidate.browser || reference.platform !== candidate.platform) return false;
  let matches = 0;
  for (const key of STRONG_GROUPS) {
    const a = reference.signals?.[key], b = candidate.signals?.[key];
    if (!a || !b) continue;
    if (a !== b) return false;
    matches++;
  }
  return matches >= 3;
}
export function uniqueFingerprintMatch(references, candidate) {
  if (references.length > 50) return null;
  const matches = references.filter(row => matchesFingerprint(row.fingerprint, candidate));
  return matches.length === 1 ? matches[0] : null;
}
