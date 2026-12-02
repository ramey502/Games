# 《超载危机》仓库卡通美术

当前名称为《超载危机》，标题使用独立的 `logo-overload.webp` / `logo-overload.png`。下文旧名称仅为原素材的历史生成提示词，不再用于展示。

本轮采用用户确认的自由堆叠效果图：`exec-2f1b2022-5dcc-441b-a2b5-d4424c03018b.png`。只调整美术和反馈，没有调整物理参数、发牌、运费、收工规则或碰撞体。

场景和图集通过内置 imagegen 工具生成，参考图通过 `referenced_image_paths` 输入。原始生成文件保留在本机 Codex generated_images 目录；本目录中的 WebP 是项目实际使用的副本，WebP quality 91、alphaQuality 100，保持原像素尺寸和透明度。没有外部图片地址或运行时网络依赖。

| 文件                  | 内容                                       | 尺寸      | 文件大小    |
| --------------------- | ------------------------------------------ | --------- | ----------- |
| `yard.webp`           | 不含物体和 UI 的仓库背景                   | 1024×1536 | 163452 字节 |
| `parcels.webp`        | 五种箱形和空推车，透明图集                 | 1536×1024 | 140752 字节 |
| `interface.webp`      | 标题、分数底板、按钮、货架、金币，透明图集 | 1024×1536 | 134936 字节 |
| `buttons-v2.webp`     | 金色圆形按钮底纹、金边暖红色按钮底纹       | 1254×1254 | 137154 字节 |
| `rotate-base-v3.webp` | 恢复原版圆润质感的无图标金色底纹           | 1254×1254 | 65328 字节  |

UI 切图坐标见 `src/assets.mjs`；五种箱子的渲染外形与原物理矩形对齐。推车图中的装货面 x=1095…1502、y=807，对齐原宽 156、顶面 y=414 的静态碰撞体。UI 图集在加载时用 Canvas 切分，箱子纹理在创建渲染器时缓存。

比例修复：扁平箱的 404×167 原图按横向 84 / 32 / 288 三段绘制到 108×32 的原碰撞尺寸，左右两段等比缩放，只延展无装饰的中间纸面。面单、胶带和边角不再随整张图片拉宽；先合成一张缓存纹理，再统一绘制阴影，避免分段接缝产生额外阴影。候选货架使用 `border-image`，左右各 120 像素包含支脚和铆钉，按原图高度 183 的比例缩放，中间台面适配屏幕宽度。

当前按钮：按用户「最初的底部不差，只是有点大」的反馈，恢复 `interface.webp` 中的红色胶囊，裁切坐标 [527, 663, 477, 225]。左右各 115 像素等比缩放，只延展中段；「收工」128×58、「再来一车」144×58，保留原版圆润轮廓、高光和深红下沿。金色按钮恢复与原版一致的饱满质感；箭头仍单独绘制为 `rotate-arrow.svg`，两半以 (24, 24) 为中心旋转对称，固定居中于 48×48 的按钮。不恢复「旋转」文字、箱名或已去掉的底部说明。触摸时沿用原有按压状态，不改变自由堆叠或旋转逻辑。

历史素材：`buttons-v2.webp` 是上一轮的金色圆形、金边矩形按钮方案，保留文件和提示词供追溯；当前游戏不再加载它。

## 背景生成提示词

Use case: background-extraction, production 2D mobile game background.
The reference is the approved game art direction. Extract/recreate ONLY the sunny warehouse yard BACKGROUND as one portrait 9:16 raster background asset for this game.
Keep the reference's beautiful bright cyan blue sky, soft puffy white clouds, distant mountains and greenery to the left, gently blurred warehouse building on right, warm peach-gray concrete loading yard and a few yellow pavement marks, small foliage in bottom corners. Same polished colorful hand-painted cartoon look. Horizon around 58% down the image, pavement filling lower 42%. Central 65% of screen mostly clear and low-detail so orange physics parcels can be drawn over it. Scene perspective and lighting exactly like the reference.
REMOVE ALL foreground objects and interface: NO boxes, NO parcels, NO cart, NO shelf, NO buttons, NO logo, NO text, NO coins, NO arrows, NO score, NO icons, NO outlines of removed objects. Fill their former areas naturally with sky, warehouse or concrete. No alpha, opaque background. Production background only.

