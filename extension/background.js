import { Dictionary, parseMixed, decode, candidates, gibberishStart } from './engine.js';

let dictPromise = null;
function getDict() {
  dictPromise ??= (async () => {
    const json = await (await fetch(chrome.runtime.getURL('dict.json'))).json();
    const dict = new Dictionary(json);
    const { userPhrases = {} } = await chrome.storage.local.get('userPhrases');
    for (const [reading, words] of Object.entries(userPhrases)) for (const w of words) dict.learn(reading, w);
    return dict;
  })();
  return dictPromise;
}

async function trigger(tabId, frameId) {
  // frameId known (context menu) -> act in that frame even if focus checks are flaky
  const opts = frameId == null ? {} : { frameId };
  const msg = { type: 'zf-trigger', force: frameId != null };
  try {
    await chrome.tabs.sendMessage(tabId, msg, opts);
    return;
  } catch {
    // No content script yet: tab was opened before the extension was installed/updated.
  }
  try {
    await chrome.scripting.executeScript({
      target: frameId == null ? { tabId, allFrames: true } : { tabId, frameIds: [frameId] },
      files: ['content.js'],
    });
    await chrome.tabs.sendMessage(tabId, msg, opts);
  } catch (e) {
    // Pages like chrome://, the Web Store or the PDF viewer can't be scripted.
    console.warn('zhuyin-fix: cannot run on this page', e);
    chrome.action.setBadgeBackgroundColor({ color: '#c2410c', tabId });
    chrome.action.setBadgeText({ text: '!', tabId });
    chrome.action.setTitle({ title: '注音救星：這個頁面不能使用（例如 chrome:// 或線上應用程式商店）', tabId });
    setTimeout(() => chrome.action.setBadgeText({ text: '', tabId }), 4000);
  }
}

self.zfTrigger = trigger; // handy for debugging/tests from the service worker console

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({ id: 'zf-convert', title: '轉成注音中文（注音救星）', contexts: ['selection', 'editable'] });
});
chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === 'zf-convert' && tab) trigger(tab.id, info.frameId);
});
chrome.commands.onCommand.addListener((cmd, tab) => {
  if (cmd === 'convert' && tab) trigger(tab.id);
});

async function handle(msg) {
  const dict = await getDict();
  switch (msg.type) {
    case 'zf-decode': {
      const { segments, text, syllables } = decode(parseMixed(msg.text, dict), dict, new Map(msg.pins ?? []));
      return { segments, text, syllables };
    }
    case 'zf-start':
      return gibberishStart(msg.text, dict);
    case 'zf-candidates':
      return candidates(msg.syllables, msg.pos, dict);
    case 'zf-learn': {
      const { userPhrases = {}, learnOrder = [] } = await chrome.storage.local.get(['userPhrases', 'learnOrder']);
      for (const [reading, word] of msg.pairs) {
        dict.learn(reading, word);
        const list = (userPhrases[reading] ??= []);
        if (!list.includes(word)) list.push(word);
        const key = `${reading}\t${word}`;
        learnOrder.splice(0, learnOrder.length, key, ...learnOrder.filter((k) => k !== key)); // newest first
      }
      await chrome.storage.local.set({ userPhrases, learnOrder });
      return true;
    }
    case 'zf-stats': {
      const { userPhrases = {} } = await chrome.storage.local.get('userPhrases');
      return { remembered: Object.values(userPhrases).reduce((n, ws) => n + ws.length, 0) };
    }
    case 'zf-list': {
      const { userPhrases = {}, learnOrder = [] } = await chrome.storage.local.get(['userPhrases', 'learnOrder']);
      const rank = (r, w) => { const i = learnOrder.indexOf(`${r}\t${w}`); return i < 0 ? Infinity : i; };
      return Object.entries(userPhrases)
        .flatMap(([reading, words]) => words.map((word) => ({ reading, word })))
        .sort((a, b) => rank(a.reading, a.word) - rank(b.reading, b.word)); // newest first
    }
    case 'zf-unlearn': {
      const { userPhrases = {} } = await chrome.storage.local.get('userPhrases');
      const list = (userPhrases[msg.reading] ?? []).filter((w) => w !== msg.word);
      if (list.length) userPhrases[msg.reading] = list;
      else delete userPhrases[msg.reading];
      const { learnOrder = [] } = await chrome.storage.local.get('learnOrder');
      await chrome.storage.local.set({ userPhrases, learnOrder: learnOrder.filter((k) => k !== `${msg.reading}\t${msg.word}`) });
      dict.unlearn(msg.reading, msg.word);
      return true;
    }
    case 'zf-forget': {
      await chrome.storage.local.remove(['userPhrases', 'learnOrder']);
      dictPromise = null;
      return true;
    }
  }
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg?.type?.startsWith('zf-') || msg.type === 'zf-trigger') return;
  handle(msg).then(sendResponse, (e) => sendResponse({ error: String(e) }));
  return true;
});
