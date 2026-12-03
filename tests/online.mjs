// Online test: 2 separate browser profiles play through the real Supabase Realtime relay.
// The supabase-js CDN bundle is served from node_modules (for sandboxes without CDN access).
// Usage: node tests/online.mjs [baseUrl] [outDir]
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');

const base = process.argv[2] || 'http://localhost:8765/';
const out = process.argv[3] || '.';
const umd = readFileSync(new URL('../node_modules/@supabase/supabase-js/dist/umd/supabase.js', import.meta.url), 'utf8');
const shim = `${umd}\nexport const createClient = supabase.createClient;`;

const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } : undefined;
const browser = await chromium.launch({ proxy });
const errors = [];
async function player(name, i) {
  const ctx = await browser.newContext({ ...devices['iPhone 13'], ignoreHTTPSErrors: true });
  await ctx.route(/supabase-js@[^/]+\/\+esm/, r => r.fulfill({ body: shim, contentType: 'text/javascript' }));
  const p = await ctx.newPage();
  p.on('pageerror', e => errors.push(name + ': ' + e.message));
  p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errors.push(name + ' console: ' + m.text().slice(0, 200)); });
  await p.goto(base);
  await p.waitForSelector('#create');
  await p.fill('#name', name);
  await p.locator('.critter-pick').nth(i).click();
  return p;
}
const a = await player('Host', 1);
await a.click('#create');
await a.waitForSelector('.room-code', { timeout: 20000 }).catch(async e => { console.log('APP:', (await a.textContent('#app')).slice(0, 300)); console.log(errors); throw e; });
const code = await a.textContent('.room-code');
console.log('room', code);
const b = await player('Guest', 5);
await b.fill('#code', code);
await b.click('#join');
await b.waitForSelector('.room-code', { timeout: 20000 });
await a.waitForFunction(() => window.__sp.S.players.length === 2, null, { timeout: 15000 });
console.log('guest joined via Supabase');
await a.click('#start');
await b.waitForFunction(() => window.__sp.S?.phase === 'turn', null, { timeout: 15000 });
const turnPid = await b.evaluate(() => window.__sp.S.turn.pid);
const guestId = await b.evaluate(() => window.__sp.me.id);
const actor = turnPid === guestId ? b : a;
const ans = await actor.evaluate(() => fetch('data/topics.json').then(r => r.json()).then(d => d.topics.find(t => t.id === window.__sp.S.topic.id).answers[0][0]));
await actor.click('#answer');
await actor.type('#answer', ans, { delay: 30 });
await actor.press('#answer', 'Enter');
await a.waitForFunction(() => window.__sp.S.used.length === 1, null, { timeout: 8000 });
await b.waitForFunction(() => window.__sp.S.used.length === 1, null, { timeout: 8000 });
console.log(`answer "${ans}" by ${actor === b ? 'guest' : 'host'} accepted on both phones`);
await b.screenshot({ path: out + '/online-guest.png' });
console.log(errors.length ? 'ERRORS:\n' + errors.join('\n') : 'no page errors');
await browser.close();
