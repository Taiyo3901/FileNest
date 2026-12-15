// 画面から Service Worker・storage を呼ぶ入口。chrome.* の直接呼び出しをここに集める。
import { ensureExtension, sanitize } from '../../shared/alias.js';
import { STR } from '../../shared/strings.js';

/** Service Worker へメッセージを送る（type は service-worker.js の onMessage を参照）。 */
export const send = (type, payload = {}) => chrome.runtime.sendMessage({ type, ...payload });

export async function getLocal(key, fallback) {
  const data = await chrome.storage.local.get(key);
  return data[key] ?? fallback;
}

/** 設定（settings）の1項目だけを更新する。 */
export async function updateSetting(key, value) {
  const settings = await getLocal('settings', {});
  await chrome.storage.local.set({ settings: { ...settings, [key]: value } });
}

/** 配列（rules / favorites）を読み、fn で変えて保存する。 */
export async function updateList(key, fn) {
  const list = await getLocal(key, []);
  await chrome.storage.local.set({ [key]: fn(list) });
}

/**
 * 移動履歴のうち、実体のファイルが削除済みのものを除く。取消済みの履歴は、実体が無いのが正常なので残す。
 * ホストに接続できない場合は、すべて残す。
 */
export async function withoutDeleted(moves) {
  const targets = moves.filter((m) => !m.undone).map((m) => m.dest);
  if (!targets.length) return moves;
  const res = await send('findMissing', { paths: targets });
  const missing = new Set(res?.ok ? res.missing : []);
  return moves.filter((m) => m.undone || !missing.has(m.dest));
}

/** 移動履歴の1件について、表示名を変更する（空欄なら別名を解除）。 */
export async function renameAlias(move, rawName) {
  const name = sanitize(rawName);
  const displayName = name ? ensureExtension(name, move.finalName) : '';
  const res = await send('renameAlias', { dest: move.dest, displayName });
  if (!res.ok) return { ok: false, message: res.error.message };
  return { ok: true, displayName, message: displayName ? STR.common.renamed : STR.common.aliasCleared };
}
