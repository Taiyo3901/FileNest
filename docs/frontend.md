# フロントエンド開発ガイド

画面（ポップアップ・設定・履歴）の編集を担当する方向けの説明書です。Chrome の拡張機能と Python のホストがなくても、ブラウザだけで画面を確認できます。

## 画面を確認する（プレビュー）

コマンドプロンプトで、プロジェクトのルートから次を実行します。

```
py -3 dev\serve.py
```

ブラウザで http://localhost:8765/ を開くと、3つの画面へのリンクと、ポップアップの表示例が並びます。ファイルを保存してブラウザを再読み込みすれば、変更が反映されます。

プレビューでは、`dev\mock-chrome.js` が `chrome.*` の代わりに動きます。データはブラウザの localStorage に保存されます。URL の末尾に次のパラメータを付けると、状態を切り替えられます。

| パラメータ | 内容 |
|---|---|
| `?reset` | サンプルデータへ戻す |
| `?empty` | データなし（空の状態の確認） |
| `?host=error` | ホスト未接続のエラー表示 |
| `?page=https://…` | ポップアップが対象とするページの URL を変更 |
| `?gone` | 最新の移動を、削除済みの扱いにする（非表示の確認） |

通知、右クリックメニュー、フォルダ選択ダイアログは Service Worker とホストの機能なので、プレビューでは確認できません。実機で確認するときは、`chrome://extensions` で `extension` フォルダを読み込み、変更後は拡張機能を更新してください。

## フォルダ構成

```
extension\
  ui\
    popup\ options\ history\   画面ごとのフォルダ（x.html / x.js / x.css の3点セット）
    styles\
      tokens.css               色の定義（ライト・ダーク）
      base.css                 共通部品（ボタン、入力欄、表、バナー、レイアウト）
    lib\
      dom.js                   el()、$()、showError()
      api.js                   Service Worker と storage の呼び出し口
  shared\
    strings.js                 JS から表示する文言をすべて集約
    matcher.js alias.js …      画面と Service Worker が共有する処理（chrome.* に依存しない）
  background\                  Service Worker（通常は触らない）
```

## 変更の入口

| 変更したい内容 | 編集するファイル |
|---|---|
| 配色（ライト・ダーク） | `ui/styles/tokens.css` |
| ボタン・入力欄など全画面共通の見た目 | `ui/styles/base.css` |
| 特定の画面の見た目 | 画面フォルダの `.css` |
| HTML に直接書いてある文言・構造 | 画面フォルダの `.html` |
| JS から出す文言（通知、状態表示、ボタン名など） | `shared/strings.js` |
| 画面の動作 | 画面フォルダの `.js` |

## 決まりごと

- 色は `tokens.css` の変数（`var(--accent)` など）で指定し、画面の CSS に色を直接書かない。ダークモードは変数の切り替えで対応している。
- JS の中に日本語の文言を直接書かない。`shared/strings.js` に追加して、`STR.xxx` で参照する。
- DOM は `el()` で組み立て、ユーザー由来の文字列は `innerHTML` に入れない（`el()` の引数か `textContent` を使う）。
- `chrome.runtime.sendMessage` と `chrome.storage` の読み書きは、`ui/lib/api.js` の関数を使う。
- 画面の JS は、Service Worker の内部（`background/`）を import しない。共有したい処理は `shared/` に置く。
- ビルド工程はない。ES Modules をそのまま Chrome が読み込むので、`npm install` などは不要。

## Service Worker への依頼

画面は `send(type, payload)`（`ui/lib/api.js`）でメッセージを送り、結果は `{ ok: true, ... }` か `{ ok: false, error: { message, hint } }` で返ります。

| type | 内容 |
|---|---|
| `checkHost` | ホストとの接続確認 |
| `addRuleWithPicker` | フォルダを選択してルールを登録 |
| `addFavorite` | フォルダを選択してお気に入りに追加 |
| `renameAlias` | 表示名（別名）の変更 |
| `openFolder` | エクスプローラーで表示 |
| `removeHistory` | 履歴の 1 件を削除（ファイルは残す） |
| `deleteFile` | ファイルをごみ箱へ移し、履歴からも削除 |
| `findMissing` | 削除済みファイルのパスの確認（`withoutDeleted()` が使用） |

新しい type を追加するときは、`background/service-worker.js` の `onMessage` と、`dev/mock-chrome.js` の `onMessage` の両方に追加してください。

## storage のデータ

`chrome.storage.local` の主なキーです（`shared/settings-io.js` と `background/store.js` も参照）。

| キー | 内容 |
|---|---|
| `settings` | `paused` / `aliasEnabled` / `suggestEnabled` / `dedupeEnabled` / `versionEnabled` / `hideDownloadUi` |
| `rules` | `{ id, scope('domain'\|'path'), host, pathPrefix, destDir, unzip }` の配列 |
| `favorites` | `{ id, name, path }` の配列 |
| `moves` | 移動の履歴（最大 1000 件）。`moveId, dest, destDir, originalName, finalName, displayName, via, ts, pageUrl, pageTitle, fileUrl` |
