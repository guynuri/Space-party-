// Topic definitions. Each Wikidata topic's `q` is a SPARQL pattern that binds ?item.
// Add a topic here, run `node scripts/build-db.mjs <id>`, and check the sample output.

const chars = (...franchises) => `
  VALUES ?f { ${franchises.map(f => 'wd:' + f).join(' ')} }
  { ?item wdt:P8345 ?f } UNION { ?item wdt:P1441 ?f } UNION { ?item wdt:P1441/wdt:P179 ?f }
  UNION { ?item wdt:P1080 ?f } UNION { ?item wdt:P1441/wdt:P8345 ?f }
  ?item wdt:P31/wdt:P279? ?cls . ?cls wdt:P279* wd:Q95074 .`;

const song = artist => `VALUES ?t { wd:Q7366 wd:Q134556 wd:Q55850593 wd:Q105543609 } ?item wdt:P31 ?t ; wdt:P175 wd:${artist} .`;
const works = (cls, prop, val, extra = '') => `?item wdt:P31/wdt:P279? wd:${cls} ; wdt:${prop} wd:${val} . ${extra}`;

const countriesIn = continent => `?item wdt:P31 wd:Q3624078 ; wdt:P30 wd:${continent} . FILTER NOT EXISTS { ?item wdt:P576 [] }`;

