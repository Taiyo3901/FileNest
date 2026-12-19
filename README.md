<a id="top"></a>

<div align="center">

<img src="docs/images/banner.png" alt="FileNest" width="100%">

<br>

**ダウンロードしたファイルを、サイトごとに自動で整理する Chrome 拡張機能**

<br>

![Chrome](https://img.shields.io/badge/Chrome-Manifest_V3-4f8df5?style=flat-square&logo=googlechrome&logoColor=white&labelColor=0b1433)
![Windows](https://img.shields.io/badge/Windows-10_%2F_11-4f8df5?style=flat-square&logo=windows&logoColor=white&labelColor=0b1433)
![Python](https://img.shields.io/badge/Python-3-4f8df5?style=flat-square&logo=python&logoColor=white&labelColor=0b1433)
![Tests](https://img.shields.io/badge/pytest-114_passed-7fd18b?style=flat-square&labelColor=0b1433)
![Privacy](https://img.shields.io/badge/外部通信-なし-7fd18b?style=flat-square&labelColor=0b1433)

<br>

[概要](#overview) ・ [インストール](#install) ・ [クイックスタート](#quickstart) ・ [機能](#features) ・ [画面](#screens) ・ [トラブルシューティング](#trouble) ・ [セキュリティ](#security) ・ [開発者向け](#dev)

</div>

<br>

<p align="center">
  <img src="docs/images/popup.png" width="300" alt="ポップアップ">
  &nbsp;&nbsp;
  <img src="docs/images/popup-error.png" width="300" alt="接続エラー時のポップアップ">
</p>

<p align="center"><img src="docs/images/divider.svg" width="640" alt=""></p>

<a id="overview"></a>

## <img src="docs/images/icons/box.svg" width="28" height="28" align="absmiddle" alt=""> 概要

サイトやページごとに保存フォルダを登録すると、ダウンロードの完了後、ファイルが自動で指定フォルダへ移動します。

<table>
<tr>
<td align="center" valign="top" width="33%">
<img src="docs/images/icons/folder-tile.svg" width="56" height="56" alt=""><br>
<b>ページ単位で判定</b><br>
<sub>ファイルの URL ではなく、<br>ダウンロードを始めたページで判定。<br>CDN 配信のファイルにも対応します。</sub>
</td>
<td align="center" valign="top" width="33%">
<img src="docs/images/icons/undo-tile.svg" width="56" height="56" alt=""><br>
<b>履歴から削除が可能</b><br>
<sub>履歴の「履歴から削除」と<br>「フォルダから削除」で整理します。</sub>
</td>
<td align="center" valign="top" width="33%">
<img src="docs/images/icons/bulb-tile.svg" width="56" height="56" alt=""><br>
<b>自動学習</b><br>
<sub>ルール未登録のサイトでは、<br>前回の移動フォルダを提案します。</sub>
</td>
</tr>
<tr>
<td align="center" valign="top" width="33%">
<img src="docs/images/icons/copy-tile.svg" width="56" height="56" alt=""><br>
<b>重複・旧版の整理</b><br>
<sub>重複チェックと、<br>更新版の検知による旧版の退避に対応。</sub>
</td>
<td align="center" valign="top" width="33%">
<img src="docs/images/icons/archive-tile.svg" width="56" height="56" alt=""><br>
<b>ZIP の自動展開</b><br>
<sub>ルール単位で、移動後に展開。<br>中身が 1 つのフォルダなら、<br>そのまま置きます。</sub>
</td>
<td align="center" valign="top" width="33%">
<img src="docs/images/icons/lock-tile.svg" width="56" height="56" alt=""><br>
<b>安全設計</b><br>
<sub>移動先は選択したフォルダの配下だけ。<br>外部サーバーとの通信はありません。</sub>
</td>
</tr>
</table>

<p align="right"><sub><a href="#top">↑ 先頭へ</a></sub></p>

<p align="center"><img src="docs/images/divider.svg" width="640" alt=""></p>

<a id="flow"></a>

## <img src="docs/images/icons/flow.svg" width="28" height="28" align="absmiddle" alt=""> 動作の流れ

<p align="center">
  <img src="docs/images/flow.svg" alt="動作の流れ" width="100%">
</p>

Chrome の拡張機能は、既定のダウンロードフォルダの外へファイルを保存できません。そのため、ダウンロード完了後の移動は、Python のホスト（Native Messaging）が担当します。

<p align="right"><sub><a href="#top">↑ 先頭へ</a></sub></p>

<p align="center"><img src="docs/images/divider.svg" width="640" alt=""></p>

<a id="env"></a>

## <img src="docs/images/icons/check.svg" width="28" height="28" align="absmiddle" alt=""> 動作環境

| 項目 | 要件 |
|---|---|
| OS | Windows 10 / 11 |
| ブラウザ | Google Chrome（Manifest V3 対応版） |
| Python | Python 3。`py` コマンドまたは `python` コマンドで実行できる、tkinter 同梱の標準インストーラー版 |
| 外部パッケージ | 必須なし。`watchdog`（移動・改名の監視）と `pytest`（テスト）は任意 |
| 権限 | 管理者権限は不要。レジストリは `HKCU` のみ使用 |

<p align="right"><sub><a href="#top">↑ 先頭へ</a></sub></p>

<p align="center"><img src="docs/images/divider.svg" width="640" alt=""></p>

<a id="install"></a>

## <img src="docs/images/icons/download.svg" width="28" height="28" align="absmiddle" alt=""> インストール

所要時間は約 5 分です。コマンドは、すべてコマンドプロンプトで実行します。

### 1. リポジトリを取得する

次のどちらかの方法で取得します。

- Git: 次のコマンドを実行します。
  ```
  git clone https://github.com/Taiyo3901/FileNest.git
  cd FileNest
  ```
- ZIP: 展開したあと、`extension` と `native-host` が並ぶフォルダをエクスプローラーで開きます。アドレス欄に `cmd` と入力して Enter を押すと、同じ場所でコマンドプロンプトが起動します。

> [!NOTE]
> ZIP の展開方法によっては、同名のフォルダが二重になります（例: `FileNest-main\FileNest-main`）。`dir` を実行して、`native-host` が一覧にある場所で作業してください。

### 2. Python を確認する

バージョンが表示されれば問題ありません。

```
py -3 --version
```

`py` が認識されない場合は、Python の公式インストーラーで「py launcher」を有効にして再インストールします。再インストールしない場合は、以降の `py -3` を `python` に読み替えてください。

### 3. ホストを Chrome に登録する

`native-host` フォルダで、次を実行します。

```
cd native-host
py -3 install.py
```

拡張機能 ID は、`manifest.json` の `key` で固定しています（`ghcaceikenjeogcidkgflppkafjeobec`）。フォルダの場所を変更しても、ID は変わりません。

### 4. 拡張機能を読み込む

1. Chrome で `chrome://extensions` を表示します。
2. 右上の「デベロッパー モード」をオンにします。
3. 「パッケージ化されていない拡張機能を読み込む」をクリックし、`extension` フォルダを選択します。
4. 表示された ID が、手順 3 の ID と一致することを確認します。

### 5. 接続を確認する

ツールバーのパズルのアイコンから拡張機能を固定し、ポップアップを表示します。上部に警告がなく、下部に「ホスト v0.2.0（Python 3.x）」と表示されれば、接続は成功です。

更新するときは、`chrome://extensions` で拡張機能の更新ボタンをクリックします。権限が増える更新では、確認画面が表示されます。

<p align="right"><sub><a href="#top">↑ 先頭へ</a></sub></p>

<p align="center"><img src="docs/images/divider.svg" width="640" alt=""></p>

<a id="quickstart"></a>

## <img src="docs/images/icons/zap.svg" width="28" height="28" align="absmiddle" alt=""> クイックスタート

登録は 1 回だけです。以降は、同じサイトからのダウンロードが自動で整理されます。

1. ダウンロードリンクのあるページを表示し、ツールバーのアイコンをクリックします。
2. 「サイト全体」を選択し、「保存フォルダを選択して登録」をクリックします。
3. フォルダ選択ダイアログで、保存フォルダを選択します。
4. ページのリンクから、ファイルをダウンロードします。

ダウンロードが完了すると、ファイルが保存フォルダへ移動し、通知が表示されます。

- ダイアログが見えない場合: 他のウィンドウの背面に隠れています。タスクバーを確認してください。
- 通知を見落とした場合: 履歴画面で項目を開くと、「フォルダを表示」のボタンがあります。

<p align="right"><sub><a href="#top">↑ 先頭へ</a></sub></p>

<p align="center"><img src="docs/images/divider.svg" width="640" alt=""></p>

<a id="features"></a>

## <img src="docs/images/icons/list.svg" width="28" height="28" align="absmiddle" alt=""> 機能一覧

「既定」は、インストール直後の状態です。

| 機能 | 既定 | 概要 |
|---|:-:|---|
| サイト・パス別ルール | - | ドメイン単位またはパス配下単位で、保存フォルダを登録 |
| 履歴から削除 | - | 履歴の記録だけを削除（ファイルは残す） |
| フォルダから削除 | - | 移動したファイルをごみ箱へ移し、履歴からも削除 |
| 一時停止 | ON | ポップアップのスイッチで、自動移動を停止（バッジに「OFF」を表示） |
| 同名ファイルの連番 | 常時 | 同名のファイルがあれば、`名前 (1).拡張子` で保存（上書きなし） |
| 自動学習 | ON | ルール未登録のサイトで、前回の移動フォルダを通知で提案 |
| お気に入りフォルダ | - | 右クリックメニュー「お気に入りフォルダに保存」から、直接保存 |
| 履歴画面 | - | 移動履歴の検索、表示名の変更、履歴とファイルの削除 |
| 最近の移動（ポップアップ） | - | 履歴画面と同じ見た目の一覧で、アイコンのボタンから、履歴とファイルを削除 |
| 設定のエクスポート・インポート | - | ルール、お気に入り、オプション設定を JSON で入出力 |
| ダウンロードの進捗表示 | 常時 | ダウンロード中、アイコンの周りに進捗リングを表示 |
| 標準のダウンロード表示を隠す | OFF | Chrome 標準のダウンロードのポップアップと、ツールバーのアイコンの動きを非表示 |
| 重複チェック | OFF | 同一内容のファイルが既存の場合、ダウンロード分を削除 |
| 旧版の退避 | OFF | 同一 URL の更新版を検知し、旧版を `old` フォルダへ退避 |
| ZIP の自動展開 | OFF | ルール単位で、移動後に ZIP を展開（中身が 1 つのフォルダなら、そのまま配置） |
| 表示名（別名） | OFF | エクスプローラー上の表示名を、リンク文字などへ変更 |
| 移動・改名の監視 | OFF | 改名・移動後も、別名を新しい場所へ引き継ぎ（`watcher.py`） |
| エクスプローラーの右クリックメニュー | OFF | 「表示名を変更」「ダウンロード元を表示」を追加 |

<p align="right"><sub><a href="#top">↑ 先頭へ</a></sub></p>

<p align="center"><img src="docs/images/divider.svg" width="640" alt=""></p>

<a id="details"></a>

## <img src="docs/images/icons/layers.svg" width="28" height="28" align="absmiddle" alt=""> 機能の詳細

### ルールと優先順位

ルールの範囲は、次の 2 種類です。

| 範囲 | 例 | 対象 |
|---|---|---|
| サイト全体 | `example.com` | サブドメインを含む（`www.` は無視） |
| このパス配下 | `example.com/docs/` | 指定パス以下のページ |

複数のルールに該当する場合は、次の順に優先します。

1. パスのルール（サイト全体のルールより優先）
2. パスどうしでは、接頭辞が長いもの
3. ドメインどうしでは、ラベル数が多いもの

ダウンロードを開始したページは、次の順に決定します。referrer はサイト名だけに削られる場合があるため、クリック情報を優先しています。

1. 直前 10 秒以内にクリックしたタブのページ
2. referrer（パスを含む場合）
3. アクティブなタブ
4. referrer

### ルールの削除

登録したルールは、次の 2 か所から削除できます。

- ポップアップ: 「ルールを追加」の下に、このページに適用されるルールがある場合だけ「ルールを削除」が、「保存フォルダを選択して登録」の右に表示されます。クリックすると、対象のルールと保存先を示す確認が表示されます。
- 設定画面: 「登録済みルール」の一覧にある「削除」ボタンです。

保存済みのファイルは、ルールを削除しても移動しません。

### 自動学習

ルール未登録のサイトでも、過去に移動した実績があれば、前回のフォルダを通知で提案します。

- 移動: その 1 回だけ移動します。
- ルールとして登録: サイト全体のルールを登録し、移動します。
- 通知を閉じた場合: 移動しません。

設定画面で OFF にできます。

### お気に入りフォルダ

1. 設定画面の「お気に入りフォルダ」で、「フォルダを選択して追加」をクリックします。
2. ページ上のリンクや画像を右クリックし、「お気に入りフォルダに保存」から保存先を選択します。
3. ダウンロードが完了すると、選択したフォルダへ移動します。

お気に入りフォルダは、ルールと一時停止より優先されます。

ポップアップの「ルールを追加」でも、保存先にお気に入りフォルダを選択できます。選択した場合は、フォルダ選択のダイアログを出さずにルールを登録します。ダイアログで選ぶときは、「フォルダを選択…」のままにしてください。

履歴は、ポップアップの「最近の移動」の右にある「全ての履歴」から表示します。

### 重複チェック

設定画面の「同一内容のファイルが既存の場合、ダウンロード分を削除する」を ON にします。

- 判定: 保存フォルダ（サブフォルダを含む）に同一内容のファイルがあれば、ダウンロード分を削除し、通知で知らせます。通知には削除したファイル名と既存ファイルの場所が表示され、「既存ファイルを表示」ボタンでエクスプローラーを開けます。
- 比較方法: SHA-256 で比較します。読み込み対象は、サイズが一致するファイルだけです。1 バイトでも異なれば、別のファイルとして扱います。
- 注意: Google ドライブの「ダウンロード」で作られる ZIP は、同じフォルダでも毎回作り直され、バイト列が変わります。この場合は、重複と判定されません。
- 対象外: `old` フォルダと、空のファイルです。

### 旧版の退避

設定画面の「同一 URL の再ダウンロードで内容が更新された場合、旧版を old フォルダへ退避する」を ON にします。

1. 同一 URL のファイルを、ルールで 1 回移動しておきます。
2. サーバー側で内容が更新されたあと、再度ダウンロードします。
3. 旧版が、ルールの保存フォルダ直下の `old` フォルダ（例: `D:\資料\old\`）へ `名前 (更新日時).拡張子` として退避されます。新しいファイルは、元の名前で配置されます。

内容が同一の場合は、退避しません。退避した旧版は、自動では元に戻りません。必要な場合は、`old` フォルダから取り出してください。

### ZIP の自動展開

設定画面のルール一覧で、ルールごとに「ZIP 自動展開」を ON にします。そのルールで移動した ZIP は、同じ場所へ展開されます（元の ZIP は保持）。展開先は、ZIP の中身によって変わります。

| ZIP の中身 | 展開先 |
|---|---|
| 1 つのフォルダだけ（例: `proj/…`） | そのフォルダを、そのまま置く（`proj\`）。同名の入れ子ができず、フォルダを 2 回開かずに済む |
| ファイルやフォルダが複数、またはルート直下にファイルがある | 「ZIP の名前」のフォルダを作り、その中へ展開する |

同名のフォルダがすでにある場合は、`名前 (1)` のように連番を付けます。macOS が付ける `__MACOSX` フォルダは、展開しません。

| 項目 | 仕様 |
|---|---|
| 事前検査 | 展開前に全項目を検査し、展開先の外部を指すパスや絶対パスが 1 件でもあれば、何も展開しない |
| 上限 | 項目数 10,000 件、展開後 4 GiB |
| 非対応 | パスワード付き ZIP |
| 文字化け対策 | Windows 標準の圧縮で作成された日本語名は、CP932 として読み直す |
| 失敗時 | ZIP の移動は成功として扱い、理由を通知 |
| フォルダから削除 | ZIP 本体だけをごみ箱へ移す。展開済みのフォルダは保持 |

### 表示名（別名）

初期状態は OFF で、ファイル名の表示は変更されません。設定画面で ON にすると、保存フォルダの `desktop.ini` を利用して、エクスプローラー上の表示名（プロパティ表示を含む）だけが変更されます。ファイル名と内容は変更されません。

- 決定の順序: リンク文字、ページタイトル、元のファイル名の順に決定します。拡張子がなければ元の拡張子を補い、ファイル名に使用できない文字は空白にします。
- 変更方法: 履歴画面で、項目を開いて変更できます。空欄で保存すると、別名を解除します。
- コマンドプロンプト: `dir` では、元のファイル名が表示されます。
- 表示が更新されない場合: フォルダを再表示するか、<kbd>F5</kbd> を押してください。

### 移動・改名の監視（任意）

エクスプローラーで改名や別フォルダへの移動を行っても、別名を引き継ぎます。常駐プログラム `watcher.py` が必要で、この機能だけ `watchdog` パッケージを使用します。

1. `watchdog` をインストールします。
   ```
   py -3 -m pip install watchdog
   ```
2. `native-host` フォルダで、`py -3 watcher.py` を実行します（停止は <kbd>Ctrl</kbd>+<kbd>C</kbd>）。
3. ログオン時に自動起動する場合は、`py -3 install.py --watcher-on` を実行します。解除は `--watcher-off` です。

許可フォルダの外へ移動した場合と、ファイルを削除した場合は、別名を解除します。ログは `native-host\watcher.log` に出力されます。

### エクスプローラーの右クリックメニュー（任意）

```
cd native-host
py -3 shell_menu.py install
```

- 追加項目: 「表示名を変更」「ダウンロード元を表示」
- Windows 11: 「その他のオプションを表示」の先に表示されます。
- ダウンロード元を表示: 移動履歴のページを表示します。履歴にないファイルは、Chrome が付与した Zone.Identifier を参照します。表示対象は http / https のみです。
- 解除: `py -3 shell_menu.py uninstall` を実行します。Python を再インストールした場合は、`install` を再実行してください。

### 標準のダウンロード表示を隠す

設定画面の「Chrome 標準のダウンロード表示（ポップアップ、アイコンの動き）を隠す」を ON にします。ダウンロード中に表示される標準のポップアップと、ツールバーのアイコンの動きが表示されなくなります。

- 進行状況: 標準の表示がないため、ダウンロード中の進捗は、拡張機能のアイコンの進捗リングか、`chrome://downloads` で確認します。
- 移動後の通知とアイコンのアニメーション: この設定とは別に、従来どおり表示されます。
- 他の拡張機能: どれか 1 つが隠している間は、この設定を OFF にしても、標準の表示は戻りません。
- 仕組み: `chrome.downloads.setUiOptions`（Chrome 105 以降）を使用します。

### 設定の初期化

設定画面の「オプション機能」にある「初期値に戻す」で、5 つのオプション（提案、重複チェック、旧版の退避、表示名、標準のダウンロード表示を隠す）を初期値に戻します。

- 初期値: 提案は ON、それ以外は OFF です。
- 変更しないもの: ルール、お気に入りフォルダ、履歴、一時停止の状態です。

### 設定のエクスポート・インポート

設定画面の最下部で、JSON として入出力します。

- 対象: ルール、お気に入り、オプション設定、前回の移動フォルダの記録
- 対象外: 履歴、一時停止の状態
- 注意: 別のパソコンへインポートした場合は、保存フォルダを再選択するまで移動できません。

### 削除済みファイルの非表示

ポップアップの「最近の移動」と履歴画面では、移動先のファイルがすでに削除されている履歴を表示しません。

- 履歴のデータ自体は削除しません。ファイルが元の場所に戻れば、再び表示されます。
- 取消の機能は、ありません。移動したファイルを削除する場合は、履歴の「フォルダから削除」を使用します。
- ホストに接続できない場合は、確認せず、すべて表示します。
- 確認は、許可フォルダの配下のパスに限ります。

### ダウンロードの進捗表示

ダウンロード中は、ツールバーの拡張機能のアイコンの周りに、円形の進捗リングが表示されます。リングは、12 時の位置から時計回りに伸びます。

- 複数のダウンロード: 全体の進捗をまとめて表示します。
- ファイルの大きさが不明な場合: リングの一部が、アイコンの周りを回り続けます。
- 終了後: 元のアイコンへ戻ります。

Chrome 標準のダウンロード表示を隠している場合（「標準のダウンロード表示を隠す」）は、このリングで状況を把握できます。

### 移動のアニメーション

ダウンロードが移動されると、ツールバーの拡張機能のアイコンで、ファイルが巣へ落ち、リングが 1 周するアニメーションを 1 回だけ再生します（約 1 秒）。終了後は、元のアイコンへ戻ります。

<p align="right"><sub><a href="#top">↑ 先頭へ</a></sub></p>

<p align="center"><img src="docs/images/divider.svg" width="640" alt=""></p>

<a id="screens"></a>

## <img src="docs/images/icons/image.svg" width="28" height="28" align="absmiddle" alt=""> 画面

### 設定画面

ホスト接続の確認、オプション機能、お気に入りフォルダ、ルールの管理、設定の入出力を行います。ポップアップ上部の「設定」から表示します。

画面上部のタブで、「設定」と「履歴」を切り替えます。各項目の横にある「i」アイコンにマウスを重ねると、その項目の解説を表示します。

<p align="center">
  <img src="docs/images/options.png" alt="設定画面" width="100%">
  <br>
  <sub>設定画面。オプション機能のスイッチと、登録済みルールの一覧</sub>
</p>

### 履歴画面

表示名、ファイル名、ダウンロード元の URL、ページタイトルで検索できます。空白区切りの複数語は、すべてを含む履歴に絞り込みます。

履歴は、Chrome のダウンロード履歴のように、日付ごとにまとめて表示します。各項目はファイル名だけを表示し、クリックすると、元の名前、保存先、ダウンロード元、ファイルの URL、表示名の変更欄、「フォルダを表示」のボタンが開きます。

名前の横には、2 つの削除ボタンがあります。黒い「×」が「履歴から削除」で、赤いフォルダと「×」が「フォルダから削除」です。

| ボタン | 動作 |
|---|---|
| 履歴から削除 | 履歴の記録だけを削除します。ファイルは、保存フォルダに残ります |
| フォルダから削除 | 確認の後に、ファイルをごみ箱へ移し、履歴からも削除します。許可したフォルダの中のファイルだけが対象です |

ポップアップの「最近の移動」には、新しい 10 件を表示します。同じ 2 つのボタンがあり、詳細の表示はありません。

どちらの画面でも、ファイル名をクリックすると、保存されているフォルダをエクスプローラーで開きます。エクスプローラーなどでファイルを削除した場合は、5 秒以内に、その履歴を一覧から消します。

<p align="center">
  <img src="docs/images/history.png" alt="履歴画面" width="100%">
  <br>
  <sub>履歴画面。日付ごとのグループと、項目を開いた状態</sub>
</p>

<p align="right"><sub><a href="#top">↑ 先頭へ</a></sub></p>

<p align="center"><img src="docs/images/divider.svg" width="640" alt=""></p>

<a id="trouble"></a>

## <img src="docs/images/icons/wrench.svg" width="28" height="28" align="absmiddle" alt=""> トラブルシューティング

警告には、原因と対処が表示されます。ホストのログは、`native-host\host.log` に出力されます。

| 症状・警告 | 原因 | 対処 |
|---|---|---|
| ホスト（Python）が未登録です | `install.py` が未実行 | `py -3 install.py` を実行 |
| ホストは別の拡張機能 ID 向けに登録されています | 読み込んだ拡張機能の ID が不一致 | `py -3 install.py <chrome://extensions の ID>` を実行 |
| ホストが起動直後に終了しました | Python が起動できない | Python のインストールを確認し、`host.log` を参照 |
| 通知が表示されない | Windows の「集中モード」が ON | 集中モードを OFF にするか、履歴画面を使用 |
| 別名が反映されない | エクスプローラーの表示が未更新 | フォルダを再表示、または <kbd>F5</kbd> |
| フォルダ選択ダイアログが見えない | 他のウィンドウの背面にある | タスクバーを確認 |
| 移動されない | 一時停止中、またはルール未一致 | バッジの「OFF」とルールを確認 |

<details>
<summary><b>「py が見つからない」「native-host が存在しない」と表示される</b></summary>

<br>

- コマンドプロンプトが、`native-host` の親フォルダで開いていない可能性があります。`dir` を実行して、`native-host` が一覧にあるか確認してください。
- ZIP を展開したフォルダが、二重になっていないか確認してください（例: `FileNest-main\FileNest-main`）。
- `py` が認識されない場合は、`python install.py` を試してください。

</details>

<details>
<summary><b>拡張機能のカードに「ホスト未接続」と表示される</b></summary>

<br>

`py -3 install.py` を実行したあと、`chrome://extensions` で拡張機能を更新してください。ID が一致しない場合は、上の表にある「別の拡張機能 ID 向け」の対処を実行します。

</details>

<p align="right"><sub><a href="#top">↑ 先頭へ</a></sub></p>

<p align="center"><img src="docs/images/divider.svg" width="640" alt=""></p>

<a id="uninstall"></a>

## <img src="docs/images/icons/trash.svg" width="28" height="28" align="absmiddle" alt=""> アンインストール

`native-host` フォルダで次を実行し、`chrome://extensions` で拡張機能を削除します。

```
py -3 install.py --uninstall
py -3 install.py --watcher-off
py -3 shell_menu.py uninstall
```

保存済みのファイルと、`desktop.ini` の別名は残ります。

<p align="right"><sub><a href="#top">↑ 先頭へ</a></sub></p>

<p align="center"><img src="docs/images/divider.svg" width="640" alt=""></p>

<a id="security"></a>

## <img src="docs/images/icons/lock.svg" width="28" height="28" align="absmiddle" alt=""> セキュリティ

| 対策 | 内容 |
|---|---|
| 移動先の制限 | ユーザーがフォルダ選択ダイアログで選択したフォルダ（`allowed.json`）の配下だけを許可。パスは realpath で正規化し、`commonpath` で包含を判定 |
| ZIP の検査 | zip slip、絶対パス、項目数、展開後サイズ、暗号化を事前検査し、1 件でも不正なら展開しない |
| ファイルの削除 | 許可フォルダ内のファイルだけを、ごみ箱へ移す（完全には削除しない） |
| レジストリ | `HKCU` のみ。管理者権限は不要 |
| 通信 | 外部サーバーへの送信なし。データはすべてローカルに保存 |
| URL の表示 | 「ダウンロード元を表示」は http / https のみ |

### 要求する権限

| 権限 | 用途 |
|---|---|
| `downloads` | ダウンロードの完了検知と、右クリックメニューからの保存 |
| `downloads.ui` | Chrome 標準のダウンロード表示の非表示（任意の設定） |
| `storage` | ルール、お気に入り、履歴、設定の保存 |
| `notifications` | 移動結果、提案、エラーの通知 |
| `nativeMessaging` | Python ホストとの通信 |
| `tabs` | 発信ページの URL とタイトルの取得 |
| `contextMenus` | 「お気に入りフォルダに保存」メニュー |
| `<all_urls>` | リンク文字の取得（content script） |

<p align="right"><sub><a href="#top">↑ 先頭へ</a></sub></p>

<p align="center"><img src="docs/images/divider.svg" width="640" alt=""></p>

<a id="tech"></a>

## <img src="docs/images/icons/code.svg" width="28" height="28" align="absmiddle" alt=""> 技術情報

### Native Messaging

4 バイトのリトル エンディアン長と UTF-8 の JSON で通信します。標準出力は通信専用で、ログは `host.log` に出力します。

```
要求: { "id": "...", "type": "move", "payload": { ... } }
応答: { "id": "...", "ok": true,  "data": { ... } }
      { "id": "...", "ok": false, "error": { "code": "...", "message": "..." } }
```

| type | 内容 |
|---|---|
| `ping` | 接続確認 |
| `pick_folder` | フォルダ選択ダイアログ |
| `move` | ファイルの移動（重複チェック、旧版の退避、ZIP 展開、別名の設定を含む） |
| `delete_file` | ファイルをごみ箱へ移動 |
| `undo` | 移動の取消（拡張機能の画面からは、使用していません） |
| `open_folder` | エクスプローラーで表示 |
| `set_alias` | 表示名の変更 |
| `exists` | 履歴のファイルが削除済みかの確認（履歴の表示時に使用） |

通常の要求は `sendNativeMessage`（1 回ごとにホストを起動）で送ります。時間のかかるフォルダ選択だけ、`connectNative` を使用します。ポート接続にすると、待機中に Service Worker が停止しません。

### 保存するデータ

| 場所 | 内容 |
|---|---|
| `chrome.storage.local` | `rules`、`favorites`、`moves`（最大 1000 件）、`settings`、`learned`、`aliases`、`lastError` |
| `native-host\allowed.json` | 許可フォルダの一覧 |
| `native-host\moves.json` | 取消用の移動記録（最大 200 件） |
| `native-host\host.log` / `watcher.log` | ホスト、監視のログ |

### 設計メモ

- ルールの保存: フォルダ選択ダイアログを表示するとポップアップが閉じます。そのため、保存は Service Worker で完結させています。
- desktop.ini: UTF-16 LE（BOM 付き）で書き込み、ファイルに hidden + system 属性、フォルダに read-only 属性を設定します。他のセクションは保持します。
- 別フォルダへの移動: Windows は「削除 + 作成」として通知します。そのため、監視は削除された別名を 5 秒間保持し、同名の作成に再適用します。

<p align="right"><sub><a href="#top">↑ 先頭へ</a></sub></p>

<p align="center"><img src="docs/images/divider.svg" width="640" alt=""></p>

<a id="dev"></a>

## <img src="docs/images/icons/terminal.svg" width="28" height="28" align="absmiddle" alt=""> 開発者向け

### フォルダ構成

```
extension\            Chrome 拡張機能（Manifest V3）
  ui\                 画面（popup、options、history）と共通部品（styles、lib）
  shared\             画面と Service Worker で共有する処理
  background\         Service Worker
  content\            ページへ挿入するスクリプト
  icons\
native-host\          Python ホスト（host.py、install.py、watcher.py ほか）
tests\                pytest
dev\                  画面プレビュー用サーバーと chrome.* の模擬実装
assets\               アイコンとバナーの元データ
docs\                 開発者向けドキュメントと画像
```

### テスト

```
py -3 -m pip install pytest
py -3 -m pytest tests
```

通信、パス検証、`desktop.ini` の読み書き、連番、移動と取消、重複チェック、旧版の退避、ZIP 展開、監視のロジックを対象としています（114 件）。

### 画面プレビュー

Chrome の拡張機能とホストがなくても、画面を確認できます。

```
py -3 dev\serve.py
```

http://localhost:8765/ を表示してください。画面の編集方法と、文言・配色の変更箇所は、[docs/frontend.md](docs/frontend.md) を参照してください。

<p align="right"><sub><a href="#top">↑ 先頭へ</a></sub></p>

<p align="center"><img src="docs/images/divider.svg" width="640" alt=""></p>

<a id="status"></a>

## <img src="docs/images/icons/check.svg" width="28" height="28" align="absmiddle" alt=""> 検証状況と既知の制限

### 検証状況

| 項目 | 状況 |
|---|---|
| ホストのロジック | pytest で検証（114 件） |
| 拡張機能の全機能 | Windows 11 + Chrome の実機で動作確認 |
| Windows 10 | 未検証 |
| Chrome 以外のブラウザ | 未検証 |
| 画面の再構成と文言の変更 | プレビューで表示を確認。実機での再確認は未実施 |

### 既知の制限

- 保存先: 完了後の移動で実現しています。ダウンロード中は、既定のダウンロードフォルダに存在します。
- 別名: エクスプローラーとプロパティの表示だけに反映されます。`dir` などのコマンドや他のアプリには反映されません。
- 別名の引き継ぎ: `watcher.py` の常駐が必要です。
- ルール判定: ダウンロードを開始したページが基準です。ページを特定できない場合（Service Worker の再起動後など）は、referrer で代用します。
- 移動先: フォルダ選択ダイアログで選択したフォルダの配下に限定されます。

### ライセンス

未設定です。公開前に決定してください。

<p align="right"><sub><a href="#top">↑ 先頭へ</a></sub></p>
