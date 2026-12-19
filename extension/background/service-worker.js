// バックグラウンド処理の中心。
// Service Worker は止まったり再起動したりするので、
//  - イベントの登録は必ずトップレベルで行い、
//  - 途中の状態は chrome.storage.session に置く。
import { buildDisplayName, basename } from '../shared/alias.js';
import { callHost, HostError } from './host-client.js';
import { findRule, normalizeHost, normalizePrefix, parseUrl } from '../shared/matcher.js';
import { STR } from '../shared/strings.js';
import { playMoveAnimation, watchDownloadProgress } from './icon-animation.js';
import * as store from './store.js';

const CLICK_WINDOW_MS = 10000; // クリックからダウンロード開始までを同じ操作とみなす時間
const ICON = chrome.runtime.getURL('icons/icon128.png'); // 通知の画像は Service Worker の場所が基準になるため、絶対 URL にする
const MENU_CONTEXTS = ['link', 'image', 'video', 'audio'];
const productName = () => chrome.runtime.getManifest().name;

// ---------- バッジ（一時停止の表示） ----------

async function refreshBadge() {
  const paused = await store.isPaused();
  await chrome.action.setBadgeText({ text: paused ? 'OFF' : '' });
  await chrome.action.setBadgeBackgroundColor({ color: '#c0392b' });
}

// ---------- Chrome 標準のダウンロード表示（バブル、ツールバーのアイコンの動き） ----------

/** 設定に合わせて、標準の表示を隠す・戻す。永続するか不明なので、Service Worker の起動のたびに適用する。 */
async function applyDownloadUi() {
  const settings = await store.getSettings();
  try {
    await chrome.downloads.setUiOptions({ enabled: !settings.hideDownloadUi });
  } catch (e) {
    // 他の拡張機能が隠している間は、表示を戻す指定がエラーになる
    console.warn('ダウンロード表示の設定を変更できません', e);
  }
}

applyDownloadUi();
watchDownloadProgress(); // Service Worker の再起動時に、進行中のダウンロードがあれば表示を再開する

chrome.runtime.onInstalled.addListener(() => {
  refreshBadge();
  rebuildMenus();
  applyDownloadUi();
});
chrome.runtime.onStartup.addListener(() => {
  refreshBadge();
  rebuildMenus();
  applyDownloadUi();
});
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (changes.settings) {
    refreshBadge();
    applyDownloadUi();
  }
  if (changes.favorites) rebuildMenus();
});

// ---------- ダウンロードを始めたページの特定 ----------

async function activeTabInfo() {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  return tab ? { pageUrl: tab.url || '', pageTitle: tab.title || '' } : null;
}

/**
 * ダウンロードを始めたページを決める。ファイルのURLではなく「ページ」で判定する（CDN 対策）。
 * 1) 直前にクリックしたタブ  2) referrer（パスがあるとき）  3) アクティブなタブ  4) referrer
 * referrer は既定の設定だと別サイト宛てに「サイト名だけ」に削られることがあるため、
 * クリック情報があればそちらを先に使う。
 */
