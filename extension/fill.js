// 在 FB 頁面執行：把範本填進回覆框。只填文字，永遠不送出。
//
// 填到哪裡：
//   1. 使用者點過、游標還在的回覆框
//   2. 沒有的話，打開選取的那則留言底下的「回覆」
// 兩者都沒有就不填，由側邊欄請使用者直接貼上，不猜測位置。
//
// 這個函式會被整個送進頁面執行，不能使用函式外面的變數。
async function fillReplyBox(text) {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const isBox = el => !!el && (el.isContentEditable || el.tagName === 'TEXTAREA');
  // 只比對文字和數字：FB 可能把 emoji 換成圖片，換行也會變成段落
  const letters = s => String(s || '').replace(/[^\p{L}\p{N}]/gu, '');
  const content = el => letters(el.tagName === 'TEXTAREA' ? el.value : el.innerText);

  const picked = window.__ecocoPicked;
  let box = document.activeElement;
  if (box?.tagName === 'IFRAME') return { status: 'in-frame' };

  // 游標若從選取留言之前就停在某個框，那是別則留言的回覆框，不能用
  if (!isBox(box) || box === picked?.focusedThen) box = await openReplyBox(picked?.comment);
  if (!box) return { status: 'no-editor' };

  const last = window.__ecocoFilled;
  if (last && last.box === box && content(box).includes(last.letters)) return { status: 'occupied' };

  box.focus();
  if (box.isContentEditable) {
    const sel = getSelection();
    if (!sel.rangeCount || !box.contains(sel.anchorNode)) {
      sel.selectAllChildren(box);
      sel.collapseToEnd();
    }
    await wait(50); // 等編輯器同步游標位置
  }

  const want = letters(text), before = content(box);
  const filled = () => content(box).includes(want) && content(box) !== before;
  const settle = async () => { for (let i = 0; i < 10 && !filled(); i++) await wait(50); };

  if (box.isContentEditable) {
    const data = new DataTransfer();
    data.setData('text/plain', text);
    box.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
    await settle();
  }
  // 內容完全沒變才試第二種方法，避免填兩次
  if (!filled() && content(box) === before) {
    document.execCommand('insertText', false, text);
    await settle();
  }
  if (!filled()) return { status: 'failed' };

  window.__ecocoFilled = { box, letters: want };
  if (picked) picked.comment = null; // 用過就忘，下一則要重新選取
  box.scrollIntoView({ block: 'nearest' });
  box.animate([{ boxShadow: '0 0 0 3px #FF5000' }, { boxShadow: '0 0 0 3px transparent' }], 1800);
  const label = box.getAttribute('aria-label') || box.getAttribute('aria-placeholder') || box.placeholder || '';
  return { status: 'filled', label: label.trim().slice(0, 30) };

  async function openReplyBox(comment) {
    if (!comment?.isConnected) return null;
    const buttons = [...comment.querySelectorAll('[role="button"], button')].filter(b =>
      b.closest('[role="article"]') === comment && /^(回覆|Reply)$/.test(b.textContent.trim()));
    if (buttons.length !== 1) return null; // 選到的是貼文本身，或版面改了，不冒險
    const before = document.activeElement;
    buttons[0].click();
    for (let i = 0; i < 20; i++) {
      await wait(100);
      const el = document.activeElement;
      const isBelow = comment.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING;
      if (isBox(el) && el !== before && isBelow) return el;
    }
    return null;
  }
}
