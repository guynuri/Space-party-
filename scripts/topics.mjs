// Topic definitions. Each Wikidata topic's `q` is a SPARQL pattern that binds ?item.
// Add a topic here, run `node scripts/build-db.mjs <id>`, and check the sample output.

const chars = (...franchises) => `
  VALUES ?f { ${franchises.map(f => 'wd:' + f).join(' ')} }
  { ?item wdt:P8345 ?f } UNION { ?item wdt:P1441 ?f } UNION { ?item wdt:P1441/wdt:P179 ?f }
  UNION { ?item wdt:P1080 ?f } UNION { ?item wdt:P1441/wdt:P8345 ?f }
  ?item wdt:P31/wdt:P279? ?cls . ?cls wdt:P279* wd:Q95074 .`;

const song = artist => `VALUES ?t { wd:Q7366 wd:Q134556 wd:Q55850593 wd:Q105543609 } ?item wdt:P31 ?t ; wdt:P175 wd:${artist} .`;
const works = (cls, prop, val, extra = '') => `?item wdt:P31/wdt:P279? wd:${cls} ; wdt:${prop} wd:${val} . ${extra}`;

// hand fixes where Wikidata's aliases/popularity don't match how people talk
const COUNTRY_FIX = {
  "People's Republic of China": { aliases: ['china'], tier: 0 },
  'Myanmar': { aliases: ['burma'] },
  'Netherlands': { aliases: ['holland'], tier: 0 },
  'Denmark': { tier: 0 },
  'Taiwan': { aliases: ['republic of china'] },
  'Ivory Coast': { aliases: ["cote divoire"] },
  'Eswatini': { aliases: ['swaziland'] },
  'North Macedonia': { aliases: ['macedonia'] },
};
const countriesIn = continent => `?item wdt:P31 wd:Q3624078 ; wdt:P30 wd:${continent} . FILTER NOT EXISTS { ?item wdt:P576 [] }`;

