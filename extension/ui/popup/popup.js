// ポップアップ。構成: ホスト状態 / 一時停止 / 別名設定 / このページのルール / 最近の移動
import { findRule, normalizeHost, normalizePrefix, parseUrl } from '../../shared/matcher.js';
import { STR } from '../../shared/strings.js';
import { getLocal, send, updateList, updateSetting, withoutDeleted } from '../lib/api.js';
import { $, el, showError } from '../lib/dom.js';
import { moveItem } from '../lib/move-item.js';

let currentUrl = null; // 今開いているページ（http/https のときだけ）

// ---------- ホストの接続状態 ----------

async function refreshHost() {
  const res = await send('checkHost');
  const banner = $('hostBanner');
  if (res.ok) {
    banner.classList.add('hidden');
    $('hostVersion').textContent = STR.popup.hostVersion(res.version, res.python);
  } else {
    showError(banner, res.error);
    $('hostVersion').textContent = '';
  }
  const lastError = await getLocal('lastError', null);
  if (res.ok && lastError && Date.now() - lastError.ts < 10 * 60 * 1000) {
    showError(banner, { message: STR.popup.lastError(lastError.message), hint: lastError.hint });
  }
}

// ---------- 設定のスイッチ（一時停止） ----------

async function initSwitches() {
  const settings = await getLocal('settings', {});
  const showPause = (on) => ($('pauseLabel').textContent = on ? STR.popup.pauseOn : STR.popup.pauseOff);

  $('enabled').checked = !settings.paused;
  showPause($('enabled').checked);
  $('enabled').addEventListener('change', async (e) => {
    await updateSetting('paused', !e.target.checked);
    showPause(e.target.checked);
  });

}

// ---------- ルール ----------

const selectedScope = () => document.querySelector('input[name="scope"]:checked').value;

async function initRules() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const url = tab && parseUrl(tab.url);
  if (!url) {
    $('notWebPage').textContent = STR.popup.notWebPage;
    $('notWebPage').classList.remove('hidden');
    $('addForm').classList.add('hidden');
    return;
  }
  currentUrl = url;
  $('pageUrl').textContent = decodeURI(url.href).slice(0, 120);
  $('hostLabel').textContent = normalizeHost(url.hostname);
  const dir = url.pathname.endsWith('/') ? url.pathname : url.pathname.replace(/[^/]*$/, '');
  $('pathPrefix').value = decodeURI(dir || '/');

  refreshRemoveButton();
  initDestSelect();
  for (const radio of document.querySelectorAll('input[name="scope"]')) {
    radio.addEventListener('change', () => $('pathPrefix').classList.toggle('hidden', selectedScope() !== 'path'));
  }
  $('addBtn').addEventListener('click', addRule);
  $('removeBtn').addEventListener('click', removeRule);
}

// 保存先: お気に入りフォルダがあれば、ダイアログの代わりに選択できる
async function initDestSelect() {
  const favorites = await getLocal('favorites', []);
  if (!favorites.length) return;
  const select = $('destSelect');
  select.replaceChildren(
    el('option', { value: '' }, STR.popup.destDialog),
    ...favorites.map((fav) => el('option', { value: fav.path, title: fav.path }, `${fav.name}（${fav.path}）`))
  );
  select.classList.remove('hidden');
  select.addEventListener('change', () => {
    $('addBtn').textContent = select.value ? STR.popup.registerFavorite : STR.popup.addDefault;
  });
}

// このページに適用されるルールがあるときだけ、削除ボタンを表示する
async function refreshRemoveButton() {
  const rule = findRule(await getLocal('rules', []), currentUrl.href);
  $('removeBtn').classList.toggle('hidden', !rule);
}

async function removeRule() {
  const rule = findRule(await getLocal('rules', []), currentUrl.href);
  if (!rule) return refreshRemoveButton();
  if (!confirm(STR.popup.confirmRemoveRule(STR.scope.label(rule), rule.destDir))) return;
  await updateList('rules', (list) => list.filter((r) => r.id !== rule.id));
  $('addMsg').className = 'small ok';
  $('addMsg').textContent = STR.popup.ruleRemoved;
  setTimeout(() => ($('addMsg').textContent = ''), 3000); // 数秒後に消す
  refreshRemoveButton();
}

async function addRule() {
  const scope = selectedScope();
  const msg = $('addMsg');
  msg.className = 'small muted';
  msg.textContent = $('destSelect').value ? '' : STR.common.dialogOpening;
  $('addBtn').disabled = true;
  // フォルダ選択ダイアログを出すとポップアップは閉じるので、保存は Service Worker 側で行われる
  const res = await send('addRuleWithPicker', {
    scope,
    host: currentUrl.hostname,
    pathPrefix: scope === 'path' ? normalizePrefix($('pathPrefix').value) : '',
    destDir: $('destSelect').value, // お気に入りを選んだ場合は、ダイアログなしで登録する
  });
  $('addBtn').disabled = false;
  if (res.ok) {
    msg.className = 'small ok';
    msg.textContent = STR.popup.registered(res.rule.destDir);
    refreshRemoveButton();
  } else if (res.cancelled) {
    msg.className = 'small muted';
    msg.textContent = STR.common.cancelled;
  } else {
    msg.className = 'small';
    showError(msg, res.error);
  }
}

// ---------- 最近の移動 ----------

async function renderRecent() {
  const moves = await getLocal('moves', []);
  // 削除済みを除いたうえで、新しい 10 件を表示する
  const recent = (await withoutDeleted(moves.slice(-50))).slice(-10).reverse();
  if (!recent.length) {
    $('recent').replaceChildren(el('div', { className: 'muted small' }, STR.popup.noRecent));
    return;
  }
  $('recent').replaceChildren(...recent.map((move) => moveItem(move, renderRecent, { compact: true })));
}

// ---------- 起動 ----------

const product = chrome.runtime.getManifest().name;
document.title = product;
$('product').textContent = product;
$('openOptions').addEventListener('click', (e) => {
  e.preventDefault();
  chrome.runtime.openOptionsPage();
});
$('openHistory').addEventListener('click', (e) => {
  e.preventDefault();
  chrome.tabs.create({ url: chrome.runtime.getURL('ui/history/history.html') });
});
initSwitches();
initRules();
renderRecent();
refreshHost();

// ファイルが別の場所で削除された場合に備え、ポップアップを開いている間は定期的に確認する
setInterval(() => !document.hidden && renderRecent(), 5000);
