#!/usr/bin/env node
// Builds data/index.json and data/t/<topic>.json from open sources:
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

// QLever (qlever.dev) serves the same Wikidata, but answers queries with hundreds of thousands of rows in seconds,
// so a topic can keep everything that has a Wikipedia article in at least one language (up to BIG answers).
const QLEVER = 'https://qlever.dev/api/wikidata';
const PREFIXES = ['wd: <http://www.wikidata.org/entity/>', 'wdt: <http://www.wikidata.org/prop/direct/>',
  'wikibase: <http://wikiba.se/ontology#>', 'rdfs: <http://www.w3.org/2000/01/rdf-schema#>',
  'skos: <http://www.w3.org/2004/02/skos/core#>', 'p: <http://www.wikidata.org/prop/>',
  'ps: <http://www.wikidata.org/prop/statement/>', 'pq: <http://www.wikidata.org/prop/qualifier/>']
  .map(x => 'PREFIX ' + x).join('\n');
export const BIG = 30000;

function qlever(query, cacheKey) {
  const file = cacheKey && CACHE + 'ql-' + cacheKey + '.json';
  if (file && existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'));
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const out = execFileSync('curl', ['-sS', '--fail', '--max-time', '600', QLEVER,
        '--data-urlencode', 'query=' + PREFIXES + '\n' + query,
        '-H', 'Accept: application/sparql-results+json', '-H', 'User-Agent: ' + UA],
        { maxBuffer: 1 << 30, encoding: 'utf8' });
      const json = JSON.parse(out);
      if (file) writeFileSync(file, JSON.stringify(json));
      execFileSync('sleep', ['1']);
      return json;
    } catch (e) {
      console.warn(`  ! qlever failed (${cacheKey}) attempt ${attempt + 1}: ${String(e.message).slice(0, 200)}`);
      execFileSync('sleep', [String(10 + attempt * 20)]);
    }
  }
  return null;
}

// One query per topic: the topic's items, how many Wikipedias cover each, and their English names and nicknames.
function fetchTopic(t) {
  const json = qlever(`SELECT ?item (MAX(?s) AS ?sl) (SAMPLE(?le) AS ?en) (SAMPLE(?lm) AS ?mul)
    (GROUP_CONCAT(DISTINCT ?a; SEPARATOR="|") AS ?alts) WHERE {
  { SELECT DISTINCT ?item WHERE { ${t.q} } }
  ?item wikibase:sitelinks ?s . FILTER(?s >= ${t.minSitelinks ?? 1})
  OPTIONAL { ?item rdfs:label ?le . FILTER(LANG(?le) = "en") }
  OPTIONAL { ?item rdfs:label ?lm . FILTER(LANG(?lm) = "mul") }
  OPTIONAL { ?item skos:altLabel ?a . FILTER(LANG(?a) = "en") }
} GROUP BY ?item ORDER BY DESC(?sl) LIMIT ${t.cap ?? BIG}`, t.id);
  if (!json) return null;
  // same shape as the old Wikidata-endpoint rows
  return { results: { bindings: json.results.bindings.map(b => ({
    item: b.item,
    itemLabel: { value: b.en?.value || b.mul?.value || b.item.value.split('/').pop() },
    sl: b.sl,
    itemAltLabel: { value: (b.alts?.value || '').split('|').filter(Boolean).join(', ') },
  })) } };
}

function cleanLabel(label, t) {
  let l = label.replace(/\s*\([^)]*\)\s*$/, '').trim(); // drop "(film)" etc.
  if (t.strip) l = l.replace(t.strip, '').trim();
  return l;
}

