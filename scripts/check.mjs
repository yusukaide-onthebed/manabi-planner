import { readFile } from 'node:fs/promises';
import { Script } from 'node:vm';

const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
for (const [pattern, message] of [
  [/^<!doctype html>/i, 'DOCTYPE'],
  [/<html\s+lang="ja"/i, '日本語指定'],
  [/<meta\s+charset="utf-8"/i, 'UTF-8指定'],
  [/<title>[^<]+<\/title>/i, 'タイトル'],
  [/<\/html>\s*$/i, 'HTML終端'],
]) {
  if (!pattern.test(html)) throw new Error(`${message}を確認してください。`);
}
if (/data-bard-client-injected|ws-interception-config|document\.documentElement\.outerHTML/.test(html)) {
  throw new Error('移行画面やGemini用補助コードが実行用HTMLに残っています。');
}
let scriptCount = 0;
let externalCount = 0;
for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
  if (/\bsrc\s*=/.test(match[1])) {
    if (match[1].trim() !== 'src="https://cdn.tailwindcss.com"' || match[2].trim()) {
      throw new Error('未確認の外部スクリプトです。依存関係と検査方法を確認してください。');
    }
    externalCount++;
    continue;
  }
  if (/\btype\s*=/.test(match[1])) {
    throw new Error('type付きscriptの検査方法を追加してください。');
  }
  new Script(match[2], { filename: `index.html:script-${++scriptCount}` });
}
console.log(`HTML基本構造・生成時補助コードの除去・インラインJS構文: OK (${scriptCount} scripts)`);
if (externalCount) console.log(`外部依存: Tailwind CDN (${externalCount})。取得・実行はブラウザで別途確認してください。`);
