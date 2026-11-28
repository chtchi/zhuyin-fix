// 注音救星 content script: grab the gibberish, replace it with Chinese, show a candidate panel.
(() => {
  // Skip if a live copy is already here; replace a stale one left over from before an extension reload.
  if (window.__zhuyinFixAlive?.()) return;
  window.__zhuyinFixAlive = () => { try { return !!chrome.runtime?.id; } catch { return false; } };

  const send = (msg) => chrome.runtime.sendMessage(msg);
  const PAGE = 9;

  // ---------- text grabbing / replacing ----------
  const isAsciiTyping = (c) => (c >= ' ' && c <= '~') || c === ' ';
  function trailingRun(s) {
    let i = s.length;
    while (i > 0 && isAsciiTyping(s[i - 1])) i--;
    return s.slice(i).replace(/^[\s ]+/, '');
  }
  const normalize = (s) => s.replace(/ /g, ' ');
  const charLen = (s) => [...s].length;

  function deepActive() {
    let el = document.activeElement;
    while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
    return el;
  }
  const isTextInput = (el) =>
    el && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && /^(text|search|url|tel|)$/i.test(el.type)));

  // trailing ASCII run before the caret, trimmed to where the gibberish actually starts
  async function gibberishBefore(text) {
    const run = trailingRun(text);
    if (!run) return '';
    const start = await send({ type: 'zf-start', text: normalize(run) });
    return run.slice(typeof start === 'number' ? start : 0);
  }

  async function grab() {
    const el = deepActive();
    if (isTextInput(el)) {
      let s = el.selectionStart, e = el.selectionEnd;
      if (s === e) s = e - (await gibberishBefore(el.value.slice(0, e))).length;
      const raw = el.value.slice(s, e);
      return raw.trim() && { kind: 'input', el, start: s, raw };
    }
    const sel = getSelection();
    if (!sel || !sel.rangeCount) return null;
    const editable = el && (el.isContentEditable || el.closest?.('[contenteditable]'));
    if (sel.isCollapsed) {
      if (!editable) return null;
      const r0 = sel.getRangeAt(0).cloneRange();
      sel.modify('extend', 'backward', 'lineboundary');
      const before = sel.toString();
      sel.removeAllRanges();
      sel.addRange(r0);
      const run = await gibberishBefore(before);
      sel.removeAllRanges();
      sel.addRange(r0);
      if (!run) return null;
      for (let i = 0; i < charLen(run); i++) sel.modify('extend', 'backward', 'character');
    }
    const raw = sel.toString();
    if (!raw.trim()) return null;
    return { kind: editable ? 'editable' : 'readonly', el, raw };
  }

  function insertText(text) {
    return document.execCommand('insertText', false, text);
  }

  // Replace the currently-converted span (session.len chars) with newText.
  function replaceSpan(s, newText) {
    if (s.kind === 'input') {
      const { el } = s;
      el.focus();
      el.setSelectionRange(s.start, s.start + s.len);
      if (!insertText(newText)) {
        el.setRangeText(newText, s.start, s.start + s.len, 'end');
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }
    } else if (s.kind === 'editable') {
      const sel = getSelection();
      if (s.len != null) {
        sel.collapseToEnd();
        for (let i = 0; i < charLen(s.text); i++) sel.modify('extend', 'backward', 'character');
      }
      insertText(newText);
    }
    s.len = newText.length;
    s.text = newText;
  }

  // ---------- UI (shadow DOM so page CSS can't break it) ----------
  const host = document.createElement('div');
  host.style.cssText = 'all:initial;position:fixed;z-index:2147483647;top:0;left:0;';
  const root = host.attachShadow({ mode: 'closed' });
  root.innerHTML = `<style>
    :host { --bg:#ffffff; --fg:#1f2328; --muted:#6e7781; --line:#d8dee4; --soft:#f3f5f7;
      --accent:#0969da; --accent-bg:#e7f1fd; --shadow:0 4px 16px rgba(31,35,40,.14), 0 1px 3px rgba(31,35,40,.08); }
    @media (prefers-color-scheme: dark) { :host { --bg:#24292f; --fg:#e6edf3; --muted:#8b949e; --line:#3d444d; --soft:#2d333b;
      --accent:#4493f8; --accent-bg:#1c3456; --shadow:0 6px 20px rgba(0,0,0,.45); } }
    .panel { position:fixed; font:15px/1.4 system-ui,-apple-system,"Segoe UI","Microsoft JhengHei","PingFang TC","Noto Sans TC",sans-serif;
      color:var(--fg); background:var(--bg); border:1px solid var(--line); border-radius:6px; box-shadow:var(--shadow);
      min-width:220px; max-width:min(560px, calc(100vw - 16px)); overflow:hidden; }
    .chips { display:flex; flex-wrap:wrap; align-items:baseline; gap:1px; padding:8px 10px 6px; }
    .chip { padding:1px 3px; border-radius:3px; cursor:pointer; font-size:18px; box-shadow:inset 0 -2px 0 transparent; }
    .chip:hover { background:var(--soft); }
    .chip.lit { cursor:default; color:var(--muted); font-size:15px; white-space:pre; }
    .chip.lit:hover { background:none; }
    .chip.active { background:var(--accent-bg); box-shadow:inset 0 -2px 0 var(--accent); }
    .chip.pinned:not(.active) { box-shadow:inset 0 -1px 0 var(--muted); }
    .cands { display:flex; flex-wrap:wrap; gap:2px; padding:5px 6px; background:var(--soft); border-top:1px solid var(--line); }
    .cand { padding:2px 8px 2px 6px; border-radius:4px; cursor:pointer; font-size:16px; }
    .cand:hover { background:var(--line); }
    .cand.sel { background:var(--accent); color:#fff; }
    .more { margin-left:auto; align-self:center; color:var(--muted); font-size:11px; padding:0 4px; }
    .hint { color:var(--muted); font-size:11px; padding:4px 10px 6px; border-top:1px solid var(--line); }
    kbd { font:10.5px ui-monospace,SFMono-Regular,Consolas,monospace; padding:0 3px; border:1px solid var(--line); border-radius:3px; }
    .toast { position:fixed; font:13px system-ui,-apple-system,"Segoe UI","Microsoft JhengHei",sans-serif; color:var(--fg); background:var(--bg);
      border:1px solid var(--line); border-radius:6px; padding:6px 10px; box-shadow:var(--shadow); }
  </style><div class="panel" hidden><div class="chips"></div><div class="cands"></div>
  <div class="hint"><kbd>Tab</kbd> 換字　<kbd>←</kbd><kbd>→</kbd> 換詞　<kbd>Enter</kbd> 完成　<kbd>Ctrl</kbd>+<kbd>Z</kbd> 還原</div></div>
  <div class="toast" hidden></div>`;
  const panel = root.querySelector('.panel');
  const chipsEl = root.querySelector('.chips');
  const candsEl = root.querySelector('.cands');
  const toastEl = root.querySelector('.toast');
  panel.addEventListener('mousedown', (e) => e.preventDefault()); // keep focus in the text box

  let session = null;

  function ensureHost() {
    if (!host.isConnected) document.documentElement.appendChild(host);
  }
  // One-shot: when nothing is showing, take our element out of the page entirely.
  function maybeDetach() {
    if (!session && toastEl.hidden) host.remove();
  }

  function anchorRect(s) {
    if (s.kind === 'editable') {
      const sel = getSelection();
      if (sel.rangeCount) {
        const r = sel.getRangeAt(0).getBoundingClientRect();
        if (r.width || r.height) return r;
      }
    }
    return s.el?.getBoundingClientRect?.() ?? { left: 20, bottom: 20, top: 20 };
  }

  function place(el, rect) {
    el.style.left = Math.max(8, Math.min(rect.left, innerWidth - el.offsetWidth - 8)) + 'px';
    const below = rect.bottom + 6;
    el.style.top = (below + el.offsetHeight > innerHeight ? Math.max(8, rect.top - el.offsetHeight - 6) : below) + 'px';
  }

  let toastTimer;
  function toast(msg, rect) {
    ensureHost();
    toastEl.textContent = msg;
    toastEl.hidden = false;
    place(toastEl, rect ?? { left: innerWidth / 2 - 100, bottom: 40, top: 40 });
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastEl.hidden = true; maybeDetach(); }, 2500);
  }

  async function render() {
    const s = session;
    chipsEl.textContent = '';
    for (const seg of s.result.segments) {
      const c = document.createElement('span');
      c.className = 'chip';
      if (seg.type === 'lit') {
        c.classList.add('lit');
        c.textContent = seg.text;
      } else {
        c.textContent = seg.word;
        c.title = seg.reading.replaceAll('-', ' ');
        if (seg.start === s.active) c.classList.add('active');
        if (s.pins.has(seg.start)) c.classList.add('pinned');
        c.onclick = () => { s.active = seg.start; loadCands(); };
      }
      chipsEl.appendChild(c);
    }
    if (!s.cands) {
      s.cands = await send({ type: 'zf-candidates', syllables: s.result.syllables, pos: s.active });
      // highlight whatever is currently shown for this word
      const seg = s.result.segments.find((x) => x.type === 'word' && x.start === s.active);
      s.sel = s.cands.findIndex((c) => seg && c.word === seg.word && c.len === seg.len);
    }
    if (session !== s) return;
    candsEl.textContent = '';
    const page = Math.floor(Math.max(s.sel, 0) / PAGE);
    s.cands.slice(page * PAGE, page * PAGE + PAGE).forEach((cand, i) => {
      const c = document.createElement('span');
      c.className = 'cand' + (page * PAGE + i === s.sel ? ' sel' : '');
      c.textContent = cand.word;
      c.onclick = () => run(() => apply(cand, true));
      candsEl.appendChild(c);
    });
    if (s.cands.length > PAGE) {
      const more = document.createElement('span');
      more.className = 'more';
      more.textContent = `${page + 1}/${Math.ceil(s.cands.length / PAGE)}`;
      candsEl.appendChild(more);
    }
    panel.hidden = false;
    place(panel, anchorRect(s));
  }

  function loadCands() {
    session.cands = null;
    return render();
  }

  // Serialize edits so fast repeated Tab presses apply in order.
  let queue = Promise.resolve();
  const run = (fn) => (queue = queue.then(fn).catch(() => {}));

  // Put `cand` in place of the active word. advance=true (mouse pick) moves on to the next word.
  async function apply(cand, advance) {
    const s = session;
    if (!s) return;
    const pos = s.active;
    for (const [p, pin] of [...s.pins]) if (p < pos + cand.len && pos < p + pin.len) s.pins.delete(p);
    s.pins.set(pos, { len: cand.len, word: cand.word, reading: cand.reading });
    const result = await send({ type: 'zf-decode', text: s.raw, pins: [...s.pins] });
    if (session !== s) return;
    s.result = result;
    replaceSpan(s, result.text);
    if (advance) {
      const words = result.segments.filter((x) => x.type === 'word');
      s.active = (words.find((x) => x.start >= pos + cand.len) ?? words.find((x) => x.start === pos) ?? words[0]).start;
      s.cands = null;
    } else {
      s.sel = s.cands.indexOf(cand);
    }
    await render();
  }

  // Tab / Shift+Tab: swap the active word for the next / previous candidate in place.
  function cycle(dir) {
    run(() => {
      const s = session;
      if (!s?.cands?.length) return;
      const n = s.cands.length;
      const next = s.sel < 0 ? (dir > 0 ? 0 : n - 1) : (s.sel + dir + n) % n;
      return apply(s.cands[next], false);
    });
  }

  function close() {
    if (!session) return;
    session = null;
    panel.hidden = true;
    // Stop listening to the page as soon as the panel is gone.
    window.removeEventListener('keydown', onKeydown, true);
    document.removeEventListener('mousedown', onMousedown, true);
    maybeDetach();
  }

  function moveActive(dir) {
    const words = session.result.segments.filter((x) => x.type === 'word');
    const i = words.findIndex((x) => x.start === session.active);
    const next = words[Math.max(0, Math.min(words.length - 1, i + dir))];
    if (next) { session.active = next.start; return loadCands(); }
  }

  function onKeydown(e) {
    if (!session) return;
    const k = e.key;
    let handled = true;
    if (k === 'Tab') cycle(e.shiftKey ? -1 : 1);
    else if (k === 'ArrowDown') cycle(1);
    else if (k === 'ArrowUp') cycle(-1);
    else if (k === 'ArrowLeft') run(() => moveActive(-1));
    else if (k === 'ArrowRight') run(() => moveActive(1));
    else if (k === 'Enter' || k === 'Escape') close();
    else { handled = false; if (!['Shift', 'Control', 'Alt', 'Meta'].includes(k)) close(); }
    if (handled) { e.preventDefault(); e.stopPropagation(); }
  }
  function onMousedown(e) {
    if (session && !e.composedPath().includes(host)) close();
  }

  async function trigger() {
    close();
    const g = await grab();
    if (!g) return toast('沒有找到注音亂碼（英文會保留原樣）。可以先選取要轉換的文字再試一次。');
    const raw = normalize(g.raw);
    const result = await send({ type: 'zf-decode', text: raw, pins: [] });
    if (!result || result.error) return toast('轉換失敗：' + (result?.error ?? '背景程式沒有回應'));
    ensureHost();
    if (g.kind === 'readonly') {
      // Not editable: just show the result so it can be copied.
      try { await navigator.clipboard.writeText(result.text); } catch {}
      return toast(`${result.text}（已複製）`, getSelection().getRangeAt(0).getBoundingClientRect());
    }
    session = { ...g, raw, result, pins: new Map(), sel: -1, cands: null, len: null, text: null };
    if (g.kind === 'input') session.len = g.raw.length;
    replaceSpan(session, result.text);
    const first = result.segments.find((x) => x.type === 'word');
    if (!first) { session = null; maybeDetach(); return; }
    session.active = first.start;
    // Listen to keys/clicks only while the panel is open.
    window.addEventListener('keydown', onKeydown, true);
    document.addEventListener('mousedown', onMousedown, true);
    render();
  }

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg?.type !== 'zf-trigger') return;
    sendResponse(true); // tells the background the script is alive
    if (msg.force || document.hasFocus()) trigger();
  });
})();