// ---------- other-language labels ----------
const LANGS = ['es', 'fr', 'de', 'it', 'pt', 'nl', 'pl', 'tr', 'sv', 'ru', 'uk'];
const LABELS_FILE = CACHE + 'labels.json';
const FOREIGN_TOP = 3000; // other-language names for the best-known answers only
const labelCache = existsSync(LABELS_FILE) ? JSON.parse(readFileSync(LABELS_FILE, 'utf8')) : {};
function foreignLabels(qids) {
  const missing = [...new Set(qids)].filter(q => !(q in labelCache));
  for (let b = 0; b < missing.length; b += 4000) {
    const batch = missing.slice(b, b + 4000);
    const json = qlever(`SELECT ?item ?l WHERE { VALUES ?item { ${batch.map(q => 'wd:' + q).join(' ')} }
      ?item rdfs:label ?l . FILTER(LANG(?l) IN (${LANGS.map(l => '"' + l + '"').join(',')})) }`, null);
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

const CYR = { а: 'a', б: 'b', в: 'v', г: 'g', ґ: 'g', д: 'd', е: 'e', є: 'ye', ё: 'yo', ж: 'zh', з: 'z', и: 'i', і: 'i', ї: 'yi', й: 'y',
  к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh',
  щ: 'shch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya' };
function translit(s) {
  return [...s].map(ch => { const lo = ch.toLowerCase(); return lo in CYR ? CYR[lo] : ch; }).join('');
}

// tiers by percentile of popularity within the topic (most popular first)
// Rarity by popularity rank within the topic. Shares (Common → Legendary) depend on the topic's size:
// a 200-answer topic keeps a generous 30/30/20/15/5 split, while a 20,000-answer topic gets 58/25/12/4/1,
// so big topics don't hand out thousands of Epic and Legendary answers.
function shares(n) {
  const f = Math.min(1, Math.max(0, Math.log10(n / 200) / 2));   // 0 at ≤200 answers, 1 at ≥20,000
  const leg = 0.05 - 0.04 * f, epic = 0.15 - 0.11 * f, rare = 0.20 - 0.08 * f, unc = 0.30 - 0.05 * f;
  return [1 - unc - rare - epic - leg, unc, rare, epic, leg];
}
function tierFor(rank, n) {
  const sh = shares(n);
  let edge = 0;
  for (let t = 0; t < 4; t++) { edge += sh[t] * n; if (rank < Math.round(edge)) return t; }
  // Legendary is at most the 3 least-known answers of a topic; the rest of that band counts as Epic
  const legendary = Math.min(MAX_LEGENDARY, Math.round(sh[4] * n));
  return rank >= n - legendary ? 4 : 3;
}
const MAX_LEGENDARY = 3;

// ---------- Wikidata topics ----------
// A Latin species name: two or three words whose last word ends like Latin and isn't an English word
// ("Allium sativum", "Ursus maritimus"; not "water buffalo" or "sweet potato").
const isLatin = l => {
  if (!/^[A-Za-z][a-z]+( [a-z]+){1,2}$/.test(l)) return false;
  const last = l.split(' ').pop();
  loadWords();
  return /(us|um|a|is|ae|i|e|ens|ix|ax|ex|o)$/.test(last) && !WORDS.has(last);
};
function buildWikidataTopic(t) {
  const json = fetchTopic(t);
  if (!json) return null;
  const rows = json.results.bindings;
  const byKey = new Map();
  for (const r of rows) {
    const raw = r.itemLabel.value;
    if (/^Q\d+$/.test(raw)) continue; // no English or language-neutral name
    let label = cleanLabel(raw, t);
    let key = norm(label);
    if (!key || key.length < 1) continue;
    if (t.exclude && t.exclude.test(label)) continue;
    const sl = +r.sl.value;
    const alts = (r.itemAltLabel?.value || '').split(', ').filter(Boolean)
      .map(a => cleanLabel(a, t))
      .filter(a => norm(a).length >= (t.minAlt ?? 3) && !/^Q\d+$/.test(a));
    // Plants and animals are often labelled by their Latin name ("Allium sativum"); show the common name (garlic).
    if (t.taxa && isLatin(label)) {
      const common = alts.find(a => !isLatin(a) && /^[a-z][a-z' -]+$/i.test(a) && a.split(' ').length <= 3);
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
  items = items.slice(0, t.cap ?? BIG);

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
    if (aliasKeys.length) a.push(aliasKeys.slice(0, idx < FOREIGN_TOP ? 24 : 6));
    return a;
  });

  // Names in other languages (Москва → "moskva", München, Lisboa…) so people can type what they've heard.
  // They come after the English names, and only when they sound different from every name already taken.
  if (!t.noForeign) {
    const foreign = foreignLabels(items.slice(0, FOREIGN_TOP).flatMap(i => i.qids));
    const taken = new Set();
    answers.forEach(a => { taken.add(phon(a[0])); (a[2] || []).forEach(x => taken.add(phon(x))); });
    items.slice(0, FOREIGN_TOP).forEach((i, idx) => {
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
  // Hebrew names (נועה קירל, צרפת, תל אביב) for every answer that has one, so it can be typed on a Hebrew keyboard.
  const he = hebrewLabels(t, items.flatMap(i => i.qids));
  if (he) {
    const taken = new Set();
    answers.forEach(a => { taken.add(norm(a[0])); (a[2] || []).forEach(x => taken.add(x)); });
    items.forEach((i, idx) => {
      const extra = [];
      for (const raw of new Set(i.qids.flatMap(q => he[q] || []))) {
        const k = norm(cleanLabel(raw, t));
        if (k.length < 2 || taken.has(k)) continue;
        taken.add(k);
        extra.push(k);
      }
      if (extra.length) answers[idx][2] = [...(answers[idx][2] || []), ...extra];
    });
  }
  return { id: t.id, title: t.title, cat: t.cat, emoji: t.emoji, answers };
}

// Hebrew labels and aliases for a topic's items, fetched by ID in batches: { qid: [names] }
function hebrewLabels(t, qids) {
  const file = CACHE + 'he-' + t.id + '.json';
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'));
  const out = {};
  for (let b = 0; b < qids.length; b += 5000) {
    const json = qlever(`SELECT ?item ?l WHERE { VALUES ?item { ${qids.slice(b, b + 5000).map(q => 'wd:' + q).join(' ')} }
  { ?item rdfs:label ?l } UNION { ?item skos:altLabel ?l } FILTER(LANG(?l) = "he") }`, null);
    if (!json) return null;   // don't cache a partial result
    for (const r of json.results.bindings) (out[r.item.value.split('/').pop()] ||= []).push(r.l.value);
  }
  writeFileSync(file, JSON.stringify(out));
  return out;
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
  if (out.length > BIG) out.length = BIG;
  // same size-aware split as knowledge topics, ranked by how common the word is (then by length)
  const answers = out.map(({ w }, i) => [w, tierFor(i, out.length)]);
  return { id: t.id, title: t.title, cat: t.cat, emoji: t.emoji, answers };
}

// ---------- main ----------
// data/index.json lists the topics; each topic's answers live in data/t/<id>.json and are loaded only when played.
import { readdirSync, unlinkSync } from 'node:fs';
const DATA = ROOT + 'data/';
const TDIR = DATA + 't/';
if (!existsSync(TDIR)) mkdirSync(TDIR, { recursive: true });
const indexFile = DATA + 'index.json';
const existing = existsSync(indexFile) ? JSON.parse(readFileSync(indexFile, 'utf8')) : { topics: [] };
const meta = new Map(existing.topics.map(t => [t.id, t]));

function save(t, built) {
  const n = built.answers.length;
  const sample = built.answers.slice(0, 6).map(a => a[0]).join(', ') + '  …  ' + built.answers.slice(-3).map(a => a[0]).join(', ');
  console.log(`${t.id.padEnd(28)} ${String(n).padStart(6)}  ${sample}`);
  if (n < 15) { console.log('   (skipped: too few answers)'); meta.delete(t.id); return; }
  writeFileSync(TDIR + t.id + '.json', JSON.stringify({ id: t.id, answers: built.answers }));
  meta.set(t.id, { id: t.id, title: t.title, cat: t.cat, emoji: t.emoji, n });
}
// `node scripts/build-db.mjs words` rebuilds just the word topics (no network needed)
const wordsOnly = only === 'words';
for (const t of TOPICS) {
  if (wordsOnly || (only && !t.id.includes(only))) continue;
  const built = buildWikidataTopic(t);
  if (built) save(t, built);
}
for (const t of WORD_TOPICS) {
  if (only && !wordsOnly && !t.id.includes(only)) continue;
  save(t, buildWordTopic(t));
}

const order = [...TOPICS, ...WORD_TOPICS].map(t => t.id);
const topics = order.filter(id => meta.has(id) && existsSync(TDIR + id + '.json')).map(id => meta.get(id));
const keep = new Set(topics.map(t => t.id + '.json'));
for (const f of readdirSync(TDIR)) if (!keep.has(f)) unlinkSync(TDIR + f);
writeFileSync(indexFile, JSON.stringify({
  built: new Date().toISOString().slice(0, 10),
  tiers: ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary'],
  sources: 'Wikidata (CC0) via QLever; word-list by Sindre Sorhus (MIT); FrequencyWords by Hermit Dave (CC-BY-SA 4.0)',
  topics,
}));
const total = topics.reduce((s, t) => s + t.n, 0);
console.log(`\n${topics.length} topics, ${total} answers → data/index.json + data/t/`);