`transparent_background: false`

原始输出：`exec-52f9e719-7798-4120-ae33-cd632c4f2c20.png`。

## 箱子和推车生成提示词

Use case: stylized-concept, PRODUCTION GAME SPRITE ATLAS.
Create ONE transparent sprite sheet, 1536x1024 landscape, exact regular 3 columns x 2 rows of equal 512x512 cells. Each cell contains one centered isolated asset, with at least 45px fully transparent separation from its cell edges. NO grid lines, NO cell backgrounds, NO titles, NO annotations, NO contact shadows outside assets. Genuine transparent alpha. Asset bodies crisp and large within each cell.
The attached image is the exact art style reference: orange cardboard parcels, cream torn tape, tiny cream shipping label with abstract barcode, warm dark brown outlines, rounded corners, bright highlights, orange lower bevel, visible subtle folded-paper grain. Match its playful polished 2D mobile game quality faithfully.
All boxes are STRICT FRONT VIEW orthogonal rectangular silhouettes, rotation 0 degrees, parallel horizontal top and bottom edges and vertical side edges. No isometric perspective, no floating flaps, no cast shadows; shallow bevel INSIDE the silhouette only. Distinct rigid rectangular hitbox shape, outer dark outline included within body. Use one shipping sticker on each, and cream tape. No legible text except 'KG' on heavy parcel.

CELL POSITIONS (left-to-right, top-to-bottom):
Top-left cell: standard square golden orange box, outer width:height = 62:58, cross of packing tape, small shipping label, little upward-arrow mark.
Top-center cell: FLAT wide cardboard box, outer width:height = 108:32 (3.375 to 1), golden orange, one vertical cream packing tape, shipping label near right end.
Top-right cell: VERY LONG THIN cardboard box, outer width:height = 144:26 (5.54 to 1), warmer orange, torn cream tape near middle, label near right end. Clearly thinner than flat box.
Bottom-left cell: TALL NARROW upright cardboard box, outer width:height = 42:94, warm orange, small tape tab at top, shipping label centered, upward arrows lower down.
Bottom-center cell: heavy stout orange box, outer width:height = 76:65, thicker double tape detail, small label on left and a clear dark ochre weight symbol marked 'KG' on right.
Bottom-right cell: ONE EMPTY BLUE HAND TROLLEY from the reference, frontal side view. Entire isolated cart, about 420px wide and 240px tall. Low blue horizontal flat deck with yellow-black hazard stripe, two dark rubber wheels with gold hubs BELOW it, a SHORT blue handle rises on LEFT side with red handgrip. Deck is empty and flat, no side retaining rails on the cargo surface. Dark warm outlines, blue metal highlights, bolts, rubber tire tread, polished cartoon game sprite. Handle extends outside deck left. No cargo.

Cohesive materials, consistent outline weight and upper-left light. Each of six sprites isolated in its own cell, no overlaps. Fully transparent outside the six assets.

`transparent_background: true`

原始输出：`exec-85a2bf6e-8c3b-44a0-a63e-fccb6c351c4a.png`。

## 界面生成提示词

Use case: production 2D game UI sprite atlas. Generate ONE transparent sprite sheet 1024x1536 portrait, exact regular 2 columns x 3 rows, each cell512x512. SIX isolated UI components centered in their cells, 35px transparent margin minimum, no grids or labels. Genuine transparent alpha outside sprites. Attached reference is approved art style. Match its rich bold chocolate-brown outlines, cheerful illustrated cartoon material, cream/yellow highlights, warm red and blue secondary edge shadows. These assets will be used directly in the actual game.

