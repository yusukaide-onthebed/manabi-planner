import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

// 公開ファイルを列挙し、元資料・設定・保存データの配信を防ぐ。
const publicFiles = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/index.html', ['index.html', 'text/html; charset=utf-8']],
  ['/site.webmanifest', ['site.webmanifest', 'application/manifest+json; charset=utf-8']],
  ['/assets/kumikoma-icon.png', ['assets/kumikoma-icon.png', 'image/png']],
]);
const port = Number(process.env.PORT ?? 4173);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT は 1〜65535 の整数で指定してください。');
}

const server = createServer(async (request, response) => {
  if (!['GET', 'HEAD'].includes(request.method)) {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }
  const pathname = new URL(request.url, 'http://localhost').pathname;
  const file = publicFiles.get(pathname);
  if (!file) {
    response.writeHead(404).end('Not found');
    return;
  }
  try {
    const body = await readFile(new URL('../' + file[0], import.meta.url));
    response.writeHead(200, {
      'Content-Type': file[1],
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    response.end(request.method === 'HEAD' ? undefined : body);
  } catch (error) {
    console.error(error.message);
    response.writeHead(500).end('Cannot read public file');
  }
});
server.on('error', (error) => {
  console.error(`起動できません: ${error.message}`);
  process.exitCode = 1;
});
server.listen(port, '127.0.0.1', () => {
  console.log(`くみコマ（kumikoma）: http://127.0.0.1:${port}/ （終了: Ctrl+C）`);
});
