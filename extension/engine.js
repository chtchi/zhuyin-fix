// Zhuyin-fix engine: turns text typed on a QWERTY layout while you *meant* to type
// with the standard (大千) Bopomofo layout back into Traditional Chinese.
//
// Phrase selection follows the same approach as McBopomofo's Gramambular engine
// (MIT License): build a lattice of dictionary phrases over the syllable sequence
// and pick the path with the highest total unigram log-probability (Viterbi).

const INITIALS = { '1': 'ㄅ', q: 'ㄆ', a: 'ㄇ', z: 'ㄈ', '2': 'ㄉ', w: 'ㄊ', s: 'ㄋ', x: 'ㄌ',
  e: 'ㄍ', d: 'ㄎ', c: 'ㄏ', r: 'ㄐ', f: 'ㄑ', v: 'ㄒ', '5': 'ㄓ', t: 'ㄔ', g: 'ㄕ', b: 'ㄖ',
  y: 'ㄗ', h: 'ㄘ', n: 'ㄙ' };
const MEDIALS = { u: 'ㄧ', j: 'ㄨ', m: 'ㄩ' };
const FINALS = { '8': 'ㄚ', i: 'ㄛ', k: 'ㄜ', ',': 'ㄝ', '9': 'ㄞ', o: 'ㄟ', l: 'ㄠ', '.': 'ㄡ',
  '0': 'ㄢ', p: 'ㄣ', ';': 'ㄤ', '/': 'ㄥ', '-': 'ㄦ' };
const TONES = { ' ': '', '6': 'ˊ', '3': 'ˇ', '4': 'ˋ', '7': '˙' };
// Shift + key in the Bopomofo IME gives full-width punctuation.
const PUNCT = { '<': '，', '>': '。', '?': '？', '!': '！', ':': '：', '"': '；', '(': '（', ')': '）',
  '{': '『', '}': '』', '[': '「', ']': '」', '~': '～', '_': '——' };

const UNKNOWN_SCORE = -12;

function keyInfo(ch) {
  if (INITIALS[ch]) return [0, INITIALS[ch]];
  if (MEDIALS[ch]) return [1, MEDIALS[ch]];
  if (FINALS[ch]) return [2, FINALS[ch]];
  return null;
}

/**
 * Parse raw keystrokes into items: {type:'syl', bpmf, keys} | {type:'lit', text}.
 */
export function parse(raw) {
  const text = raw.toLowerCase();
  const items = [];
  let cur = ['', '', ''];
  let keys = '';
  let maxCat = -1;
  const flush = (tone, lenient = false) => {
    if (maxCat < 0) return false;
    items.push({ type: 'syl', bpmf: cur.join('') + tone, keys, lenient });
    cur = ['', '', ''];
    keys = '';
    maxCat = -1;
    return true;
  };
  const lit = (t) => {
    const last = items[items.length - 1];
    if (last && last.type === 'lit') last.text += t;
    else items.push({ type: 'lit', text: t });
  };
  for (const ch of text) {
    if (ch in TONES && maxCat >= 0) {
      keys += ch;
      flush(TONES[ch]);
      continue;
    }
    const info = keyInfo(ch);
    if (info) {
      const [cat, sym] = info;
      // A component that can't follow the current ones starts a new syllable
      // (the previous one is treated as 1st tone – lenient for sloppy input).
      if (cat <= maxCat) flush('', true);
      cur[cat] = sym;
      keys += ch;
      maxCat = cat;
      continue;
    }
    flush('', true);
    lit(PUNCT[ch] ?? ch);
  }
  flush('');
  return items;
}

/** True if the whole text looks like cleanly typed Bopomofo keystrokes. */
export function isCleanZhuyin(raw, dict) {
  const items = parse(raw);
  if (!items.some((it) => it.type === 'syl')) return false;
  return items.every((it) =>
    it.type === 'syl' ? !it.lenient && dict.has(it.bpmf) : /^[\s，。？！：；、「」『』（）～—]*$/.test(it.text));
}

// Real English words that also happen to be valid Bopomofo keystrokes (measured against a
// 47k-word English frequency list: every clash is 1–2 letters). Decided by their neighbours.
const AMBIGUOUS_EN = new Set(['i', 'a', 'no', 'up', 'al', 'el', 'co', 'ai', 'rm', 'jp', 'fm', 'hp',
  'dj', 'au', 'xo', 'jo', 'qi', 'mp', 'ap', 'qu', 'cl', 'gl', 'sl']);
