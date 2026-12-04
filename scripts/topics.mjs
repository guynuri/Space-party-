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

// Broad topics (tens of thousands of answers each)
const vals = ids => ids.map(c => 'wd:' + c).join(' ');
// people whose occupation is one of these, or a kind of one (singer-songwriter counts as singer, voice actor as actor)
const occ = (...ids) => `VALUES ?o { ${vals(ids)} } ?item wdt:P106/wdt:P279* ?o ; wdt:P31 wd:Q5 .`;
const anyOf = (...ids) => `VALUES ?c { ${vals(ids)} } ?item wdt:P31/wdt:P279* ?c .`;
const species = (...ids) => `VALUES ?c { ${vals(ids)} } ?item wdt:P105 wd:Q7432 ; wdt:P171* ?c .`;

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
  { id: 'islands-big', title: 'Islands', cat: 'Geography', emoji: '🏝️',
    q: `?item wdt:P31 wd:Q23442 .`, max: 400 },

  // ── Space & science ───────────────────────
  { id: 'constellations', title: 'Constellations', cat: 'Space', emoji: '✨', q: `?item wdt:P31 wd:Q8928 .`, max: 120 },
  { id: 'moons', title: 'Moons in our Solar System', cat: 'Space', emoji: '🌙',
    q: `?item wdt:P31/wdt:P279* wd:Q2537 ; wdt:P397 ?p . VALUES ?p { wd:Q2 wd:Q111 wd:Q319 wd:Q193 wd:Q324 wd:Q332 wd:Q339 }`, exclude: /^S\/|^\d/ },
  { id: 'elements', title: 'Chemical elements', cat: 'Science', emoji: '⚗️', q: `?item wdt:P31 wd:Q11344 ; wdt:P1086 ?z . FILTER(?z <= 118)`, minAlt: 4 },
  { id: 'astronauts', title: 'Astronauts & cosmonauts', cat: 'Space', emoji: '🧑‍🚀',
    q: `?item wdt:P106 wd:Q11631 ; wdt:P31 wd:Q5 .`, surname: true, max: 800 },
  { id: 'spacecraft', title: 'Space probes', cat: 'Space', emoji: '🛰️', q: `?item wdt:P31 wd:Q26529 .`, max: 300 },
  { id: 'dog-breeds', title: 'Dog breeds', cat: 'Animals', emoji: '🐕', q: `?item wdt:P31 wd:Q39367 .` },
  { id: 'cat-breeds', title: 'Cat breeds', cat: 'Animals', emoji: '🐈', q: `?item wdt:P31 wd:Q43577 .`, strip: / cat$/i },
  { id: 'horse-breeds', title: 'Horse breeds', cat: 'Animals', emoji: '🐎', q: `?item wdt:P31 wd:Q1160573 .`, max: 250 },
  { id: 'programming-languages', title: 'Programming languages', cat: 'Tech', emoji: '💻',
    q: `?item wdt:P31 wd:Q9143 .`, max: 400, minAlt: 2 },
  { id: 'currencies', title: 'Currencies', cat: 'World', emoji: '💰',
    q: `?item wdt:P31 wd:Q8142 . ?c wdt:P38 ?item ; wdt:P31 wd:Q3624078 .`, minAlt: 3 },
  { id: 'world-cities', title: 'Cities anywhere in the world', cat: 'Geography', emoji: '🌍', q: `?item wdt:P31/wdt:P279* wd:Q515 .` },
  { id: 'languages-all', title: 'Languages', cat: 'World', emoji: '💬', q: `?item wdt:P220 [] .`, strip: / language$/ },
  { id: 'languages', title: 'Languages (with 10M+ speakers)', cat: 'World', emoji: '🗣️',
    q: `?item wdt:P220 [] ; wdt:P1098 ?n . FILTER(?n > 10000000)`, strip: / language$/ },
  { id: 'instruments', title: 'Musical instruments', cat: 'Music', emoji: '🎺',
    q: `?item wdt:P279* wd:Q34379 . FILTER(?item != wd:Q34379)`, max: 400 },

  // ── People & history ──────────────────────
  { id: 'us-presidents', title: 'US presidents', cat: 'History', emoji: '🎩', q: `?item wdt:P39 wd:Q11696 ; wdt:P31 wd:Q5 .`, surname: true,
    fix: { 'John F. Kennedy': { aliases: ['jfk'] }, 'Franklin D. Roosevelt': { aliases: ['fdr'] }, 'Lyndon B. Johnson': { aliases: ['lbj'] } } },
  { id: 'roman-emperors', title: 'Roman emperors', cat: 'History', emoji: '🏺', q: `?item wdt:P39 wd:Q842606 .` },
  { id: 'greek-gods', title: 'Greek gods & goddesses', cat: 'Myth', emoji: '⚡', q: `?item wdt:P31 wd:Q22989102 .` },
  { id: 'norse-gods', title: 'Norse gods', cat: 'Myth', emoji: '🔨', q: `?item wdt:P31/wdt:P279* wd:Q16513881 .` },
  { id: 'egyptian-gods', title: 'Egyptian gods', cat: 'Myth', emoji: '🐫', q: `?item wdt:P31 wd:Q146083 .` },
  { id: 'nobel-physics', title: 'Nobel Prize in Physics winners', cat: 'Science', emoji: '🏅', q: `?item wdt:P166 wd:Q38104 .`, surname: true },
  { id: 'painters-famous', title: 'Famous painters', cat: 'Art', emoji: '🎨',
    q: `?item wdt:P106 wd:Q1028181 ; wdt:P31 wd:Q5 ; wdt:P135 [] .`, surname: true },
  { id: 'composers-classical', title: 'Classical composers', cat: 'Music', emoji: '🎼',
    q: `?item wdt:P106 wd:Q36834 ; wdt:P31 wd:Q5 ; wdt:P569 ?born . FILTER(YEAR(?born) < 1920) FILTER NOT EXISTS { VALUES ?o { wd:Q1028181 wd:Q33999 wd:Q1234713 wd:Q4964182 wd:Q82955 wd:Q1930187 } ?item wdt:P106 ?o }`, surname: true },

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
    q: `?item wdt:P31 wd:Q7889 ; wdt:P123 wd:Q8093 .` },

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
  // ── Israel ───────────────────────
  { id: 'israeli-singers', title: 'Israeli singers & musicians', cat: 'People', emoji: '🇮🇱', q: `${occ('Q177220', 'Q639669')} ?item wdt:P27 wd:Q801 .`, surname: true },
  { id: 'israeli-actors', title: 'Israeli actors & actresses', cat: 'People', emoji: '🎭', q: `${occ('Q33999')} ?item wdt:P27 wd:Q801 .`, surname: true },
  { id: 'israeli-athletes', title: 'Israeli athletes', cat: 'Sports', emoji: '🏅', q: `${occ('Q2066131')} ?item wdt:P27 wd:Q801 .`, surname: true },
  { id: 'israeli-politicians', title: 'Israeli politicians', cat: 'People', emoji: '🏛️', q: `${occ('Q82955')} ?item wdt:P27 wd:Q801 .`, surname: true },
  { id: 'israeli-people', title: 'Famous Israelis', cat: 'People', emoji: '✡️', q: `?item wdt:P27 wd:Q801 ; wdt:P31 wd:Q5 .`, surname: true },

  // ── Big, broad topics ───────────────────────
  { id: 'actors', title: 'Actors & actresses', cat: 'People', emoji: '🎬', q: occ('Q33999', 'Q10800557'), surname: true },
  { id: 'singers', title: 'Singers', cat: 'People', emoji: '🎤', q: occ('Q177220'), surname: true },
  { id: 'musicians', title: 'Musicians', cat: 'People', emoji: '🎸', q: occ('Q639669'), surname: true },
  { id: 'writers', title: 'Writers & authors', cat: 'People', emoji: '✒️', q: occ('Q36180'), surname: true },
  { id: 'poets', title: 'Poets', cat: 'People', emoji: '📜', q: occ('Q49757'), surname: true },
  { id: 'politicians', title: 'Politicians', cat: 'People', emoji: '🏛️', q: occ('Q82955'), surname: true },
  { id: 'scientists', title: 'Scientists', cat: 'People', emoji: '🔬', q: occ('Q169470', 'Q593644', 'Q170790', 'Q864503'), surname: true },
  { id: 'film-directors', title: 'Film directors', cat: 'People', emoji: '🎥', q: occ('Q2526255'), surname: true },
  { id: 'architects', title: 'Architects', cat: 'People', emoji: '📐', q: occ('Q42973'), surname: true },
  { id: 'comedians', title: 'Comedians', cat: 'People', emoji: '😂', q: occ('Q245068'), surname: true },
  { id: 'models', title: 'Models', cat: 'People', emoji: '💄', q: occ('Q4610556'), surname: true },
  { id: 'youtubers', title: 'YouTubers', cat: 'People', emoji: '▶️', q: occ('Q17125263') },
  { id: 'monarchs', title: 'Kings, queens & emperors', cat: 'People', emoji: '👑', q: occ('Q116') },
  { id: 'basketball-players', title: 'Basketball players', cat: 'Sports', emoji: '🏀', q: occ('Q3665646'), surname: true },
  { id: 'baseball-players', title: 'Baseball players', cat: 'Sports', emoji: '⚾', q: occ('Q10871364'), surname: true },
  { id: 'nfl-players', title: 'American football players', cat: 'Sports', emoji: '🏈', q: occ('Q19204627'), surname: true },
  { id: 'hockey-players', title: 'Ice hockey players', cat: 'Sports', emoji: '🏒', q: occ('Q11774891'), surname: true },
  { id: 'cricketers', title: 'Cricketers', cat: 'Sports', emoji: '🏏', q: occ('Q12299841'), surname: true },
  { id: 'cyclists', title: 'Cyclists', cat: 'Sports', emoji: '🚴', q: occ('Q2309784'), surname: true },
  { id: 'chess-players', title: 'Chess players', cat: 'Sports', emoji: '♟️', q: occ('Q10873124'), surname: true },
  { id: 'boxers', title: 'Boxers', cat: 'Sports', emoji: '🥊', q: occ('Q11338576'), surname: true },
  { id: 'golfers', title: 'Golfers', cat: 'Sports', emoji: '⛳', q: occ('Q11303721'), surname: true },
  { id: 'racing-drivers', title: 'Racing drivers', cat: 'Sports', emoji: '🏎️', q: occ('Q378622'), surname: true },
  { id: 'swimmers', title: 'Swimmers', cat: 'Sports', emoji: '🏊', q: occ('Q10843402'), surname: true },
  { id: 'track-athletes', title: 'Track & field athletes', cat: 'Sports', emoji: '🏃', q: `?item wdt:P106 wd:Q11513337 ; wdt:P31 wd:Q5 .`, surname: true }, // exact: its sub-occupations include mountaineers
  { id: 'football-clubs', title: 'Football (soccer) clubs', cat: 'Sports', emoji: '🥅', q: `?item wdt:P31 wd:Q476028 .` },
  { id: 'all-sports', title: 'Sports', cat: 'Sports', emoji: '🏅', q: anyOf('Q349'), exclude: /\d{4}|championship|tournament|league|cup$/i },
  { id: 'films-all', title: 'Movies (any film)', cat: 'Movies', emoji: '🍿', q: `?item wdt:P31 wd:Q11424 .` },
  { id: 'tv-series', title: 'TV series', cat: 'Screen', emoji: '📺', q: `?item wdt:P31/wdt:P279* wd:Q5398426 .` },
  { id: 'albums', title: 'Music albums', cat: 'Music', emoji: '💿', q: `?item wdt:P31 wd:Q482994 .` },
  { id: 'songs-all', title: 'Songs', cat: 'Music', emoji: '🎵', q: `VALUES ?c { wd:Q7366 wd:Q134556 } ?item wdt:P31 ?c .` },
  { id: 'bands', title: 'Bands & music groups', cat: 'Music', emoji: '🎸', q: anyOf('Q215380') },
  { id: 'novels', title: 'Novels', cat: 'Books', emoji: '📖', q: `?item wdt:P7937|wdt:P136|wdt:P31 wd:Q8261 .` },
  { id: 'plays', title: 'Plays', cat: 'Books', emoji: '🎭', q: `?item wdt:P7937|wdt:P136|wdt:P31 wd:Q25379 .` },
  { id: 'comic-characters', title: 'Comic book characters', cat: 'Characters', emoji: '💥', q: anyOf('Q1114461') },
  { id: 'fictional-characters', title: 'Fictional characters', cat: 'Characters', emoji: '🧙', q: anyOf('Q95074') },
  { id: 'companies', title: 'Companies', cat: 'World', emoji: '🏢', q: anyOf('Q4830453') },
  { id: 'brands', title: 'Brands', cat: 'World', emoji: '🏷️', q: anyOf('Q431289') },
  { id: 'universities', title: 'Universities', cat: 'World', emoji: '🎓', q: anyOf('Q3918') },
  { id: 'museums', title: 'Museums', cat: 'Travel', emoji: '🏛️', q: anyOf('Q33506') },
  { id: 'castles', title: 'Castles', cat: 'Travel', emoji: '🏰', q: anyOf('Q23413') },
  { id: 'bridges', title: 'Bridges', cat: 'Travel', emoji: '🌉', q: anyOf('Q12280') },
  { id: 'stadiums', title: 'Stadiums', cat: 'Sports', emoji: '🏟️', q: anyOf('Q483110') },
  { id: 'wars-battles', title: 'Wars & battles', cat: 'History', emoji: '⚔️', q: anyOf('Q198', 'Q178561') },
  { id: 'deities', title: 'Gods & goddesses (any religion)', cat: 'Myth', emoji: '⚡', q: anyOf('Q178885') },
  { id: 'mythical-creatures', title: 'Mythical creatures', cat: 'Myth', emoji: '🐉', q: anyOf('Q2239243') },
  { id: 'diseases', title: 'Diseases', cat: 'Science', emoji: '🦠', q: anyOf('Q12136') },
  { id: 'medications', title: 'Medicines & drugs', cat: 'Science', emoji: '💊', q: anyOf('Q12140') },
  { id: 'car-models', title: 'Car models', cat: 'Tech', emoji: '🚙', q: anyOf('Q3231690') },
  { id: 'dishes', title: 'Dishes & foods', cat: 'Food', emoji: '🍲', q: anyOf('Q746549') },
  { id: 'fish', title: 'Fish', cat: 'Animals', emoji: '🐟', q: species('Q127282', 'Q25371'), taxa: true },
  { id: 'insects', title: 'Insects & bugs', cat: 'Animals', emoji: '🐞', q: species('Q1390'), taxa: true },
  { id: 'reptiles', title: 'Reptiles', cat: 'Animals', emoji: '🦎', q: species('Q122422', 'Q223044', 'Q25363'), taxa: true },
  { id: 'dinosaurs', title: 'Dinosaurs', cat: 'Animals', emoji: '🦕', q: `?item wdt:P105 wd:Q34740 ; wdt:P171* wd:Q430 . FILTER NOT EXISTS { ?item wdt:P171* wd:Q5113 }` },
  { id: 'stars', title: 'Stars (the space kind)', cat: 'Space', emoji: '🌟', q: anyOf('Q523'), exclude: /\d|^[A-Z]{2,}\b/ },
];