Top-left cell: the exact title/logo “再装一件” in bold chunky pale-yellow Chinese characters with dark brown outline, bright red backing swoosh and shallow deep red lower extrusion, tiny cardboard parcel near right end, a couple yellow action rays. Wide composition ~440x175px. The title must read EXACTLY “再装一件”. No other words.
Top-right cell: a blank cream-and-gold horizontal SCORE PLAQUE, wide aspect ratio~3.2:1, dark brown outline, slightly irregular paper-like edges, rounded corners, tiny orange corner folds, short dark lower edge. No text, no currency, no coin (will be overlaid by code).
Middle-left cell: the large round GOLD ROTATE BUTTON from the reference, ~380px diameter. Thick dark brown outline, deep orange lower rim, sunny gold inset face, plump cream specular highlights. Bold dark brown circular double-arrow rotation icon in the center with cream border; leave lower third of face mostly clear for code-rendered text. NO text.
Middle-right cell: the large wide CORAL RED CHECKOUT BUTTON from the reference, ~450px wide x220px high, rounded capsule, thick dark brown outer outline and deep red lower extrusion, juicy red/coral inset face, broad cream highlights near upper-left, smaller highlights right, same satisfying arcade pressable shape. BLANK, NO text or icons, code will add label.
Bottom-left cell: the golden yellow loading SHELF from the reference, ~450px wide x190px high. Wide yellow perspective tabletop with orange bevel and diagonal subtle yellow-black stripes on its front edge, dark brown outlines, small metal bolts, two short blue-gray legs below. Empty top, NO parcels or items or price labels.
Bottom-right cell: one golden coin ~260px diameter with embossed five-point star, cream highlights, deep orange thick rim and dark brown outline, matching the reference score coin. No text.

STRICT transparent separation of all six components, each in its specified cell. Do not create background, game scene, screenshot, extra decorative panels, extra icons, or labels. Polished production art.

`transparent_background: true`

原始输出：`exec-b27a29eb-3c37-4fc4-9e31-4e4f5516d447.png`。

## 按钮质感补充提示词

参考：用户试玩截图 `codex-clipboard-77c25c27-5e31-4492-8e6d-f905bbdb3866.png`。

Use case: stylized-concept.
Asset type: production transparent mobile-game button-skin sprite sheet.
The attached screenshot is a style and scale reference for a cheerful illustrated cardboard-stacking game. The user finds its two bottom buttons too plain. Create ONE cohesive sprite sheet of TWO richly illustrated button BASES, with absolutely NO text and NO icons, so code can place a perfectly centered rotation symbol and readable Chinese lettering later.
Canvas: 1024x1024, transparent. Top half contains a single centered gold round button, about 420x420 pixels. Bottom half contains a single centered compact coral-red rounded-rectangle button, about 896x320 pixels (2.8:1). Leave transparent separation and margins. Front-facing, zero perspective skew. Only two isolated assets.
Style: match the reference's tactile cartoon boxes, trolley metal and golden currency coin. Warm chocolate-brown outer contours, confident hand-painted highlights, faceted bevels, subtle painted surface grain, bright sunlight from upper-left. Finished professional casual-game UI, lively at small screen size.
GOLD BASE: circular golden-orange outer rim with a thick dark outline, a fine cream inner rim, a slightly recessed rich sunny-yellow face, convincing orange lower edge, a few small cream edge glints and subtle surface facets. Entire circular center empty and unobstructed. NO arrow, NO star, NO lettering.
RED BASE: compact rounded RECTANGLE, not oval or capsule. About 14%-of-height corner radius, mostly straight top/bottom edges. Warm coral-red enamel-like painted face, a sculpted orange-gold inner bevel and deep red lower edge. Two restrained small golden corner fittings visually echo the trolley's hardware; the broad center stays clean for text. Very subtle material grain, a short soft highlight near upper-left, tiny edge nicks, warm shadow under the lower lip. Richly crafted but not a plastic jelly candy. No giant white reflection patches. No diagonal hazard stripes across its center.
Both bases must look like parts of the same tactile toy warehouse game UI kit. Balanced detail, clear silhouettes, restrained depth. Keep exact shape proportions. Do not draw the whole game, background, characters, objects, labels, symbols, logo, writing, watermarks, grids or arrows. Genuine alpha transparency outside the two buttons; no baked-in floor shadows.

`transparent_background: true`

原始输出：`/Users/gaoshuai/.codex/generated_images/01a1ba6b-52d6-7812-87fb-aec16c111362/exec-837e8421-a9ea-48fc-b108-c0855dfd7679.png`。项目副本：`/Users/gaoshuai/AIProject/Games/games/one-more/assets/buttons-v2.webp`。工具实际输出为 1254×1254；切图依据实际透明边界，保留原始 PNG。