const FULLWIDTH_PUNCT = /^[，。？！：；「」『』（）～—]+$/;

/**
 * Classify one whitespace-free token: 'zh' (Bopomofo gibberish), 'en' (keep as typed),
 * or 'amb' (a short English word that is also valid Bopomofo).
 */
export function classifyToken(tok, dict) {
  if (/[A-Z]/.test(tok) || /:\/\/|@|^www\./i.test(tok)) return 'en';
  let keys = 0, valid = 0, toned = false, clean = true;
  for (const it of parse(tok)) {
    if (it.type === 'syl') {
      keys += it.keys.length;
      const ok = dict.has(it.bpmf);
      if (ok) valid += it.keys.length;
      if (!ok || it.lenient) clean = false;
      if (ok && /[3467]$/.test(it.keys)) toned = true;
    } else {
      keys += it.text.length;
      if (FULLWIDTH_PUNCT.test(it.text)) valid += it.text.length;
      else clean = false;
    }
  }
  if (clean && keys) return AMBIGUOUS_EN.has(tok) ? 'amb' : 'zh';
  // Mostly-valid Bopomofo with a typo or two still gets converted.
  if (toned && valid / keys >= 0.75) return 'zh';
  return 'en';
}

/**
 * Split text into whitespace and word tokens, each word classified as 'zh' or 'en'.
 * @returns [{text, start, cls: 'zh'|'en'|'ws'}]
 */
export function tokenize(raw, dict) {
  const toks = [];
  let pos = 0;
  for (const part of raw.split(/(\s+)/)) {
    if (part) toks.push({ text: part, start: pos, cls: /^\s/.test(part) ? 'ws' : classifyToken(part, dict) });
    pos += part.length;
  }
  // Resolve ambiguous short words: English if a neighbouring word is English, otherwise Bopomofo.
  const words = toks.filter((t) => t.cls !== 'ws');
  words.forEach((t, i) => {
    if (t.cls !== 'amb') return;
    const near = (dir) => {
      for (let j = i + dir; j >= 0 && j < words.length; j += dir) if (words[j].cls !== 'amb') return words[j].cls;
      return null;
    };
    t.cls = near(-1) === 'en' || near(1) === 'en' ? 'en' : 'zh';
  });
  return toks;
}

/**
 * Like parse(), but English words are kept verbatim:
 * "su3ul4eo3ji3 access 8 " -> 你要給我 access 阿
 */
export function parseMixed(raw, dict) {
  // Caps Lock on: everything upper-case -> treat as lower-case keystrokes.
  const text = /[A-Z]/.test(raw) && !/[a-z]/.test(raw) ? raw.toLowerCase() : raw;
  const items = [];
  const pushLit = (t) => {
    const last = items[items.length - 1];
    if (last && last.type === 'lit') last.text += t;
    else items.push({ type: 'lit', text: t });
  };
  let group = '';
  const flushGroup = () => {
    if (!group) return;
    for (const it of parse(group)) if (it.type === 'lit') pushLit(it.text); else items.push(it);
    group = '';
  };
  for (const t of tokenize(text, dict)) {
    if (t.cls === 'zh') group += t.text;
    // Whitespace after Bopomofo stays with it: the first space may be the 1st-tone key.
    else if (t.cls === 'ws' && group) group += t.text;
    else {
      flushGroup();
      pushLit(t.text);
    }
  }
  flushGroup();
  return items;
}

/**
 * For text typed before the caret (e.g. "hello 5k4g4"), find where the gibberish starts:
 * the first Bopomofo word. Returns an index into `run` (run.length if there is none).
 */
export function gibberishStart(run, dict) {
  const first = tokenize(run, dict).find((t) => t.cls === 'zh');
  return first ? first.start : run.length;
}

