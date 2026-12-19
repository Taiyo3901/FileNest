// 設定画面。構成: ホスト接続 / オプション機能 / お気に入りフォルダ / ルール / エクスポート・インポート
import { buildExport, parseImport, SETTING_KEYS } from '../../shared/settings-io.js';
import { STR } from '../../shared/strings.js';
import { getLocal, send, updateList, updateSetting } from '../lib/api.js';
import { $, el, showError } from '../lib/dom.js';

const cell = (...children) => el('td', {}, ...children);
const mono = (text) => el('span', { className: 'mono' }, text);

// ---------- ホスト接続 ----------

async function checkHost() {
  const res = await send('checkHost');
  if (res.ok) {
    $('hostStatus').className = 'small ok';
    $('hostStatus').textContent = STR.options.hostOk(res.version, res.python);
    $('hostBanner').classList.add('hidden');
  } else {
    $('hostStatus').textContent = '';
    showError($('hostBanner'), res.error);
  }
}

// ---------- オプション機能 ----------

async function initSettings() {
  const settings = await getLocal('settings', {});
  for (const box of document.querySelectorAll('[data-setting]')) {
    const key = box.dataset.setting;
    box.checked = key in settings ? !!settings[key] : box.dataset.default === 'true';
    box.onchange = async () => {
      await updateSetting(key, box.checked);
      if (key === 'helpEnabled') applyHelpVisibility(box.checked);
    };
  }
  applyHelpVisibility('helpEnabled' in settings ? !!settings.helpEnabled : true);
}

function applyHelpVisibility(enabled) {
  document.body.classList.toggle('help-disabled', !enabled);
}

function addHelpIndicators() {
  for (const target of document.querySelectorAll('[data-help]')) {
    const tip = document.createElement('span');
    tip.className = 'info-tip';
    tip.setAttribute('role', 'img');
    tip.setAttribute('aria-label', target.dataset.help);
    tip.setAttribute('tabindex', '0');
    tip.dataset.tooltip = target.dataset.help;
    tip.textContent = 'i';
    target.append(tip);
  }
}

$('resetBtn').addEventListener('click', async () => {
  if (!confirm(STR.options.confirmReset)) return;
  // 既定値を持つオプション（SETTING_KEYS）だけを消す（未設定は既定値として扱われる）。一時停止の状態は変えない
  const settings = await getLocal('settings', {});
  for (const key of SETTING_KEYS) delete settings[key];
  await chrome.storage.local.set({ settings });
  await initSettings();
  $('resetMsg').textContent = STR.options.resetDone;
});

// ---------- お気に入りフォルダ ----------

async function renderFavorites() {
  const favorites = await getLocal('favorites', []);
  $('noFavorites').classList.toggle('hidden', favorites.length > 0);
  $('favorites').querySelector('tbody').replaceChildren(
    ...favorites.map((fav) => {
      const name = el('input', { type: 'text', value: fav.name });
      name.addEventListener('change', () =>
        updateList('favorites', (list) => {
          const target = list.find((f) => f.id === fav.id);
          if (target && name.value.trim()) target.name = name.value.trim();
          return list;
        })
      );
      const del = el('button', {}, STR.common.delete);
      del.addEventListener('click', () => updateList('favorites', (list) => list.filter((f) => f.id !== fav.id)));
      return el('tr', {}, cell(name), cell(mono(fav.path)), cell(del));
    })
  );
}

$('addFavBtn').addEventListener('click', async () => {
  $('favMsg').textContent = STR.common.dialogOpening;
  $('addFavBtn').disabled = true;
  const res = await send('addFavorite');
  $('addFavBtn').disabled = false;
  $('favMsg').textContent = res.ok ? STR.options.favAdded : res.cancelled ? STR.common.cancelled : res.error.message;
});

// ---------- ルール ----------

async function renderRules() {
  const rules = await getLocal('rules', []);
  $('noRules').classList.toggle('hidden', rules.length > 0);
  $('rules').querySelector('tbody').replaceChildren(
    ...rules.map((rule) => {
      const zip = el('input', { type: 'checkbox', checked: !!rule.unzip, title: STR.options.zipTitle });
      zip.addEventListener('change', () =>
        updateList('rules', (list) => {
          const target = list.find((r) => r.id === rule.id);
          if (target) target.unzip = zip.checked;
          return list;
        })
      );
      const del = el('button', {}, STR.common.delete);
      del.addEventListener('click', () => updateList('rules', (list) => list.filter((r) => r.id !== rule.id)));
      return el(
        'tr',
        {},
        cell(mono(rule.scope === 'path' ? decodeURI(rule.host + rule.pathPrefix) : rule.host)),
        cell(STR.scope[rule.scope]),
        cell(mono(rule.destDir)),
        cell(zip),
        cell(del)
      );
    })
  );
}

// ---------- エクスポート・インポート ----------

$('exportBtn').addEventListener('click', async () => {
  const data = await chrome.storage.local.get(['rules', 'favorites', 'settings', 'learned']);
  const blob = new Blob([JSON.stringify(buildExport(data), null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  el('a', { href: url, download: `settings-${new Date().toISOString().slice(0, 10)}.json` }).click();
  URL.revokeObjectURL(url);
  $('ioMsg').textContent = STR.options.exported;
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
  if (!confirm(STR.options.confirmImport(rules.length, favorites.length))) return;

  // 一時停止の状態は、インポートの対象外
  const current = await getLocal('settings', {});
  await chrome.storage.local.set({ rules, favorites, learned, settings: { ...current, ...settings } });
  await initSettings();
  msg.className = 'small ok';
  msg.textContent = STR.options.imported(rules.length, favorites.length, result.warnings);
});

// ---------- 起動 ----------

document.title = STR.options.pageTitle(chrome.runtime.getManifest().name);
$('product').textContent = document.title;
$('extId').textContent = chrome.runtime.id;
$('checkBtn').addEventListener('click', checkHost);
addHelpIndicators();
initSettings();
renderRules();
renderFavorites();
checkHost();
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (changes.rules) renderRules();
  if (changes.favorites) renderFavorites();
});
