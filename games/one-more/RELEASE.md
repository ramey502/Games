# 超载危机 · 试玩与发布准备

## 展示信息草稿

**名称**　超载危机

**简介**　从货架挑货，旋转摆放，稳住货堆。收工赚运费，解锁新车，挑战每辆车的成绩星。

**图标**　[512 像素版](assets/brand/icon-overload-512.png) · [1024 像素版](assets/brand/icon-overload-1024.png)

**标题**　[透明 Logo](assets/brand/logo-overload.png)

## 微信真机验收

按 [README 的微信构建说明](README.md#微信小游戏)生成构建包。在开发者工具中编译并预览，用有预览权限的微信账号扫码。

也可使用 macOS 微信开发者工具的命令行预览。先登录工具、启用「设置 → 安全设置 → 服务端口」，再从 `games/one-more` 执行以下命令。

```sh
/Applications/wechatwebdevtools.app/Contents/MacOS/cli preview --project "$PWD/build/wechatgame" --qr-format image --qr-output /tmp/one-more-preview.png
```

验收覆盖首次引导、候选区触摸、空白轻点旋转、高货堆取景、切换前后台、掉落扣费和收据、车辆解锁及成绩星、退出重进后读取进度，以及好友打开分享卡片。浏览器模拟记录供开发复核，微信真机和好友实际接收仍待验收。

## 提审准备

在微信后台确认《超载危机》的名称可用性，登记名称及头像。从最终真机版本采集展示截图，按后台要求补齐发布资料。
