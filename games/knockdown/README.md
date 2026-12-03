# Knockdown · 积木游乐场

使用 Cocos Creator 3.8.8 和 TypeScript 的竖屏 3D 物理闯关游戏，共 11 章、99 关。

## 试玩与构建

在 Cocos Dashboard 导入 `games/knockdown`，打开 [Main.scene](assets/scenes/Main.scene) 后点击预览。场景由游戏启动时创建。

在仓库根目录执行以下命令构建并启动 Web 版。

```sh
npm ci
npm run build:web
npm run serve
```

访问 `http://127.0.0.1:4173/`。已有 Web 构建时直接运行 `npm run serve`。

微信版运行 `npm run build:wechat`，再将 `games/knockdown/build/wechatgame` 导入微信开发者工具。默认使用项目配置里的 AppID，可通过 `WECHAT_APP_ID` 覆盖。命令行默认查找 macOS 上的 Creator 3.8.8，其他安装位置可设置 `COCOS_EDITOR_PATH`。

## 玩法

在地图上选关并查看目标。用手指或鼠标瞄准，按下发射，按住连发。关卡可要求全清、收集指定颜色或保护蓝色缎带礼物。

完成任务得一星并解锁下一关，达到少炮和用时目标各再得一星。本章九关全通且累计至少 18 星后点亮章节纪念灯。进度保存在本机。各关任务、弹药和加星门槛见[关卡清单](../../design/campaign-99.json)。

## 开发检查

在仓库根目录运行 `npm test`、`npm run typecheck` 和 `npm run format:check`。自动测试覆盖关卡和存档规则、瞄准及 Cannon 刚体回归。类型检查需要已安装的 Creator 引擎声明。

- [关卡与规则](assets/scripts/core)、[场景与界面](assets/scripts/view)、[平台适配](assets/scripts/platform)
- [生产美术](assets/resources/art)、[美术提示词](../../design/carnival-production.prompts.txt)。提交 Creator 资源时保留同名 `.meta` 文件。
