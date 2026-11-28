import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(process.env.PW_DIR + '/');
const { chromium } = require('playwright');
const EXT = process.env.EXT;
const engine = await import(EXT + '/engine.js');
const dict = new engine.Dictionary(JSON.parse(fs.readFileSync(EXT + '/dict.json', 'utf8')), JSON.parse(fs.readFileSync(EXT + '/bigram.json', 'utf8')));
const OUT = process.env.OUT;

const ctx = await chromium.launchPersistentContext(OUT + '/profile', {
  headless: false, args: ['--headless=new', `--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
});
let sw = ctx.serviceWorkers()[0] ?? await ctx.waitForEvent('serviceworker');
const page = await ctx.newPage();
await page.route('http://test.local/**', (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: `<!doctype html><meta charset=utf-8>
<body style="font:16px sans-serif;padding:20px"><textarea id=ta rows=3 cols=60></textarea><br><br>
<input id=inp size=60><br><br><div id=ce contenteditable style="border:1px solid #aaa;padding:6px;width:500px;min-height:30px"></div></body>` }));
await page.goto('http://test.local/');
await page.waitForTimeout(500);
const trig = () => sw.evaluate(async (fid) => { const [t] = await chrome.tabs.query({ active: true }); await self.zfTrigger(t.id, fid); }, process.env.FRAME === 'menu' ? 0 : undefined);
let pass = 0, fail = 0;
const check = (name, got, want) => { if (got === want) { pass++; console.log('✓', name); } else { fail++; console.log('✗', name, '\n   got: ', JSON.stringify(got), '\n   want:', JSON.stringify(want)); } };
const val = (sel) => page.$eval(sel, (e) => e.value ?? e.innerText);

// 1. textarea, caret after gibberish, English prefix preserved
await page.click('#ta'); await page.keyboard.type('hello 5k4g4j;4ru4fu, gj bj4z83');
await trig(); await page.waitForTimeout(800);
check('textarea trailing run', await val('#ta'), 'hello 這是忘記切輸入法');
await page.screenshot({ path: OUT + '/panel.png' });
await page.keyboard.press('Escape');
// 2. undo
await page.keyboard.press('Control+z'); await page.waitForTimeout(100);
check('undo restores gibberish', await val('#ta'), 'hello 5k4g4j;4ru4fu, gj bj4z83');

// 3. candidate picking: 在 -> 再
const raw = '5k4ek7jp4wu6ji3ap6vu84h4d9 cjo4y94wl3xjp4';
await page.fill('#ta', ''); await page.click('#ta'); await page.keyboard.type(raw);
await trig(); await page.waitForTimeout(800);
check('before pick (context picks 再)', await val('#ta'), '這個問題我們下次開會再討論');
const r = engine.decode(engine.parse(raw), dict);
const words = r.segments.filter((s) => s.type === 'word');
const idx = words.findIndex((s) => s.word === '再');
for (let i = 0; i < idx; i++) await page.keyboard.press('ArrowRight');
const cands = engine.candidates(r.syllables, words[idx].start, dict);
const from = cands.findIndex((c) => c.word === '再' && c.len === 1);
const ci = cands.findIndex((c) => c.word === '在' && c.len === 1);
const tabs = (ci - from + cands.length) % cands.length;
for (let t = 0; t < tabs; t++) await page.keyboard.press('Tab');
await page.waitForTimeout(800);
check('Tab cycles in place', await val('#ta'), '這個問題我們下次開會在討論');
await page.screenshot({ path: OUT + '/picked.png' });
await page.keyboard.press('Enter'); await page.waitForTimeout(800);
check('after pick 在', await val('#ta'), '這個問題我們下次開會在討論');
// 4. not learned: each conversion starts fresh
await page.fill('#ta', ''); await page.click('#ta'); await page.keyboard.type(raw);
await trig(); await page.waitForTimeout(800); await page.keyboard.press('Escape');
check('choices are not remembered', await val('#ta'), '這個問題我們下次開會再討論');

// 5. input with selection in the middle
await page.click('#inp'); await page.keyboard.type('abc su3cl3 xyz');
await page.$eval('#inp', (e) => e.setSelectionRange(4, 10));
await trig(); await page.waitForTimeout(800); await page.keyboard.press('Escape');
check('input selection', await val('#inp'), 'abc 你好 xyz');

// 6. contenteditable, caret at end
await page.click('#ce'); await page.keyboard.type('OK ji3ru42k7vu. vu6');
await trig(); await page.waitForTimeout(800);
await page.keyboard.press('Escape');
check('contenteditable', (await val('#ce')).replace(/ /g, ' '), 'OK 我記得休息');
// 7. typing a normal letter closes panel and is typed
await page.keyboard.type('!');
check('keeps typing after', (await val('#ce')).replace(/ /g, ' '), 'OK 我記得休息!');
// 7b. digits are no longer swallowed by the panel
await page.fill('#ta', ''); await page.click('#ta'); await page.keyboard.type('su3cl3');
await trig(); await page.waitForTimeout(800); await page.keyboard.type('123');
check('digits pass through', await val('#ta'), '你好123');
await page.keyboard.press('Escape');
// 7c. Shift+Tab goes back
await page.fill('#ta', ''); await page.click('#ta'); await page.keyboard.type('su3cl3');
await trig(); await page.waitForTimeout(800);
await page.keyboard.press('Tab'); await page.waitForTimeout(400);
await page.keyboard.press('Shift+Tab'); await page.waitForTimeout(400);
check('Tab then Shift+Tab restores', await val('#ta'), '你好');
await page.keyboard.press('Enter');
// 8. English words kept
await page.fill('#ta', ''); await page.click('#ta'); await page.keyboard.type('su3ul4eo3ji3 access 8 ');
await trig(); await page.waitForTimeout(800); await page.keyboard.press('Escape');
check('english kept (caret mode)', await val('#ta'), '你要給我 access 啊');
await page.fill('#ta', ''); await page.click('#ta'); await page.keyboard.type('nice work');
await trig(); await page.waitForTimeout(800);
check('pure english untouched', await val('#ta'), 'nice work');
console.log(`\n${pass} passed, ${fail} failed`);
await ctx.close();