// ── more knowledge topics ──
// towns of 1,000+ people: settlements, plus municipalities (French communes, Italian comuni and Brazilian municipios are typed that way)
const citiesIn = country => `{ ?item wdt:P31/wdt:P279* wd:Q486972 } UNION { ?item wdt:P31/wdt:P279* wd:Q15284 }
  ?item wdt:P17 wd:${country} ; wdt:P1082 ?pop . FILTER(?pop >= 1000)`;
const CITY_JUNK = /politan area|metropolis|urban unit|urban area|neighbou?rhood|district|agglomeration|conurbation|region$/i;
const sl = () => ''; // popularity cut-offs are gone: every item with a Wikipedia article counts (the build keeps up to 30k)
const isA = (...cls) => `VALUES ?c { ${cls.map(c => 'wd:' + c).join(' ')} } ?item wdt:P31 ?c .`;
const kindOf = (...cls) => `VALUES ?c { ${cls.map(c => 'wd:' + c).join(' ')} } ?item wdt:P31|wdt:P279 ?c .`;
const held = office => `?item wdt:P39 wd:${office} ; wdt:P31 wd:Q5 .`;
const won = award => `?item wdt:P166 wd:${award} .`;
const by = (author, cls = 'Q7725634') => `?item wdt:P50 wd:${author} ; wdt:P31/wdt:P279? wd:${cls} .`;
const league = (lg, cls) => `?item wdt:P118 wd:${lg} ; wdt:P31 wd:${cls} .`;

