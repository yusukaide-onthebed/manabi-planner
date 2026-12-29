import './check.mjs';
import { copyFile, mkdir, writeFile } from 'node:fs/promises';

// 配布対象を明示する。資料・設定・ローカルデータは出力しない。
const dist = new URL('../dist/', import.meta.url);
await mkdir(dist, { recursive: true });
for (const path of ['index.html', 'site.webmanifest', 'assets/kumikoma-icon.png']) {
  const target = new URL(path, dist);
  await mkdir(new URL('./', target), { recursive: true });
  await copyFile(new URL('../' + path, import.meta.url), target);
}
await writeFile(new URL('.nojekyll', dist), '');
console.log('dist/ にくみコマ本体・アイコン・manifestを出力しました。公開処理は実行していません。');