## 恢复原版金色按钮提示词

使用内置 imagegen，以 `assets/interface.webp` 中原版金色按钮为编辑参考，移除原图里偏上的箭头，实际游戏继续叠加居中的 SVG 箭头。红色按钮直接复用原图集，没有重新生成。

Use case: precise-object-edit.
Asset type: one transparent production game UI button base.
Input image: a reference UI sprite atlas from this game's original approved art. The edit target is ONLY the GOLD ROUND ROTATION BUTTON in the MIDDLE LEFT of that reference.
Extract/recreate that SAME golden button as a single isolated asset, and REMOVE its printed dark-brown double-arrow icon, filling the old icon area seamlessly with the same golden-yellow painted face. Output only this gold button, centered on a square transparent canvas, occupying about 85% of the width, with even transparent margins.
Preserve its specific original look: simple plump sunny-yellow face, thick warm chocolate-brown silhouette outline, cream highlight curved along the upper-left edge, small highlight flecks, broad deep orange lower rim, subtle softly painted golden patches. Circular front-facing outline, shallow rounded toy-button volume, clear and cheerful cartoon material. Keep the face and rim soft and rounded exactly like the original. No concentric engraved metal rings, no thin metallic bevels, no gold corner hardware, no new ornamental design. Avoid an oval or tilted disc.
The full face must be empty: NO arrow, NO star, NO text, NO icon. We overlay the existing centered vector arrows in the game separately. Do not include the other atlas objects, red button, score plaque, title, coin, shelf, borders, labels, scenery or floor shadow. Genuine alpha transparency outside the circular silhouette. Match the original artwork as closely as possible.

`transparent_background: true`

原始输出：`/Users/gaoshuai/.codex/generated_images/01a1ba6b-52d6-7812-87fb-aec16c111362/exec-b3f14865-791b-4cf0-ad65-4ecf0411b9fb.png`。项目副本：`/Users/gaoshuai/AIProject/Games/games/one-more/assets/rotate-base-v3.webp`。尺寸 1254×1254，透明区域内的按钮裁切坐标 [117, 108, 1007, 1055]；以 contain 等比显示在 48×48 的按钮中，避免拉伸。保留原始 PNG。

历史试验（已撤回）：2026-11-15 曾新增小方箱、L 形箱、T 形箱和拱桥箱。小方箱沿用标准箱图集；三种复合箱按 `src/shapes.mjs` 的轮廓在 Canvas 中缓存绘制，复用原纸面取样、面单与胶带配色。各凹口同时作为真实复合碰撞空位。金色旋转按钮仍使用原素材，48×48，贴近待放箱的实际右上角并避让边界和提示区。

## 真实货物素材（当前版本）

2026-11-15 按用户确认撤回拼形状方向，新增泡沫包裹、工具箱、偏重包裹。三件均为正面视角、普通实心矩形，图像不添加箱名和玩法说明。用泡沫颗粒、羽毛图案、金属锁扣、重端的双加固带表达材质；物理中的偏重端与图像右端一致。

素材由内置 imagegen 分三次生成，透明背景；原始 PNG 保留在 `assets/source/cargo-*.png`。运行时版本为 `assets/cargo-*.webp` 和 `minigame/assets/cargo-*.png`，裁去透明外边距并等比缩小，裁切范围、原始输出文件名和大小见 `assets/cargo-sources.json`。保留原始文件，未改动原五种箱体和推车图集。

统一生成要求：单件生产用游戏精灵，严格正面平视，无透视顶面或侧面；轮廓为直顶直底的圆角矩形，细节不能突出外轮廓；温暖深棕描边、奶油色左上高光、深色下沿和细腻手绘材质；真实透明背景，无场景、外部投影、文字或数字。

- `cargo-foam`：白/象牙色泡沫包装，蓝色打包带，羽毛图案、细小面单，颗粒质感；宽高目标 5:3。
- `cargo-toolbox`：钴蓝金属工具箱，银色护角、黄铜锁扣、扳手图案，正面凹入式把手，轮廓顶部保持平直。
- `cargo-ballast`：橙色细长纸箱，右端三分之一为蓝色加固包覆、双打包带和砝码图案，左侧普通纸面和面单；保持统一箱高，重端不做几何凸起。