TOPICS.push(
  // Geography
  { id: 'cities-us', title: 'US cities & towns', cat: 'Geography', emoji: '🗽', q: citiesIn('Q30'), exclude: CITY_JUNK, strip: /, .*$/ },
  { id: 'cities-uk', title: 'UK cities & towns', cat: 'Geography', emoji: '💂', q: citiesIn('Q145'), exclude: CITY_JUNK },
  { id: 'cities-germany', title: 'German cities & towns', cat: 'Geography', emoji: '🥨', q: citiesIn('Q183'), exclude: CITY_JUNK },
  { id: 'cities-france', title: 'French cities & towns', cat: 'Geography', emoji: '🥐', q: citiesIn('Q142'), exclude: CITY_JUNK },
  { id: 'cities-italy', title: 'Italian cities & towns', cat: 'Geography', emoji: '🍕', q: citiesIn('Q38'), exclude: CITY_JUNK },
  { id: 'cities-spain', title: 'Spanish cities & towns', cat: 'Geography', emoji: '💃', q: citiesIn('Q29'), exclude: CITY_JUNK },
  { id: 'cities-japan', title: 'Japanese cities & towns', cat: 'Geography', emoji: '🗼', q: citiesIn('Q17'), exclude: CITY_JUNK },
  { id: 'cities-india', title: 'Indian cities & towns', cat: 'Geography', emoji: '🛺', q: citiesIn('Q668'), exclude: CITY_JUNK },
  { id: 'cities-brazil', title: 'Brazilian cities & towns', cat: 'Geography', emoji: '🇧🇷', q: citiesIn('Q155'), exclude: CITY_JUNK },
  { id: 'cities-canada', title: 'Canadian cities & towns', cat: 'Geography', emoji: '🍁', q: citiesIn('Q16'), exclude: CITY_JUNK },
  { id: 'cities-australia', title: 'Australian cities & towns', cat: 'Geography', emoji: '🦘', q: citiesIn('Q408'), exclude: CITY_JUNK },
  { id: 'cities-israel', title: 'Israeli cities & towns', cat: 'Geography', emoji: '🇮🇱', q: citiesIn('Q801'), exclude: CITY_JUNK },
  { id: 'us-state-capitals', title: 'US state capitals', cat: 'Geography', emoji: '🏛️', q: `?st wdt:P31 wd:Q35657 ; wdt:P36 ?item .` },
  { id: 'rivers', title: 'Rivers', cat: 'Geography', emoji: '🏞️', q: `?item wdt:P31 wd:Q4022 .`, strip: / River$/, max: 700 },
  { id: 'mountains', title: 'Mountains', cat: 'Geography', emoji: '🏔️', q: `?item wdt:P31 wd:Q8502 .`, strip: /^Mount /, max: 600 },
  { id: 'volcanoes', title: 'Volcanoes', cat: 'Geography', emoji: '🌋', q: `${isA('Q8072', 'Q169358', 'Q212057')}`, strip: /^Mount /, max: 500 },
  { id: 'lakes', title: 'Lakes', cat: 'Geography', emoji: '🛶', q: `?item wdt:P31 wd:Q23397 .`, strip: /^Lake /, max: 500 },
  { id: 'seas', title: 'Seas & oceans', cat: 'Geography', emoji: '🌊', q: isA('Q165', 'Q9430', 'Q37901') },
  { id: 'deserts', title: 'Deserts', cat: 'Geography', emoji: '🐪', q: isA('Q8514') },
  { id: 'india-states', title: 'States of India', cat: 'Geography', emoji: '🐘', q: `wd:Q668 wdt:P150 ?item .` },
  { id: 'brazil-states', title: 'States of Brazil', cat: 'Geography', emoji: '⚽', q: `wd:Q155 wdt:P150 ?item .` },
  { id: 'germany-states', title: 'German states', cat: 'Geography', emoji: '🍺', q: isA('Q1221156') },
  { id: 'italy-regions', title: 'Regions of Italy', cat: 'Geography', emoji: '🍝', q: isA('Q16110') },
  { id: 'spain-communities', title: 'Regions of Spain', cat: 'Geography', emoji: '🥘', q: isA('Q10742') },
  { id: 'airports-big', title: 'Major airports', cat: 'Travel', emoji: '✈️', q: `?item wdt:P31/wdt:P279? wd:Q644371 .`, strip: / (International )?Airport$/ },
  { id: 'airlines', title: 'Airlines', cat: 'Travel', emoji: '🛫', q: `?item wdt:P31 wd:Q46970 . ${sl(15)}`, max: 600 },

  // Space & nature
  { id: 'asteroids', title: 'Asteroids & dwarf planets', cat: 'Space', emoji: '☄️', q: `${isA('Q3863', 'Q2133', 'Q1022867', 'Q217526')} ${sl(25)}`, strip: /^\d+ / },
  { id: 'exoplanets', title: 'Exoplanets', cat: 'Space', emoji: '🪐', q: `?item wdt:P31 wd:Q44559 . ${sl(12)}` },
  { id: 'rockets', title: 'Rockets & launch vehicles', cat: 'Space', emoji: '🚀', q: `?item wdt:P31/wdt:P279? wd:Q697175 . ${sl(8)}` },
  { id: 'birds', title: 'Birds', cat: 'Animals', emoji: '🐦', q: `?item wdt:P105 wd:Q7432 . ?item wdt:P171* wd:Q5113 .`, max: 700, taxa: true },
  { id: 'mammals', title: 'Mammals', cat: 'Animals', emoji: '🦁', q: `?item wdt:P105 wd:Q7432 . ?item wdt:P171* wd:Q7377 .`, max: 700, taxa: true, exclude: /^(Neanderthal|Homo erectus|Homo habilis|Poponejo)$/ },
  { id: 'fruits', title: 'Fruits', cat: 'Food', emoji: '🍓', q: `${kindOf('Q3314483', 'Q1364')} ${sl(15)}`, max: 400, taxa: true, exclude: /^(plum tree|Citrus|Ribes|Ananas|dried fruit|berry|accessory fruit|multiple fruit|aggregate fruit|tropical fruit|nut|peanut|peppercorn|chili pepper|gourd)$/ },
  { id: 'vegetables', title: 'Vegetables', cat: 'Food', emoji: '🥕', q: `${kindOf('Q11004')} ${sl(12)}`, max: 400, taxa: true, exclude: /^(root vegetable|leaf vegetable|sprouting|pickle|Flavr Savr|kombu|melon|pomato|Camellia sinensis|Cucurbita pepo subsp\. pepo)$/ },
  { id: 'cheeses', title: 'Cheeses', cat: 'Food', emoji: '🧀', q: `${kindOf('Q10943')} ${sl(6)}`, strip: / cheese$/i },
  { id: 'pasta', title: 'Pasta shapes', cat: 'Food', emoji: '🍝', q: `${kindOf('Q178')} ${sl(4)}` },
  { id: 'cocktails', title: 'Cocktails', cat: 'Food', emoji: '🍸', q: `${kindOf('Q134768')} ${sl(6)}` },
  { id: 'breads', title: 'Breads', cat: 'Food', emoji: '🥖', q: `${kindOf('Q7802')} ${sl(8)}` },
  { id: 'desserts', title: 'Desserts & sweets', cat: 'Food', emoji: '🍰', q: `${kindOf('Q182940', 'Q13266')} ${sl(10)}`, max: 500 },
  { id: 'spices', title: 'Herbs & spices', cat: 'Food', emoji: '🌶️', q: `${kindOf('Q42527', 'Q207123')} ${sl(15)}`, taxa: true, exclude: /^(medicinal plant|aromatic plant|spice mix|culinary herb|Centaurea cyanus|Alkanna tinctoria|Aleurites moluccanus|chili oil|celery)$/ },

  // Culture
  { id: 'uk-pms', title: 'UK prime ministers', cat: 'History', emoji: '🇬🇧', q: held('Q14211'), surname: true },
  { id: 'us-vps', title: 'US vice presidents', cat: 'History', emoji: '🦅', q: held('Q11699'), surname: true },
  { id: 'popes', title: 'Popes', cat: 'History', emoji: '⛪', q: held('Q19546'), max: 300 },
  { id: 'greek-philosophers', title: 'Ancient philosophers', cat: 'History', emoji: '🏛️', q: `?item wdt:P106 wd:Q4964182 ; wdt:P569 ?b . FILTER(YEAR(?b) < 500) ${sl(25)}` },
  { id: 'nobel-literature', title: 'Nobel Prize in Literature winners', cat: 'Books', emoji: '📖', q: won('Q37922'), surname: true },
  { id: 'nobel-peace', title: 'Nobel Peace Prize winners', cat: 'History', emoji: '🕊️', q: won('Q35637'), surname: true },
  { id: 'best-actor', title: 'Best Actor Oscar winners', cat: 'Movies', emoji: '🎭', q: `${won('Q103916')} ?item wdt:P31 wd:Q5 .`, surname: true },
  { id: 'best-actress', title: 'Best Actress Oscar winners', cat: 'Movies', emoji: '💃', q: `${won('Q103618')} ?item wdt:P31 wd:Q5 .`, surname: true },
  { id: 'shakespeare', title: 'Shakespeare plays & poems', cat: 'Books', emoji: '🪶', q: `?item wdt:P50 wd:Q692 . ${sl(25)}` },
  { id: 'dickens', title: 'Charles Dickens books', cat: 'Books', emoji: '🎩', q: by('Q5686') },
  { id: 'agatha-christie', title: 'Agatha Christie books', cat: 'Books', emoji: '🔍', q: by('Q35064') },
  { id: 'stephen-king', title: 'Stephen King books', cat: 'Books', emoji: '🎈', q: by('Q39829') },
  { id: 'rock-bands', title: 'Rock bands', cat: 'Music', emoji: '🤘', q: `?item wdt:P31 wd:Q5741069 . ${sl(45)}`, max: 600 },
  { id: 'rappers', title: 'Rappers', cat: 'Music', emoji: '🎤', q: `?item wdt:P106 wd:Q2252262 . ${sl(45)}`, surname: false, max: 600, exclude: /^(IShowSpeed|Joaquin Phoenix|Zohran Mamdani|Idris Elba|Kesha|Lisa|Gwen Stefani|Memphis Depay|Carmen Electra|George Floyd|Awkwafina|Ranveer Singh|Andy Samberg|Mike Epps|Jesé Rodríguez|DJ BoBo|Anthony Kiedis|Tyrese Gibson|Janelle Monáe|Nemo|Hyuna|Falco|Becky G)$/ },
  { id: 'pop-singers', title: 'Pop singers', cat: 'Music', emoji: '🎙️', q: `?item wdt:P106/wdt:P279* wd:Q177220 ; wdt:P136/wdt:P279* wd:Q37073 . ${sl(55)}`, max: 600, exclude: /^(Scarlett Johansson|Charlotte Rampling|Fred Astaire|Brie Larson|Ryan Gosling|Carlos Alazraqui|Jerry Lewis|Hugh Laurie|Kiefer Sutherland|Anna Kendrick|Debbie Reynolds|Lindsay Lohan|Priyanka Chopra|Emmy Rossum|Jamie Foxx|Kanye West|Drake|Kendrick Lamar|Yoko Ono|Leonard Cohen|Bing Crosby|Dean Martin|Judy Garland|Doris Day)$/ },
  { id: 'beatles-albums', title: 'Beatles albums', cat: 'Music', emoji: '💿', q: `?item wdt:P175 wd:Q1299 ; wdt:P31/wdt:P279? wd:Q482994 .` },
  { id: 'operas', title: 'Operas', cat: 'Music', emoji: '🎻', q: `?item wdt:P136|wdt:P31 wd:Q1344 ; wdt:P86 ?comp . ${sl(18)}`, max: 500 },
  { id: 'paintings', title: 'Famous paintings', cat: 'Art', emoji: '🖼️', q: `?item wdt:P31 wd:Q3305213 . ${sl(25)}`, max: 600 },
  { id: 'anime', title: 'Anime series', cat: 'Screen', emoji: '🍥', q: `${isA('Q63952888', 'Q1107')} ${sl(25)}`, max: 600 },
  { id: 'sitcoms', title: 'Sitcoms', cat: 'Screen', emoji: '📺', q: `?item wdt:P31 wd:Q5398426 ; wdt:P136 wd:Q170238 . ${sl(18)}`, max: 600 },
  { id: 'ghibli-films', title: 'Studio Ghibli movies', cat: 'Movies', emoji: '🍃', q: `?item wdt:P272 wd:Q182950 ; wdt:P31/wdt:P279* wd:Q11424 . ${sl(12)}`, exclude: /Ghost in the Shell/ },
  { id: 'horror-films', title: 'Horror movies', cat: 'Movies', emoji: '👻', q: `?item wdt:P31 wd:Q11424 ; wdt:P136 wd:Q200092 . ${sl(30)}`, max: 600 },
  { id: 'animated-films', title: 'Animated movies', cat: 'Movies', emoji: '🎞️', q: `?item wdt:P31 wd:Q202866 . ${sl(30)}`, max: 700 },

  // Sports, tech, games
  { id: 'premier-league', title: 'Premier League clubs (ever)', cat: 'Sports', emoji: '🦁', q: league('Q9448', 'Q476028'), strip: / F\.?C\.?$/ },
  { id: 'la-liga', title: 'La Liga clubs (ever)', cat: 'Sports', emoji: '🇪🇸', q: league('Q324867', 'Q476028') },
  { id: 'serie-a', title: 'Serie A clubs (ever)', cat: 'Sports', emoji: '🇮🇹', q: league('Q15804', 'Q476028') },
  { id: 'bundesliga', title: 'Bundesliga clubs (ever)', cat: 'Sports', emoji: '🇩🇪', q: league('Q82595', 'Q476028') },
  { id: 'nhl-teams', title: 'NHL teams', cat: 'Sports', emoji: '🏒', q: `?item wdt:P118 wd:Q1215892 ; wdt:P31 wd:Q4498974 .` },
  { id: 'mlb-teams', title: 'MLB teams', cat: 'Sports', emoji: '⚾', q: `?item wdt:P118 wd:Q1163715 ; wdt:P31 wd:Q13027888 .` },
  { id: 'footballers', title: 'Famous footballers', cat: 'Sports', emoji: '⚽', q: `?item wdt:P106 wd:Q937857 . ${sl(70)}`, surname: true, max: 600, exclude: /^(Albert Camus|Niels Bohr|Sean Connery|Viktor Orbán|Elie Wiesel|Jason Statham|Javier Milei|Julio Iglesias|Ahmad ibn Billah|Boyko Borissov|Edvard Beneš)$/ },
  { id: 'tennis', title: 'Tennis players', cat: 'Sports', emoji: '🎾', q: `?item wdt:P106 wd:Q10833314 . ${sl(45)}`, surname: true, max: 400, exclude: /^(George VI|Diego Forlán|Paolo Maldini|Gustaf V of Sweden|Paul-Henri Spaak|Pompeu Fabra|Redfoo|Babe Didrikson Zaharias)$/ },
  { id: 'nba-players', title: 'NBA players', cat: 'Sports', emoji: '⛹️', q: `?item wdt:P106 wd:Q3665646 ; wdt:P118 wd:Q155223 . ${sl(35)}`, surname: true, max: 500 },
  { id: 'martial-arts', title: 'Martial arts', cat: 'Sports', emoji: '🥋', q: `${kindOf('Q11417')} ${sl(12)}` },
  { id: 'board-games', title: 'Board games', cat: 'Games', emoji: '🎲', q: `?item wdt:P31/wdt:P279? wd:Q131436 . ${sl(12)}`, max: 500 },
  { id: 'card-games', title: 'Card games', cat: 'Games', emoji: '🃏', q: `?item wdt:P31/wdt:P279? wd:Q142714 . ${sl(8)}`, max: 500 },
  { id: 'video-games', title: 'Video games', cat: 'Games', emoji: '👾', q: `?item wdt:P31 wd:Q7889 . ${sl(30)}`, max: 900 },
  { id: 'car-brands', title: 'Car brands', cat: 'Tech', emoji: '🚗', q: `${isA('Q786820', 'Q431289')} ?item wdt:P452 wd:Q190117 . ${sl(15)}`, max: 600 },
  { id: 'tech-companies', title: 'Tech companies', cat: 'Tech', emoji: '🏢', q: `?item wdt:P31/wdt:P279? wd:Q4830453 ; wdt:P452 ?ind . VALUES ?ind { wd:Q880371 wd:Q11661 wd:Q638608 wd:Q21129801 } ${sl(30)}`, max: 500 },
  { id: 'operating-systems', title: 'Operating systems', cat: 'Tech', emoji: '🖥️', q: `?item wdt:P31/wdt:P279? wd:Q9135 . ${sl(12)}`, max: 400 },
);

