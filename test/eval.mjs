// Accuracy on held-out sentences: encode each sentence as Bopomofo keystrokes, convert back, compare.
// usage: node test/eval.mjs [--no-context] file1.txt [file2.txt ...]
//   env: CONTEXT, INNER, TOPK, BEAM override engine options; BIGRAM=path to use another table
import fs from 'node:fs';
import { Dictionary, convert } from '../extension/engine.js';
const args = process.argv.slice(2);
const noCtx = args[0] === '--no-context' && args.shift();
const ext = new URL('../extension/', import.meta.url);
const raw = JSON.parse(fs.readFileSync(new URL('dict.json', ext), 'utf8'));
const bgPath = process.env.BIGRAM ?? new URL('bigram.json', ext);
const bigram = noCtx ? null : JSON.parse(fs.readFileSync(bgPath, 'utf8'));
const opts = {};
for (const k of ['CONTEXT', 'INNER', 'TOPK', 'BEAM']) if (process.env[k]) opts[k] = Number(process.env[k]);
const dict = new Dictionary(raw, bigram, opts);
const SHUFFLE = Number(process.env.SHUFFLE ?? 0);
let seed = 42;
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);

// keystroke encoder (best-scoring reading per word, greedy longest match)
const K = { 'ㄅ': '1', 'ㄆ': 'q', 'ㄇ': 'a', 'ㄈ': 'z', 'ㄉ': '2', 'ㄊ': 'w', 'ㄋ': 's', 'ㄌ': 'x', 'ㄍ': 'e', 'ㄎ': 'd', 'ㄏ': 'c',
  'ㄐ': 'r', 'ㄑ': 'f', 'ㄒ': 'v', 'ㄓ': '5', 'ㄔ': 't', 'ㄕ': 'g', 'ㄖ': 'b', 'ㄗ': 'y', 'ㄘ': 'h', 'ㄙ': 'n', 'ㄧ': 'u', 'ㄨ': 'j',
  'ㄩ': 'm', 'ㄚ': '8', 'ㄛ': 'i', 'ㄜ': 'k', 'ㄝ': ',', 'ㄞ': '9', 'ㄟ': 'o', 'ㄠ': 'l', 'ㄡ': '.', 'ㄢ': '0', 'ㄣ': 'p', 'ㄤ': ';',
  'ㄥ': '/', 'ㄦ': '-', 'ˊ': '6', 'ˇ': '3', 'ˋ': '4', '˙': '7' };
const word2r = new Map();
for (const [r, s] of Object.entries(raw)) for (const e of s.split('|')) {
  const i = e.lastIndexOf(' '), w = e.slice(0, i), sc = +e.slice(i + 1);
  if (!word2r.has(w) || word2r.get(w)[1] < sc) word2r.set(w, [r, sc]);
}
function encode(zh) {
  const cs = [...zh]; let out = '';
  for (let i = 0; i < cs.length;) {
    let done = false;
    for (let L = Math.min(6, cs.length - i); L >= 1; L--) {
      const r = word2r.get(cs.slice(i, i + L).join(''));
      if (!r) continue;
      for (const syl of r[0].split('-')) {
        let ks = [...syl].filter((c) => !/[ˊˇˋ˙]/.test(c)).map((c) => K[c]);
        // SHUFFLE=0.3: type the symbols of 30% of syllables in a random order (fast-typing mistakes)
        if (SHUFFLE && ks.length > 1 && rand() < SHUFFLE) ks = ks.reverse();
        out += ks.join('') + (/[ˊˇˋ˙]$/.test(syl) ? K[syl.at(-1)] : ' ');
      }
      i += L; done = true; break;
    }
    if (!done) return null; // skip sentences with characters we can't type
  }
  return out;
}
const isCJK = (c) => c >= '一' && c <= '鿿';
for (const f of args) {
  const lines = fs.readFileSync(f, 'utf8').trim().split('\n')
    .map((l) => [...l].filter(isCJK).join('')).filter((l) => l.length >= 2);
  let sents = 0, ok = 0, chars = 0, good = 0;
  const t = performance.now();
  for (const s of lines) {
    const keys = encode(s);
    if (!keys) continue;
    const got = [...convert(keys, dict)];
    if (process.env.SHOW) console.log(keys, "→", got.join(""));
    const want = [...s];
    sents++; if (got.join('') === s) ok++;
    chars += want.length; want.forEach((c, i) => { if (got[i] === c) good++; });
  }
  const ms = (performance.now() - t) / sents;
  console.log(`${f.split('/').pop().padEnd(16)} sentences ${String(sents).padStart(5)}  exact ${(ok / sents * 100).toFixed(1).padStart(5)}%  chars ${(good / chars * 100).toFixed(2)}%  ${ms.toFixed(2)} ms/sentence`);
}
