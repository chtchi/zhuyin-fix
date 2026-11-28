import { createRequire } from 'node:module';
const require = createRequire(process.env.PW_DIR + '/');
const { chromium } = require('playwright');
const EXT = process.env.EXT, OUT = process.env.OUT;
const ctx = await chromium.launchPersistentContext(OUT + '/p', { headless: false,
  args: ['--headless=new', `--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
const sw = ctx.serviceWorkers()[0] ?? await ctx.waitForEvent('serviceworker');
const id = new URL(sw.url()).host;
const pop = await ctx.newPage();
await pop.setViewportSize({ width: 360, height: 560 });
await pop.goto(`chrome-extension://${id}/popup.html`);
const out = () => pop.$eval('#out', (e) => e.innerText.replace(/\n/g, ''));
let pass = 0, fail = 0;
const check = (n, g, w) => { if (g === w) { pass++; console.log('✓', n); } else { fail++; console.log('✗', n, JSON.stringify(g), 'want', JSON.stringify(w)); } };
// learn 再 (for ㄗㄞˋ) and 程式 (for ㄔㄥˊ ㄕˋ)
const pick = async (raw, chipText, word) => {
  await pop.fill('#in', raw); await pop.waitForTimeout(400);
  await pop.click(`.chip:text-is("${chipText}")`); await pop.waitForTimeout(300);
  await pop.click(`.cand:text-is("${word}")`); await pop.waitForTimeout(400);
};
await pick('y94', '在', '再');
await pick('t/6g4', '城市', '程式');
check('memory count', await pop.textContent('#memory'), '已記住你改過的 2 個詞，下次會優先使用。');
await pop.click('#view'); await pop.waitForTimeout(300);
check('list shows words', await pop.$$eval('#learned-list .w', (es) => es.map((e) => e.textContent).join(',')), '程式,再');
await pop.screenshot({ path: OUT + '/learned.png' });
await pop.fill('#in', 'y94'); await pop.waitForTimeout(400);
check('learned 再 applies', await out(), '再');
await pop.click('#learned-list li:has(.w:text-is("再")) .x'); await pop.waitForTimeout(400);
await pop.fill('#in', ''); await pop.fill('#in', 'y94'); await pop.waitForTimeout(400);
check('after delete back to 在', await out(), '在');
check('count after delete', await pop.textContent('#memory'), '已記住你改過的 1 個詞，下次會優先使用。');
await pop.click('#forget'); await pop.click('#forget'); await pop.waitForTimeout(300);
check('clear all', await pop.textContent('#memory'), '你改過的字會被記住，下次優先使用。');
check('view hidden after clear', await pop.isVisible('#view'), false);
console.log(`${pass} passed, ${fail} failed`);
await ctx.close();
