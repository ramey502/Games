import { build } from 'esbuild';
import { cp, mkdir, readFile, writeFile, readdir, stat, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../../', import.meta.url));
const output = path.join(root, 'build/wechatgame');
await mkdir(output, { recursive: true });
await build({
  entryPoints: [path.join(root, 'minigame/entry.mjs')],
  outfile: path.join(output, 'game.js'),
  bundle: true,
  format: 'cjs',
  platform: 'browser',
  target: 'es2018',
  minify: true,
  legalComments: 'eof',
  define: { __ONE_MORE_DEBUG__: process.env.ONE_MORE_DEBUG === '1' ? 'true' : 'false' },
});
await cp(path.join(root, 'minigame/assets'), path.join(output, 'assets'), {
  recursive: true,
  filter: (source) =>
    !['night-market.png', 'logo-diedie.png', 'rotate-base-v3.png', 'rotate-arrow.png'].some(
      (name) => source.endsWith('/' + name),
    ),
});
// Remove retired runtime artwork from generated output; keep all source artwork.
for (const name of [
  'night-market.png',
  'logo-diedie.png',
  'rotate-base-v3.png',
  'rotate-arrow.png',
])
  await rm(path.join(output, 'assets', name), { force: true });
await cp(path.join(root, 'minigame/game.json'), path.join(output, 'game.json'));
const config = JSON.parse(await readFile(path.join(root, 'minigame/project.config.json'), 'utf8'));
if (process.env.ONE_MORE_APP_ID) config.appid = process.env.ONE_MORE_APP_ID;
await writeFile(path.join(output, 'project.config.json'), JSON.stringify(config, null, 2) + '\n');
let bytes = 0;
async function count(dir) {
  for (const name of await readdir(dir)) {
    const file = path.join(dir, name),
      s = await stat(file);
    if (s.isDirectory()) await count(file);
    else bytes += s.size;
  }
}
await count(output);
console.log(
  `微信小游戏构建完成：${output}\nAppID：${config.appid}\n本地代码与素材：${(bytes / 1024 / 1024).toFixed(2)} MiB`,
);
