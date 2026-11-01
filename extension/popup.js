const $ = (id) => document.getElementById(id);
const send = (msg) => chrome.runtime.sendMessage(msg);
let raw = '', pins = new Map(), result = null, active = null;

async function update() {
  result = await send({ type: 'zf-decode', text: raw, pins: [...pins] });
  const out = $('out');
  out.textContent = '';
  for (const seg of result.segments) {
    const c = document.createElement('span');
    c.className = 'chip' + (seg.type === 'lit' ? ' lit' : '') + (seg.start === active ? ' active' : '');
    c.textContent = seg.type === 'lit' ? seg.text : seg.word;
    if (seg.type === 'word') {
      c.title = seg.reading.replaceAll('-', ' ');
      c.onclick = () => { active = seg.start; update(); };
    }
    out.appendChild(c);
  }
  const cands = $('cands');
  cands.textContent = '';
  if (active != null && active < result.syllables.length) {
    for (const cand of await send({ type: 'zf-candidates', syllables: result.syllables, pos: active })) {
      const b = document.createElement('span');
      b.className = 'cand';
      b.textContent = cand.word;
      b.onclick = () => {
        for (const [p, pin] of [...pins]) if (p < active + cand.len && active < p + pin.len) pins.delete(p);
        pins.set(active, { len: cand.len, word: cand.word, reading: cand.reading });
        send({ type: 'zf-learn', pairs: [[cand.reading, cand.word]] });
        active = null;
        update();
      };
      cands.appendChild(b);
    }
  }
}

$('in').addEventListener('input', (e) => { raw = e.target.value; pins = new Map(); active = null; update(); });
$('copy').onclick = async () => { await navigator.clipboard.writeText(result?.text ?? ''); $('status').textContent = '已複製'; };
$('forget').onclick = async () => { await send({ type: 'zf-forget' }); $('status').textContent = '已清除學習紀錄'; update(); };
update();
