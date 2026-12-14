import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(process.env.PW_DIR + '/');
const { chromium } = require('playwright');
const EXT = process.env.EXT, OUT = process.env.OUT;
const icon = 'data:image/png;base64,' + fs.readFileSync('icon128.png').toString('base64');
const rawIcon = 'data:image/png;base64,' + fs.readFileSync('icon-source.png').toString('base64');
const FONT = `"Noto Sans CJK TC","Noto Sans TC",sans-serif`;

const css = `
  *{box-sizing:border-box} body{margin:0;width:1280px;height:800px;overflow:hidden;font-family:${FONT};color:#1f2328;
    background:linear-gradient(135deg,#eef4fb 0%,#f8fafc 55%,#eef2f7 100%)}
  .wrap{display:flex;height:100%;padding:0 72px;align-items:center;gap:56px}
  .copy{width:430px;flex:none}
  .brand{display:flex;align-items:center;gap:10px;font-size:20px;font-weight:700;color:#57606a;margin-bottom:28px}
  .brand img{width:36px;height:36px}
  h1{font-size:50px;line-height:1.25;margin:0 0 20px;font-weight:700;letter-spacing:.5px}
  h1 em{font-style:normal;color:#0969da}
  p{font-size:21px;line-height:1.7;color:#57606a;margin:0}
  kbd{font:600 18px ui-monospace,Consolas,monospace;padding:2px 8px;border:1px solid #d0d7de;border-bottom-width:3px;border-radius:6px;background:#fff;color:#1f2328}
  .app{flex:1;height:480px;margin-top:-90px;background:#fff;border-radius:14px;box-shadow:0 20px 50px rgba(31,35,40,.14),0 2px 6px rgba(31,35,40,.08);
    display:flex;flex-direction:column;overflow:visible}
  .bar{height:52px;border-bottom:1px solid #e5e9ed;display:flex;align-items:center;padding:0 20px;gap:10px;font-size:17px;font-weight:600}
  .dot{width:30px;height:30px;border-radius:50%;background:#c9d6e3}
  .msgs{flex:1;padding:22px 20px;display:flex;flex-direction:column;gap:12px;font-size:17px}
  .b{max-width:70%;padding:9px 14px;border-radius:16px;line-height:1.5}
  .in{background:#f0f2f5;align-self:flex-start}
  .out{background:#0969da;color:#fff;align-self:flex-end}
  .compose{border-top:1px solid #e5e9ed;padding:14px 16px}
  textarea{width:100%;height:64px;resize:none;border:1px solid #d0d7de;border-radius:10px;padding:10px 14px;font:18px ${FONT};outline:none}
  .before{font:15px ui-monospace,Consolas,monospace;color:#8c959f;margin:0 0 8px 2px}
  .before s{color:#cf222e;text-decoration-thickness:1px}
`;
const scenes = {
  main: { h1: '忘記切注音？<br><em>一鍵</em>變回中文', p: '打成 <code>5k4g4</code> 這種英文亂碼時，選起來按 <kbd>Alt</kbd> + <kbd>Z</kbd>，馬上轉成繁體中文。',
    msgs: [['in', '明天的會議要改時間嗎？'], ['out', '我問一下大家']], keys: '5k4ek7jp4wu6ji3ap6vu84h4d9 cjo4y94wl3xjp4', before: true },
  english: { h1: '中英夾雜？<br>英文<em>保留原樣</em>', p: '只轉換注音亂碼，「OK」「check」這些英文單字不會被亂改。',
    msgs: [['in', '報告進度如何？'], ['out', '差不多了']], keys: 'vu,3cl3xk71; ji3 check u vu84', before: true },
  tab: { h1: '選錯字？<br>按 <em>Tab</em> 換一個', p: '轉換後會跳出選字列，<kbd>Tab</kbd> 換字、<kbd>←</kbd><kbd>→</kbd> 換詞，<kbd>Enter</kbd> 完成。',
    msgs: [['in', '模型訓練得怎麼樣？'], ['out', '還在跑']], keys: 't/6g4ql31j62j/4dk3s/6g4ru4u4wu31j6e.4', tab: true },
};
const pageFor = (s) => `<!doctype html><meta charset=utf-8><style>${css}</style><div class=wrap>
  <div class=copy><div class=brand><img src="${icon}">注音救星</div><h1>${s.h1}</h1><p>${s.p}</p></div>
  <div class=app><div class=bar><span class=dot></span>小組討論</div>
    <div class=msgs>${s.msgs.map(([c, t]) => `<div class="b ${c}">${t}</div>`).join('')}</div>
    <div class=compose>${s.before ? `<div class=before>原本打成：<s>${s.keys.trim()}</s></div>` : ''}<textarea id=ta></textarea></div>
  </div></div>`;

