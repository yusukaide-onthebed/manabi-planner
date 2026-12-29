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

const manifest = JSON.parse(await readFile(new URL('../site.webmanifest', import.meta.url), 'utf8'));
const icon = await readFile(new URL('../assets/kumikoma-icon.png', import.meta.url));
if (icon.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') throw new Error('サイトアイコンがPNGではありません。');
const dimensions = `${icon.readUInt32BE(16)}x${icon.readUInt32BE(20)}`;
if (manifest.name !== 'くみコマ' || !manifest.icons?.some(image => image.src === 'assets/kumikoma-icon.png' && image.sizes === dimensions && image.type === 'image/png')) {
  throw new Error('manifestのアプリ名・アイコンの場所と寸法を確認してください。');
}
for (const link of ['rel="icon"', 'rel="apple-touch-icon"', 'href="site.webmanifest"', 'src="assets/kumikoma-icon.png"']) {
  if (!html.includes(link)) throw new Error(`サイトアイコンの参照を確認してください: ${link}`);
}
console.log(`くみコマのmanifest・アイコン参照・PNG寸法: OK (${dimensions})`);
