#!/usr/bin/env node
// Builds data/topics.json from open sources:
//  - Wikidata (CC0) for knowledge topics. Rarity = how many Wikipedia
//    language editions cover the answer (fewer = rarer).
//  - sindresorhus/word-list (MIT) for word-pattern topics, with rarity from
//    hermitdave/FrequencyWords (CC-BY-SA 4.0, OpenSubtitles 2018 counts).
//
// Usage: node scripts/build-db.mjs            (build everything)
//        node scripts/build-db.mjs countries  (build/inspect only topics matching)

import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { TOPICS, WORD_TOPICS } from './topics.mjs';

const require = createRequire(import.meta.url);
const ROOT = new URL('..', import.meta.url).pathname;
const CACHE = ROOT + '.cache/';
if (!existsSync(CACHE)) mkdirSync(CACHE);

const only = process.argv[2];

// ---------- helpers ----------
const UA = 'SpacePartyDataBuilder/1.0 (open-source party word game)';

function sparql(query, cacheKey) {
  const file = CACHE + 'wd-' + cacheKey + '.json';
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'));
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const out = execFileSync('curl', ['-sS', '--fail', '--max-time', '90', '-G',
        'https://query.wikidata.org/sparql', '--data-urlencode', 'query=' + query,
        '-H', 'Accept: application/sparql-results+json', '-H', 'User-Agent: ' + UA],
        { maxBuffer: 1 << 28, encoding: 'utf8' });
      const json = JSON.parse(out);
      writeFileSync(file, JSON.stringify(json));
      execFileSync('sleep', ['1']);
      return json;
    } catch (e) {
      console.warn(`  ! query failed (${cacheKey}) attempt ${attempt + 1}: ${String(e.message).slice(0, 160)}`);
      execFileSync('sleep', [String(15 + attempt * 20)]);
    }
  }
  return null;
}

function wrap(body) {
  return `SELECT ?item ?itemLabel ?sl ?itemAltLabel WHERE {
  ${body}
  ?item wikibase:sitelinks ?sl .
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}`;
}

