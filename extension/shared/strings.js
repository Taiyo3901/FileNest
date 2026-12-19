// 画面に出す文言のうち、JavaScript から表示するものをすべてここに集める。
// 文言の修正はこのファイルだけで済む（HTML に直接書いてある文言は、各 html を編集する）。
// 値が関数のものは、{} の中身を引数で差し込む文言。

export const STR = {
  common: {
    cancelled: 'キャンセルしました',
    hintLabel: '対処',
    errorFallback: 'エラーが発生しました',
    dialogOpening: 'フォルダ選択ダイアログを表示中（背面にある場合はタスクバーを確認）',
    openFolder: 'フォルダを表示',
    delete: '削除',
    removeHistory: '履歴から削除',
    deleteFile: 'フォルダから削除',
    confirmDeleteFile: (name, dir) => `${name} をごみ箱へ移動します。\n保存先: ${dir}\n（履歴からも削除します）`,
    deleteFailed: (message) => `削除できませんでした: ${message}`,
    save: '変更',
    renamed: '表示名を変更しました',
    aliasCleared: '別名を解除しました',
    noRecord: '記録なし',
    originalName: (name) => `オリジナル名: ${name}`,
  },

  scope: {
    domain: 'サイト全体',
    path: 'このパス配下',
    label: (rule) => (rule.scope === 'path' ? `${rule.host}${rule.pathPrefix} 配下` : `${rule.host}（サブドメイン含む）`),
  },

  via: { rule: 'ルール', favorite: 'お気に入り', suggest: '提案' },

  popup: {
    pauseOn: '自動移動 ON',
    pauseOff: '自動移動 OFF',
    hostVersion: (version, python) => `ホスト v${version}（Python ${python}）`,
    lastError: (message) => `直前の自動移動に失敗: ${message}`,
    notWebPage: 'http/https 以外のページはルール対象外です',
    confirmRemoveRule: (label, destDir) => `${label} のルールを削除しますか？\n保存先: ${destDir}\n（保存済みのファイルは移動しません）`,
    ruleRemoved: 'ルールを削除しました',
    rename: '名前を変更',
    destDialog: 'フォルダを選択…',
    addDefault: '保存フォルダを選択して登録',
    registerFavorite: 'このフォルダで登録',
    sourceUnknown: '取得元不明',
    noRecent: '履歴なし',
    registered: (destDir) => `登録完了 → ${destDir}`,
  },

  options: {
    zipTitle: '移動後に ZIP を展開（ZIP 本体は保持）',
    favAdded: '追加完了',
    exported: 'エクスポート完了',
    confirmImport: (rules, favorites) => `ルール ${rules} 件、お気に入り ${favorites} 件をインポートします。既存の設定は置換されます。実行しますか？`,
    imported: (rules, favorites, warnings) =>
      `インポート完了（ルール ${rules} 件、お気に入り ${favorites} 件）` + (warnings.length ? `。${warnings.join('。')}` : ''),
    resetSettings: '初期値に戻す',
    confirmReset: 'オプション機能の設定を、初期値に戻します。ルールとお気に入りフォルダは変更しません。実行しますか？',
    resetDone: '初期値に戻しました',
    hostOk: (version, python) => `接続成功（ホスト v${version} / Python ${python}）`,
    pageTitle: (product) => `${product} の設定`,
  },

  history: {
    pageTitle: (product) => `${product} の履歴`,
    source: 'ダウンロード元',
    rename: '表示名を変更',
    savedAs: (name) => `（保存後: ${name}）`,
    fileUrl: 'ファイルのURL',
    showMore: 'さらに表示',
    showLess: '閉じる',
    count: (found, total) => `${found} 件（全 ${total} 件）`,
  },

  // 通知（Service Worker が出す）
  notify: {
    suggestTitle: '前回と同一のフォルダへ移動しますか？',
    suggestButtons: ['移動', 'ルールとして登録'],
    movedTitle: 'ダウンロードを移動しました',
    movedButtons: ['フォルダを表示'],
    archived: '旧版を old フォルダへ退避',
    unzipped: (name) => `ZIP を展開: ${name}`,
    unzipFailed: (reason) => `ZIP の展開に失敗: ${reason}`,
    dupTitle: '同一内容のファイルが既存のため、ダウンロード分を削除しました',
    dupMessage: (name, existing) => `削除: ${name}\n既存: ${existing}`,
    dupNotifyFailed: (name, reason) => `${name} は重複のため削除しましたが、通知を表示できません: ${reason}`,
    dupButtons: ['既存ファイルを表示'],
    historyMissing: '履歴が見つかりません。',
    errorTitle: (product) => `${product}：自動移動に失敗しました`,
    ruleRegistered: 'ルールを登録しました',
    downloadFailed: (reason) => `ダウンロードを開始できません: ${reason}`,
  },

  // 右クリックメニュー
  menu: {
    root: 'お気に入りフォルダに保存',
    add: 'お気に入りを追加…',
  },
};
