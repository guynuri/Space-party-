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

`data/topics.json` is built from open data by `scripts/build-db.mjs`:

- **Size:** about 275 topics and 80,000+ answers; most topics have 100+ accepted answers, and word topics have hundreds or thousands.
- **[Wikidata](https://www.wikidata.org)** (CC0) supplies the knowledge topics: countries, capitals, Pokémon, constellations, Pixar films, US presidents and more. An answer's rarity comes from how many Wikipedia language editions have an article on it: the most-covered 30 % are *Common* and the least-covered 5 % are *Legendary*. Wikidata's alternative names are accepted too, so "USA" counts for United States. For people, a surname on its own also counts.
- **Word topics** check answers against [word-list](https://github.com/sindresorhus/word-list) (MIT). Rarity comes from word frequency in [FrequencyWords](https://github.com/hermitdave/FrequencyWords) (CC-BY-SA 4.0).

**Autocorrect.** Answers are matched generously. The game tries these in order:

1. **Exact match:** capitals, accents, punctuation and a leading "the" are ignored.
2. **Plurals and nicknames:** "USA", "UK", "JFK", "Holland", and surnames like "Lincoln".
3. **Other languages:** each answer's name in 11 other languages, with Russian and Ukrainian written in Latin letters (Москва becomes "moskva"). So *moskva*, *München* and *Lisboa* all count.
4. **Sounds-alike spellings:** c/k, ph/f, w/v, z/s, double letters and silent h all count as the same sound. So *moscva* gets Moscow and *filipines* gets the Philippines.
5. **One distinctive word of a title or character name** (movies, characters, games, songs): "Endgame" gets Avengers: Endgame.
6. **Typos:** 1 typo allowed from 4 letters, 2 from 9, 3 from 14. Swapped letters count as one typo ("Frnace").

If a typo could match two answers, the more popular one wins. Word topics only forgive one typo, and only in words of 6+ letters.

**Adding topics:** add an entry to `scripts/topics.mjs`. Then run:

```sh
npm install
node scripts/build-db.mjs my-topic-id   # build one topic and print a sample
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
