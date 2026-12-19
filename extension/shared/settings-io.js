// 設定のエクスポート・インポート（JSON）。ブラウザ API に依存しない純粋な関数だけを置く。
//
// 書き出すもの: ルール、お気に入りフォルダ、オプション機能の設定、自動学習の記録。
// 書き出さないもの: 履歴（移動の記録）、一時停止の状態（読み込んだだけで止まらないように）。
import { normalizeHost, normalizePrefix } from './matcher.js';

export const FORMAT = 'dl-router-settings';
export const VERSION = 1;
// 設定のうち、書き出し・読み込みの対象にするキー（真偽値のみ）
export const SETTING_KEYS = ['aliasEnabled', 'suggestEnabled', 'dedupeEnabled', 'versionEnabled', 'hideDownloadUi'];

export function buildExport({ rules = [], favorites = [], settings = {}, learned = {} }) {
  const picked = {};
  for (const key of SETTING_KEYS) if (key in settings) picked[key] = !!settings[key];
  return { format: FORMAT, version: VERSION, exportedAt: new Date().toISOString(), rules, favorites, settings: picked, learned };
}

const isText = (v) => typeof v === 'string' && v.trim() !== '';

function cleanRule(r) {
  if (!r || typeof r !== 'object') return null;
  if (r.scope !== 'domain' && r.scope !== 'path') return null;
  if (!isText(r.host) || !isText(r.destDir)) return null;
  return {
    id: isText(r.id) ? r.id : crypto.randomUUID(),
    scope: r.scope,
    host: normalizeHost(r.host),
    pathPrefix: r.scope === 'path' ? normalizePrefix(r.pathPrefix) : '',
    destDir: r.destDir,
    types: null,
    unzip: r.unzip === true,
    createdAt: Number.isFinite(r.createdAt) ? r.createdAt : Date.now(),
  };
}

function cleanFavorite(f) {
  if (!f || !isText(f.path)) return null;
  const fallback = f.path.split(/[\\/]/).filter(Boolean).pop() || f.path;
  return { id: isText(f.id) ? f.id : crypto.randomUUID(), name: isText(f.name) ? f.name : fallback, path: f.path };
}

/** JSON の文字列を検査して、取り込める形にする。壊れた項目は取り除き、warnings に理由を残す。 */
export function parseImport(text) {
  let obj;
  try {
    obj = JSON.parse(text);
  } catch {
    return { ok: false, error: 'JSON として解析できません。エクスポートしたファイルを選択してください。' };
  }
  if (!obj || obj.format !== FORMAT) {
    return { ok: false, error: 'この拡張機能の設定ファイルではありません。' };
  }
  if (!Number.isInteger(obj.version) || obj.version > VERSION) {
    return { ok: false, error: '新しい版の設定ファイルです。拡張機能を更新してください。' };
  }

  const warnings = [];
  const rules = [];
  for (const [i, r] of (Array.isArray(obj.rules) ? obj.rules : []).entries()) {
    const c = cleanRule(r);
    if (c) rules.push(c);
    else warnings.push(`ルール ${i + 1} 件目は形式が不正のためスキップしました`);
  }
  const favorites = [];
  for (const [i, f] of (Array.isArray(obj.favorites) ? obj.favorites : []).entries()) {
    const c = cleanFavorite(f);
    if (c) favorites.push(c);
    else warnings.push(`お気に入り ${i + 1} 件目は形式が不正のためスキップしました`);
  }
  const settings = {};
  for (const key of SETTING_KEYS) {
    if (obj.settings && typeof obj.settings[key] === 'boolean') settings[key] = obj.settings[key];
  }
  const learned = {};
  if (obj.learned && typeof obj.learned === 'object') {
    for (const [host, v] of Object.entries(obj.learned)) {
      if (v && isText(v.destDir)) learned[normalizeHost(host)] = { destDir: v.destDir, ts: Number.isFinite(v.ts) ? v.ts : Date.now() };
    }
  }
  return { ok: true, data: { rules, favorites, settings, learned }, warnings };
}
