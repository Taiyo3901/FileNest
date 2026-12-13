// クリックされたリンク／ボタンの文字を Service Worker へ送る。
// ダウンロード開始より前にクリックが起きるので、後で「リンクの文字」を別名に使える。
(() => {
  const TARGET = 'a[href], button, [role="button"], input[type="submit"], input[type="button"]';

  function labelOf(el) {
    let text = (el.innerText || el.textContent || el.value || '').trim();
    if (!text) text = el.getAttribute('aria-label') || el.getAttribute('title') || '';
    if (!text) {
      const img = el.querySelector && el.querySelector('img[alt]');
      if (img) text = img.alt;
    }
    return text.replace(/\s+/g, ' ').trim().slice(0, 120);
  }

  function onClick(e) {
    const el = e.target instanceof Element ? e.target.closest(TARGET) : null;
    if (!el) return;
    try {
      chrome.runtime
        .sendMessage({ type: 'click', text: labelOf(el), href: el.href || '' })
        .catch(() => {});
    } catch (_) {
      // 拡張機能の再読み込み直後などは送れない。無視してよい
    }
  }

  // 画面遷移で捨てられないよう、キャプチャ段階で拾う
  document.addEventListener('click', onClick, true);
  document.addEventListener('auxclick', onClick, true);
  // 右クリックメニューで保存するときも、リンクの文字を拾えるようにする
  document.addEventListener('contextmenu', onClick, true);
})();