async function resolveSource(item) {
  const click = await store.getSession('lastClick');
  if (click && Date.now() - click.ts < CLICK_WINDOW_MS) {
    return { pageUrl: click.pageUrl, pageTitle: click.pageTitle, linkText: click.text, via: 'click' };
  }
  const ref = parseUrl(item.referrer);
  if (ref && ref.pathname !== '/') {
    return { pageUrl: item.referrer, pageTitle: '', linkText: '', via: 'referrer' };
  }
  const tab = await activeTabInfo();
  if (tab && tab.pageUrl && (!ref || parseUrl(tab.pageUrl)?.origin === ref.origin)) {
    return { ...tab, linkText: '', via: 'activeTab' };
  }
  return { pageUrl: item.referrer || '', pageTitle: '', linkText: '', via: 'referrer' };
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  switch (msg?.type) {
    case 'click':
      if (sender.tab) {
        store.setSession('lastClick', {
          tabId: sender.tab.id,
          text: msg.text || '',
          pageUrl: sender.tab.url || '',
          pageTitle: sender.tab.title || '',
          ts: Date.now(),
        });
      }
      return false;
    case 'checkHost':
      checkHost().then(sendResponse);
      return true;
    case 'addRuleWithPicker':
      addRuleWithPicker(msg).then(sendResponse);
      return true;
    case 'addFavorite':
      addFavoriteWithPicker().then(sendResponse);
      return true;
    case 'renameAlias':
      renameAlias(msg).then(sendResponse);
      return true;
    case 'openFolder':
      openFolder(msg.dest).then(() => sendResponse({ ok: true }));
      return true;
    case 'findMissing':
      findMissing(msg.paths).then(sendResponse);
      return true;
    case 'removeHistory':
      store.removeMove(msg.moveId).then((move) => sendResponse({ ok: !!move }));
      return true;
    case 'deleteFile':
      deleteFile(msg.moveId).then(sendResponse);
      return true;
    default:
      return false;
  }
});

chrome.downloads.onCreated.addListener(async (item) => {
  watchDownloadProgress();
  const info = await resolveSource(item);
  await store.setSession(`dl:${item.id}`, info);
});

// ---------- 完了 → 判定 → 移動 ----------

chrome.downloads.onChanged.addListener(async (delta) => {
  const state = delta.state?.current;
  if (state === 'interrupted') {
    await store.removeSession(`dl:${delta.id}`);
    await store.removeSession(`fav:${delta.id}`);
  } else if (state === 'complete') {
    await onCompleted(delta.id);
  }
});

async function onCompleted(downloadId) {
  const key = `dl:${downloadId}`;
  const info = await store.getSession(key);
  await store.removeSession(key);

  const [item] = await chrome.downloads.search({ id: downloadId });
  if (!item || item.exists === false || !item.filename) return;
  const file = { path: item.filename, fileUrl: item.finalUrl || item.url || '' };

  // 右クリックメニューは利用者の明示操作なので、ルールや一時停止より優先する
  const fav = await store.getSession(`fav:${downloadId}`);
  if (fav) {
    await store.removeSession(`fav:${downloadId}`);
    await performMove({ file, destDir: fav.destDir, source: fav.source, via: 'favorite' });
    return;
  }

  if (await store.isPaused()) return;

  // Service Worker の再起動などで記録がない場合は referrer で代用
  const source = info || { pageUrl: item.referrer || '', pageTitle: '', linkText: '', via: 'referrer' };
  const rule = findRule(await store.getRules(), source.pageUrl);
  if (rule) {
    await performMove({ file, destDir: rule.destDir, source, via: 'rule', ruleId: rule.id, unzip: !!rule.unzip });
  } else {
    await maybeSuggest(downloadId, file, source);
  }
}

/**
 * ホストへ移動を頼み、結果を記録して通知する。ルール、お気に入り、提案のどれから呼ばれても共通。
 */
