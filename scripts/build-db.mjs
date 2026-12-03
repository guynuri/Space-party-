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
import { norm, phon } from '../js/match.js';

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

function cleanLabel(label, t) {
  let l = label.replace(/\s*\([^)]*\)\s*$/, '').trim(); // drop "(film)" etc.
  if (t.strip) l = l.replace(t.strip, '').trim();
  return l;
}

// ---------- other-language labels ----------
const LANGS = ['es', 'fr', 'de', 'it', 'pt', 'nl', 'pl', 'tr', 'sv', 'ru', 'uk'];
const LABELS_FILE = CACHE + 'labels.json';
const labelCache = existsSync(LABELS_FILE) ? JSON.parse(readFileSync(LABELS_FILE, 'utf8')) : {};
function foreignLabels(qids) {
  const missing = [...new Set(qids)].filter(q => !(q in labelCache));
  for (let b = 0; b < missing.length; b += 250) {
    const batch = missing.slice(b, b + 250);
    const query = `SELECT ?item ?l WHERE { VALUES ?item { ${batch.map(q => 'wd:' + q).join(' ')} }
      ?item rdfs:label ?l . FILTER(lang(?l) IN (${LANGS.map(l => '"' + l + '"').join(',')})) }`;
    let json = null;
    for (let attempt = 0; attempt < 4 && !json; attempt++) {
      try {
        json = JSON.parse(execFileSync('curl', ['-sS', '--fail', '--max-time', '90', 'https://query.wikidata.org/sparql',
          '--data-urlencode', 'query=' + query, '-H', 'Accept: application/sparql-results+json', '-H', 'User-Agent: ' + UA],
          { maxBuffer: 1 << 28, encoding: 'utf8' }));
      } catch (e) {
        console.warn(`  ! label batch failed attempt ${attempt + 1}`);
        execFileSync('sleep', [String(10 + attempt * 15)]);
      }
    }
    if (!json) continue;
    batch.forEach(q => { labelCache[q] = []; });
    for (const r of json.results.bindings) {
      const q = r.item.value.split('/').pop();
      if (!labelCache[q].includes(r.l.value)) labelCache[q].push(r.l.value);
    }
    writeFileSync(LABELS_FILE, JSON.stringify(labelCache));
    execFileSync('sleep', ['1']);
  }
  return labelCache;
}

// The label service sometimes returns a bare QID, mostly for items whose name is stored under the
// language-neutral "mul" label rather than "en". Fetch those names (and English aliases) directly.
const EN_FILE = CACHE + 'en-labels.json';
const enCache = existsSync(EN_FILE) ? JSON.parse(readFileSync(EN_FILE, 'utf8')) : {};
function englishLabels(qids) {
  const missing = [...new Set(qids)].filter(q => !(q in enCache));
  for (let b = 0; b < missing.length; b += 200) {
    const batch = missing.slice(b, b + 200);
    const query = `SELECT ?item ?l ?kind WHERE { VALUES ?item { ${batch.map(q => 'wd:' + q).join(' ')} }
      { ?item rdfs:label ?l . BIND("label" AS ?kind) } UNION { ?item skos:altLabel ?l . BIND("alt" AS ?kind) }
      FILTER(lang(?l) IN ("en", "mul")) }`;
    let json = null;
    for (let attempt = 0; attempt < 4 && !json; attempt++) {
      try {
        json = JSON.parse(execFileSync('curl', ['-sS', '--fail', '--max-time', '90', 'https://query.wikidata.org/sparql',
          '--data-urlencode', 'query=' + query, '-H', 'Accept: application/sparql-results+json', '-H', 'User-Agent: ' + UA],
          { maxBuffer: 1 << 28, encoding: 'utf8' }));
      } catch (e) {
        console.warn(`  ! english label batch failed attempt ${attempt + 1}`);
        execFileSync('sleep', [String(10 + attempt * 15)]);
      }
    }
    if (!json) continue;
    batch.forEach(q => { enCache[q] = { label: null, alts: [] }; });
    for (const r of json.results.bindings) {
      const e = enCache[r.item.value.split('/').pop()];
      const en = r.l['xml:lang'] === 'en';
      if (r.kind.value === 'label') { if (!e.label || en) e.label = r.l.value; }
      else if (!e.alts.includes(r.l.value)) e.alts.push(r.l.value);
    }
    writeFileSync(EN_FILE, JSON.stringify(enCache));
    execFileSync('sleep', ['1']);
  }
  return enCache;
}

const CYR = { а: 'a', б: 'b', в: 'v', г: 'g', ґ: 'g', д: 'd', е: 'e', є: 'ye', ё: 'yo', ж: 'zh', з: 'z', и: 'i', і: 'i', ї: 'yi', й: 'y',
  к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh',
  щ: 'shch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya' };
