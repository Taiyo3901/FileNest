import { buildExport, parseImport } from '../background/settings-io.js';

const $ = (id) => document.getElementById(id);

function cell(...children) {
  const td = document.createElement('td');
  td.append(...children);
  return td;
}

function mono(text) {
  const span = document.createElement('span');
  span.className = 'mono';
  span.textContent = text;
  return span;
}

function showError(box, error) {
  const b = document.createElement('b');
  b.textContent = error.message;
  box.replaceChildren(b, ...(error.hint ? [document.createElement('br'), `対処: ${error.hint}`] : []));
  box.classList.remove('hidden');
}

// ---------- ルール ----------

async function renderRules() {
  const { rules = [] } = await chrome.storage.local.get('rules');
  const body = document.querySelector('#rules tbody');
  body.replaceChildren();
  $('noRules').classList.toggle('hidden', rules.length > 0);
  for (const rule of rules) {
    const zip = Object.assign(document.createElement('input'), { type: 'checkbox', checked: !!rule.unzip });
    zip.title = 'ZIP ファイルを保存先へ移したあと、同じ名前のフォルダへ展開します（ZIP は残します）';
    zip.addEventListener('change', async () => {
      const { rules: current = [] } = await chrome.storage.local.get('rules');
      const target = current.find((r) => r.id === rule.id);
      if (target) target.unzip = zip.checked;
      await chrome.storage.local.set({ rules: current });
    });
    const del = Object.assign(document.createElement('button'), { textContent: '削除' });
    del.addEventListener('click', async () => {
      const { rules: current = [] } = await chrome.storage.local.get('rules');
      await chrome.storage.local.set({ rules: current.filter((r) => r.id !== rule.id) });
    });
    const row = document.createElement('tr');
    row.append(
      cell(mono(rule.scope === 'path' ? decodeURI(rule.host + rule.pathPrefix) : rule.host)),
      cell(rule.scope === 'path' ? 'このパス以下' : 'サイト全体'),
      cell(mono(rule.destDir)),
      cell(zip),
      cell(del)
    );
    body.append(row);
  }
}

// ---------- お気に入りフォルダ ----------

async function renderFavorites() {
  const { favorites = [] } = await chrome.storage.local.get('favorites');
  const body = document.querySelector('#favorites tbody');
  body.replaceChildren();
  $('noFavorites').classList.toggle('hidden', favorites.length > 0);
  for (const fav of favorites) {
    const name = Object.assign(document.createElement('input'), { type: 'text', value: fav.name });
    name.addEventListener('change', async () => {
      const { favorites: current = [] } = await chrome.storage.local.get('favorites');
      const target = current.find((f) => f.id === fav.id);
      if (target && name.value.trim()) target.name = name.value.trim();
      await chrome.storage.local.set({ favorites: current });
    });
    const del = Object.assign(document.createElement('button'), { textContent: '削除' });
    del.addEventListener('click', async () => {
      const { favorites: current = [] } = await chrome.storage.local.get('favorites');
      await chrome.storage.local.set({ favorites: current.filter((f) => f.id !== fav.id) });
    });
    const row = document.createElement('tr');
    row.append(cell(name), cell(mono(fav.path)), cell(del));
    body.append(row);
  }
}

$('addFavBtn').addEventListener('click', async () => {
  $('favMsg').textContent = 'フォルダ選択ダイアログを開いています…（隠れていたらタスクバーを確認）';
  $('addFavBtn').disabled = true;
  const res = await chrome.runtime.sendMessage({ type: 'addFavorite' });
  $('addFavBtn').disabled = false;
  $('favMsg').textContent = res.ok ? '追加しました' : res.cancelled ? 'キャンセルしました' : res.error.message;
});

// ---------- オプション機能 ----------

async function initSettings() {
  const { settings = {} } = await chrome.storage.local.get('settings');
  for (const box of document.querySelectorAll('[data-setting]')) {
    const key = box.dataset.setting;
    box.checked = key in settings ? !!settings[key] : box.dataset.default === 'true';
    box.addEventListener('change', async () => {
      const { settings: s = {} } = await chrome.storage.local.get('settings');
      await chrome.storage.local.set({ settings: { ...s, [key]: box.checked } });
    });
  }
}

// ---------- エクスポート・インポート ----------

$('exportBtn').addEventListener('click', async () => {
  const data = await chrome.storage.local.get(['rules', 'favorites', 'settings', 'learned']);
  const blob = new Blob([JSON.stringify(buildExport(data), null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const stamp = new Date().toISOString().slice(0, 10);
  const a = Object.assign(document.createElement('a'), { href: url, download: `settings-${stamp}.json` });
  a.click();
  URL.revokeObjectURL(url);
  $('ioMsg').textContent = '書き出しました';
});

$('importBtn').addEventListener('click', () => $('importFile').click());
$('importFile').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  const result = parseImport(await file.text());
  const msg = $('ioMsg');
  if (!result.ok) {
    msg.className = 'small';
    msg.textContent = result.error;
    return;
  }
  const { rules, favorites, settings, learned } = result.data;
  if (!confirm(`ルール ${rules.length} 件、お気に入り ${favorites.length} 件を読み込みます。\n今ある設定は置き換わります。よろしいですか。`)) return;

  const { settings: current = {} } = await chrome.storage.local.get('settings');
  // 一時停止の状態は、読み込みで変えない
  await chrome.storage.local.set({ rules, favorites, learned, settings: { ...current, ...settings } });
  await initSettings();
  msg.className = 'small ok';
  msg.textContent = `読み込みました（ルール ${rules.length} 件、お気に入り ${favorites.length} 件）` +
    (result.warnings.length ? `。${result.warnings.join('。')}` : '');
});

// ---------- ホスト接続 ----------

async function checkHost() {
  const res = await chrome.runtime.sendMessage({ type: 'checkHost' });
  const banner = $('hostBanner');
  if (res.ok) {
    $('hostStatus').className = 'small ok';
    $('hostStatus').textContent = `接続できました（ホスト v${res.version} / Python ${res.python}）`;
    banner.classList.add('hidden');
  } else {
    $('hostStatus').textContent = '';
    showError(banner, res.error);
  }
}

document.title = `${chrome.runtime.getManifest().name} の設定`;
$('product').textContent = document.title;
$('extId').textContent = chrome.runtime.id;
$('checkBtn').addEventListener('click', checkHost);
initSettings();
renderRules();
renderFavorites();
checkHost();
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (changes.rules) renderRules();
  if (changes.favorites) renderFavorites();
});