async function performMove({ file, destDir, source, via, ruleId = null, unzip = false }) {
  const settings = await store.getSettings();
  const originalName = basename(file.path);

  // 別名表示は任意（既定はオフ）
  const wanted = settings.aliasEnabled
    ? buildDisplayName({ linkText: source.linkText, pageTitle: source.pageTitle, originalName })
    : originalName;
  const displayName = wanted === originalName ? undefined : wanted;

  // 任意の機能（どれも既定はオフ）
  const options = {};
  if (settings.dedupeEnabled) options.dedupe = true;
  if (unzip) options.unzip = true;
  if (settings.versionEnabled && file.fileUrl) {
    // 同一 URL の移動履歴があれば、そのファイルを旧版の退避候補にする
    const moves = await store.getLocal('moves', []);
    const prev = [...moves].reverse().find((m) => m.fileUrl === file.fileUrl);
    if (prev) options.replaceOf = prev.dest;
  }

  try {
    const res = await callHost('move', {
      src: file.path,
      destDir,
      displayName,
      meta: { pageUrl: source.pageUrl, pageTitle: source.pageTitle, fileUrl: file.fileUrl },
      options,
    });
    await store.setLocal('lastError', null);

    if (res.duplicate) {
      notifyDuplicate(originalName, res.existing);
      return;
    }

    await store.recordMove(
      {
        moveId: res.moveId,
        dest: res.dest,
        destDir: res.destDir,
        originalName,
        finalName: res.finalName,
        displayName: displayName || '',
        pageUrl: source.pageUrl,
        pageTitle: source.pageTitle,
        fileUrl: file.fileUrl,
        ruleId,
        via,
        archived: res.archived || null,
        extractedTo: res.extractedTo || null,
        ts: Date.now(),
      },
      {
        displayName: displayName || '',
        originalName,
        pageUrl: source.pageUrl,
        pageTitle: source.pageTitle,
        linkText: source.linkText || '',
      }
    );

    // 自動学習: このサイトの前回の移動先として覚える
    const pageUrl = parseUrl(source.pageUrl);
    if (pageUrl) await store.setLearned(normalizeHost(pageUrl.hostname), destDir);

    notifyMoved(res, displayName || res.finalName);
    playMoveAnimation();
  } catch (e) {
    await reportError(e);
  }
}

// ---------- 自動学習（ルールが無いサイトで、前回の移動先を提案する） ----------

async function maybeSuggest(downloadId, file, source) {
  const settings = await store.getSettings();
  if (settings.suggestEnabled === false) return; // 既定はオン
  const url = parseUrl(source.pageUrl);
  if (!url) return;
  const learned = await store.getLearned(normalizeHost(url.hostname));
  if (!learned) return;

  await store.setSession(`suggest:${downloadId}`, { file, source, destDir: learned.destDir });
  chrome.notifications.create(`suggest:${downloadId}`, {
    type: 'basic',
    iconUrl: ICON,
    title: STR.notify.suggestTitle,
    message: `${basename(file.path)}\n→ ${learned.destDir}`,
    buttons: STR.notify.suggestButtons.map((title) => ({ title })),
    requireInteraction: true,
  });
}

async function onSuggestButton(id, index) {
  const downloadId = id.slice('suggest:'.length);
  const data = await store.getSession(`suggest:${downloadId}`);
  if (!data) return;
  await store.removeSession(`suggest:${downloadId}`);
  chrome.notifications.clear(id);

  if (index === 1) {
    const url = parseUrl(data.source.pageUrl);
    const rule = url ? await upsertRule({ scope: 'domain', host: url.hostname, pathPrefix: '', destDir: data.destDir }) : null;
    await performMove({ file: data.file, destDir: data.destDir, source: data.source, via: 'rule', ruleId: rule?.id || null });
  } else {
    await performMove({ file: data.file, destDir: data.destDir, source: data.source, via: 'suggest' });
  }
}

// ---------- 通知 ----------

function notifyMoved(res, shownName) {
  const lines = [`${shownName}`, `→ ${res.destDir}`];
  if (res.archived) lines.push(STR.notify.archived);
  if (res.extractedTo) lines.push(STR.notify.unzipped(basename(res.extractedTo)));
  if (res.unzipError) lines.push(STR.notify.unzipFailed(res.unzipError));
  chrome.notifications.create(`move:${res.moveId}`, {
    type: 'basic',
    iconUrl: ICON,
    title: STR.notify.movedTitle,
    message: lines.join('\n'),
    buttons: STR.notify.movedButtons.map((title) => ({ title })),
    requireInteraction: true,
  });
}

