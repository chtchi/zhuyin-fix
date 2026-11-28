import { Dictionary, parseMixed, decode, candidates, gibberishStart } from './engine.js';

let dictPromise = null;
function getDict() {
  dictPromise ??= (async () => {
    const load = async (f) => (await fetch(chrome.runtime.getURL(f))).json();
    const [json, bigram] = await Promise.all([load('dict.json'), load('bigram.json')]);
    return new Dictionary(json, bigram);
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
    // One-shot: the script is only put into the page now, when the user asked for it
    // (pressing the shortcut / using the menu grants temporary activeTab access).
    const inject = (target) => chrome.scripting.executeScript({ target, files: ['content.js'] });
    if (frameId != null) await inject({ tabId, frameIds: [frameId] });
    else await inject({ tabId, allFrames: true }).catch(() => inject({ tabId, frameIds: [0] }));
    await chrome.tabs.sendMessage(tabId, msg, opts);
  } catch (e) {
    // Pages like chrome://, the Web Store or the PDF viewer can't be scripted.
    console.warn('zhuyin-fix: cannot run on this page', e);
    chrome.action.setBadgeBackgroundColor({ color: '#cf222e', tabId });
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
  }
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg?.type?.startsWith('zf-') || msg.type === 'zf-trigger') return;
  handle(msg).then(sendResponse, (e) => sendResponse({ error: String(e) }));
  return true;
});
