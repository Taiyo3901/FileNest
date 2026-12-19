// chrome.storage の読み書き。
//  local   : 永続（rules / settings / moves / aliases / lastError）
//  session : Service Worker が再起動しても残る一時データ（ダウンロードごとのページ情報など）

const MAX_MOVES = 1000; // 履歴画面で検索できる件数
const MAX_ALIASES = 1000;

export async function getLocal(key, fallback) {
  const data = await chrome.storage.local.get(key);
  return data[key] ?? fallback;
}

export function setLocal(key, value) {
  return chrome.storage.local.set({ [key]: value });
}

export async function getSession(key) {
  const data = await chrome.storage.session.get(key);
  return data[key];
}

export function setSession(key, value) {
  return chrome.storage.session.set({ [key]: value });
}

export function removeSession(key) {
  return chrome.storage.session.remove(key);
}

export async function isPaused() {
  const settings = await getLocal('settings', {});
  return !!settings.paused;
}

export async function setPaused(paused) {
  const settings = await getLocal('settings', {});
  await setLocal('settings', { ...settings, paused });
}

export const getRules = () => getLocal('rules', []);
export const saveRules = (rules) => setLocal('rules', rules);
export const getFavorites = () => getLocal('favorites', []);
export const saveFavorites = (favorites) => setLocal('favorites', favorites);
export const getSettings = () => getLocal('settings', {});

/** 自動学習: サイトごとの前回の移動先。 */
export async function getLearned(host) {
  const learned = await getLocal('learned', {});
  return learned[host] || null;
}

export async function setLearned(host, destDir) {
  const learned = await getLocal('learned', {});
  learned[host] = { destDir, ts: Date.now() };
  await setLocal('learned', learned);
}

/** 移動の記録と、別名の対応表（移動後のパス → 表示名など）を保存する。 */
export async function recordMove(move, alias) {
  const moves = await getLocal('moves', []);
  moves.push(move);
  await setLocal('moves', moves.slice(-MAX_MOVES));

  const aliases = await getLocal('aliases', {});
  aliases[move.dest] = alias;
  const keys = Object.keys(aliases);
  if (keys.length > MAX_ALIASES) {
    for (const k of keys.slice(0, keys.length - MAX_ALIASES)) delete aliases[k];
  }
  await setLocal('aliases', aliases);
}

/** 履歴の 1 件と、その別名の記録を削除する（ファイルは触らない）。 */
export async function removeMove(moveId) {
  const moves = await getLocal('moves', []);
  const move = moves.find((m) => m.moveId === moveId);
  if (!move) return null;
  await setLocal('moves', moves.filter((m) => m.moveId !== moveId));
  const aliases = await getLocal('aliases', {});
  delete aliases[move.dest];
  await setLocal('aliases', aliases);
  return move;
}

export async function findMove(moveId) {
  const moves = await getLocal('moves', []);
  return moves.find((m) => m.moveId === moveId) || null;
}

export async function updateAlias(dest, displayName) {
  const aliases = await getLocal('aliases', {});
  if (aliases[dest]) {
    aliases[dest].displayName = displayName;
    await setLocal('aliases', aliases);
  }
  const moves = await getLocal('moves', []);
  const move = moves.find((m) => m.dest === dest);
  if (move) {
    move.displayName = displayName;
    await setLocal('moves', moves);
  }
}
