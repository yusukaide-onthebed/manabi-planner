import './check.mjs';
import { copyFile, mkdir, writeFile } from 'node:fs/promises';

// 配布対象を明示する。資料・設定・ローカルデータは出力しない。
const dist = new URL('../dist/', import.meta.url);
await mkdir(dist, { recursive: true });
await copyFile(new URL('../index.html', import.meta.url), new URL('index.html', dist));
await writeFile(new URL('.nojekyll', dist), '');
console.log('dist/index.html を出力しました。公開処理は実行していません。');
