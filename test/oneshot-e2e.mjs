import { createRequire } from 'node:module';
const require = createRequire(process.env.PW_DIR + '/');
const { chromium } = require('playwright');
const EXT = process.env.EXT, OUT = process.env.OUT;
const ctx = await chromium.launchPersistentContext(OUT + '/p', { headless: false,
  args: ['--headless=new', `--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
const sw = ctx.serviceWorkers()[0] ?? await ctx.waitForEvent('serviceworker');
const page = await ctx.newPage();
await page.route('http://test.local/**', (r) => r.fulfill({ contentType: 'text/html; charset=utf-8',
  body: '<!doctype html><meta charset=utf-8><textarea id=ta></textarea><input id=other>' }));
await page.goto('http://test.local/');
let pass = 0, fail = 0;
const check = (n, g, w) => { if (g === w) { pass++; console.log('✓', n); } else { fail++; console.log('✗', n, JSON.stringify(g), 'want', JSON.stringify(w)); } };
const ourNodes = () => page.evaluate(() => [...document.documentElement.children].filter((e) => e.style?.zIndex === '2147483647').length);
check('nothing injected before trigger', await ourNodes(), 0);
await page.click('#ta'); await page.keyboard.type('su3cl3');
await page.keyboard.press('Alt+z'); await page.waitForTimeout(1200);
const viaKey = await page.$eval('#ta', (e) => e.value);
console.log('real Alt+Z keypress result:', viaKey);
if (viaKey === 'su3cl3') {
  await sw.evaluate(async () => { const [t] = await chrome.tabs.query({ active: true }); await self.zfTrigger(t.id); });
  await page.waitForTimeout(1200);
}
check('converted', await page.$eval('#ta', (e) => e.value), '你好');
check('panel present while open', await ourNodes(), 1);
await page.keyboard.press('Enter'); await page.waitForTimeout(200);
check('panel removed after close', await ourNodes(), 0);
await page.keyboard.press('Tab'); await page.waitForTimeout(200);
check('Tab is normal again (focus moves)', await page.evaluate(() => document.activeElement.id), 'other');
await ctx.close();
console.log(`${pass} passed, ${fail} failed`);
