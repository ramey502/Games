import { createReadStream } from 'node:fs';
import { buildFlags } from './tools/p3-build-flags.mjs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
const port = Number(process.env.PORT || 4176);
const host = process.env.HOST || '127.0.0.1';
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
};
createServer(async (request, response) => {
  try {
    const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    const requested = pathname === '/' ? '/index.html' : pathname;
    const labFile = process.env.ONE_MORE_CART_LAB === '1' &&
      ['/tools/dynamic-cart.html', '/tools/dynamic-cart.mjs', '/tools/cart-lab-view.mjs'].includes(requested);
    const previewFile = buildFlags.__ONE_MORE_TRANSPORT_PREVIEW__ &&
      ['/tools/transport-browser.mjs', '/tools/cart-lab-view.mjs', '/tools/dynamic-cart.mjs'].includes(requested);
    if (
      !previewFile && !labFile && !/^\/(?:index\.html$|style\.css$|icon\.svg$|src\/|minigame\/draw\.mjs$|assets\/|node_modules\/matter-js\/build\/matter\.min\.js$)/.test(
        requested,
      )
    )
      return response.writeHead(404).end();
    const file = resolve(root, '.' + requested);
    if (
      !file.startsWith(resolve(root) + sep) ||
      !mime[extname(file)] ||
      !(await stat(file)).isFile()
    )
      return response.writeHead(404).end();
    response.writeHead(200, { 'Content-Type': mime[extname(file)], 'Cache-Control': 'no-cache' });
    if (pathname === '/src/p3-flags.mjs') {
      for (const [key,value] of Object.entries(buildFlags)) response.write('const '+key+' = '+value+';\n');
    }
    createReadStream(file)
      .on('error', () => response.destroy())
      .pipe(response);
  } catch {
    response.writeHead(404).end();
  }
}).listen(port, host, () => console.log(`超载危机 · http://${host}:${port}/`));