async function notifyDuplicate(name, existing) {
  const id = `dup:${Date.now()}`;
  try {
    await store.setSession(id, existing);
    // create は失敗しても例外にならないので、コールバックで結果を確かめる
    await new Promise((resolve, reject) => {
      chrome.notifications.create(
        id,
        {
          type: 'basic',
          iconUrl: ICON,
          title: STR.notify.dupTitle,
          message: STR.notify.dupMessage(name, existing),
          buttons: STR.notify.dupButtons.map((title) => ({ title })),
          requireInteraction: true,
        },
        () => (chrome.runtime.lastError ? reject(new Error(chrome.runtime.lastError.message)) : resolve())
      );
    });
  } catch (e) {
    console.error('重複の通知を表示できません', e);
    await store.setLocal('lastError', {
      ts: Date.now(),
      code: 'NOTIFY_FAILED',
      message: STR.notify.dupNotifyFailed(name, e.message),
      hint: '',
    });
  }
}

function notifySimple(id, title, message) {
  chrome.notifications.create(id, { type: 'basic', iconUrl: ICON, title, message });
}

async function reportError(e) {
  const err = {
    ts: Date.now(),
    code: e.code || 'UNKNOWN',
    message: e.message || String(e),
    hint: e.hint || '',
  };
  await store.setLocal('lastError', err);
  notifySimple(`error:${err.ts}`, STR.notify.errorTitle(productName()), `${err.message}${err.hint ? '\n' + err.hint : ''}`);
}

chrome.notifications.onButtonClicked.addListener(async (id, index) => {
  if (id.startsWith('suggest:')) return onSuggestButton(id, index);
  if (id.startsWith('dup:')) {
    const existing = await store.getSession(id);
    if (existing) await openFolder(existing);
    return;
  }
  if (!id.startsWith('move:')) return;
  const move = await store.findMove(id.slice('move:'.length));
  if (!move) return;
  if (index === 0) await openFolder(move.dest);
});

chrome.notifications.onClicked.addListener(async (id) => {
  if (!id.startsWith('move:')) return;
  const move = await store.findMove(id.slice('move:'.length));
  if (move) await openFolder(move.dest);
});

async function openFolder(path) {
  try {
    await callHost('open_folder', { path });
  } catch (e) {
    await reportError(e);
  }
}

/** 移動したファイルをごみ箱へ移し、履歴からも削除する。 */
async function deleteFile(moveId) {
  const move = await store.findMove(moveId);
  if (!move) return { ok: false, error: { message: STR.notify.historyMissing } };
  try {
    await callHost('delete_file', { path: move.dest });
    await store.removeMove(moveId);
    chrome.notifications.clear(`move:${moveId}`);
    return { ok: true };
  } catch (e) {
    return failure(e);
  }
}

// ---------- 右クリックメニュー「お気に入りフォルダに保存」 ----------

async function rebuildMenus() {
  await chrome.contextMenus.removeAll();
  const favorites = await store.getFavorites();
  chrome.contextMenus.create({ id: 'fav-root', title: STR.menu.root, contexts: MENU_CONTEXTS });
  for (const fav of favorites) {
    chrome.contextMenus.create({ id: `fav:${fav.id}`, parentId: 'fav-root', title: fav.name, contexts: MENU_CONTEXTS });
  }
  if (favorites.length) {
    chrome.contextMenus.create({ id: 'fav-sep', parentId: 'fav-root', type: 'separator', contexts: MENU_CONTEXTS });
  }
  chrome.contextMenus.create({ id: 'fav-add', parentId: 'fav-root', title: STR.menu.add, contexts: MENU_CONTEXTS });
}

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId === 'fav-add') {
    const res = await addFavoriteWithPicker();
    if (!res.ok && !res.cancelled) await reportError(res.error);
    return;
  }
  if (!String(info.menuItemId).startsWith('fav:')) return;
  const fav = (await store.getFavorites()).find((f) => `fav:${f.id}` === info.menuItemId);
  const url = info.linkUrl || info.srcUrl;
  if (!fav || !url) return;

  // 右クリックしたリンクの文字（content script が記録したもの）を、別名の候補にする
  const click = await store.getSession('lastClick');
  const linkText = click && click.tabId === tab?.id && Date.now() - click.ts < 15000 ? click.text : '';
  try {
    const downloadId = await chrome.downloads.download({ url });
    await store.setSession(`fav:${downloadId}`, {
      destDir: fav.path,
      source: { pageUrl: tab?.url || '', pageTitle: tab?.title || '', linkText },
    });
  } catch (e) {
    await reportError({ message: STR.notify.downloadFailed(e.message) });
  }
});

