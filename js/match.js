// Answer normalisation and "autocorrect" matching.
// Order of attempts: exact → plural variants → sounds-alike key → unique word of a title → typo distance.

export function norm(s) {
  return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/ß/g, 'ss').replace(/æ/g, 'ae').replace(/ø/g, 'o').replace(/ł/g, 'l').replace(/đ/g, 'd').replace(/ı/g, 'i')
    .replace(/&/g, ' and ')
    .replace(/['’`".,!?:;()\[\]{}\u05F3\u05F4]/g, '')   // incl. Hebrew geresh/gershayim
    .replace(/[-_/·•\u05BE]/g, ' ')                        // incl. Hebrew maqaf
    .replace(/^(the|a|an) /, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const squash = s => s.replace(/ /g, '');

// "Sounds-alike" key: folds spellings that are pronounced the same, so
// moscva / moskva / moscow-ish, filipines / philippines, tchaikovski / chaikovsky land together.
export function phon(s) { return phonNorm(norm(s)); }
function phonNorm(n) {   // same, for text that is already normalised
  let k = squash(n);
  k = k.replace(/tch/g, 'ch').replace(/sch/g, 'sh').replace(/ph/g, 'f').replace(/ck/g, 'k').replace(/kh/g, 'h')
    .replace(/gh/g, 'g').replace(/th/g, 't').replace(/qu/g, 'kv').replace(/q/g, 'k').replace(/x/g, 'ks')
    .replace(/c(?=[eiy])/g, 's').replace(/c/g, 'k').replace(/w/g, 'v').replace(/z/g, 's').replace(/y/g, 'i')
    .replace(/ou|oo/g, 'u').replace(/ee|ie|ea/g, 'i').replace(/ei|ey/g, 'ai')
    .replace(/([a-z])\1+/g, '$1')              // double letters
    .replace(/(?<=[bdfgkmnprstv])h/g, '')      // silent h after a consonant
    .replace(/(?<=.{3})e$/, '');               // silent final e
  return k;
}

function dist(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let pp = null;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      // swapped neighbours ("frnace") count as one typo
      if (pp && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cur[j] = Math.min(cur[j], pp[j - 2] + 1);
    }
    pp = prev;
    prev = cur;
  }
  return prev[b.length];
}

const allowed = len => len >= 14 ? 3 : len >= 9 ? 2 : len >= 4 ? 1 : 0;
const STOP = new Set('the and of for with from that this from into over under your mine love song part chapter story'.split(' '));
const TOKEN_CATS = new Set(['Movies', 'Characters', 'Games', 'Music']);

// Build a lookup index for one topic. answers: [label, tier, aliases?][]  (aliases are stored normalised)
function newIndex(topic) {
  return { exact: new Map(), sounds: new Map(), keys: [], tokens: new Map(), topic, strict: topic.cat === 'Words', tokenize: TOKEN_CATS.has(topic.cat) };
}
function addAnswer(ix, [label, , aliases], i) {
  const own = norm(label);
  for (const k of aliases ? [own, ...aliases] : [own]) {
    if (!k) continue;
    if (ix.exact.has(k)) continue;
    const pk = phonNorm(k);
    ix.keys.push([k, pk, i, k !== own]);
    ix.exact.set(k, i);
    const sq = squash(k);
    if (sq !== k && !ix.exact.has(sq)) ix.exact.set(sq, i);
    if (pk && !ix.sounds.has(pk)) ix.sounds.set(pk, i);
  }
  if (ix.tokenize) {
    for (const w of new Set(own.split(' '))) {
      if (w.length < 4 || STOP.has(w)) continue;
      ix.tokens.set(w, ix.tokens.has(w) && ix.tokens.get(w) !== i ? -1 : i); // -1 = shared by several answers
    }
  }
}
export function buildIndex(topic) {
  const ix = newIndex(topic);
  topic.answers.forEach((a, i) => addAnswer(ix, a, i));
  return ix;
}
// Same result, built in slices with breaks in between so a phone's screen never freezes on a 30,000-answer topic.
export async function buildIndexAsync(topic, slice = 600) {
  const ix = newIndex(topic);
  for (let s = 0; s < topic.answers.length; s += slice) {
    for (let i = s; i < Math.min(s + slice, topic.answers.length); i++) addAnswer(ix, topic.answers[i], i);
    await new Promise(r => setTimeout(r, 0));
  }
  return ix;
}

// Returns answer index or -1
export function findAnswer(index, input) {
  const k = norm(input);
  if (!k) return -1;
  const tryKey = key => index.exact.get(key) ?? index.exact.get(squash(key)) ?? -1;
  let hit = tryKey(k);
  if (hit >= 0) return hit;
  for (const v of [k.replace(/s$/, ''), k + 's', k.replace(/es$/, ''), k.replace(/ies$/, 'y')]) {
    if (v !== k && v.length > 2) { hit = tryKey(v); if (hit >= 0) return hit; }
  }
  const p = phon(k);
  if (!index.strict) {
    if (p.length >= 3 && index.sounds.has(p)) return index.sounds.get(p);
    if (index.tokens.size && !k.includes(' ') && index.tokens.get(k) >= 0) return index.tokens.get(k);
  }

  // Typo distance on the spelling and on the sounds-alike key. Typos rarely hit the first letter,
  // so that must agree. Alternative names only get one typo. Ties go to the more popular answer
  // (answers are stored most popular first). Word topics only forgive one typo in longer words.
  let max = allowed(k.length);
  if (index.strict) max = k.length >= 6 ? 1 : 0;
  if (!max) return -1;
  let best = -1, bestD = max + 1;
  for (const [key, pk, i, isAlias] of index.keys) {
    const m = isAlias ? Math.min(max, 1) : max;
    if (Math.abs(key.length - k.length) > m + 1) continue;
    if (key[0] !== k[0] && pk !== p) continue; // a different first letter only counts if it sounds identical
    // the sounds-alike key gets only the typos its own length allows ("qqqzzz" sounds like "ks", not like "Cash")
    const mp = Math.min(m, allowed(p.length));
    const d = Math.min(dist(k, key, m), index.strict || !mp ? 99 : dist(p, pk, mp) <= mp ? dist(p, pk, mp) : 99);
    if (d <= m && (d < bestD || (d === bestD && i < best))) { bestD = d; best = i; }
  }
  return best;
}
