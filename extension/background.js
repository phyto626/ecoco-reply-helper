// 右鍵選單「用 ECOCO 找回覆」：開啟側邊欄，並把選取的留言交給它搜尋

const FACEBOOK = ['https://www.facebook.com/*', 'https://business.facebook.com/*'];

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: 'find-reply',
      title: '用 ECOCO 找回覆',
      contexts: ['selection'],
      documentUrlPatterns: FACEBOOK
    });
  });
});

chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });

chrome.contextMenus.onClicked.addListener((info, tab) => {
  // 必須在點擊當下立刻開啟，前面不能有 await，否則 Chrome 會拒絕
  chrome.sidePanel.open({ windowId: tab.windowId });

  // 只存在記憶體（storage.session），側邊欄讀到後就刪除
  chrome.storage.session.set({ ['query:' + tab.windowId]: info.selectionText });

  chrome.scripting.executeScript({
    target: { tabId: tab.id, frameIds: [info.frameId] },
    func: rememberComment
  }).catch(() => { /* 記不住位置時，仍可自己點回覆框再填入 */ });
});

// 在 FB 頁面執行：記住選取的是哪一則留言，之後「填入」才知道要開哪一個回覆框
function rememberComment() {
  const node = getSelection().anchorNode;
  const el = node && (node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement);
  window.__ecocoPicked = {
    comment: el?.closest('[role="article"]') || null,
    focusedThen: document.activeElement
  };
}
