import fs from 'node:fs';
import { Dictionary, convert, parse } from '../extension/engine.js';
const dict = new Dictionary(JSON.parse(fs.readFileSync(new URL('../extension/dict.json', import.meta.url))),
  JSON.parse(fs.readFileSync(new URL('../extension/bigram.json', import.meta.url))));
// reverse map bpmf -> keys, char -> best single reading (for generating tests)
const K = {}; const src = fs.readFileSync(new URL('../extension/engine.js', import.meta.url), 'utf8');
for (const m of src.matchAll(/'?([^\s':,]+|,|')'?: '([ㄅ-ㄩ])'/g)) K[m[2]] = m[1];
Object.assign(K, { 'ㄝ': ',', 'ˊ': '6', 'ˇ': '3', 'ˋ': '4', '˙': '7' });
const best = new Map();
for (const [r, s] of Object.entries(dict.raw)) if (!r.includes('-')) for (const e of s.split('|')) {
  const [w, sc] = e.split(' '); if ([...w].length === 1 && (!best.has(w) || best.get(w)[1] < +sc)) best.set(w, [r, +sc]); }
// encode using phrase readings when possible (greedy longest match), else char reading
const word2r = new Map();
for (const [r, s] of Object.entries(dict.raw)) for (const e of s.split('|')) { const [w, sc] = e.split(' '); if (!word2r.has(w) || word2r.get(w)[1] < +sc) word2r.set(w, [r, +sc]); }
function encode(zh) {
  const cs = [...zh]; let out = '';
  for (let i = 0; i < cs.length;) {
    let done = false;
    for (let L = Math.min(6, cs.length - i); L >= 1; L--) {
      const w = cs.slice(i, i + L).join(''); const r = word2r.get(w);
      if (r) { for (const syl of r[0].split('-')) { out += [...syl].map(c => K[c]).join(''); if (!/[ˊˇˋ˙]$/.test(syl)) out += ' '; } i += L; done = true; break; }
    }
    if (!done) { out += cs[i] === '，' ? '<' : cs[i]; i++; }
  }
  return out;
}
const sents = fs.readFileSync(new URL('./sentences.txt', import.meta.url), 'utf8').trim().split('\n');
let ok = 0, chars = 0, good = 0;
for (const s of sents) {
  const keys = encode(s); const out = convert(keys, dict);
  const a = [...s], b = [...out]; chars += a.length; a.forEach((c, i) => { if (b[i] === c) good++; });
  if (out === s) ok++; else console.log(`✗ ${s}\n  ${out}\n  [${keys}]`);
}
console.log(`\nsentence acc ${ok}/${sents.length}, char acc ${(good / chars * 100).toFixed(1)}%`);
console.log(convert('5k4g4j;4ru4fu, gj bj4z83', dict));