export const TOPICS = [
  // ── Geography ─────────────────────────────
  { id: 'countries', title: 'Countries of the world', cat: 'Geography', emoji: '🌍',
    q: `?item wdt:P31 wd:Q3624078 . FILTER NOT EXISTS { ?item wdt:P576 [] }`, minAlt: 2, strip: /^Kingdom of (the )?(?=(Netherlands|Denmark)$)/, fix: COUNTRY_FIX },
  { id: 'countries-europe', title: 'Countries in Europe', cat: 'Geography', emoji: '🏰', q: countriesIn('Q46'), minAlt: 2, strip: /^Kingdom of (the )?(?=(Netherlands|Denmark)$)/, fix: COUNTRY_FIX },
  { id: 'countries-africa', title: 'Countries in Africa', cat: 'Geography', emoji: '🦁', q: countriesIn('Q15'), minAlt: 2, fix: COUNTRY_FIX },
  { id: 'countries-asia', title: 'Countries in Asia', cat: 'Geography', emoji: '🏯', q: countriesIn('Q48'), minAlt: 2, fix: COUNTRY_FIX },
  { id: 'countries-americas', title: 'Countries in the Americas', cat: 'Geography', emoji: '🌎',
    q: `VALUES ?c { wd:Q18 wd:Q49 } ${countriesIn('?c').replace('wd:?c', '?c')}`, minAlt: 2, fix: COUNTRY_FIX },
  { id: 'capitals', title: 'Capital cities', cat: 'Geography', emoji: '🏛️',
    q: `?country wdt:P31 wd:Q3624078 ; p:P36 ?st . ?st ps:P36 ?item . FILTER NOT EXISTS { ?st pq:P582 [] } FILTER NOT EXISTS { ?country wdt:P576 [] }` },
  { id: 'us-states', title: 'US states', cat: 'Geography', emoji: '🇺🇸', q: `?item wdt:P31 wd:Q35657 .` },
  { id: 'us-national-parks', title: 'US national parks', cat: 'Geography', emoji: '🏞️',
    q: `?item wdt:P31 wd:Q34918903 .`, strip: / National Park$| National Park and Preserve$/ },
  { id: 'japan-prefectures', title: 'Prefectures of Japan', cat: 'Geography', emoji: '🗾', q: `?item wdt:P31 wd:Q50337 . FILTER NOT EXISTS { ?item wdt:P576 [] }`, strip: / Prefecture$/ },
  { id: 'world-heritage-big-cities', title: 'Cities with over 1 million people', cat: 'Geography', emoji: '🏙️',
    q: `?item wdt:P31/wdt:P279* wd:Q515 ; wdt:P1082 ?pop . FILTER(?pop > 1000000)`, max: 1200 },
  { id: 'islands-big', title: 'Islands (the big ones)', cat: 'Geography', emoji: '🏝️',
    q: `?item wdt:P31 wd:Q23442 ; wdt:P2046 ?area . FILTER(?area > 2000)`, max: 400, minSitelinks: 12 },

  // ── Space & science ───────────────────────
  { id: 'constellations', title: 'Constellations', cat: 'Space', emoji: '✨', q: `?item wdt:P31 wd:Q8928 .`, max: 120 },
  { id: 'moons', title: 'Moons in our Solar System', cat: 'Space', emoji: '🌙',
    q: `?item wdt:P31/wdt:P279* wd:Q2537 ; wdt:P397 ?p . VALUES ?p { wd:Q2 wd:Q111 wd:Q319 wd:Q193 wd:Q324 wd:Q332 wd:Q339 }`, exclude: /^S\/|^\d/, minSitelinks: 4 },
  { id: 'elements', title: 'Chemical elements', cat: 'Science', emoji: '⚗️', q: `?item wdt:P31 wd:Q11344 ; wdt:P1086 ?z . FILTER(?z <= 118)`, minAlt: 4 },
  { id: 'astronauts', title: 'Astronauts & cosmonauts', cat: 'Space', emoji: '🧑‍🚀',
    q: `?item wdt:P106 wd:Q11631 ; wdt:P31 wd:Q5 .`, surname: true, max: 800 },
  { id: 'spacecraft', title: 'Space probes', cat: 'Space', emoji: '🛰️', q: `?item wdt:P31 wd:Q26529 .`, max: 300 },
  { id: 'dog-breeds', title: 'Dog breeds', cat: 'Animals', emoji: '🐕', q: `?item wdt:P31 wd:Q39367 .`, minSitelinks: 4 },
  { id: 'cat-breeds', title: 'Cat breeds', cat: 'Animals', emoji: '🐈', q: `?item wdt:P31 wd:Q43577 .`, strip: / cat$/i, minSitelinks: 4 },
  { id: 'horse-breeds', title: 'Horse breeds', cat: 'Animals', emoji: '🐎', q: `?item wdt:P31 wd:Q1160573 .`, max: 250, minSitelinks: 4 },
  { id: 'programming-languages', title: 'Programming languages', cat: 'Tech', emoji: '💻',
    q: `?item wdt:P31 wd:Q9143 .`, max: 400, minAlt: 2 },
  { id: 'currencies', title: 'Currencies', cat: 'World', emoji: '💰',
    q: `?item wdt:P31 wd:Q8142 . ?c wdt:P38 ?item ; wdt:P31 wd:Q3624078 .`, minAlt: 3 },
  { id: 'languages', title: 'Languages (with 10M+ speakers)', cat: 'World', emoji: '🗣️',
    q: `?item wdt:P220 [] ; wdt:P1098 ?n . FILTER(?n > 10000000)`, strip: / language$/ },
  { id: 'instruments', title: 'Musical instruments', cat: 'Music', emoji: '🎺',
    q: `?item wdt:P279* wd:Q34379 ; wikibase:sitelinks ?s . FILTER(?s > 12) FILTER(?item != wd:Q34379)`, max: 400 },

  // ── People & history ──────────────────────
  { id: 'us-presidents', title: 'US presidents', cat: 'History', emoji: '🎩', q: `?item wdt:P39 wd:Q11696 ; wdt:P31 wd:Q5 .`, surname: true,
    fix: { 'John F. Kennedy': { aliases: ['jfk'] }, 'Franklin D. Roosevelt': { aliases: ['fdr'] }, 'Lyndon B. Johnson': { aliases: ['lbj'] } } },
  { id: 'roman-emperors', title: 'Roman emperors', cat: 'History', emoji: '🏺', q: `?item wdt:P39 wd:Q842606 .` },
  { id: 'greek-gods', title: 'Greek gods & goddesses', cat: 'Myth', emoji: '⚡', q: `?item wdt:P31 wd:Q22989102 .` },
  { id: 'norse-gods', title: 'Norse gods', cat: 'Myth', emoji: '🔨', q: `?item wdt:P31/wdt:P279* wd:Q16513881 .` },
  { id: 'egyptian-gods', title: 'Egyptian gods', cat: 'Myth', emoji: '🐫', q: `?item wdt:P31 wd:Q146083 .` },
  { id: 'nobel-physics', title: 'Nobel Prize in Physics winners', cat: 'Science', emoji: '🏅', q: `?item wdt:P166 wd:Q38104 .`, surname: true },
  { id: 'painters-famous', title: 'Famous painters', cat: 'Art', emoji: '🎨',
    q: `?item wdt:P106 wd:Q1028181 ; wdt:P31 wd:Q5 ; wdt:P135 [] ; wikibase:sitelinks ?s . FILTER(?s > 60)`, surname: true },
  { id: 'composers-classical', title: 'Classical composers', cat: 'Music', emoji: '🎼',
    q: `?item wdt:P106 wd:Q36834 ; wdt:P31 wd:Q5 ; wdt:P569 ?born ; wikibase:sitelinks ?s . FILTER(?s > 30 && YEAR(?born) < 1920) FILTER NOT EXISTS { VALUES ?o { wd:Q1028181 wd:Q33999 wd:Q1234713 wd:Q4964182 wd:Q82955 wd:Q1930187 } ?item wdt:P106 ?o }`, surname: true },

  // ── Screen ────────────────────────────────
  { id: 'pixar-films', title: 'Pixar movies', cat: 'Movies', emoji: '🧸', q: works('Q11424', 'P272', 'Q127552') },
  { id: 'disney-animated', title: 'Disney animated movies', cat: 'Movies', emoji: '🏰',
    q: works('Q11424', 'P272', 'Q1047410', '?item wdt:P31/wdt:P279* wd:Q202866 .') },
  { id: 'mcu-films', title: 'Marvel Cinematic Universe movies', cat: 'Movies', emoji: '🦸', q: `?item wdt:P31 wd:Q11424 ; wdt:P179|wdt:P8345 wd:Q642878 .` },
  { id: 'best-picture', title: 'Best Picture Oscar winners', cat: 'Movies', emoji: '🏆', q: `?item wdt:P166 wd:Q102427 ; wdt:P31 wd:Q11424 .` },
  { id: 'lotr-chars', title: 'Middle-earth characters', cat: 'Characters', emoji: '💍', q: chars('Q15228', 'Q142330074', 'Q81738') },
  { id: 'marvel-chars', title: 'Marvel characters', cat: 'Characters', emoji: '🕷️', q: chars('Q931597', 'Q642878'), max: 500 },

  // ── Games ─────────────────────────────────
  { id: 'pokemon', title: 'Pokémon', cat: 'Games', emoji: '⚡', q: `?item wdt:P31 ?t . ?t wdt:P279 wd:Q3966183 .`, max: 1100 },
  { id: 'zelda-chars', title: 'Legend of Zelda characters', cat: 'Games', emoji: '🗡️', q: chars('Q12393', 'Q126726085') },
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

// ── more knowledge topics ──
const citiesIn = (country, min = 100000) => `?item wdt:P31/wdt:P279* wd:Q515 ; wdt:P17 wd:${country} ; wdt:P1082 ?pop . FILTER(?pop > ${min})`;
const sl = n => `?item wikibase:sitelinks ?s . FILTER(?s > ${n})`;
const isA = (...cls) => `VALUES ?c { ${cls.map(c => 'wd:' + c).join(' ')} } ?item wdt:P31 ?c .`;
const kindOf = (...cls) => `VALUES ?c { ${cls.map(c => 'wd:' + c).join(' ')} } ?item wdt:P31|wdt:P279 ?c .`;
const held = office => `?item wdt:P39 wd:${office} ; wdt:P31 wd:Q5 .`;
const won = award => `?item wdt:P166 wd:${award} .`;
const by = (author, cls = 'Q7725634') => `?item wdt:P50 wd:${author} ; wdt:P31/wdt:P279? wd:${cls} .`;
const league = (lg, cls) => `?item wdt:P118 wd:${lg} ; wdt:P31 wd:${cls} .`;

TOPICS.push(
  // Geography
  { id: 'cities-us', title: 'US cities', cat: 'Geography', emoji: '🗽', q: citiesIn('Q30', 90000), strip: /, .*$/ },
  { id: 'cities-uk', title: 'UK cities & towns', cat: 'Geography', emoji: '💂', q: citiesIn('Q145', 50000) },
  { id: 'cities-germany', title: 'German cities', cat: 'Geography', emoji: '🥨', q: citiesIn('Q183') },
  { id: 'cities-france', title: 'French cities', cat: 'Geography', emoji: '🥐', q: citiesIn('Q142', 50000) },
  { id: 'cities-italy', title: 'Italian cities', cat: 'Geography', emoji: '🍕', q: citiesIn('Q38', 60000) },
  { id: 'cities-spain', title: 'Spanish cities', cat: 'Geography', emoji: '💃', q: citiesIn('Q29', 60000) },
  { id: 'cities-japan', title: 'Japanese cities', cat: 'Geography', emoji: '🗼', q: citiesIn('Q17', 150000) },
  { id: 'cities-india', title: 'Indian cities', cat: 'Geography', emoji: '🛺', q: citiesIn('Q668', 300000) },
  { id: 'cities-brazil', title: 'Brazilian cities', cat: 'Geography', emoji: '🇧🇷', q: citiesIn('Q155', 200000) },
  { id: 'cities-canada', title: 'Canadian cities', cat: 'Geography', emoji: '🍁', q: citiesIn('Q16', 50000) },
  { id: 'cities-australia', title: 'Australian cities & towns', cat: 'Geography', emoji: '🦘', q: citiesIn('Q408', 20000) },
  { id: 'cities-israel', title: 'Israeli cities', cat: 'Geography', emoji: '🇮🇱', q: citiesIn('Q801', 20000) },
  { id: 'us-state-capitals', title: 'US state capitals', cat: 'Geography', emoji: '🏛️', q: `?st wdt:P31 wd:Q35657 ; wdt:P36 ?item .` },
  { id: 'rivers', title: 'Rivers', cat: 'Geography', emoji: '🏞️', q: `?item wdt:P31 wd:Q4022 ; wdt:P2043 ?len . FILTER(?len > 500)`, minSitelinks: 12, strip: / River$/, max: 700 },
  { id: 'mountains', title: 'Mountains', cat: 'Geography', emoji: '🏔️', q: `?item wdt:P31 wd:Q8502 ; wdt:P2044 ?h . FILTER(?h > 3000)`, minSitelinks: 12, strip: /^Mount /, max: 600 },
  { id: 'volcanoes', title: 'Volcanoes', cat: 'Geography', emoji: '🌋', q: `${isA('Q8072', 'Q169358', 'Q212057')}`, minSitelinks: 10, strip: /^Mount /, max: 500 },
  { id: 'lakes', title: 'Lakes', cat: 'Geography', emoji: '🛶', q: `?item wdt:P31 wd:Q23397 ; wdt:P2046 ?a . FILTER(?a > 300)`, minSitelinks: 10, strip: /^Lake /, max: 500 },
  { id: 'seas', title: 'Seas & oceans', cat: 'Geography', emoji: '🌊', q: isA('Q165', 'Q9430', 'Q37901'), minSitelinks: 10 },
  { id: 'deserts', title: 'Deserts', cat: 'Geography', emoji: '🐪', q: isA('Q8514'), minSitelinks: 8 },
  { id: 'india-states', title: 'States of India', cat: 'Geography', emoji: '🐘', q: isA('Q13390680', 'Q467745') },
  { id: 'brazil-states', title: 'States of Brazil', cat: 'Geography', emoji: '⚽', q: isA('Q485258') },
  { id: 'germany-states', title: 'German states', cat: 'Geography', emoji: '🍺', q: isA('Q1221156') },
  { id: 'italy-regions', title: 'Regions of Italy', cat: 'Geography', emoji: '🍝', q: isA('Q16110') },
  { id: 'spain-communities', title: 'Regions of Spain', cat: 'Geography', emoji: '🥘', q: isA('Q10742') },
  { id: 'canada-provinces', title: 'Canadian provinces & territories', cat: 'Geography', emoji: '🦫', q: isA('Q11828004', 'Q9357527') },
  { id: 'airports-big', title: 'Major airports', cat: 'Travel', emoji: '✈️', q: `?item wdt:P31/wdt:P279? wd:Q644371 ; wikibase:sitelinks ?s . FILTER(?s > 25)`, strip: / (International )?Airport$/ },
  { id: 'airlines', title: 'Airlines', cat: 'Travel', emoji: '🛫', q: `?item wdt:P31 wd:Q46970 . ${sl(15)}`, max: 600 },

  // Space & nature
  { id: 'stars', title: 'Stars (the space kind)', cat: 'Space', emoji: '🌟', q: `?item wdt:P31/wdt:P279? wd:Q523 . ${sl(20)}`, exclude: /^(HD|HR|HIP|GJ|Gliese|BD|LHS|2MASS|TYC|SAO) / },
  { id: 'galaxies', title: 'Galaxies', cat: 'Space', emoji: '🌀', q: `?item wdt:P31/wdt:P279? wd:Q318 . ${sl(12)}` },
  { id: 'asteroids', title: 'Asteroids & dwarf planets', cat: 'Space', emoji: '☄️', q: `${isA('Q3863', 'Q2133', 'Q1022867', 'Q217526')} ${sl(25)}`, strip: /^\d+ / },
  { id: 'exoplanets', title: 'Exoplanets', cat: 'Space', emoji: '🪐', q: `?item wdt:P31 wd:Q44559 . ${sl(12)}` },
  { id: 'rockets', title: 'Rockets & launch vehicles', cat: 'Space', emoji: '🚀', q: `?item wdt:P31/wdt:P279? wd:Q697175 . ${sl(8)}` },
  { id: 'birds', title: 'Birds', cat: 'Animals', emoji: '🐦', q: `?item wdt:P105 wd:Q7432 ; wikibase:sitelinks ?s . FILTER(?s > 70) ?item wdt:P171* wd:Q5113 .`, max: 700 },
  { id: 'mammals', title: 'Mammals', cat: 'Animals', emoji: '🦁', q: `?item wdt:P105 wd:Q7432 ; wikibase:sitelinks ?s . FILTER(?s > 60) ?item wdt:P171* wd:Q7377 .`, max: 700 },
  { id: 'fish', title: 'Fish', cat: 'Animals', emoji: '🐟', q: `?item wdt:P105 wd:Q7432 ; wikibase:sitelinks ?s . FILTER(?s > 40) ?item wdt:P171* wd:Q152 .`, max: 600 },
  { id: 'reptiles', title: 'Reptiles', cat: 'Animals', emoji: '🦎', q: `?item wdt:P105 wd:Q7432 ; wikibase:sitelinks ?s . FILTER(?s > 40) ?item wdt:P171* wd:Q10811 .`, max: 500 },
  { id: 'insects', title: 'Insects', cat: 'Animals', emoji: '🐞', q: `?item wikibase:sitelinks ?s . FILTER(?s > 50) ?item wdt:P105 ?r . VALUES ?r { wd:Q7432 wd:Q34740 wd:Q35409 wd:Q36602 } ?item wdt:P171* wd:Q1390 .`, max: 500 },
  { id: 'fruits', title: 'Fruits', cat: 'Food', emoji: '🍓', q: `${kindOf('Q3314483', 'Q1364')} ${sl(15)}`, max: 400 },
  { id: 'vegetables', title: 'Vegetables', cat: 'Food', emoji: '🥕', q: `${kindOf('Q11004')} ${sl(12)}`, max: 400 },
  { id: 'cheeses', title: 'Cheeses', cat: 'Food', emoji: '🧀', q: `${kindOf('Q10943')} ${sl(6)}`, strip: / cheese$/i },
  { id: 'pasta', title: 'Pasta shapes', cat: 'Food', emoji: '🍝', q: `${kindOf('Q178')} ${sl(4)}` },
  { id: 'cocktails', title: 'Cocktails', cat: 'Food', emoji: '🍸', q: `${kindOf('Q134768')} ${sl(6)}` },
  { id: 'breads', title: 'Breads', cat: 'Food', emoji: '🥖', q: `${kindOf('Q7802')} ${sl(8)}` },
  { id: 'desserts', title: 'Desserts', cat: 'Food', emoji: '🍰', q: `${kindOf('Q182940', 'Q13266', 'Q2920963')} ${sl(10)}`, max: 500 },
  { id: 'spices', title: 'Herbs & spices', cat: 'Food', emoji: '🌶️', q: `${kindOf('Q42527', 'Q207123')} ${sl(15)}` },
  { id: 'gemstones', title: 'Gemstones & minerals', cat: 'Science', emoji: '💎', q: `${isA('Q83437', 'Q7946')} ${sl(30)}`, max: 500 },
  { id: 'organs', title: 'Body parts & organs', cat: 'Science', emoji: '🫀', q: `${kindOf('Q712378', 'Q265868', 'Q7365', 'Q4936952')} ${sl(30)}`, max: 500 },

  // Culture
  { id: 'uk-pms', title: 'UK prime ministers', cat: 'History', emoji: '🇬🇧', q: held('Q14211'), surname: true },
  { id: 'us-vps', title: 'US vice presidents', cat: 'History', emoji: '🦅', q: held('Q11699'), surname: true },
  { id: 'popes', title: 'Popes', cat: 'History', emoji: '⛪', q: held('Q19546'), max: 300 },
  { id: 'greek-philosophers', title: 'Ancient philosophers', cat: 'History', emoji: '🏛️', q: `?item wdt:P106 wd:Q4964182 ; wdt:P569 ?b . FILTER(YEAR(?b) < 500) ${sl(25)}` },
  { id: 'nobel-literature', title: 'Nobel Prize in Literature winners', cat: 'Books', emoji: '📖', q: won('Q37922'), surname: true },
  { id: 'nobel-peace', title: 'Nobel Peace Prize winners', cat: 'History', emoji: '🕊️', q: won('Q35637'), surname: true },
  { id: 'best-actor', title: 'Best Actor Oscar winners', cat: 'Movies', emoji: '🎭', q: won('Q103916'), surname: true },
  { id: 'best-actress', title: 'Best Actress Oscar winners', cat: 'Movies', emoji: '💃', q: won('Q103618'), surname: true },
  { id: 'shakespeare', title: 'Shakespeare plays', cat: 'Books', emoji: '🪶', q: `?item wdt:P50 wd:Q692 ; wdt:P31/wdt:P279* wd:Q25379 .` },
  { id: 'dickens', title: 'Charles Dickens books', cat: 'Books', emoji: '🎩', q: by('Q5686') },
  { id: 'agatha-christie', title: 'Agatha Christie books', cat: 'Books', emoji: '🔍', q: by('Q35064') },
  { id: 'stephen-king', title: 'Stephen King books', cat: 'Books', emoji: '🎈', q: by('Q39829') },
  { id: 'rock-bands', title: 'Rock bands', cat: 'Music', emoji: '🤘', q: `?item wdt:P31 wd:Q5741069 . ${sl(45)}`, max: 600 },
  { id: 'rappers', title: 'Rappers', cat: 'Music', emoji: '🎤', q: `?item wdt:P106 wd:Q2252262 . ${sl(45)}`, surname: false, max: 600 },
  { id: 'pop-singers', title: 'Pop singers', cat: 'Music', emoji: '🎙️', q: `?item wdt:P106 wd:Q177220 ; wdt:P136 wd:Q37073 . ${sl(55)}`, max: 600 },
  { id: 'beatles-albums', title: 'Beatles albums', cat: 'Music', emoji: '💿', q: `?item wdt:P175 wd:Q1299 ; wdt:P31/wdt:P279? wd:Q482994 .` },
  { id: 'musicals', title: 'Musicals', cat: 'Music', emoji: '🎶', q: `?item wdt:P31/wdt:P279? wd:Q2743 . ${sl(12)}`, max: 500 },
  { id: 'operas', title: 'Operas', cat: 'Music', emoji: '🎻', q: `?item wdt:P31 wd:Q1344 . ${sl(18)}`, max: 500 },
  { id: 'paintings', title: 'Famous paintings', cat: 'Art', emoji: '🖼️', q: `?item wdt:P31 wd:Q3305213 . ${sl(25)}`, max: 600 },
  { id: 'anime', title: 'Anime series', cat: 'Screen', emoji: '🍥', q: `${isA('Q63952888', 'Q1107')} ${sl(25)}`, max: 600 },
  { id: 'sitcoms', title: 'Sitcoms', cat: 'Screen', emoji: '📺', q: `?item wdt:P31 wd:Q5398426 ; wdt:P136 wd:Q170238 . ${sl(18)}`, max: 600 },
  { id: 'ghibli-films', title: 'Studio Ghibli movies', cat: 'Movies', emoji: '🍃', q: `?item wdt:P31 wd:Q11424 ; wdt:P272|wdt:P750|wdt:P1431 wd:Q182950 .` },
  { id: 'horror-films', title: 'Horror movies', cat: 'Movies', emoji: '👻', q: `?item wdt:P31 wd:Q11424 ; wdt:P136 wd:Q200092 . ${sl(30)}`, max: 600 },
  { id: 'animated-films', title: 'Animated movies', cat: 'Movies', emoji: '🎞️', q: `?item wdt:P31 wd:Q202866 . ${sl(30)}`, max: 700 },

  // Sports, tech, games
  { id: 'premier-league', title: 'Premier League clubs (ever)', cat: 'Sports', emoji: '🦁', q: league('Q9448', 'Q476028'), strip: / F\.?C\.?$/ },
  { id: 'la-liga', title: 'La Liga clubs (ever)', cat: 'Sports', emoji: '🇪🇸', q: league('Q324867', 'Q476028') },
  { id: 'serie-a', title: 'Serie A clubs (ever)', cat: 'Sports', emoji: '🇮🇹', q: league('Q15804', 'Q476028') },
  { id: 'bundesliga', title: 'Bundesliga clubs (ever)', cat: 'Sports', emoji: '🇩🇪', q: league('Q82595', 'Q476028') },
  { id: 'nhl-teams', title: 'NHL teams', cat: 'Sports', emoji: '🏒', q: `?item wdt:P118 wd:Q1215892 ; wdt:P31 wd:Q4498974 .` },
  { id: 'mlb-teams', title: 'MLB teams', cat: 'Sports', emoji: '⚾', q: `?item wdt:P118 wd:Q1163715 ; wdt:P31 wd:Q13027888 .` },
  { id: 'footballers', title: 'Famous footballers', cat: 'Sports', emoji: '⚽', q: `?item wdt:P106 wd:Q937857 . ${sl(70)}`, surname: true, max: 600 },
  { id: 'tennis', title: 'Tennis players', cat: 'Sports', emoji: '🎾', q: `?item wdt:P106 wd:Q10833314 . ${sl(45)}`, surname: true, max: 400 },
  { id: 'nba-players', title: 'NBA players', cat: 'Sports', emoji: '⛹️', q: `?item wdt:P106 wd:Q3665646 ; wdt:P118 wd:Q155223 . ${sl(35)}`, surname: true, max: 500 },
  { id: 'martial-arts', title: 'Martial arts', cat: 'Sports', emoji: '🥋', q: `${kindOf('Q11417')} ${sl(12)}` },
  { id: 'board-games', title: 'Board games', cat: 'Games', emoji: '🎲', q: `?item wdt:P31/wdt:P279? wd:Q131436 . ${sl(12)}`, max: 500 },
  { id: 'card-games', title: 'Card games', cat: 'Games', emoji: '🃏', q: `?item wdt:P31/wdt:P279? wd:Q142714 . ${sl(8)}`, max: 500 },
  { id: 'video-games', title: 'Video games', cat: 'Games', emoji: '👾', q: `?item wdt:P31 wd:Q7889 . ${sl(60)}`, max: 900 },
  { id: 'car-brands', title: 'Car brands', cat: 'Tech', emoji: '🚗', q: `${isA('Q786820', 'Q431289')} ?item wdt:P452 wd:Q190117 . ${sl(15)}`, max: 600 },
  { id: 'tech-companies', title: 'Tech companies', cat: 'Tech', emoji: '🏢', q: `?item wdt:P31/wdt:P279? wd:Q4830453 ; wdt:P452 ?ind . VALUES ?ind { wd:Q880371 wd:Q11661 wd:Q638608 wd:Q21129801 } ${sl(30)}`, max: 500 },
  { id: 'operating-systems', title: 'Operating systems', cat: 'Tech', emoji: '🖥️', q: `?item wdt:P31/wdt:P279? wd:Q9135 . ${sl(12)}`, max: 400 },
  { id: 'social-media', title: 'Websites & apps', cat: 'Tech', emoji: '📱', q: `${isA('Q35127', 'Q3220391', 'Q166142', 'Q620615')} ${sl(60)}`, max: 600 },
  { id: 'fonts', title: 'Fonts', cat: 'Tech', emoji: '🔤', q: `?item wdt:P31/wdt:P279? wd:Q17451 . ${sl(5)}`, max: 500 },
);

// Word-pattern topics, checked against an English word list.
const COMPOUND_ROOTS = [
  ['sun', '☀️'], ['moon', '🌙'], ['star', '⭐'], ['fire', '🔥'], ['water', '💧'], ['rain', '🌧️'], ['snow', '❄️'], ['light', '💡'],
  ['book', '📚'], ['foot', '🦶'], ['back', '🔙'], ['head', '🧠'], ['hand', '✋'], ['house', '🏠'], ['day', '📅'], ['air', '🎈'],
  ['sea', '🌊'], ['time', '⏳'], ['play', '🎲'], ['door', '🚪'], ['fish', '🐟'], ['bird', '🐦'], ['ball', '⚽'], ['man', '🧍'],
  ['land', '🗺️'], ['work', '🛠️'], ['bed', '🛏️'], ['board', '🛹'], ['boat', '⛵'], ['cake', '🎂'], ['car', '🚗'], ['cat', '🐱'],
  ['dog', '🐶'], ['egg', '🥚'], ['eye', '👁️'], ['fly', '🪰'], ['gold', '🥇'], ['hair', '💇'], ['heart', '❤️'], ['home', '🏡'],
  ['horse', '🐴'], ['ice', '🧊'], ['key', '🔑'], ['life', '🌱'], ['line', '📏'], ['mind', '💭'], ['mouth', '👄'], ['night', '🌃'],
  ['paper', '📄'], ['rail', '🚆'], ['road', '🛣️'], ['room', '🛋️'], ['salt', '🧂'], ['ship', '🚢'], ['side', '↔️'], ['sky', '🌌'],
  ['stone', '🪨'], ['storm', '⛈️'], ['table', '🍽️'], ['tooth', '🦷'], ['town', '🏘️'], ['tree', '🌳'], ['wind', '🌬️'], ['wood', '🪵'],
  ['word', '🔤'], ['world', '🌍'], ['yard', '🌿'], ['power', '⚡'], ['out', '🚪'], ['over', '🔝'], ['under', '⬇️'], ['up', '⬆️'],
  ['down', '⬇️'], ['black', '⚫'], ['blue', '🔵'], ['green', '🟢'], ['red', '🔴'], ['white', '⚪'], ['silver', '🥈'], ['honey', '🍯'],
  ['milk', '🥛'], ['pan', '🍳'], ['pot', '🍲'], ['ear', '👂'], ['arm', '💪'], ['bell', '🔔'], ['bath', '🛁'], ['bread', '🍞'],
  ['butter', '🧈'], ['cross', '✖️'], ['dream', '💤'], ['earth', '🌎'], ['field', '🌾'], ['flower', '🌸'], ['ground', '🟫'], ['hill', '⛰️'],
  ['house', '🏠'], ['jack', '🃏'], ['lady', '👒'], ['life', '🌱'], ['mail', '📮'], ['master', '🎓'], ['moon', '🌙'], ['net', '🥅'],
  ['pass', '🎫'], ['point', '👉'], ['school', '🏫'], ['shoe', '👟'], ['shop', '🛍️'], ['show', '🎪'], ['sound', '🔊'], ['spring', '🌼'],
  ['stick', '🦯'], ['street', '🚏'], ['sweet', '🍬'], ['tail', '🦊'], ['wall', '🧱'], ['war', '⚔️'], ['wheel', '🛞'], ['web', '🕸️'],
];
const compound = (x, emoji) => ({ id: 'compound-' + x, title: `Compound words with "${x}"`, cat: 'Words', emoji, compound: x });
const re = (id, title, emoji, re, minLen) => ({ id, title, cat: 'Words', emoji, re, minLen });
const seenRoots = new Set();
export const WORD_TOPICS = [
  ...COMPOUND_ROOTS.filter(([x]) => !seenRoots.has(x) && seenRoots.add(x)).map(([x, e]) => compound(x, e)),
  re('ends-ology', 'Words ending in "-ology"', '🔬', /ology$/),
  re('starts-astro', 'Words starting with "astro"', '🔭', /^astro/),
  re('ends-ship', 'Words ending in "-ship"', '🚀', /.{3}ship$/),
  re('double-oo', 'Words with a double "o"', '👀', /oo/),
  re('starts-qu', 'Words starting with "qu"', '❓', /^qu/),
  re('ends-ward', 'Words ending in "-ward"', '🧭', /ward$/),
  re('contains-zz', 'Words with "zz"', '🐝', /zz/),
  re('ends-tion', 'Words ending in "-tion"', '📝', /tion$/),
  re('ends-ness', 'Words ending in "-ness"', '😌', /.{3}ness$/),
  re('ends-less', 'Words ending in "-less"', '🫥', /.{3}less$/),
  re('ends-ful', 'Words ending in "-ful"', '🫙', /.{3}ful$/),
  re('ends-able', 'Words ending in "-able"', '👍', /.{3}able$/),
  re('ends-ism', 'Words ending in "-ism"', '🏛️', /.{3}ism$/),
  re('ends-ist', 'Words ending in "-ist"', '🧑‍🔬', /.{3}ist$/),
  re('ends-ight', 'Words ending in "-ight"', '🌙', /ight$/),
  re('ends-berry', 'Words ending in "berry"', '🫐', /berry$/),
  re('starts-un', 'Words starting with "un"', '🙅', /^un.{3}/),
  re('starts-re', 'Words starting with "re"', '🔁', /^re.{3}/),
  re('starts-super', 'Words starting with "super"', '🦸', /^super/),
  re('starts-micro', 'Words starting with "micro"', '🔬', /^micro/),
  re('starts-tele', 'Words starting with "tele"', '📡', /^tele/),
  re('starts-bio', 'Words starting with "bio"', '🧬', /^bio/),
  re('starts-auto', 'Words starting with "auto"', '🤖', /^auto/),
  re('starts-anti', 'Words starting with "anti"', '🛡️', /^anti/),
  re('starts-z', 'Words starting with "z"', '⚡', /^z/),
  re('contains-x', 'Words with an "x"', '❌', /x/),
  re('contains-q', 'Words with a "q"', '🔍', /q/),
  re('contains-j', 'Words with a "j"', '🕹️', /j/),
  re('all-vowels', 'Words with all five vowels', '🅰️', /^(?=.*a)(?=.*e)(?=.*i)(?=.*o)(?=.*u)/),
  re('palindromes', 'Palindromes', '🔄', /^(?:(.)(?:(.)(?:(.)(?:(.)(?:(.).?\5|.?)\4|.?)\3|.?)\2|.?)\1)$/, 3),
  re('double-double', 'Words with two double letters', '👯', /(.)\1.*(.)\2/),
  re('ends-phobia', 'Words ending in "-phobia"', '😱', /phobia$/),
  re('ends-saurus', 'Words ending in "-saur" or "-saurus"', '🦖', /saur(us)?$/),
];