async function addFavoriteWithPicker() {
  try {
    const picked = await callHost('pick_folder', {}, { long: true });
    const favorites = await store.getFavorites();
    if (!favorites.some((f) => f.path.toLowerCase() === picked.path.toLowerCase())) {
      favorites.push({ id: crypto.randomUUID(), name: basename(picked.path) || picked.path, path: picked.path });
      await store.saveFavorites(favorites);
    }
    return { ok: true };
  } catch (e) {
    if (e instanceof HostError && e.code === 'CANCELLED') return { ok: false, cancelled: true };
    return failure(e);
  }
}

// ---------- ポップアップ／設定画面からの依頼 ----------

/** 例外を、画面へ返す失敗応答に変換する。 */
function failure(e) {
  return { ok: false, error: { code: e.code, message: e.message, hint: e.hint || '' } };
}

/** 存在しないファイルのパスを返す。ホストに接続できないときは、何も隠さない。 */
async function findMissing(paths) {
  try {
    const data = await callHost('exists', { paths });
    return { ok: true, missing: data.missing };
  } catch (e) {
    return { ok: true, missing: [] };
  }
}

async function checkHost() {
  try {
    const data = await callHost('ping');
    return { ok: true, version: data.version, python: data.python };
  } catch (e) {
    return failure(e);
  }
}

/** 同じ範囲のルールがあれば保存先を更新し、無ければ作る。 */
async function upsertRule({ scope, host, pathPrefix, destDir }) {
  const rules = await store.getRules();
  const normHost = normalizeHost(host);
  const prefix = scope === 'path' ? normalizePrefix(pathPrefix) : '';
  let rule = rules.find((r) => r.scope === scope && r.host === normHost && (r.pathPrefix || '') === prefix);
  if (rule) {
    rule.destDir = destDir;
  } else {
    rule = {
      id: crypto.randomUUID(),
      scope,
      host: normHost,
      pathPrefix: prefix,
      destDir,
      types: null, // 将来のファイル種別ルール用の予約
      unzip: false,
      createdAt: Date.now(),
    };
    rules.push(rule);
  }
  await store.saveRules(rules);
  return rule;
}

/** フォルダ選択ダイアログを開き、選ばれたフォルダでルールを登録する。
 *  ダイアログを出すとポップアップは閉じるので、保存まで Service Worker 側で済ませる。 */
async function addRuleWithPicker({ scope, host, pathPrefix, destDir }) {
  try {
    let dir = destDir;
    if (dir) {
      // お気に入りフォルダの選択: 登録済みのフォルダだけを受け付ける（許可フォルダには、追加時に登録済み）
      const favorites = await store.getFavorites();
      if (!favorites.some((f) => f.path === dir)) {
        throw new HostError('FAVORITE_NOT_FOUND', 'お気に入りフォルダが見つかりません。', '設定画面で、お気に入りフォルダを確認してください。');
      }
    } else {
      dir = (await callHost('pick_folder', {}, { long: true })).path;
    }
    const rule = await upsertRule({ scope, host, pathPrefix, destDir: dir });
    notifySimple(`rule:${rule.id}`, STR.notify.ruleRegistered, `${STR.scope.label(rule)}\n→ ${rule.destDir}`);
    return { ok: true, rule };
  } catch (e) {
    if (e instanceof HostError && e.code === 'CANCELLED') return { ok: false, cancelled: true };
    return failure(e);
  }
}

async function renameAlias({ dest, displayName }) {
  try {
    await callHost('set_alias', { path: dest, displayName });
    await store.updateAlias(dest, displayName);
    return { ok: true };
  } catch (e) {
    return failure(e);
  }
}
