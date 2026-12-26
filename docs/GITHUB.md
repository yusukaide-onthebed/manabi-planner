# GitHubでの利用と開発

## 移行済みの環境

- 公開サイト： https://yusukaide-onthebed.github.io/manabi-planner/
- 公開リポジトリ： https://github.com/yusukaide-onthebed/manabi-planner
- 検査・公開結果： https://github.com/yusukaide-onthebed/manabi-planner/actions
- デフォルトブランチ：main。
- PagesのSource：GitHub Actions。
- mainへのpushから検査・ビルド・Pages公開を自動実行。PRは検査のみ。
- 初回のCheckとPagesデプロイは成功。公開画面の表示・タイトル保存と再読み込み・時数配当表・A4横プレビューを確認済み。

## 別PCで使う

公開URLをブックマークして開きます。Node.js・Git・コマンドラインの操作は不要です。

週案は各PCのブラウザ内に保存されます。同じ公開URLでも、別PCや別ブラウザでは保存データが別になります。入力データのPC間共有・バックアップと読み込みは現在の機能には含まれていません。

## 別PCで変更する

小さな変更はGitHub上でファイルを開き、編集ボタンから変更できます。まとまった変更はリポジトリを取得し、Codexでフォルダーを開きます。

```powershell
git clone https://github.com/yusukaide-onthebed/manabi-planner.git
cd manabi-planner
npm.cmd ci
```

Codexには「AGENTS.md と docs/HANDOFF.md を読んで続けてください」と伝えます。既に取得したPCでは、未コミットの変更を確認したうえで `git pull --ff-only` で最新を取り込みます。

基本の流れは、最新のmainを取得 → 作業ブランチで変更 → 検査と画面確認 → commit・push → PRで確認 → mainへ反映です。main更新でWeb画面も自動更新されます。公開が失敗した場合はActionsのログで原因を確認します。検証コマンドとローカル起動はREADMEを参照してください。

GitHubに書き込むには、そのPCのGit認証またはCodexのGitHub連携が必要です。Webサイトを使うだけの場合は認証不要です。

PCを切り替える前に変更をpushしてください。未コミットの変更やブラウザ内の週案データはGitHubには移りません。

## このPCの移行記録

GitHub連携ツールでソースを登録しました。登録した19ファイルのGit blobとツリーがローカルと一致することを確認しています。初期化用の空ファイルは本体登録時に配布ツリーから除きました。

originは公開リポジトリを指し、mainはorigin/mainを追跡しています。移行前のローカル4コミットは `local-setup-20261226` ブランチに残しています。開発はmainを基準に続けます。

このPCのGitコマンド用の書き込み認証はまだ設定していません。現在の移行ではCodexのGitHub連携で書き込み、Gitで公開リポジトリを取得しました。

## 公開範囲

Webサイトにはdist内のアプリ本体のみを配布します。元資料・開発メモはWebサイトには配布しませんが、公開リポジトリでは閲覧できます。実際に入力した週案はソースに含まれていません。

構成は [GitHub Pages公式手順](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) に基づきます。
