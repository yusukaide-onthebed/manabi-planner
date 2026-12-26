# GitHubでの利用と開発

## 移行の状態

- 作成予定：`yusukaide-onthebed/manabi-planner`。
- ユーザー承認済み：ソースを公開リポジトリで管理する。
- 完了：main更新時の検査・ビルド・Pagesへの自動反映設定。
- 未完了：GitHubリポジトリ作成、ソース登録、Pages有効化、公開URL確認。
- GitHub連携ツールではアカウントを確認できるが、リポジトリ作成とPages設定はできない。ブラウザはGitHubのログイン待ち。このPCのGit認証も未登録。

## 公開までの手順

1. GitHubにログインする。
2. 所有者 `yusukaide-onthebed`、名前 `manabi-planner`、Publicで空のリポジトリを作成する。README・gitignore・ライセンスは自動生成しない。
3. このフォルダーのソースと開発メモを登録し、mainブランチに反映する。
4. Settings → Pages → Build and deployment → SourceをGitHub Actionsにする。
5. Actions → Deploy static site to GitHub Pagesでmainの実行結果を確認する。初回push時の設定が間に合わなかった場合は手動で再実行する。
6. デプロイ成功画面のURLで、週案の初期表示・編集・再読み込み後の保存・印刷プレビューを確認する。READMEと引き継ぎメモに実URL・リポジトリ・確認結果を記録する。

## 別PCで使う

公開URLをブックマークして開きます。Node.js・Git・コマンドラインの操作は不要です。

週案は各PCのブラウザ内に保存されます。同じ公開URLでも、別のPCや別のブラウザでは保存データが別になります。入力データのPC間共有は現在の機能には含まれていません。

## 別PCで変更する

小さな変更はGitHub上でファイルを開き、編集ボタンから変更できます。大きな変更はGitHubからリポジトリを取得してCodexでフォルダーを開きます。Codexには「AGENTS.md と docs/HANDOFF.md を読んで続けてください」と伝えます。

基本の流れは、最新のmainを取得 → 作業ブランチで変更 → 検査と画面確認 → commit・push → PRで確認 → mainへ反映です。mainが更新されるとWeb画面も自動更新されます。公開が失敗した場合はActionsのログで原因を確認します。

ローカル起動方法と検証コマンドはREADMEにあります。PCを切り替える前に変更をGitHubへpushしてください。未コミットの変更やブラウザ内データはGitHubには移りません。

## 公開するもの

Webサイトには `dist/index.html` と `.nojekyll` のみを配布します。開発メモ・元資料はWebサイトには配布しませんが、公開リポジトリからは閲覧できます。実際に入力した週案はソースには含まれていません。

GitHub Pagesの構成は [公式手順](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) に基づきます。
