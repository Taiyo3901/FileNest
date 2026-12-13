// 3つの画面（ポップアップ・設定・履歴）で共通の、DOM 操作の小さな道具。
import { STR } from '../../shared/strings.js';

export const $ = (id) => document.getElementById(id);

/** 要素を作る。el('button', { className: 'primary' }, '保存') のように使う。 */
export function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

/** エラー（{ message, hint }）を box に表示する。 */
export function showError(box, error) {
  box.replaceChildren(
    el('b', {}, error.message || STR.common.errorFallback),
    ...(error.hint ? [el('br'), `${STR.common.hintLabel}: ${error.hint}`] : [])
  );
  box.classList.remove('hidden');
}