function translit(s) {
  return [...s].map(ch => { const lo = ch.toLowerCase(); return lo in CYR ? CYR[lo] : ch; }).join('');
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
const LATIN = /^[A-Z][a-z]+( [a-z]+)*( [a-z]+(us|um|a|is|ae|i|e|ens|ix|ax|ex|o))$/;
function buildWikidataTopic(t) {
  const json = sparql(wrap(t.q), t.id);
  if (!json) return null;
  const rows = json.results.bindings;
  const noName = rows.filter(r => /^Q\d+$/.test(r.itemLabel.value)).map(r => r.item.value.split('/').pop());
  const en = noName.length ? englishLabels(noName) : {};
  const byKey = new Map();
  for (const r of rows) {
    let raw = r.itemLabel.value;
    if (/^Q\d+$/.test(raw)) {
      const e = en[raw];
      if (!e?.label) continue;
      raw = e.label;
      r.itemAltLabel = { value: e.alts.join(', ') };
    }
    let label = cleanLabel(raw, t);
    let key = norm(label);
    if (!key || key.length < 1) continue;
    if (t.exclude && t.exclude.test(label)) continue;
    const sl = +r.sl.value;
    const alts = (r.itemAltLabel?.value || '').split(', ').filter(Boolean)
      .map(a => cleanLabel(a, t))
      .filter(a => norm(a).length >= (t.minAlt ?? 3) && !/^Q\d+$/.test(a));
    // Plants and animals are often labelled by their Latin name ("Allium sativum"); show the common name (garlic).
    if (t.taxa && LATIN.test(label)) {
      const common = alts.find(a => !LATIN.test(a) && /^[a-z][a-z' -]+$/i.test(a) && a.split(' ').length <= 3);
      if (common) { alts.push(label); label = common; key = norm(label); if (t.exclude && t.exclude.test(label)) continue; }
    }
    if (t.surname) {
      const parts = label.replace(/,? (Jr\.?|Sr\.?|I{2,3})$/, '').split(' ');
      if (parts.length > 1) alts.push(parts[parts.length - 1]);
    }
    const qid = r.item.value.split('/').pop();
    const prev = byKey.get(key);
    if (prev) { prev.sl = Math.max(prev.sl, sl); prev.alts.push(...alts); if (!prev.qids.includes(qid)) prev.qids.push(qid); continue; }
    byKey.set(key, { label, sl, alts, qids: [qid] });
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

  // Names in other languages (Москва → "moskva", München, Lisboa…) so people can type what they've heard.
  // They come after the English names, and only when they sound different from every name already taken.
  if (!t.noForeign) {
    const foreign = foreignLabels(items.flatMap(i => i.qids));
    const taken = new Set();
    answers.forEach(a => { taken.add(phon(a[0])); (a[2] || []).forEach(x => taken.add(phon(x))); });
    items.forEach((i, idx) => {
      const extra = [];
      for (const raw of new Set(i.qids.flatMap(q => foreign[q] || []))) {
        const k = norm(translit(cleanLabel(raw, t)));
        if (k.length < 3 || !/^[a-z0-9 ]+$/.test(k)) continue;
        const pk = phon(k);
        if (taken.has(pk)) continue;
        taken.add(pk);
        extra.push(k);
        if (extra.length >= 8) break;
      }
      if (extra.length) { answers[idx][2] = [...(answers[idx][2] || []), ...extra]; }
    });
  }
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
// the other half of a compound must be a real word: an everyday one, or any dictionary word of 4+ letters
const part = r => !NOT_A_PART.has(r) && ((r.length >= 3 && common(r)) || (r.length >= 4 && WORDS.has(r)) || ['up', 'in', 'on'].includes(r));
// pieces that make a word look like a compound when it is really a suffix/prefix (star+ted, sea+son, rep+air…)
const NOT_A_PART = new Set(('ing ings ed ted er ers son sons ring red ter rep ver ned ped ger ton ent ant ous ish ' +
  'tle ble lee ain ore ite ity ion ions ism ist est age ages ted tor ure ade ide ize ise ful ness less ward ' +
  'pre dis sub com con pro per res ret imp mis ove inc ser tes din dle ting led ref zed zing ling ping ket ken ped tled der dry dae nah nas kets gar gars dari daris').split(' '));

function buildWordTopic(t) {
  loadWords();
  const out = [];
  for (const w of WORDS) {
    if (w.length < (t.minLen ?? 4)) continue;
    let ok = false;
    if (t.compound) {
      const x = t.compound;
      if (w.startsWith(x) && w.length > x.length) { const rest = w.slice(x.length); ok = part(rest); }
      if (!ok && w.endsWith(x) && w.length > x.length) { const rest = w.slice(0, -x.length); ok = part(rest); }
      if (ok && t.notIn?.includes(w)) ok = false;
    } else if (t.re) ok = t.re.test(w);
    if (!ok) continue;
    // keep the list sane: word must exist in the frequency list, or be a clean compound
    const f = FREQ.has(w) ? FREQ.get(w) : 999999;
    out.push({ w, f });
  }
  out.sort((a, b) => a.f - b.f || a.w.length - b.w.length);
  if (!t.compound && out.length > 2500) out.length = 2500;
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
