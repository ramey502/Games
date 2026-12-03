# 超载危机

手机竖屏装货游戏。从货架挑货，旋转摆放，找准时机收工。H5 和微信原生 Canvas 版共用 Matter.js 物理与本地素材。

## 试玩

在仓库根目录执行以下命令。

```sh
cd games/one-more
npm ci
npm start
```

用触摸设备或浏览器触摸模拟打开 `http://127.0.0.1:4176/`。手机局域网试玩时，改用 `HOST=0.0.0.0 npm start` 并访问电脑的局域网 IP。

## 微信小游戏

在 `games/one-more` 执行 `npm run build:wechat`，用微信开发者工具导入该目录或生成的 `build/wechatgame/`。编译后点击「预览」，用有权限的微信账号扫码。

可用 `ONE_MORE_APP_ID` 覆盖默认 AppID，用 `ONE_MORE_DEBUG=1` 在开发构建中启用 `GameGlobal.__oneMore`。真机检查见[发布准备](RELEASE.md)。

## 玩法与进度

- **自由搬运**　从两件候选货物里选一件，轻点装货区空白处旋转 90°，拖动后松手放下。落稳计费，已计费货物掉落会扣回运费，累计掉落三件会自动清点。主动收工按留下的货物结算。同车重试沿用整局候选。
- **车库与运输订单**　经典推车和宽板车初始可用。累计运费达到 ¥300 解锁小三轮，达到 ¥1,200 解锁长货台搬运车。各车按最佳单车实收计算成绩星。运输订单提供横向铺装、异形混装、高价值订单和限高运输，按实际送达的货物判定。
- **搬运挑战**　空车或在车库时可打开。今日搬运单每天固定六轮候选，好友同货按相同候选序列比实收，技巧训练场可完成搭桥、重心转向和稳稳送达三关。挑战记录与自由搬运进度独立，H5 和微信分别保存在本机。

## 开发检查

在 `games/one-more` 运行 `npm test`。需要复跑固定种子策略对照时，执行 `node tools/strategy-experiments.mjs`。

- [H5 入口](index.html) · [微信入口](minigame/entry.mjs) · [物理规则](src/physics.mjs)
- [美术制作记录](assets/art-direction.md) · [品牌素材](assets/brand/README.md)
