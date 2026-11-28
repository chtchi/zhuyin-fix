// Build extension/bigram.json: which adjacent Chinese characters like to appear together.
//
// usage: node tools/build-bigram.mjs out.json corpusA.txt:weight corpusB.txt:weight ...
//   env MAX_PAIRS (default 200000), MIN_COUNT (default 3)
//
// For every adjacent CJK character pair (a, b) we compute
//   PMI(a,b) = log10( P(ab) / (P(a) P(b)) )
// i.e. how much more often "ab" occurs than chance. Only positive, well-supported pairs are kept.
// Output format (compact, no parsing needed at load time):
//   { "<a>": "<b1><q1><b2><q2>..." }  where q = String.fromCharCode(48 + round(PMI * 10))
import fs from 'node:fs';
import readline from 'node:readline';

const [out, ...inputs] = process.argv.slice(2);
const MAX_PAIRS = Number(process.env.MAX_PAIRS ?? 200000);
const MIN_COUNT = Number(process.env.MIN_COUNT ?? 3);
const BASE = 0x4e00, SPAN = 0xa000 - 0x4e00; // CJK Unified Ideographs
const isCJK = (c) => c >= BASE && c < BASE + SPAN;

const uni = new Float64Array(SPAN);
const bi = new Map(); // a*SPAN+b -> weighted count
let total = 0;

for (const spec of inputs) {
  const [file, w = '1'] = spec.split(':');
  const weight = Number(w);
  const rl = readline.createInterface({ input: fs.createReadStream(file) });
  for await (const line of rl) {
    let prev = -1;
    for (let i = 0; i < line.length; i++) {
      const c = line.charCodeAt(i);
      if (!isCJK(c)) { prev = -1; continue; }
      const a = c - BASE;
      uni[a] += weight;
      total += weight;
      if (prev >= 0) {
        const k = prev * SPAN + a;
        bi.set(k, (bi.get(k) ?? 0) + weight);
      }
      prev = a;
    }
  }
  console.error(`read ${file} (x${weight}) pairs so far: ${bi.size}`);
}

const pairs = [];
for (const [k, c] of bi) {
  if (c < MIN_COUNT) continue;
  const a = Math.floor(k / SPAN), b = k % SPAN;
  const pmi = Math.log10((c * total) / (uni[a] * uni[b]));
  const q = Math.min(60, Math.round(pmi * 10));
  if (q >= 1) pairs.push([a, b, q, c]);
}
// keep the best-supported pairs: rank by count * PMI
pairs.sort((x, y) => y[3] * y[2] - x[3] * x[2]);
pairs.length = Math.min(pairs.length, MAX_PAIRS);

const byFirst = {};
for (const [a, b, q] of pairs) {
  const ka = String.fromCharCode(BASE + a);
  byFirst[ka] = (byFirst[ka] ?? '') + String.fromCharCode(BASE + b) + String.fromCharCode(48 + q);
}
fs.writeFileSync(out, JSON.stringify(byFirst));
console.error(`chars ${total}, kept pairs ${pairs.length}, bytes ${fs.statSync(out).size}`);
