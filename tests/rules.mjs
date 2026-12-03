// Rule test: once a player loses a heart, the topic changes when the turn circle gets back to them.
// Also checks the seconds stepper (any value 3–30) and the bonus-heart setting.
// Usage: node tests/rules.mjs [baseUrl]
import { createRequire } from 'node:module';
const { chromium, devices } = createRequire(import.meta.url)('playwright');

const base = process.argv[2] || 'http://localhost:8765/';
const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices['iPhone 13'] });
const mk = async name => {
  const p = await ctx.newPage();
  p.on('pageerror', e => { console.log('PAGE ERROR', name, e.message); process.exitCode = 1; });
  await p.goto(base + '?local');
  await p.waitForSelector('#create');
  await p.fill('#name', name);
  return p;
};
const assert = (cond, msg) => { console.log((cond ? 'PASS ' : 'FAIL ') + msg); if (!cond) process.exitCode = 1; };

const a = await mk('A');
await a.click('#create');
await a.waitForSelector('.room-code');
const code = await a.textContent('.room-code');
const b = await mk('B'), c = await mk('C');
for (const p of [b, c]) { await p.fill('#code', code); await p.click('#join'); }
await a.waitForFunction(() => window.__sp.S.players.length === 3);

// stepper: 11 → 4, then up one to 5
const secs = () => a.evaluate(() => window.__sp.S.settings.secs);
assert(await secs() >= 3, 'default seconds present (' + await secs() + ')');
for (let i = 0; i < 30; i++) { await a.click('.stepper button[data-d="-1"]'); }
assert(await secs() === 3, 'stepper floors at 3 seconds');
await a.click('.stepper button[data-d="1"]');
await a.waitForFunction(() => window.__sp.S.settings.secs === 4);
assert(true, 'stepper can set any value (4s)');
await a.click('.seg[data-key="bonus"] button[data-v="40"]');
await a.waitForFunction(() => window.__sp.S.settings.bonus === 40);
assert(true, 'bonus-heart threshold settable (40)');

await a.click('#start');
await a.waitForFunction(() => window.__sp.S.phase === 'turn', null, { timeout: 10000 });
const ids = await a.evaluate(() => window.__sp.S.players.map(p => p.id));
const pages = {};
for (const p of [a, b, c]) pages[await p.evaluate(() => window.__sp.me.id)] = p;
const S = () => a.evaluate(() => { const s = window.__sp.S; return { phase: s.phase, pid: s.turn?.pid, topic: s.topic.id, used: s.used.map(u => u.i), lapEnd: s.lapEnd }; });

// let the first player's star explode
const first = (await S()).pid;
const topic0 = (await S()).topic;
await a.waitForFunction(() => window.__sp.S.phase === 'boom', null, { timeout: 10000 });
assert((await S()).lapEnd === first, 'loser is remembered as the end of the lap');

// everyone else answers correctly until the circle comes back
const answer = async () => {
  await a.waitForFunction(() => window.__sp.S.phase === 'turn', null, { timeout: 10000 });
  const st = await S();
  const p = pages[st.pid];
  const text = await p.evaluate(({ topic, used }) => fetch('data/topics.json').then(r => r.json()).then(d => {
    const t = d.topics.find(x => x.id === topic);
    return t.answers.find((x, i) => !used.includes(i))[0];
  }), st);
  await p.fill('#answer', text);
  await p.press('#answer', 'Enter');
  await a.waitForFunction(n => window.__sp.S.used.length > n || window.__sp.S.phase !== 'turn', st.used.length, { timeout: 5000 });
  return st.pid;
};
const others = ids.length - 1;
for (let k = 0; k < others; k++) {
  const who = await answer();
  assert(who !== first, `player ${k + 2} of the lap answered`);
}
await a.waitForTimeout(300);
const after = await S();
assert(after.phase === 'recap' || after.topic !== topic0, `topic switches when the circle returns to the loser (phase=${after.phase})`);
await browser.close();