export function norm(s) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/['’`".,!?:;()\[\]{}]/g, '')
    .replace(/[-_/·•]/g, ' ')
    .replace(/^(the|a|an) /, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanLabel(label, t) {
  let l = label.replace(/\s*\([^)]*\)\s*$/, '').trim(); // drop "(film)" etc.
  if (t.strip) l = l.replace(t.strip, '').trim();
  return l;
}

// tiers by percentile of popularity within the topic (most popular first)
const TIERS = [
  { max: 0.30, tier: 0 }, // common
  { max: 0.60, tier: 1 }, // uncommon
  { max: 0.80, tier: 2 }, // rare
  { max: 0.95, tier: 3 }, // epic
  { max: 1.01, tier: 4 }, // legendary
];
function tierFor(rank, n) {
  const p = n <= 1 ? 0 : rank / (n - 1);
  return TIERS.find(t => p <= t.max).tier;
}

// ---------- Wikidata topics ----------
function buildWikidataTopic(t) {
  const json = sparql(wrap(t.q), t.id);
  if (!json) return null;
  const rows = json.results.bindings;
  const byKey = new Map();
  for (const r of rows) {
    const raw = r.itemLabel.value;
    if (/^Q\d+$/.test(raw)) continue;
    const label = cleanLabel(raw, t);
    const key = norm(label);
    if (!key || key.length < 1) continue;
    if (t.exclude && t.exclude.test(label)) continue;
    const sl = +r.sl.value;
    const alts = (r.itemAltLabel?.value || '').split(', ').filter(Boolean)
      .map(a => cleanLabel(a, t))
      .filter(a => norm(a).length >= (t.minAlt ?? 3) && !/^Q\d+$/.test(a));
    if (t.surname) {
      const parts = label.replace(/,? (Jr\.?|Sr\.?|I{2,3})$/, '').split(' ');
      if (parts.length > 1) alts.push(parts[parts.length - 1]);
    }
    const prev = byKey.get(key);
    if (prev) { prev.sl = Math.max(prev.sl, sl); prev.alts.push(...alts); continue; }
    byKey.set(key, { label, sl, alts });
  }
  let items = [...byKey.values()].filter(i => i.sl >= (t.minSitelinks ?? 1));
  items.sort((a, b) => b.sl - a.sl);
  if (t.max) items = items.slice(0, t.max);

  // An alias shared by several answers goes to the most popular one (items are sorted by popularity),
  // so "China" means the People's Republic and "Bush" means George W. Bush.
  const labelKeys = new Set(items.map(i => norm(i.label)));
  const claimed = new Set();
  const fix = t.fix || {};
  for (const i of items) for (const a of fix[i.label]?.aliases || []) claimed.add(norm(a));
  const answers = items.map((i, idx) => {
    const own = norm(i.label);
    const aliasKeys = (fix[i.label]?.aliases || []).map(norm);
    for (const a of new Set(i.alts.map(norm))) {
      if (a === own || labelKeys.has(a) || claimed.has(a)) continue;
      claimed.add(a);
      aliasKeys.push(a);
    }
    const a = [i.label, fix[i.label]?.tier ?? tierFor(idx, items.length)];
    if (aliasKeys.length) a.push(aliasKeys.slice(0, 24));
    return a;
  });
  return { id: t.id, title: t.title, cat: t.cat, emoji: t.emoji, answers };
}

// ---------- word-pattern topics ----------
let WORDS, FREQ;
function loadWords() {
  if (WORDS) return;
  const wl = readFileSync(ROOT + 'node_modules/word-list/words.txt', 'utf8').split('\n').filter(Boolean);
  WORDS = new Set(wl.filter(w => /^[a-z]+$/.test(w)));
  FREQ = new Map();
  readFileSync(CACHE + 'en_50k.txt', 'utf8').split('\n').forEach((line, i) => {
    const [w] = line.split(' ');
    if (w && !FREQ.has(w)) FREQ.set(w, i);
  });
}
const common = w => FREQ.has(w) && FREQ.get(w) < 30000;
// pieces that make a word look like a compound when it is really a suffix/prefix (star+ted, sea+son, rep+air…)
const NOT_A_PART = new Set(('ing ings ed ted er ers son sons ring red ter rep ver ned ped ger ton ent ant ous ish ' +
  'tle ble lee ain ore ite ity ion ions ism ist est age ages ted tor ure ade ide ize ise ful ness less ward ' +
  'pre dis sub com con pro per res ret imp mis ove inc ser tes din dle ting led ref zed zing ling ping ket ken ped tled').split(' '));

function buildWordTopic(t) {
  loadWords();
  const out = [];
  for (const w of WORDS) {
    if (w.length < (t.minLen ?? 4)) continue;
    let ok = false;
    if (t.compound) {
      const x = t.compound;
      if (w.startsWith(x) && w.length > x.length) { const rest = w.slice(x.length); ok = rest.length >= 3 && common(rest) && !NOT_A_PART.has(rest); }
      if (!ok && w.endsWith(x) && w.length > x.length) { const rest = w.slice(0, -x.length); ok = rest.length >= 3 && common(rest) && !NOT_A_PART.has(rest); }
      if (ok && t.notIn?.includes(w)) ok = false;
    } else if (t.re) ok = t.re.test(w);
    if (!ok) continue;
    // keep the list sane: word must exist in the frequency list, or be a clean compound
    const f = FREQ.has(w) ? FREQ.get(w) : 999999;
    if (!t.compound && f === 999999) continue;
    out.push({ w, f });
  }
  out.sort((a, b) => a.f - b.f);
  // rarity by absolute frequency rank (not percentile): everyday words are common
  const tierOf = f => f < 5000 ? 0 : f < 12000 ? 1 : f < 25000 ? 2 : f < 50000 ? 3 : 4;
  const answers = out.map(({ w, f }) => [w, tierOf(f)]);
  return { id: t.id, title: t.title, cat: t.cat, emoji: t.emoji, answers };
}

// ---------- main ----------
const outFile = ROOT + 'data/topics.json';
const existing = existsSync(outFile) ? JSON.parse(readFileSync(outFile, 'utf8')) : { topics: [] };
const result = new Map(existing.topics.map(t => [t.id, t]));

for (const t of TOPICS) {
  if (only && !t.id.includes(only)) continue;
  const built = buildWikidataTopic(t);
  if (!built) continue;
  const n = built.answers.length;
  console.log(`${t.id.padEnd(28)} ${String(n).padStart(5)}  ${built.answers.slice(0, 6).map(a => a[0]).join(', ')}  …  ${built.answers.slice(-3).map(a => a[0]).join(', ')}`);
  if (n < 15) { console.log('   (skipped: too few answers)'); result.delete(t.id); continue; }
  result.set(t.id, built);
}
for (const t of WORD_TOPICS) {
  if (only && !t.id.includes(only)) continue;
  const built = buildWordTopic(t);
  const n = built.answers.length;
  console.log(`${t.id.padEnd(28)} ${String(n).padStart(5)}  ${built.answers.slice(0, 8).map(a => a[0]).join(', ')}  …  ${built.answers.slice(-4).map(a => a[0]).join(', ')}`);
  if (n < 15) { console.log('   (skipped: too few answers)'); result.delete(t.id); continue; }
  result.set(t.id, built);
}

const order = [...TOPICS, ...WORD_TOPICS].map(t => t.id);
const topics = order.filter(id => result.has(id)).map(id => result.get(id));
writeFileSync(outFile, JSON.stringify({
  built: new Date().toISOString().slice(0, 10),
  tiers: ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary'],
  sources: 'Wikidata (CC0); word-list by Sindre Sorhus (MIT); FrequencyWords by Hermit Dave (CC-BY-SA 4.0)',
  topics,
}));
const total = topics.reduce((s, t) => s + t.answers.length, 0);
console.log(`\n${topics.length} topics, ${total} answers → data/topics.json`);