// Word-pattern topics, checked against an English word list.
const COMPOUND_ROOTS = [
  ['sun', '☀️'], ['moon', '🌙'], ['star', '⭐'], ['fire', '🔥'], ['water', '💧'], ['rain', '🌧️'], ['snow', '❄️'], ['light', '💡'],
  ['book', '📚'], ['foot', '🦶'], ['back', '🔙'], ['head', '🧠'], ['hand', '✋'], ['house', '🏠'], ['day', '📅'], ['air', '🎈'],
  ['sea', '🌊'], ['time', '⏳'], ['play', '🎲'], ['door', '🚪'], ['fish', '🐟'], ['bird', '🐦'], ['ball', '⚽'], ['man', '🧍'],
  ['land', '🗺️'], ['work', '🛠️'], ['bed', '🛏️'], ['board', '🛹'], ['boat', '⛵'], ['cake', '🎂'], ['car', '🚗'], ['cat', '🐱'],
  ['dog', '🐶'], ['egg', '🥚'], ['eye', '👁️'], ['fly', '🪰'], ['gold', '🥇'], ['hair', '💇'], ['heart', '❤️'], ['home', '🏡'],
  ['horse', '🐴'], ['ice', '🧊'], ['key', '🔑'], ['life', '🌱'], ['line', '📏'], ['mouth', '👄'], ['night', '🌃'],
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
const KEEP_COMPOUNDS = new Set(['sun', 'moon', 'star', 'fire', 'water', 'rain', 'snow', 'book', 'foot', 'hand', 'house', 'sea', 'fish', 'light']);
const CONTAINS = [['air', '💨'], ['ear', '👂'], ['ant', '🐜'], ['cat', '🐱'], ['dog', '🐶'], ['pen', '🖊️'], ['ice', '🧊'], ['eat', '🍽️'],
  ['art', '🎨'], ['old', '👴'], ['war', '⚔️'], ['car', '🚗'], ['bar', '🍸'], ['pot', '🍯'], ['ink', '🖋️'], ['hat', '🎩'], ['owl', '🦉'],
  ['rat', '🐀'], ['pie', '🥧'], ['ten', '🔟'], ['one', '1️⃣'], ['pin', '📌'], ['ape', '🦍'], ['cow', '🐄'], ['hen', '🐔'], ['bee', '🐝'],
  ['egg', '🥚'], ['age', '⏳'], ['end', '🔚'], ['tea', '🍵'], ['ham', '🍖'], ['net', '🥅'], ['lie', '🤥'], ['love', '❤️']];
const SUFFIXES = [
  ['itis', 'Illnesses ending in "-itis"', '🤒'], ['graphy', 'Words ending in "-graphy"', '✍️'], ['scope', 'Words ending in "-scope"', '🔭'],
  ['meter', 'Words ending in "-meter"', '📐'], ['cracy', 'Kinds of rule ending in "-cracy"', '👑'], ['phile', 'Words ending in "-phile"', '😍'],
  ['osis', 'Words ending in "-osis"', '🧪'], ['ectomy', 'Surgeries ending in "-ectomy"', '🩺'], ['ware', 'Words ending in "-ware"', '💾'],
  ['some', 'Words ending in "-some"', '🤝'], ['hood', 'Words ending in "-hood"', '🏘️'], ['dom', 'Words ending in "-dom"', '🏰'],
  ['proof', 'Words ending in "-proof"', '🛡️'], ['wise', 'Words ending in "-wise"', '🦉'], ['ling', 'Words ending in "-ling"', '🐣'],
  ['ette', 'Words ending in "-ette"', '💃'], ['ium', 'Words ending in "-ium"', '⚗️'], ['nomy', 'Words ending in "-nomy"', '📚'],
  ['naut', 'Words ending in "-naut"', '👩‍🚀'], ['logist', 'Experts ending in "-logist"', '🧑‍🔬'], ['ment', 'Words ending in "-ment"', '📜'],
  ['ous', 'Words ending in "-ous"', '✨'], ['ive', 'Words ending in "-ive"', '🏃'], ['ify', 'Words ending in "-ify"', '🔧'],
  ['ize', 'Words ending in "-ize"', '🔨'], ['ible', 'Words ending in "-ible"', '👌'], ['ology', 'Words ending in "-ology"', '🔬']];
const PREFIXES = [['inter', '🔗'], ['trans', '🔀'], ['photo', '📷'], ['hyper', '⚡'], ['multi', '🔢'], ['mis', '🙈'], ['post', '📮'],
  ['pre', '⏮️'], ['sub', '🚇'], ['semi', '🌓'], ['mega', '📢'], ['geo', '🌍'], ['hydro', '💧'], ['thermo', '🌡️'], ['neuro', '🧠'],
  ['psych', '🧘'], ['aero', '✈️'], ['poly', '🔷'], ['mono', '1️⃣'], ['tri', '🔺'], ['over', '🔝'], ['under', '⬇️'], ['out', '🚪'], ['dis', '👎']];
const LENGTH_START = [[5, 'b', '🅱️'], [4, 's', '🐍'], [6, 'p', '🅿️'], [7, 'c', '©️'], [5, 't', '🌮'], [6, 'm', 'Ⓜ️'], [3, 'a', '🅰️'], [8, 'r', '®️']];
const compound = (x, emoji) => ({ id: 'compound-' + x, title: `Compound words with "${x}"`, cat: 'Words', emoji, compound: x });
const re = (id, title, emoji, re, minLen) => ({ id, title, cat: 'Words', emoji, re, minLen });
const seenRoots = new Set();
export const WORD_TOPICS = [
  // only a handful of compound-word topics, so they don't crowd out everything else
  ...COMPOUND_ROOTS.filter(([x]) => KEEP_COMPOUNDS.has(x) && !seenRoots.has(x) && seenRoots.add(x)).map(([x, e]) => compound(x, e)),
  // words with a string of letters anywhere in them: chair, repair, fairy…
  ...CONTAINS.map(([x, e]) => re('contains-' + x, `Words containing "${x}"`, e, new RegExp('.' + x + '|' + x + '.'))),
  // word endings that make families of words
  ...SUFFIXES.map(([x, title, e]) => re('ends-' + x, title, e, new RegExp('.{2}' + x + '$'))),
  ...PREFIXES.map(([x, e]) => re('starts-' + x, `Words starting with "${x}"`, e, new RegExp('^' + x + '.{2}'))),
  // letter puzzles
  ...LENGTH_START.map(([n, l, e]) => re(`len${n}-${l}`, `${n}-letter words starting with "${l.toUpperCase()}"`, e, new RegExp(`^${l}[a-z]{${n - 1}}$`), n)),
  re('same-first-last', 'Words that start and end with the same letter', '🔁', /^(.).{2,}\1$/),
  re('no-e', 'Words with no "e" (6+ letters)', '🚫', /^[^e]{6,}$/, 6),
  re('silent-k', 'Words starting with a silent "kn"', '🤫', /^kn/),
  re('ends-mb', 'Words ending in a silent "b" (-mb)', '🐑', /mb$/),
  re('contains-ough', 'Words with "ough"', '🤔', /ough/),
  re('contains-ph', 'Words with "ph"', '📞', /ph/),
  re('three-e', 'Words with three or more "e"s', '👁️', /e.*e.*e/),
  re('ends-x', 'Words ending in "x"', '❎', /x$/),
  re('starts-x', 'Words starting with "x"', '🩻', /^x/),
  re('double-l', 'Words with a double "l"', '🦙', /ll/),
  re('double-s', 'Words with a double "s"', '🐍', /ss/),
  re('long-words', 'Words with 12 or more letters', '📏', /^.{12,}$/, 12),
  re('ends-ique', 'Words ending in "-ique" or "-esque"', '🎨', /(ique|esque)$/),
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
