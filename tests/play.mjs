// End-to-end smoke test: 3 players in one browser (local transport), iPhone-sized,
// then shrink the viewport to simulate the keyboard being open.
// Usage: node tests/play.mjs [baseUrl] [outDir]
import { createRequire } from 'node:module';
const { chromium, devices } = createRequire(import.meta.url)('playwright');

const base = process.argv[2] || 'http://localhost:8765/';
const out = process.argv[3] || '.';
const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices['iPhone 13'] });
const errors = [];
const mk = async (name, critterIdx) => {
  const p = await ctx.newPage();
  p.on('pageerror', e => errors.push(name + ': ' + e.message));
  p.on('console', m => { if (m.type() === 'error') errors.push(name + ' console: ' + m.text()); });
  await p.goto(base + '?local');
  await p.waitForSelector('#create');
  await p.fill('#name', name);
  await p.locator('.critter-pick').nth(critterIdx).click();
  return p;
};
const a = await mk('Ada', 0);
await a.screenshot({ path: out + '/1-home.png' });
await a.click('#create');
await a.waitForSelector('.room-code');
const code = await a.textContent('.room-code');
const b = await mk('Bo', 3);
const c = await mk('Cy', 7);
for (const p of [b, c]) { await p.fill('#code', code); await p.click('#join'); }
await a.waitForFunction(() => window.__sp.S.players.length === 3, null, { timeout: 15000 });
await b.waitForSelector('.room-code');
await a.screenshot({ path: out + '/2-lobby.png' });
await a.click('#start');
await a.waitForSelector('.overlay.intro');
await a.screenshot({ path: out + '/3-intro.png' });
await a.waitForFunction(() => window.__sp.S.phase === 'turn', null, { timeout: 8000 });

const pages = { [await a.evaluate(() => window.__sp.me.id)]: a, [await b.evaluate(() => window.__sp.me.id)]: b, [await c.evaluate(() => window.__sp.me.id)]: c };
// Play a few turns: answer with real answers from the topic
for (let k = 0; k < 4; k++) {
  const st = await a.evaluate(() => { const S = window.__sp.S; return { pid: S.turn.pid, topic: S.topic.id, used: S.used.map(u => u.i), phase: S.phase }; });
  if (st.phase !== 'turn') break;
  const p = pages[st.pid];
  const ans = await p.evaluate(({ topic, used }) => fetch('data/topics.json').then(r => r.json()).then(d => {
    const t = d.topics.find(x => x.id === topic);
    const free = t.answers.map((x, i) => i).filter(i => !used.includes(i));
    return t.answers[free[Math.min(free.length - 1, Math.floor(Math.random() * 8))]][0];
  }), st);
  await p.click('#answer');
  if (k === 1) { await p.type('#answer', 'zzqqnotathing', { delay: 20 }); await p.press('#answer', 'Enter'); await p.waitForTimeout(300); await p.fill('#answer', ''); }
  await p.type('#answer', ans, { delay: 30 });
  if (k === 2) await (p === a ? b : a).screenshot({ path: out + '/4-typing-seen-by-other.png' });
  await p.press('#answer', 'Enter');
  await a.waitForFunction(n => window.__sp.S.used.length > n, st.used.length, { timeout: 5000 });
}
await a.screenshot({ path: out + '/5-after-answers.png' });

// Keyboard open simulation: iPhone 13 visual viewport with keyboard ≈ 390x380 (+ toolbar)
await b.setViewportSize({ width: 390, height: 400 });
await b.waitForTimeout(400);
await b.screenshot({ path: out + '/6-keyboard-open.png' });
const fit = await b.evaluate(() => {
  const dock = document.querySelector('.dock').getBoundingClientRect();
  const avs = [...document.querySelectorAll('.av')].map(e => e.getBoundingClientRect());
  return { dockBottom: dock.bottom, vh: innerHeight, avsInside: avs.every(r => r.top >= 0 && r.bottom <= dock.top + 2) };
});
console.log('keyboard-open layout:', JSON.stringify(fit));

// Let the star go supernova on someone
const before = await a.evaluate(() => window.__sp.S.players.map(p => p.hearts).reduce((x, y) => x + y));
await a.waitForFunction(() => window.__sp.S.phase === 'boom', null, { timeout: 25000 });
await a.waitForTimeout(250);
await a.screenshot({ path: out + '/7-supernova.png' });
const after = await a.evaluate(() => window.__sp.S.players.map(p => p.hearts).reduce((x, y) => x + y));
console.log('hearts before/after boom:', before, after);
console.log('scores:', JSON.stringify(await a.evaluate(() => window.__sp.S.players.map(p => [p.name, p.score, p.bar, p.hearts]))));
console.log(errors.length ? 'ERRORS:\n' + errors.join('\n') : 'no page errors');
await browser.close();
