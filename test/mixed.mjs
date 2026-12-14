import fs from 'node:fs';
import { Dictionary, convert, gibberishStart } from '../extension/engine.js';
const dict = new Dictionary(JSON.parse(fs.readFileSync(new URL('../extension/dict.json', import.meta.url))),
  JSON.parse(fs.readFileSync(new URL('../extension/bigram.json', import.meta.url))));
const cases = [
  ['su3ul4eo3ji3 access 8 ', '你要給我 access 啊'],
  ['5k4g4j;4ru4fu, gj bj4z83', '這是忘記切輸入法'],
  ['hello su3cl3', 'hello 你好'],
  ['ji3ru42k7 deploy 2l4 production', '我記得 deploy 到 production'],
  ['eo3ji3 PR ek7', '給我 PR 個'],
  ['su3 up 2u03', '你 因點'],             // ambiguous short word between Chinese → Chinese
  ['su3 give up', '你 give up'],          // next to English → English
  ['give it up', 'give it up'],            // all English
  ['i love you', 'i love you'],
  ['https://github.com/x su3cl3', 'https://github.com/x 你好'],
  ['ji3 ok lo', '我 ok lo'],
  ['SU3CL3', '你好'],                       // caps lock
  ['covid19 cj94', 'covid19 壞'],
  ['email me@ntu.edu.tw', 'email me@ntu.edu.tw'],
  ['u.4u.3', '又有'],
  // symbols of one syllable typed out of order (fixed like the Microsoft IME does)
  ['5/j3', '種'],
  ['j5/3', '種'],
  ['k54g4', '這是'],
  ['lu4', '要'],
  ['k54ek7jp4wu6ji3ap6vu84h4d9 cjo4y94wl3xjp4', '這個問題我們下次開會再討論'],
  ['send it to us', 'send it to us'],     // English must not be reordered into Chinese
  ['ji3 us su3', '我 us 你'],               // ㄋㄧ isn't a real syllable, so "us" stays English
];
let pass = 0;
for (const [inp, want] of cases) {
  const got = convert(inp, dict);
  if (got === want) pass++; else console.log(`✗ ${JSON.stringify(inp)}\n   got:  ${got}\n   want: ${want}`);
}
console.log(`${pass}/${cases.length} mixed cases`);
for (const r of ['hello su3cl3', 'give it up', 'nice ji3 ok']) console.log(JSON.stringify(r), '-> start', gibberishStart(r, dict));
