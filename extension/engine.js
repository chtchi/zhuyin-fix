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
 * Parse raw keystrokes into items: {type:'syl', bpmf, keys, lenient, reordered?} | {type:'lit', text}.
 *
 * Like the Microsoft Bopomofo IME, the symbols of one syllable may be typed in any order before
 * the tone key: `5/j3` and `j5/3` both mean ㄓㄨㄥˇ, same as `5j/3`. Each symbol goes into its slot
 * (initial → medial → final). With `dict`, a reordering is only accepted when the result is a real
 * syllable; otherwise (and whenever a slot would be filled twice) the keys are split in typing order.
 */
export function parse(raw, dict = null) {
  const text = raw.toLowerCase();
  const items = [];
  let group = []; // symbols typed since the last tone key: {cat, sym, ch}
  const lit = (t) => {
    const last = items[items.length - 1];
    if (last && last.type === 'lit') last.text += t;
    else items.push({ type: 'lit', text: t });
  };
  // Old behaviour: split where a symbol can't follow the previous one (1st tone, lenient).
  const sequential = (tone, toneKey, lenientEnd) => {
    let cur = ['', '', ''], keys = '', maxCat = -1;
    for (const g of group) {
      if (g.cat <= maxCat) {
        items.push({ type: 'syl', bpmf: cur.join(''), keys, lenient: true });
        cur = ['', '', '']; keys = '';
      }
      cur[g.cat] = g.sym; keys += g.ch; maxCat = g.cat;
    }
    items.push({ type: 'syl', bpmf: cur.join('') + tone, keys: keys + toneKey, lenient: lenientEnd });
  };
  const flushGroup = (tone, toneKey, lenientEnd) => {
    if (!group.length) return;
    const cats = group.map((g) => g.cat);
    const inOrder = cats.every((c, i) => i === 0 || c > cats[i - 1]);
    if (!inOrder && new Set(cats).size === cats.length) {
      const slots = ['', '', ''];
      for (const g of group) slots[g.cat] = g.sym;
      const bpmf = slots.join('') + tone;
      if (!dict || dict.has(bpmf)) {
        items.push({ type: 'syl', bpmf, keys: group.map((g) => g.ch).join('') + toneKey, lenient: lenientEnd, reordered: true });
        group = [];
        return;
      }
    }
    sequential(tone, toneKey, lenientEnd);
    group = [];
  };
  for (const ch of text) {
    if (ch in TONES && group.length) {
      flushGroup(TONES[ch], ch, false);
      continue;
    }
    const info = keyInfo(ch);
    if (info) {
      group.push({ cat: info[0], sym: info[1], ch });
      continue;
    }
    flushGroup('', '', true);
    lit(PUNCT[ch] ?? ch);
  }
  flushGroup('', '', false);
  return items;
}

/** True if the whole text looks like cleanly typed Bopomofo keystrokes. */
export function isCleanZhuyin(raw, dict) {
  const items = parse(raw, dict);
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
  let reordered = false;
  for (const it of parse(tok, dict)) {
    if (it.reordered) reordered = true;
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
  // An all-letter word that is only valid Bopomofo after reordering (e.g. "us" -> ㄋㄧ) might be English:
  // let its neighbours decide, like the short ambiguous words.
  if (clean && keys) return AMBIGUOUS_EN.has(tok) || (reordered && /^[a-z]+$/.test(tok)) ? 'amb' : 'zh';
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
    for (const it of parse(group, dict)) if (it.type === 'lit') pushLit(it.text); else items.push(it);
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
  /**
   * @param {Record<string,string>} json    reading -> "word score|word score"
   * @param {Record<string,string>} [bigram] char -> "<next char><score char>..." (see tools/build-bigram.mjs)
   */
  constructor(json, bigram = null, opts = {}) {
    this.raw = json;
    this.bigram = bigram;
    this.cache = new Map();
    // CONTEXT: weight of the character-pair bonus; TOPK: alternatives per reading to consider;
    // BEAM: how many partial sentences to keep per position.
    this.opts = { CONTEXT: 1, INNER: 0.7, TOPK: 12, BEAM: 24, ...opts };
  }
  /** How much more often character b follows a than by chance (log10 scale, 0 if unknown). */
  pair(a, b) {
    const s = this.bigram?.[a];
    if (!s) return 0;
    const i = s.indexOf(b);
    return i < 0 ? 0 : (s.charCodeAt(i + 1) - 48) / 10;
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
    return list;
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
  const { CONTEXT, INNER, TOPK, BEAM } = dict.opts;
  const useContext = !!dict.bigram && CONTEXT > 0;
  const pinAt = new Map();
  const covered = new Array(n).fill(-1); // index of the pin start covering position k
  for (const [p, pin] of pins) {
    const s = p - base;
    if (s < 0 || s >= n || s + pin.len > n) continue;
    pinAt.set(s, pin);
    for (let k = s; k < s + pin.len; k++) covered[k] = s;
  }
  // Context bonus for putting `word` after a sentence whose last character is `last`.
  const bonus = (last, word) => {
    if (!useContext) return 0;
    let b = last ? CONTEXT * dict.pair(last, word[0]) : 0;
    if (INNER) for (let k = 1; k < word.length; k++) b += INNER * dict.pair(word[k - 1], word[k]);
    return b;
  };
  // states[j]: Map(last character -> best partial sentence ending at j with that character)
  const states = Array.from({ length: n + 1 }, () => new Map());
  states[0].set('', { score: 0, prev: null });
  const relax = (j, word, last, score, prev, start, len) => {
    const cur = states[j].get(last);
    if (!cur || score > cur.score) states[j].set(last, { score, prev, start, len, word });
  };
  for (let i = 0; i < n; i++) {
    if (!states[i].size) continue;
    if (covered[i] >= 0 && covered[i] !== i) continue;
    // keep only the best few partial sentences (beam search)
    let from = [...states[i].entries()];
    if (from.length > BEAM) from = from.sort((a, b) => b[1].score - a[1].score).slice(0, BEAM);
    const edges = []; // [len, word, score]
    if (pinAt.has(i)) {
      const pin = pinAt.get(i);
      edges.push([pin.len, pin.word, 0]); // pinned choice
    } else {
      for (let len = 1; len <= MAX_LEN && i + len <= n; len++) {
        let ok = true;
        for (let k = i + 1; k < i + len; k++) if (covered[k] >= 0) { ok = false; break; }
        if (!ok) break;
        const cands = dict.lookup(run.slice(i, i + len).join('-'));
        if (cands.length) {
          const k = useContext ? TOPK : 1;
          for (let c = 0; c < Math.min(k, cands.length); c++) edges.push([len, cands[c].word, cands[c].score]);
        } else if (len === 1) edges.push([1, run[i], UNKNOWN_SCORE]);
      }
    }
    for (const [last, st] of from) {
      for (const [len, word, sc] of edges) {
        const isZh = !/^[ㄅ-ㄩ]/.test(word);
        const end = isZh ? word[word.length - 1] : '';
        relax(i + len, word, end, st.score + sc + (isZh ? bonus(last, word) : 0), st, i, len);
      }
    }
  }
  let bestEnd = null;
  for (const st of states[n].values()) if (!bestEnd || st.score > bestEnd.score) bestEnd = st;
  const out = [];
  for (let st = bestEnd; st && st.prev; st = st.prev) {
    out.push({ type: 'word', start: base + st.start, len: st.len, word: st.word,
      reading: run.slice(st.start, st.start + st.len).join('-') });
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
