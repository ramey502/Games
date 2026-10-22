import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import path from 'node:path';
import { cocosPath } from './cocos-path.mjs';

const platform = process.argv[2];
if (!['web-mobile', 'wechatgame'].includes(platform))
  throw new Error('Expected web-mobile or wechatgame');
const project = path.resolve('games/knockdown');
const config = JSON.parse(
  readFileSync(
    path.join(project, platform === 'wechatgame' ? 'build-wechat.json' : 'build-web.json'),
  ),
);
if (platform === 'wechatgame')
  config.packages.wechatgame.appid =
    process.env.WECHAT_APP_ID || config.packages.wechatgame.appid || 'touristappid';
mkdirSync('artifacts', { recursive: true });
const configPath = path.resolve(`artifacts/build-${platform}.json`);
writeFileSync(configPath, JSON.stringify(config, null, 2));
const child = spawn(
  cocosPath().binary,
  ['--project', project, '--build', `configPath=${configPath}`],
  { stdio: 'inherit' },
);
child.on('error', (error) => {
  console.error(error);
  process.exitCode = 1;
});
// Cocos command-line builds use 36 for success, 32 for build failure.
child.on('exit', (code) => {
  const success = code === 0 || code === 36;
  if (success && platform === 'web-mobile') {
    // Keep a portrait play surface on desktop; phones use their full available height.
    const output = path.join(project, 'build/web-mobile');
    copyFileSync(path.join(project, 'web-shell/style.css'), path.join(output, 'style.css'));
    const htmlPath = path.join(output, 'index.html');
    writeFileSync(
      htmlPath,
      readFileSync(htmlPath, 'utf8')
        .replace('cc_exact_fit_screen="true"', 'cc_exact_fit_screen="false"')
        .replace('<div id="GameDiv"', '<div id="PortraitFrame"><div id="GameDiv"')
        .replace('<!-- Polyfills bundle. -->', '</div>\n<!-- Polyfills bundle. -->')
        .replace('<title>Cocos Creator | knockdown</title>', '<title>积木游乐场 · 试玩</title>')
        .replace('minimal-ui=true', 'viewport-fit=cover'),
    );
    const settingsPath = path.join(output, 'src/settings.json');
    const settings = JSON.parse(readFileSync(settingsPath, 'utf8'));
    settings.screen.exactFitScreen = false;
    writeFileSync(settingsPath, JSON.stringify(settings));
  }
  process.exitCode = success ? 0 : code || 1;
});
