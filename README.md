# Games

| 游戏 | 简介 | 文档 |
| --- | --- | --- |
| Knockdown · 积木游乐场 | Cocos Creator 3.8.8 制作的竖屏 3D 物理闯关游戏，包含 99 关 | [试玩、构建与关卡设计](games/knockdown/README.md) |
| 超载危机 | 使用 Canvas 和 Matter.js 的竖屏装货游戏，提供 H5 和微信小游戏版 | [试玩、玩法与工程说明](games/one-more/README.md) · [发布准备](games/one-more/RELEASE.md) |

Knockdown 的 npm 命令在仓库根目录执行。《超载危机》的 npm 命令在 `games/one-more` 下执行。

## 分支与发布

- `develop` 用于日常开发和预览，功能分支的拉取请求合入 `develop`。
- `master` 是 GitHub 默认分支，用于生产发布。准备发布时，从本仓库的 `develop` 向 `master` 提交拉取请求，检查通过后用合并提交保留两条分支的共同历史。

两条分支使用同一份 [GitHub Actions 工作流](.github/workflows/check.yml) 运行游戏测试，并为《超载危机》H5 构建及验证同一种 Linux AMD64 Caddy 镜像。`develop` 推送产出 `one-more-develop-linux-amd64`，`master` 合并后产出 `one-more-master-linux-amd64`。镜像以完整 Git SHA 标记，产物在 Actions 保留 30 天。

同一台服务器可以同时运行预览和生产容器。给两个环境分配独立的容器名、回环端口和反向代理入口。生产环境只取 `master` 的成功产物，预览环境取 `develop` 的产物。当前工作流将镜像交付到 GitHub Actions，服务器上的拉取和切换需配置后启用。

Knockdown 继续由安装了 Cocos Creator 3.8.8 的环境构建；微信小游戏沿用各自的微信构建与提审流程。
