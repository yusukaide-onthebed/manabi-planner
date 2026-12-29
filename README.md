# くみコマ（kumikoma）

小学校向けの週案・時間割・授業時数管理ツールです。

時間割の操作・先生別キーバインド・曜日パターン・持ち物表示・画像入り印刷デザインは [時間割の使い方](docs/TIMETABLE.md) を参照してください。

**[くみコマを開く](https://yusukaide-onthebed.github.io/manabi-planner/)**

ブラウザで上のURLを開くだけで使えます。通常の利用にはコマンドライン・Node.js・GitHubへのログインは不要です。

## 現在の状態

Geminiで作成された単一HTMLの本体を引き継ぎ、GitHub Pagesで公開しています。

- [ソース・変更履歴](https://github.com/yusukaide-onthebed/manabi-planner)
- [検査・公開の実行結果](https://github.com/yusukaide-onthebed/manabi-planner/actions)
- [別PCでの利用と開発](docs/GITHUB.md)
- [Codex向け引き継ぎメモ](docs/HANDOFF.md)
- [共通開発理念の適用と本アプリの設計基準](docs/DESIGN.md)

週案・時間割、複式、先生別のブロック追加・表示設定、ひらがな・ふりがな表記、時数配当表、休日設定、A4・B5印刷プレビューのコードが含まれます。初回公開では元のデザイン・操作を維持しています。

公開URLで初期表示、タイトル編集と再読み込み後の保持、時数配当表の表示、A4横の印刷プレビューを確認済みです。ドラッグ・ショートカットの全組み合わせや実際の印刷品質はまだ確認していません。

## 保存データについて

週案データは使ったブラウザ・URLごとの localStorage（キー：`manabi_planner_v3_codex`）に保存します。入力内容をGitHubに送る機能はありません。

**別PCから同じツールを使えますが、入力した週案データはPC間で自動同期されません。** 別ブラウザ、ローカル起動、公開URLも保存先が別です。バックアップ・読み込み機能は未実装です。

外観にはTailwind CDNとGoogle Fontsを使うため、インターネット接続が必要です。完全なオフライン対応は未実施です。

## 継続して変更する

`main` が更新されると、GitHub Actionsが検査・ビルドして公開画面を自動更新します。変更は作業ブランチで進め、PRで確認してmainへ反映する流れを基本にします。小さな変更はGitHubのファイル編集画面からも行えます。

別PCではリポジトリを取得し、Codexでそのフォルダーを開いてください。「AGENTS.md と docs/HANDOFF.md を読んで続けてください」と伝えると開発状況を引き継げます。PCを切り替える前にcommit・pushし、再開時は最新のmainを取得します。

## ローカルで開発する

Node.js 24以降とGitを用意します。Node側の外部パッケージはありません。

```powershell
git clone https://github.com/yusukaide-onthebed/manabi-planner.git
cd manabi-planner
npm.cmd ci
npm.cmd run dev
```

<http://127.0.0.1:4173/> を開きます。終了はCtrl+Cです。Windowsでは `起動.cmd` でも起動できます。macOS/Linuxでは `npm.cmd` を `npm` に読み替えてください。

この作業フォルダーはorigin/mainを追跡しています。移行前のローカル履歴は `local-setup-20261226` ブランチに保持しています。GitHubへ書き込む場合は、各PCでGitHubの認証が必要です。CodexのGitHub連携から変更する方法も使えます。

## 確認と配布

```powershell
npm.cmd run check
npm.cmd test
npm.cmd run build
```

`check` はHTMLの基本構造・生成時補助コードの混入・従来形式のインラインJS構文を確認します。既存のTailwind CDNだけを外部スクリプトとして許可し、配信内容は検査しません。画面操作や印刷品質の検査ではありません。

`build` は検査後に `dist/index.html`、`dist/site.webmanifest`、`dist/assets/kumikoma-icon.png` と `dist/.nojekyll` を作ります。配布対象はこの一覧だけで、ローカルのbuildは公開しません。GitHubではpush・PRを `check.yml` で検査し、mainへのpushを `pages.yml` で公開します。手動再実行も可能です。

PagesのSourceはGitHub Actionsに設定済みです。[GitHub Pages公式手順](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)に基づき、公開対象はdistだけにしています。

## ファイル構成

| 場所 | 用途 |
| --- | --- |
| `index.html` | CSS・JavaScriptを含むアプリ本体 |
| `assets/kumikoma-icon.png` | 利用者から指定された正式アイコン。ヘッダー・ブラウザ・ホーム画面で共用 |
| `site.webmanifest` | くみコマのホーム画面向け名称とアイコンの指定 |
| `scripts/` | 開発サーバー・検査・ビルド |
| `references/` | 元資料。公開サイトへの配布対象外 |
| `docs/` | 開発状況とGitHubでの利用手順 |
| `AGENTS.md` | Codex向け開発ルール |
| `.github/workflows/` | 自動検査・Pages公開 |

本体の原本は `references/manabi-planner.original.html.txt` です。初回に受領したコピー用画面も別名で保存しています。元資料と開発メモは公開サイトには配布しませんが、公開リポジトリからは閲覧できます。