const ctx = await chromium.launchPersistentContext(OUT + '/profile', { headless: false, viewport: { width: 1280, height: 800 },
  args: ['--headless=new', `--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--hide-scrollbars'] });
const sw = ctx.serviceWorkers()[0] ?? await ctx.waitForEvent('serviceworker');
const id = new URL(sw.url()).host;
const page = await ctx.newPage();
let html = '';
await ctx.route('http://stage.local/**', (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: html }));
for (const [name, s] of Object.entries(scenes)) {
  html = pageFor(s);
  await page.goto('http://stage.local/' + name);
  await page.click('#ta'); await page.keyboard.type(s.keys);
  await sw.evaluate(async () => { const [t] = await chrome.tabs.query({ active: true }); await self.zfTrigger(t.id); });
  await page.waitForTimeout(1200);
  if (s.tab) {
    await page.keyboard.press('Tab'); await page.waitForTimeout(500); // 城市 -> 程式
  }
  await page.mouse.move(0, 0);
  await page.screenshot({ path: `${OUT}/screenshot-${name}.png` });
  await page.keyboard.press('Escape');
}
// popup scene: screenshot the real popup, then place it on a backdrop
const pop = await ctx.newPage();
await pop.setViewportSize({ width: 360, height: 600 });
await pop.goto(`chrome-extension://${id}/popup.html`);
await pop.fill('#in', '5k4ek7 bug ji3x96vu. ');
await pop.waitForTimeout(700);
await pop.setViewportSize({ width: 360, height: await pop.evaluate(() => document.body.getBoundingClientRect().height) });
const popPng = 'data:image/png;base64,' + (await pop.screenshot()).toString('base64');
await pop.close();
html = `<!doctype html><meta charset=utf-8><style>${css} .pop{width:360px;border-radius:12px;display:block;
  box-shadow:0 20px 50px rgba(31,35,40,.16),0 2px 6px rgba(31,35,40,.08)} .wrap{justify-content:center;gap:90px}</style>
  <div class=wrap><div class=copy><div class=brand><img src="${icon}">注音救星</div><h1>也可以<br><em>貼上來</em>轉換</h1>
  <p>點工具列的圖示，貼上亂碼就能看到結果，一鍵複製。<br>全部在你的電腦上運算，不會上傳任何文字。</p></div>
  <img class=pop src="${popPng}"></div>`;
await page.goto('http://stage.local/popup');
await page.waitForTimeout(500);
await page.screenshot({ path: `${OUT}/screenshot-popup.png` });

// promo tiles: sticky-note yellow with black ink, to match the hand-drawn ㄅ (and stand out from blue tiles)
const tile = (w, h, big) => `<!doctype html><meta charset=utf-8><style>*{box-sizing:border-box}body{margin:0;width:${w}px;height:${h}px;overflow:hidden;
  font-family:${FONT};background:#ffd84a;color:#141414;display:flex;align-items:center;padding:0 ${big ? 110 : 34}px;gap:${big ? 48 : 22}px}
  .ic{width:${big ? 190 : 104}px;height:${big ? 190 : 104}px;border-radius:${big ? 40 : 22}px;background:#fff;display:grid;place-items:center;flex:none;
    box-shadow:${big ? 10 : 6}px ${big ? 10 : 6}px 0 #141414}
  .ic img{width:80%;height:80%} h1{margin:0;font-size:${big ? 72 : 38}px;font-weight:900;letter-spacing:1px}
  p{margin:${big ? 14 : 6}px 0 0;font-size:${big ? 30 : 17}px;color:#3a3320;line-height:1.5}
  .ex{margin-top:${big ? 26 : 14}px;font:${big ? 30 : 17}px ui-monospace,Consolas,monospace;background:#141414;color:#ffd84a;border-radius:10px;padding:${big ? '10px 20px' : '5px 12px'};display:inline-block}
  .ex b{font-family:${FONT};font-weight:700}</style>
  <div class=ic><img src="${rawIcon}"></div><div><h1>注音救星</h1><p>忘記切輸入法？一鍵變回中文</p><div class=ex>su3cl3 → <b>你好</b></div></div>`;
for (const [name, w, h, big] of [['promo-small-440x280', 440, 280, false], ['promo-marquee-1400x560', 1400, 560, true]]) {
  const p2 = await ctx.newPage();
  await p2.setViewportSize({ width: w, height: h });
  html = tile(w, h, big);
  await p2.goto('http://stage.local/' + name);
  await p2.waitForTimeout(300);
  await p2.screenshot({ path: `${OUT}/${name}.png` });
}
await ctx.close();
