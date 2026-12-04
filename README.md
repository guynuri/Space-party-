# 🌟 Space Party

A multiplayer naming game in space for 1–12 players, each on their own phone.

Everyone gets a topic, like *Countries in Africa* or *Compound words with "sun"*. Players take turns naming something that fits. While you think, the little star in the middle swells up. If it goes **supernova** on your turn, you lose a ❤️.

## Rules

- **Turns go around the circle.** Each turn has a timer: 11 s by default, and the host can set anything from 3 to 30 s.
- **Wrong or repeated answers** don't count. Keep trying until the timer runs out.
- **Topic switch:** once someone loses a heart, the topic changes when the turn comes back around to them. It also changes after the host's max turns per topic (30 by default). The recap shows popular answers nobody said, plus one rare one.
- **Rarity points:** every answer has a rarity tier.

  | Tier | Points |
  |---|---|
  | Common | 1 |
  | Uncommon | 2 |
  | Rare | 3 |
  | Epic | 5 |
  | Legendary | 8 |

- **Fuel bar:** points fill your fuel bar. Each time it fills you get a bonus ❤️ (up to starting hearts + 2). The host picks the size: 20, 30 (default), 40 or 60 points.
- **Last critter floating wins.**

## Made for phones: the keyboard never covers the game

On iPhone, Safari normally keeps the page full height when the keyboard opens and scrolls it. That hides whatever sits behind the keyboard. Space Party handles it like this:

- The app is pinned to the **visual viewport** (`window.visualViewport`). The whole game (topic, players, star and input) resizes to fit the space above the keyboard.
- The input stays focused for the whole game, so the keyboard never drops and pops back between turns. You can type your next answer while waiting; it's sent when you press Enter on your turn.
- Tapping the arena doesn't take focus away from the input.
- Inputs use a 16 px+ font, so iOS never zooms in.

## Where the answers come from

`scripts/build-db.mjs` builds the answers from open data. `data/index.json` lists the topics, and each topic's answers are in their own file, `data/t/<topic>.json`. Only the host's phone downloads a topic, while its intro plays, and it builds the lookup in small slices so the screen never freezes.

- **Size:** 335 topics and about 1.9 million answers. 61 topics have over 10,000 answers (footballers, actors, films, rivers, fish…), capped at 30,000 per topic. Topics with a natural limit, such as US presidents or Pixar films, simply have all of them.
- **[Wikidata](https://www.wikidata.org)** (CC0) supplies the knowledge topics, queried through [QLever](https://qlever.dev), which handles huge result sets. Anything with a Wikipedia article in at least one language counts. An answer's rarity comes from how many Wikipedia language editions have an article on it: small topics split 30/30/20/15/5 % from Common to Legendary, and big ones shift towards Common (a 20,000-answer topic is 58/25/12/5 % Common to Epic). Legendary is only ever the 3 least-known answers of a topic. Wikidata's alternative names are accepted too, so "USA" counts for United States. For people, a surname on its own also counts. Israel has its own topics: Famous Israelis, and Israeli singers, actors, athletes and politicians.
- **Word topics** mix a few compound words with words containing a string ("air"), word endings ("-ology", "-itis"), beginnings ("tele-") and letter puzzles ("5-letter words starting with B"). About every 4th round is a word topic. They check answers against [word-list](https://github.com/sindresorhus/word-list) (MIT). Rarity comes from word frequency in [FrequencyWords](https://github.com/hermitdave/FrequencyWords) (CC-BY-SA 4.0).

**Autocorrect.** Answers are matched generously. The game tries these in order:

1. **Exact match:** capitals, accents, punctuation and a leading "the" are ignored.
2. **Plurals and nicknames:** "USA", "UK", "JFK", "Holland", and surnames like "Lincoln".
3. **Other languages:** each answer's name in 11 other languages, with Russian and Ukrainian written in Latin letters (Москва becomes "moskva"). So *moskva*, *München* and *Lisboa* all count. Every answer can also be typed in Hebrew, in any of its Hebrew names: *נועה קירל* and *Noa Kirel* both count.
4. **Sounds-alike spellings:** c/k, ph/f, w/v, z/s, double letters and silent h all count as the same sound. So *moscva* gets Moscow and *filipines* gets the Philippines.
5. **One distinctive word of a title or character name** (movies, characters, games, songs): "Endgame" gets Avengers: Endgame.
6. **Typos:** 1 typo allowed from 4 letters, 2 from 9, 3 from 14. Swapped letters count as one typo ("Frnace").

If a typo could match two answers, the more popular one wins. Word topics only forgive one typo, and only in words of 6+ letters.

**Adding topics:** add an entry to `scripts/topics.mjs`. Then run:

```sh
npm install
node scripts/build-db.mjs my-topic-id   # build one topic and print a sample
node scripts/build-db.mjs words         # rebuild just the word topics (no network)
node scripts/build-db.mjs               # build everything (cached in .cache/)
```

## Multiplayer

The game is a static site with no server of its own. Phones talk through **Supabase Realtime broadcast channels**. These only relay messages; no database tables are used and nothing is stored.

- The room creator's phone is the **host**. It runs the game rules and timer and sends the game state to everyone.
- If the host drops out, the next connected player takes over the room automatically.
- Set your own Supabase project URL and publishable key in `config.js`.

## Run locally

```sh
python3 -m http.server 8000
# open http://localhost:8000
# add ?local to play across tabs in one browser without Supabase (for testing)
```

`tests/play.mjs` is a Playwright smoke test. It plays a 3-player game at iPhone size, then shrinks the screen to keyboard-open height and checks that everything still fits:

```sh
node tests/play.mjs http://localhost:8000/ /tmp
```

## Deploy

Any static host works (GitHub Pages, Netlify, Vercel, Cloudflare Pages). There is no build step: just serve the folder. On iPhone, use **Share → Add to Home Screen** for a full-screen app.
