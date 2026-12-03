// Answer normalisation and matching (shared by host validation and the build script's rules).

export function norm(s) {
  return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/['’`".,!?:;()\[\]{}]/g, '')
    .replace(/[-_/·•]/g, ' ')
    .replace(/^(the|a|an) /, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const squash = s => s.replace(/ /g, '');

function lev(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  let pp = prev;
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      // swapped neighbours ("frnace") count as one typo
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cur[j] = Math.min(cur[j], pp[j - 2] + 1);
    }
    pp = prev;
    prev = cur;
  }
  return prev[b.length];
}

// Build a lookup index for one topic. answers: [label, tier, aliases?][]
export function buildIndex(topic) {
  const exact = new Map();
  const keys = [];
  const add = (k, i) => {
    if (!k) return;
    if (!exact.has(k)) { exact.set(k, i); keys.push([k, i]); }
    const sq = squash(k);
    if (sq !== k && !exact.has(sq)) exact.set(sq, i);
  };
  topic.answers.forEach(([label, , aliases], i) => {
    add(norm(label), i);
    (aliases || []).forEach(a => add(a, i));
  });
  return { exact, keys, topic };
}

// Returns answer index or -1
export function findAnswer(index, input) {
  const k = norm(input);
  if (!k) return -1;
  const tryKey = key => index.exact.has(key) ? index.exact.get(key)
    : index.exact.has(squash(key)) ? index.exact.get(squash(key)) : -1;
  let hit = tryKey(k);
  if (hit >= 0) return hit;
  // plurals / simple variants
  for (const v of [k.replace(/s$/, ''), k + 's', k.replace(/es$/, ''), k.replace(/ies$/, 'y')]) {
    if (v !== k && v.length > 2) { hit = tryKey(v); if (hit >= 0) return hit; }
  }
  // small typos on longer answers
  if (k.length >= 5 && index.topic.cat !== 'Words') {
    const max = k.length >= 9 ? 2 : 1;
    let best = -1, bestD = max + 1;
    for (const [key, i] of index.keys) {
      if (Math.abs(key.length - k.length) > max) continue;
      const d = lev(k, key, max);
      if (d < bestD) { bestD = d; best = i; if (d === 0) break; }
    }
    if (bestD <= max) return best;
  }
  return -1;
}