export const TOPICS = [
  // ── Geography ─────────────────────────────
  { id: 'countries', title: 'Countries of the world', cat: 'Geography', emoji: '🌍',
    q: `?item wdt:P31 wd:Q3624078 . FILTER NOT EXISTS { ?item wdt:P576 [] }`, minAlt: 2, exclude: /^Kingdom of (the Netherlands|Denmark)$/ },
  { id: 'countries-europe', title: 'Countries in Europe', cat: 'Geography', emoji: '🏰', q: countriesIn('Q46'), minAlt: 2, exclude: /^Kingdom of (the Netherlands|Denmark)$/ },
  { id: 'countries-africa', title: 'Countries in Africa', cat: 'Geography', emoji: '🦁', q: countriesIn('Q15'), minAlt: 2 },
  { id: 'countries-asia', title: 'Countries in Asia', cat: 'Geography', emoji: '🏯', q: countriesIn('Q48'), minAlt: 2 },
  { id: 'countries-americas', title: 'Countries in the Americas', cat: 'Geography', emoji: '🌎',
    q: `VALUES ?c { wd:Q18 wd:Q49 } ${countriesIn('?c').replace('wd:?c', '?c')}`, minAlt: 2 },
  { id: 'capitals', title: 'Capital cities', cat: 'Geography', emoji: '🏛️',
    q: `?country wdt:P31 wd:Q3624078 ; p:P36 ?st . ?st ps:P36 ?item . FILTER NOT EXISTS { ?st pq:P582 [] } FILTER NOT EXISTS { ?country wdt:P576 [] }` },
  { id: 'us-states', title: 'US states', cat: 'Geography', emoji: '🇺🇸', q: `?item wdt:P31 wd:Q35657 .` },
  { id: 'us-national-parks', title: 'US national parks', cat: 'Geography', emoji: '🏞️',
    q: `?item wdt:P31 wd:Q34918903 .`, strip: / National Park$| National Park and Preserve$/ },
  { id: 'japan-prefectures', title: 'Prefectures of Japan', cat: 'Geography', emoji: '🗾', q: `?item wdt:P31 wd:Q50337 . FILTER NOT EXISTS { ?item wdt:P576 [] }`, strip: / Prefecture$/ },
  { id: 'world-heritage-big-cities', title: 'Cities with over 1 million people', cat: 'Geography', emoji: '🏙️',
    q: `?item wdt:P31/wdt:P279* wd:Q515 ; wdt:P1082 ?pop . FILTER(?pop > 1000000)`, max: 600 },
  { id: 'islands-big', title: 'Islands (the big ones)', cat: 'Geography', emoji: '🏝️',
    q: `?item wdt:P31 wd:Q23442 ; wdt:P2046 ?area . FILTER(?area > 2000)`, max: 400, minSitelinks: 12 },

  // ── Space & science ───────────────────────
  { id: 'constellations', title: 'Constellations', cat: 'Space', emoji: '✨', q: `?item wdt:P31 wd:Q8928 .`, max: 120 },
  { id: 'moons', title: 'Moons in our Solar System', cat: 'Space', emoji: '🌙',
    q: `?item wdt:P31/wdt:P279* wd:Q2537 ; wdt:P397 ?p . VALUES ?p { wd:Q2 wd:Q111 wd:Q319 wd:Q193 wd:Q324 wd:Q332 wd:Q339 }`, exclude: /^S\/|^\d/, minSitelinks: 4 },
  { id: 'elements', title: 'Chemical elements', cat: 'Science', emoji: '⚗️', q: `?item wdt:P31 wd:Q11344 ; wdt:P1086 ?z . FILTER(?z <= 118)`, minAlt: 4 },
  { id: 'astronauts', title: 'Astronauts & cosmonauts', cat: 'Space', emoji: '🧑‍🚀',
    q: `?item wdt:P106 wd:Q11631 ; wdt:P31 wd:Q5 .`, surname: true, max: 500 },
  { id: 'spacecraft', title: 'Space probes', cat: 'Space', emoji: '🛰️', q: `?item wdt:P31 wd:Q26529 .`, max: 300 },
  { id: 'dinosaurs', title: 'Dinosaurs', cat: 'Science', emoji: '🦕',
    q: `?item wdt:P31 wd:Q16521 ; wdt:P105 wd:Q34740 ; wdt:P171+ wd:Q430 ; wikibase:sitelinks ?s . FILTER(?s >= 6) FILTER NOT EXISTS { ?item wdt:P171+ wd:Q5113 }`, max: 400 },
  { id: 'dog-breeds', title: 'Dog breeds', cat: 'Animals', emoji: '🐕', q: `?item wdt:P31 wd:Q39367 .`, minSitelinks: 4 },
  { id: 'cat-breeds', title: 'Cat breeds', cat: 'Animals', emoji: '🐈', q: `?item wdt:P31 wd:Q43577 .`, strip: / cat$/i, minSitelinks: 4 },
  { id: 'horse-breeds', title: 'Horse breeds', cat: 'Animals', emoji: '🐎', q: `?item wdt:P31 wd:Q1160573 .`, max: 250, minSitelinks: 4 },
  { id: 'programming-languages', title: 'Programming languages', cat: 'Tech', emoji: '💻',
    q: `?item wdt:P31 wd:Q9143 .`, max: 400, minAlt: 2 },
  { id: 'consoles', title: 'Video game consoles', cat: 'Tech', emoji: '🎮',
    q: `VALUES ?t { wd:Q8076 wd:Q941818 wd:Q17589470 } ?item wdt:P31 ?t .`, max: 300, minSitelinks: 4 },
  { id: 'currencies', title: 'Currencies', cat: 'World', emoji: '💰',
    q: `?item wdt:P31 wd:Q8142 . ?c wdt:P38 ?item ; wdt:P31 wd:Q3624078 .`, minAlt: 3 },
  { id: 'languages', title: 'Languages (with 10M+ speakers)', cat: 'World', emoji: '🗣️',
    q: `?item wdt:P220 [] ; wdt:P1098 ?n . FILTER(?n > 10000000)`, strip: / language$/ },
  { id: 'instruments', title: 'Musical instruments', cat: 'Music', emoji: '🎺',
    q: `?item wdt:P279* wd:Q34379 ; wikibase:sitelinks ?s . FILTER(?s > 12)`, max: 400 },

  // ── People & history ──────────────────────
  { id: 'us-presidents', title: 'US presidents', cat: 'History', emoji: '🎩', q: `?item wdt:P39 wd:Q11696 ; wdt:P31 wd:Q5 .`, surname: true },
  { id: 'roman-emperors', title: 'Roman emperors', cat: 'History', emoji: '🏺', q: `?item wdt:P39 wd:Q842606 .` },
  { id: 'greek-gods', title: 'Greek gods & goddesses', cat: 'Myth', emoji: '⚡', q: `?item wdt:P31 wd:Q22989102 .` },
  { id: 'norse-gods', title: 'Norse gods', cat: 'Myth', emoji: '🔨', q: `?item wdt:P31/wdt:P279* wd:Q16513881 .` },
  { id: 'egyptian-gods', title: 'Egyptian gods', cat: 'Myth', emoji: '🐫', q: `?item wdt:P31 wd:Q146083 .` },
  { id: 'nobel-physics', title: 'Nobel Prize in Physics winners', cat: 'Science', emoji: '🏅', q: `?item wdt:P166 wd:Q38104 .`, surname: true },
  { id: 'painters-famous', title: 'Famous painters', cat: 'Art', emoji: '🎨',
    q: `?item wdt:P106 wd:Q1028181 ; wdt:P31 wd:Q5 ; wdt:P135 [] ; wikibase:sitelinks ?s . FILTER(?s > 60)`, surname: true },
  { id: 'composers-classical', title: 'Classical composers', cat: 'Music', emoji: '🎼',
    q: `?item wdt:P106 wd:Q36834 ; wdt:P31 wd:Q5 ; wdt:P136 wd:Q9730 ; wikibase:sitelinks ?s . FILTER(?s > 25)`, surname: true },

  // ── Screen ────────────────────────────────
  { id: 'pixar-films', title: 'Pixar movies', cat: 'Movies', emoji: '🧸', q: works('Q11424', 'P272', 'Q127552') },
  { id: 'disney-animated', title: 'Disney animated movies', cat: 'Movies', emoji: '🏰',
    q: works('Q11424', 'P272', 'Q1047410', '?item wdt:P31/wdt:P279* wd:Q202866 .') },
  { id: 'ghibli-films', title: 'Studio Ghibli movies', cat: 'Movies', emoji: '🍃', q: works('Q11424', 'P272', 'Q182950') },
  { id: 'mcu-films', title: 'Marvel Cinematic Universe movies', cat: 'Movies', emoji: '🦸', q: `?item wdt:P31 wd:Q11424 ; wdt:P179|wdt:P8345 wd:Q642878 .` },
  { id: 'best-picture', title: 'Best Picture Oscar winners', cat: 'Movies', emoji: '🏆', q: `?item wdt:P166 wd:Q102427 ; wdt:P31 wd:Q11424 .` },
  { id: 'star-wars-chars', title: 'Star Wars characters', cat: 'Characters', emoji: '🌌', q: chars('Q462', 'Q19786052', 'Q22092344') },
  { id: 'harry-potter-chars', title: 'Harry Potter characters', cat: 'Characters', emoji: '🪄', q: chars('Q30739117', 'Q216930', 'Q8337') },
  { id: 'lotr-chars', title: 'Middle-earth characters', cat: 'Characters', emoji: '💍', q: chars('Q15228', 'Q142330074', 'Q81738') },
  { id: 'marvel-chars', title: 'Marvel characters', cat: 'Characters', emoji: '🕷️', q: chars('Q931597', 'Q642878'), max: 500 },
  { id: 'dc-chars', title: 'DC characters', cat: 'Characters', emoji: '🦇', q: chars('Q1152150', 'Q116545465'), max: 500 },
  { id: 'simpsons-chars', title: 'The Simpsons characters', cat: 'Characters', emoji: '🍩', q: chars('Q7764350', 'Q886') },

  // ── Games ─────────────────────────────────
  { id: 'pokemon', title: 'Pokémon', cat: 'Games', emoji: '⚡', q: `?item wdt:P31 ?t . ?t wdt:P279 wd:Q3966183 .`, max: 1100 },
  { id: 'zelda-chars', title: 'Legend of Zelda characters', cat: 'Games', emoji: '🗡️', q: chars('Q12393', 'Q126726085') },
  { id: 'mario-chars', title: 'Mario franchise characters', cat: 'Games', emoji: '🍄', q: chars('Q97371666', 'Q11168') },
  { id: 'sonic-chars', title: 'Sonic the Hedgehog characters', cat: 'Games', emoji: '💨', q: chars('Q22974163') },
  { id: 'nintendo-games', title: 'Nintendo-published games', cat: 'Games', emoji: '🕹️',
    q: `?item wdt:P31 wd:Q7889 ; wdt:P123 wd:Q8093 ; wikibase:sitelinks ?s . FILTER(?s > 8)` },

  // ── Music ─────────────────────────────────
  { id: 'beatles-songs', title: 'Beatles songs', cat: 'Music', emoji: '🎸', q: song('Q1299') },
  { id: 'taylor-swift-songs', title: 'Taylor Swift songs', cat: 'Music', emoji: '💌', q: song('Q26876') },
  { id: 'queen-songs', title: 'Queen songs', cat: 'Music', emoji: '👑', q: song('Q15862') },
  { id: 'michael-jackson-songs', title: 'Michael Jackson songs', cat: 'Music', emoji: '🧤', q: song('Q2831') },

  // ── Sports ────────────────────────────────
  { id: 'nba-teams', title: 'NBA teams', cat: 'Sports', emoji: '🏀',
    q: `?item wdt:P31 wd:Q13393265 ; wdt:P118 wd:Q155223 . FILTER NOT EXISTS { ?item wdt:P576 [] }` },
  { id: 'nfl-teams', title: 'NFL teams', cat: 'Sports', emoji: '🏈',
    q: `?item wdt:P31 wd:Q17156793 ; wdt:P118 wd:Q1215884 . FILTER NOT EXISTS { ?item wdt:P576 [] }` },
  { id: 'olympic-sports', title: 'Olympic sports', cat: 'Sports', emoji: '🥇', q: `?item wdt:P31 wd:Q212434 .`, exclude: /^(art|English boxing|Judo as a sport)$/i },
  { id: 'f1-champions', title: 'Formula One world champions', cat: 'Sports', emoji: '🏎️', q: `?season wdt:P3450 wd:Q1968 ; wdt:P1346 ?item . ?item wdt:P31 wd:Q5 .`, surname: true },
  { id: 'ballon-dor', title: "Ballon d'Or winners", cat: 'Sports', emoji: '⚽', q: `?item wdt:P166 wd:Q166177 .`, surname: true },
];

