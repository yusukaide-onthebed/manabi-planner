# 開発を引き継ぐ方へ

- 最初に README.md と docs/HANDOFF.md を読む。
- 共通指針は docs/design/AGENTS.md、docs/design/DESIGN_PRINCIPLES.md、docs/design/DESIGN_SYSTEM.md を参照する。アプリ固有の確定値・適用状況は docs/DESIGN.md。既存の保存形式・操作を維持しながら適用する。
- ユーザーとのやりとりと引き継ぎメモは日本語を基本とする。
- index.html は2回目の添付から取り込んだ週案ツール本体。元資料は references/manabi-planner.original.html.txt。初回添付はコピー用画面なので取り違えない。
- 外部依存は Tailwind CDN と Google Fonts。現状は維持している。オフライン対応は未実施。
- 保存先は localStorage の manabi_planner_v3_codex。既存データ形式とキーを理由なく変更しない。GitHubのソース同期と週案データの移行は別に扱う。
- 印刷は適用済みのprintDesign、名前付きprintTemplates、編集中のprintTemplateDraftを分ける。version=2の画像位置はA4ページ全面のmm座標。旧上下エリア形式からの移行を維持する。ブラウザ内の画像やテンプレートをソースへ含めない。
- 元資料は references/ に保存している。Gemini用補助コードを本体に戻さない。
- 単一HTMLで動く方針を維持する。必要が明確になるまでフレームワークや外部サービスを増やさない。
- npm run check と npm run build を実行する。操作を変更した場合はブラウザでも確認する。
- 公開対象は dist/ のみ。元資料やローカルデータを配布しない。
- 学校の実データ・個人情報・認証情報をコミットしない。端末内データには .local/ を使う。
- 作業の節目に docs/HANDOFF.md の完了事項・未完事項・確認結果を更新する。

- 公開URL: https://yusukaide-onthebed.github.io/manabi-planner/ 。ソース: https://github.com/yusukaide-onthebed/manabi-planner 。mainへの更新は公開画面に自動反映されるため、開発は作業ブランチ・PRを基本とする。
