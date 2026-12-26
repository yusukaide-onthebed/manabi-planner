# まなびプランナー

小学校の週案・時間割・授業時数管理ツールを開発するための作業場所です。単一HTMLで動く構成を基本にします。

## 現在の状態

**Geminiで作成された週案ツール本体を取り込み、GitHub Pagesへの移行を準備しています。公開はまだ完了していません。**

2回目に提供されたHTMLを `index.html` に取り込みました。週案・時間割、複式、教科パレット、年間テンプレート、時数配当表、休日設定、A4印刷プレビューが含まれます。初回の準備では既存の操作やデザインを変更せず、元コードを引き継いでいます。各操作の実機検証はこれから進めます。

本体の原本は `references/manabi-planner.original.html.txt` にバイト単位で保存しています。初回のコピー用画面は `references/gemini-export.original.html.txt` とその整理版に保存しています。これらの資料は公開成果物には含めません。

## ブラウザから使う

GitHub Pagesの設定完了後は、PCでサーバーを起動する必要はありません。公開URLをブラウザで開いて使います。移行先は公開リポジトリ `yusukaide-onthebed/manabi-planner` を予定しています。公開URLはデプロイ成功後にここへ記載します。

`main` に変更を反映すると、GitHub Actionsが検査・ビルドしてWeb画面を更新します。公開画面を使う人にGitHubアカウントは不要です。ソースの変更にはリポジトリへの書き込み権限が必要です。

移行の状態と設定手順は [GitHubでの利用と開発](docs/GITHUB.md) を参照してください。

## このPCで開発する

Node.js 24以降とGitを用意してください。Node側の外部パッケージはありません。ブラウザ側では Tailwind CDN と Google Fonts に接続するため、元の見た目で使うにはインターネット接続が必要です。完全なオフライン対応は未実施です。

```powershell
npm.cmd ci
npm.cmd run dev
```

ブラウザで <http://127.0.0.1:4173/> を開きます。終了は Ctrl+C です。Windowsでは `起動.cmd` でも起動できます。HTML保存後、ブラウザを再読み込みすると反映されます。ポートを変える場合は PowerShell で `$env:PORT = '4174'` を設定して起動します。

## 別のPCで続ける

通常の利用には公開URLを使います。開発する場合は、GitHubへの移行完了後に次の手順でソースを取得できます。

```powershell
git clone https://github.com/yusukaide-onthebed/manabi-planner.git
cd manabi-planner
npm.cmd ci
npm.cmd run dev
```

Codexでクローンしたフォルダーを開き、「AGENTS.md と docs/HANDOFF.md を読んで続けてください」と伝えてください。PCを切り替える前に変更をcommit・pushし、別PCでは `git pull --ff-only` で取り込みます。未コミットの変更がある場合は先に確認してください。

GitHubに同期するのはソースと開発メモです。週案データは、使用したブラウザ・URLごとの `localStorage`（キー：`manabi_planner_v3_codex`）に保存され、Gitでは同期されません。別PCへのデータ移行・バックアップ機能は未実装です。同じPCでも、ポート変更・別ブラウザ・GitHub Pagesへの切り替えで保存先が変わることに注意してください。

## 初回のGitHub接続

現時点ではGitHubリポジトリ未作成、remote未設定です。ローカルは main ブランチに初期コミット済みです。GitHubで空のリポジトリを作成し、READMEなどの自動生成をせずに、ローカルから登録します。

```powershell
git remote add origin <リポジトリURL>
git push -u origin main
```

ユーザー確認済み：作成先は `yusukaide-onthebed/manabi-planner`、公開リポジトリで進めます。ブラウザのGitHubログインが必要なため、まだ作成・接続できていません。コミットには `git config user.name` と `git config user.email` の設定が必要です。

## 確認と配布

```powershell
npm.cmd run check
npm.cmd run build
```

`check` はHTMLの基本構造・生成時補助コードの混入・従来形式のインラインJavaScript構文を検査します。外部スクリプトは既存の Tailwind CDN のみ許可し、その配信内容の検査は行いません。画面操作や印刷品質は検査しません。`build` は検査後、`dist/index.html` と `dist/.nojekyll` を出力します。公開処理は行いません。ファイル追加時はビルド対象も明示的に更新します。

GitHubへのpush・PRでは `check.yml` が検査します。`main` へのpushでは `pages.yml` が検査・ビルド後に `dist` のみを公開します。手動実行も可能です。初回は Settings → Pages → Source で GitHub Actions を選択します。デプロイ成功後のURLで初期表示・編集・保存・印刷を確認します。

元案の `path: '.'` は資料や開発用ファイルまで公開対象になるため、`dist` のみに変更しました。[GitHub Pages公式手順](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)を参照しています。

## ファイル構成

| 場所 | 用途 |
| --- | --- |
| `index.html` | 週案ツール本体。CSS・JavaScriptを含む |
| `scripts/` | 外部依存のない開発サーバー・検査・配布用コピー |
| `references/` | 受領資料の保存。配布対象外 |
| `docs/HANDOFF.md` | 開発状況・次の作業・検証記録 |
| `AGENTS.md` | Codex向けの開発ルール |
| `.github/workflows/` | 自動検査・手動Pages公開 |

機能要件と未完事項は [引き継ぎメモ](docs/HANDOFF.md) を参照してください。