// Word-pattern topics, checked against an English word list.
const compound = (x, emoji) => ({ id: 'compound-' + x, title: `Compound words with "${x}"`, cat: 'Words', emoji, compound: x });
export const WORD_TOPICS = [
  compound('sun', '☀️'), compound('moon', '🌙'), compound('star', '⭐'), compound('fire', '🔥'),
  compound('water', '💧'), compound('rain', '🌧️'), compound('snow', '❄️'), compound('light', '💡'),
  compound('book', '📚'), compound('foot', '🦶'), compound('back', '🔙'), compound('head', '🧠'),
  compound('hand', '✋'), compound('house', '🏠'), compound('day', '📅'), compound('air', '🎈'),
  compound('sea', '🌊'), compound('time', '⏳'), compound('play', '🎲'), compound('door', '🚪'),
  { id: 'ends-ology', title: 'Words ending in "-ology"', cat: 'Words', emoji: '🔬', re: /ology$/ },
  { id: 'starts-astro', title: 'Words starting with "astro"', cat: 'Words', emoji: '🔭', re: /^astro/ },
  { id: 'ends-ship', title: 'Words ending in "-ship"', cat: 'Words', emoji: '🚀', re: /.{3}ship$/ },
  { id: 'double-oo', title: 'Words with a double "o"', cat: 'Words', emoji: '👀', re: /oo/, minLen: 4 },
  { id: 'starts-qu', title: 'Words starting with "qu"', cat: 'Words', emoji: '❓', re: /^qu/ },
  { id: 'ends-ward', title: 'Words ending in "-ward"', cat: 'Words', emoji: '🧭', re: /ward$/ },
  { id: 'contains-zz', title: 'Words with "zz"', cat: 'Words', emoji: '🐝', re: /zz/ },
  { id: 'ends-tion', title: 'Words ending in "-tion"', cat: 'Words', emoji: '📝', re: /tion$/ },
];
