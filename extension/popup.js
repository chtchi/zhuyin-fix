const $ = (id) => document.getElementById(id);
const send = (msg) => chrome.runtime.sendMessage(msg);
let raw = '', pins = new Map(), result = null, active = null;

async function update() {
  result = await send({ type: 'zf-decode', text: raw, pins: [...pins] });
  const out = $('out');
  out.textContent = '';
  if (raw.trim()) {
    for (const seg of result.segments) {
      const c = document.createElement('span');
      c.className = 'chip' + (seg.type === 'lit' ? ' lit' : '') + (seg.start === active ? ' active' : '');
      c.textContent = seg.type === 'lit' ? seg.text : seg.word;
      if (seg.type === 'word') {
        c.title = seg.reading.replaceAll('-', ' ');
        c.onclick = () => { active = active === seg.start ? null : seg.start; update(); };
      }
      out.appendChild(c);
    }
  }
  $('copy').disabled = !raw.trim();
  const cands = $('cands');
  cands.textContent = '';
  cands.hidden = active == null;
  if (active != null) {
    for (const cand of await send({ type: 'zf-candidates', syllables: result.syllables, pos: active })) {
      const b = document.createElement('span');
      b.className = 'cand';
      b.textContent = cand.word;
      b.onclick = async () => {
        for (const [p, pin] of [...pins]) if (p < active + cand.len && active < p + pin.len) pins.delete(p);
        pins.set(active, { len: cand.len, word: cand.word, reading: cand.reading });
        await send({ type: 'zf-learn', pairs: [[cand.reading, cand.word]] });
        active = null;
        update();
        showMemory();
      };
      cands.appendChild(b);
    }
  }
}

async function showMemory() {
  const { remembered } = await send({ type: 'zf-stats' });
  $('memory').textContent = remembered
    ? `已記住你改過的 ${remembered} 個詞，下次會優先使用。`
    : '你改過的字會被記住，下次優先使用。';
  $('forget').hidden = !remembered;
  $('forget').textContent = '清除';
  delete $('forget').dataset.confirm;
}

$('in').addEventListener('input', (e) => { raw = e.target.value; pins = new Map(); active = null; update(); });
$('copy').onclick = async () => {
  await navigator.clipboard.writeText(result?.text ?? '');
  $('copy').textContent = '已複製 ✓';
  setTimeout(() => ($('copy').textContent = '複製'), 1500);
};
$('forget').onclick = async () => {
  const btn = $('forget');
  if (!btn.dataset.confirm) {
    btn.dataset.confirm = '1';
    btn.textContent = '確定要清除？再按一次';
    return;
  }
  await send({ type: 'zf-forget' });
  showMemory();
  update();
};
$('shortcuts').onclick = () => chrome.tabs.create({ url: 'chrome://extensions/shortcuts' });

chrome.commands.getAll((cmds) => {
  const key = cmds.find((c) => c.name === 'convert')?.shortcut || '未設定';
  $('key').textContent = $('key2').textContent = key;
});
update();
showMemory();
