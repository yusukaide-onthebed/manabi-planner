import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const indexFile = new URL('../index.html', import.meta.url);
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
  if (pathname !== '/' && pathname !== '/index.html') {
    response.writeHead(404).end('Not found');
    return;
  }
  try {
    const html = await readFile(indexFile);
    response.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    response.end(request.method === 'HEAD' ? undefined : html);
  } catch (error) {
    console.error(error.message);
    response.writeHead(500).end('Cannot read index.html');
  }
});
server.on('error', (error) => {
  console.error(`起動できません: ${error.message}`);
  process.exitCode = 1;
});
server.listen(port, '127.0.0.1', () => {
  console.log(`まなびプランナー: http://127.0.0.1:${port}/ （終了: Ctrl+C）`);
});