export class Dictionary {
  /** @param {Record<string,string>} json  reading -> "word score|word score" */
  constructor(json) {
    this.raw = json;
    this.cache = new Map();
    this.user = new Map(); // reading -> Map(word -> bonus)
  }
  has(reading) {
    return reading in this.raw;
  }
  lookup(reading) {
    let list = this.cache.get(reading);
    if (!list) {
      const s = this.raw[reading];
      list = s
        ? s.split('|').map((e) => {
            const i = e.lastIndexOf(' ');
            return { word: e.slice(0, i), score: Number(e.slice(i + 1)) };
          })
        : [];
      this.cache.set(reading, list);
    }
    const u = this.user.get(reading);
    if (!u) return list;
    const merged = new Map(list.map((x) => [x.word, x.score]));
    for (const [w, b] of u) merged.set(w, Math.max(merged.get(w) ?? -Infinity, b));
    return [...merged].map(([word, score]) => ({ word, score })).sort((a, b) => b.score - a.score);
  }
  /** Remember a user choice so it wins next time. */
  learn(reading, word) {
    if (!this.user.has(reading)) this.user.set(reading, new Map());
    this.user.get(reading).set(word, 0); // log10(1): beats any corpus score
  }
  /** Forget one remembered choice. */
  unlearn(reading, word) {
    const m = this.user.get(reading);
    if (!m) return;
    m.delete(word);
    if (!m.size) this.user.delete(reading);
  }
}

const MAX_LEN = 6;

/**
 * Decode parsed items.
 * @param pins Map(syllableIndex -> {len, word}) user-fixed choices.
 * @returns {segments, text, syllables}
 *   segments: [{type:'word', start, len, word, reading} | {type:'lit', text}]
 */
export function decode(items, dict, pins = new Map()) {
  const syllables = [];
  const segments = [];
  let run = [];
  const flushRun = () => {
    if (!run.length) return;
    const base = syllables.length;
    syllables.push(...run);
    segments.push(...viterbi(run, base, dict, pins));
    run = [];
  };
  for (const it of items) {
    if (it.type === 'syl') run.push(it.bpmf);
    else {
      flushRun();
      segments.push({ type: 'lit', text: it.text });
    }
  }
  flushRun();
  const text = segments.map((s) => (s.type === 'lit' ? s.text : s.word)).join('');
  return { segments, text, syllables };
}

function viterbi(run, base, dict, pins) {
  const n = run.length;
  // blocked[k] = true if position k is strictly inside or at a pinned span (except its start)
  const pinAt = new Map();
  const covered = new Array(n).fill(-1); // index of pin start covering k
  for (const [p, pin] of pins) {
    const s = p - base;
    if (s < 0 || s >= n || s + pin.len > n) continue;
    pinAt.set(s, pin);
    for (let k = s; k < s + pin.len; k++) covered[k] = s;
  }
  const best = new Array(n + 1).fill(-Infinity);
  const back = new Array(n + 1).fill(null);
  best[0] = 0;
  for (let i = 0; i < n; i++) {
    if (best[i] === -Infinity) continue;
    if (covered[i] >= 0 && covered[i] !== i) continue;
    if (pinAt.has(i)) {
      const pin = pinAt.get(i);
      const sc = best[i]; // pinned choice: free
      if (sc > best[i + pin.len]) {
        best[i + pin.len] = sc;
        back[i + pin.len] = { start: i, len: pin.len, word: pin.word };
      }
      continue;
    }
    for (let len = 1; len <= MAX_LEN && i + len <= n; len++) {
      // can't cross into a pinned span
      let ok = true;
      for (let k = i + 1; k < i + len; k++) if (covered[k] >= 0) { ok = false; break; }
      if (!ok) break;
      const reading = run.slice(i, i + len).join('-');
      const cands = dict.lookup(reading);
      let word, score;
      if (cands.length) ({ word, score } = cands[0]);
      else if (len === 1) { word = run[i]; score = UNKNOWN_SCORE; }
      else continue;
      const sc = best[i] + score;
      if (sc > best[i + len]) {
        best[i + len] = sc;
        back[i + len] = { start: i, len, word };
      }
    }
  }
  const out = [];
  for (let j = n; j > 0; ) {
    const b = back[j];
    out.push({ type: 'word', start: base + b.start, len: b.len, word: b.word,
      reading: run.slice(b.start, b.start + b.len).join('-') });
    j = b.start;
  }
  return out.reverse();
}

/** Candidates starting at syllable index `pos`: longest phrases first, like an IME. */
export function candidates(syllables, pos, dict, limit = 60) {
  const res = [];
  for (let len = Math.min(MAX_LEN, syllables.length - pos); len >= 1; len--) {
    const reading = syllables.slice(pos, pos + len).join('-');
    for (const c of dict.lookup(reading)) res.push({ len, word: c.word, reading });
  }
  if (!res.length) res.push({ len: 1, word: syllables[pos], reading: syllables[pos] });
  return res.slice(0, limit);
}

/** One-shot convenience. */
export function convert(raw, dict) {
  return decode(parseMixed(raw, dict), dict).text;
}
