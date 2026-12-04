// Version check: a phone behind the host reloads (and rejoins) once; if the host is behind, a banner says so.
// Usage: node tests/version.mjs [baseUrl]
import { createRequire } from 'node:module';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
const b = await chromium.launch(); const ctx = await b.newContext({ ...devices['iPhone 13'] });
const mk = async n => { const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', n, e.message)); await p.goto((process.argv[2] || 'http://localhost:8765/') + '?local'); await p.waitForSelector('#create'); await p.fill('#name', n); return p; };
const a = await mk('Host'); await a.click('#create'); await a.waitForSelector('.room-code'); const code = await a.textContent('.room-code');
const g = await mk('Guest'); await g.fill('#code', code); await g.click('#join');
await a.waitForFunction(() => window.__sp.S.players.length === 2);
console.log('same version → banner:', await g.$('.ver-banner') !== null);
await a.evaluate(() => { window.__sp.S.ver = 3; window.__sp.S.players[0].name += ' '; }); await a.click('.stepper button[data-d="1"]');
await g.waitForTimeout(800);
console.log('host older → guest banner:', await g.textContent('.ver-banner').catch(() => 'none'));
let reloaded = false; g.on('load', () => { reloaded = true; });
await a.evaluate(() => { window.__sp.S.ver = 99; }); await a.click('.stepper button[data-d="1"]');
await g.waitForTimeout(2500);
await g.waitForTimeout(1500); console.log('host newer → guest reloaded once:', reloaded, '| back in room:', await g.evaluate(() => !!window.__sp.S && window.__sp.S.players.some(p => p.name === 'Guest')), '| banner:', await g.textContent('.ver-banner').catch(() => 'none'));
await b.close();
