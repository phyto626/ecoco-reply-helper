// 側邊欄：嵌入回覆平台，在平台和 FB 頁面之間傳話

const SITE = 'https://phyto626.github.io/ecoco-reply-helper/';
const SITE_ORIGIN = new URL(SITE).origin;
const FACEBOOK = /^https:\/\/(www|business)\.facebook\.com\//;

const frame = document.getElementById('site');
const problem = document.getElementById('problem');
let windowId;
let siteReady = false;
let loadTimer;

function load() {
  siteReady = false;
  problem.hidden = true;
  frame.hidden = false;
  frame.src = SITE;
  clearTimeout(loadTimer);
  loadTimer = setTimeout(() => {
    if (siteReady) return;
    frame.hidden = true;
    problem.hidden = false;
  }, 15000);
}

const tellSite = message => frame.contentWindow.postMessage(message, SITE_ORIGIN);

// 右鍵選單送來的留言：讀到後立刻刪除
async function sendQuery() {
  if (!siteReady) return;
  const key = 'query:' + windowId;
  const text = (await chrome.storage.session.get(key))[key];
  if (!text) return;
  await chrome.storage.session.remove(key);
  tellSite({ type: 'search', text });
}

async function fillActiveTab(text) {
  const [tab] = await chrome.tabs.query({ active: true, windowId });
  if (!FACEBOOK.test(tab?.url || '')) return { status: 'not-facebook' };

  const run = async (func, args, target) =>
    chrome.scripting.executeScript({ target: { tabId: tab.id, ...target }, func, args });

  const [main] = await run(fillReplyBox, [text], {});
  if (main.result.status !== 'in-frame') return main.result;

  // 游標在內嵌框架裡：只有一個框架符合時才填，避免填錯地方
  const frames = await run(() => {
    const el = document.activeElement;
    return window !== top && !!el && (el.isContentEditable || el.tagName === 'TEXTAREA');
  }, [], { allFrames: true });
  const matched = frames.filter(f => f.result);
  if (matched.length !== 1) return { status: 'no-editor' };
  const [inner] = await run(fillReplyBox, [text], { frameIds: [matched[0].frameId] });
  return inner.result;
}

window.addEventListener('message', async e => {
  if (e.source !== frame.contentWindow || e.origin !== SITE_ORIGIN) return;
  const { type, id, text } = e.data || {};
  if (type === 'ready') {
    siteReady = true;
    sendQuery();
  }
  if (type === 'fill' && typeof text === 'string') {
    const result = await fillActiveTab(text).catch(() => ({ status: 'failed' }));
    tellSite({ type: 'filled', id, ...result });
  }
});

chrome.storage.session.onChanged.addListener(changes => {
  if (changes['query:' + windowId]?.newValue) sendQuery();
});

document.getElementById('retry').addEventListener('click', load);

chrome.windows.getCurrent().then(w => { windowId = w.id; load(); });
