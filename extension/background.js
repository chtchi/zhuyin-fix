import { Dictionary, parse, decode, candidates, gibberishStart } from './engine.js';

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
  try {
    await chrome.tabs.sendMessage(tabId, { type: 'zf-trigger' }, frameId == null ? {} : { frameId });
  } catch {
    // content script not injected (e.g. tab opened before install, or chrome:// page)
  }
}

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
      const { segments, text, syllables } = decode(parse(msg.text), dict, new Map(msg.pins ?? []));
      return { segments, text, syllables };
    }
    case 'zf-start':
      return gibberishStart(msg.text, dict);
    case 'zf-candidates':
      return candidates(msg.syllables, msg.pos, dict);
    case 'zf-learn': {
      const { userPhrases = {} } = await chrome.storage.local.get('userPhrases');
      for (const [reading, word] of msg.pairs) {
        dict.learn(reading, word);
        const list = (userPhrases[reading] ??= []);
        if (!list.includes(word)) list.push(word);
      }
      await chrome.storage.local.set({ userPhrases });
      return true;
    }
    case 'zf-forget': {
      await chrome.storage.local.remove('userPhrases');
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
