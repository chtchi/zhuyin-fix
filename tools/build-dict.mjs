// Build extension/dict.json from McBopomofo source data (MIT License, see tools/mcbopomofo-data-src/LICENSE).
// Output: { "<reading-joined-by-dash>": "word score|word score|..." } sorted by score desc.
// score = log10(weighted occurrence / total), same idea as McBopomofo's unigram model.
import fs from 'node:fs';
import path from 'node:path';

const SRC = path.resolve(process.argv[2] ?? new URL('./mcbopomofo-data-src', import.meta.url).pathname);
const OUT = path.resolve(process.argv[3] ?? new URL('../extension/dict.json', import.meta.url).pathname);
const lines = (f) => fs.readFileSync(path.join(SRC, f), 'utf8').split('\n').filter((l) => l && !l.startsWith('#'));

// phrase/char occurrence counts
const occ = new Map();
for (const l of lines('phrase.occ')) {
  const [w, c] = l.split(/\s+/);
  occ.set(w, Number(c));
}

// heterophony priorities: char -> Map(reading -> rank)
const het = new Map();
[1, 2, 3].forEach((rank) => {
  for (const l of lines(`heterophony${rank}.list`)) {
    const [ch, r] = l.split(/\s+/);
    if (!het.has(ch)) het.set(ch, new Map());
    het.get(ch).set(r, rank);
  }
});
const HET_WEIGHT = { 1: 1, 2: 0.3, 3: 0.1 };

const entries = []; // [reading, word, weightedCount]

// single characters
for (const l of lines('BPMFBase.txt')) {
  const [ch, reading, , , enc] = l.split(/\s+/);
  const base = occ.get(ch) ?? 0;
  let w;
  if (het.has(ch)) w = HET_WEIGHT[het.get(ch).get(reading)] ?? 0.02;
  else w = enc && enc.startsWith('big5') ? 1 : 0.05;
  entries.push([reading, ch, base * w]);
}

// multi-character phrases
for (const l of lines('BPMFMappings.txt')) {
  const [word, ...rs] = l.split(/\s+/);
  entries.push([rs.join('-'), word, occ.get(word) ?? 0]);
}

let total = 0;
for (const [, , c] of entries) total += c;

const dict = new Map();
for (const [reading, word, c] of entries) {
  const score = Math.log10((c + 0.5) / total);
  if (!dict.has(reading)) dict.set(reading, new Map());
  const m = dict.get(reading);
  if (!m.has(word) || m.get(word) < score) m.set(word, score);
}

const out = {};
for (const [reading, m] of [...dict].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
  out[reading] = [...m]
    .sort((a, b) => b[1] - a[1])
    .map(([w, s]) => `${w} ${s.toFixed(2)}`)
    .join('|');
}
fs.writeFileSync(OUT, JSON.stringify(out));
console.log(`readings: ${dict.size}, entries: ${entries.length}, bytes: ${fs.statSync(OUT).size}`);
