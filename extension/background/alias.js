// 別名（エクスプローラーでの表示名）の組み立て。
// 候補の順: ① クリックしたリンクの文字 ② ページタイトル ③ 元のファイル名

/** ファイル名に使えない文字や改行を取り除き、長さを抑える。 */
export function sanitize(text, max = 80) {
  return String(text || '')
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
    .trim();
}

function extOf(name) {
  const i = name.lastIndexOf('.');
  return i > 0 ? name.slice(i) : '';
}

/** 表示名に拡張子が無ければ、元の拡張子を足す（ファイルの種類が見えるように）。 */
export function ensureExtension(name, originalName) {
  const ext = extOf(originalName);
  if (!ext) return name;
  return name.toLowerCase().endsWith(ext.toLowerCase()) ? name : name + ext;
}

export function buildDisplayName({ linkText, pageTitle, originalName }) {
  for (const candidate of [linkText, pageTitle]) {
    const s = sanitize(candidate);
    if (s) return ensureExtension(s, originalName);
  }
  return originalName;
}

export function basename(path) {
  return String(path || '').split(/[\\/]/).pop();
}
