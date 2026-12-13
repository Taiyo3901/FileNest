// 履歴の検索。ブラウザ API に依存しない純粋な関数。
//
// 検索の対象: 表示名、元のファイル名、保存後のファイル名、ダウンロード元の URL、ページタイトル。
// 空白で区切った語は、すべて含むものだけに絞る（AND）。大文字小文字と、全角・半角の違いは区別しない。

const normalize = (s) => String(s || '').normalize('NFKC').toLowerCase();

export function searchableText(move) {
  return normalize([move.displayName, move.originalName, move.finalName, move.fileUrl, move.pageUrl, move.pageTitle].join('\n'));
}

/** 新しい順に並べて、検索語に合うものだけを返す。 */
export function searchMoves(moves, query) {
  const terms = normalize(query).split(/\s+/).filter(Boolean);
  const sorted = [...moves].sort((a, b) => (b.ts || 0) - (a.ts || 0));
  if (!terms.length) return sorted;
  return sorted.filter((m) => {
    const text = searchableText(m);
    return terms.every((t) => text.includes(t));
  });
}
