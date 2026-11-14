import {
  Camera,
  Canvas,
  Color,
  Graphics,
  Label,
  LabelOutline,
  Layers,
  Mask,
  Node,
  Rect,
  Sprite,
  SpriteFrame,
  Texture2D,
  UITransform,
  Vec2,
  Vec3,
  view,
} from 'cc';
import {
  LEVELS,
  LevelSpec,
  CHAPTERS,
  CHAPTER_SIZE,
  chapterStarGoal,
  missionText,
} from '../core/levels';
import { RouteScroll, routeDistance, CHAPTER_SPAN } from '../core/RouteScroll';
import { StarAward } from './StarAward';
import { mapBackdropLayout } from '../core/MapBackdrop';
import { Round } from '../core/Round';
import { Progress, isUnlocked, chapterStars, chapterLit, nextPlayable } from '../core/Campaign';
import { color, COLORS } from './Shapes';
interface Hit {
  x: number;
  y: number;
  w: number;
  h: number;
  action: () => void;
}

/** Portrait-first diegetic signage. Every action has a full, finger-sized hit region. */
export class Hud {
  readonly root = new Node('Carnival HUD');
  private layout = new Node('Signage');
  private score!: Label;
  private instructions?: Node;
  private instructionsDismissed = false;
  private instructionElapsed = 0;
  private meter!: Graphics;
  private aim!: Graphics;
  private result: Node | null = null;
  private finishedRound?: Round;
  private celebratedRound?: Round;
  private awards?: StarAward;
  private menu: Node | null = null;
  private mapDetail?: Node;
  private detailHits: Hit[] = [];
  private mapBackdrops: Node[] = [];
  private route?: Node;
  private routeRows: { node: Node; distance: number; padding: number }[] = [];
  private routeScroll?: RouteScroll;
  private routeTop = 0;
  private routeBottom = 0;
  private routeSelected = 0;
  private mapPointer?: { id: number | null; x: number; y: number; route: boolean; hit?: Hit };
  get mapPosition(): { selected: number; offset: number } | undefined {
    return this.menu
      ? { selected: this.routeSelected, offset: this.routeScroll?.offset || 0 }
      : undefined;
  }
  private hits: Hit[] = [];
  private modalHits: Hit[] = [];
  private width = 720;
  private height = 1280;
  private top = 500;
  private bottom = -600;
  private lastText = '';
  private current = 0;
  private soundOn = true;
  private progress!: Progress;
  private challenge!: Label;
  private ammunition!: Label;
  private mapFrame?: SpriteFrame;
  private plaque?: SpriteFrame;
  get isMenuOpen(): boolean {
    return !!this.menu;
  }
  constructor(
    parent: Node,
    private select: (i: number) => void,
    private retry: () => void,
    private sound: () => void,
    private menuVisibility: (open: boolean) => void,
    plaqueTexture?: Texture2D,
    mapTexture?: Texture2D,
    private awardChime: (order: number) => void = () => {},
  ) {
    if (plaqueTexture) {
      this.plaque = new SpriteFrame();
      this.plaque.texture = plaqueTexture;
      // Transparent padding stays in the source. Sprite frame selects the actual plaque.
      this.plaque.rect = new Rect(24, 100, plaqueTexture.width - 48, plaqueTexture.height - 200);
      this.plaque.insetLeft = 190;
      this.plaque.insetRight = 190;
      this.plaque.insetTop = 100;
      this.plaque.insetBottom = 100;
    }
    if (mapTexture) {
      this.mapFrame = new SpriteFrame();
      this.mapFrame.texture = mapTexture;
    }
    parent.addChild(this.root);
    this.root.layer = Layers.Enum.UI_2D;
    this.root.addComponent(UITransform).setContentSize(720, 1280);
    const cam = new Node('Signage Camera');
    parent.addChild(cam);
    cam.setPosition(0, 0, 1000);
    const camera = cam.addComponent(Camera);
    camera.projection = Camera.ProjectionType.ORTHO;
    camera.visibility = Layers.Enum.UI_2D;
    camera.priority = 10;
    camera.clearFlags = Camera.ClearFlag.DEPTH_ONLY;
    camera.orthoHeight = 640;
    camera.near = 0.1;
    camera.far = 2000;
    this.root.addComponent(Canvas).cameraComponent = camera;
    this.root.addChild(this.layout);
    this.layout.layer = Layers.Enum.UI_2D;
  }
  private node(parent: Node, name: string, x: number, y: number, w: number, h: number): Node {
    const n = new Node(name);
    n.layer = Layers.Enum.UI_2D;
    parent.addChild(n);
    n.setPosition(x, y, 0);
    n.addComponent(UITransform).setContentSize(w, h);
    return n;
  }
  private text(
    parent: Node,
    text: string,
    x: number,
    y: number,
    size: number,
    hex = COLORS.ink,
    w = 300,
    align: 'left' | 'center' | 'right' = 'center',
    serif = false,
  ): Label {
    const n = this.node(parent, text, x, y, w, size * 1.8);
    const label = n.addComponent(Label);
    label.string = text;
    label.fontSize = size;
    label.lineHeight = size * 1.35;
    label.color = color(hex);
    label.horizontalAlign =
      align === 'left'
        ? Label.HorizontalAlign.LEFT
        : align === 'right'
          ? Label.HorizontalAlign.RIGHT
          : Label.HorizontalAlign.CENTER;
    label.verticalAlign = Label.VerticalAlign.CENTER;
    label.overflow = Label.Overflow.SHRINK;
    label.fontFamily = serif ? 'serif' : 'sans-serif';
    label.isBold = serif;
    return label;
  }
  private panel(parent: Node, x: number, y: number, w: number, h: number): Node {
    const n = this.node(parent, 'Ivory & brass sign', x, y, w, h);
    if (this.plaque) {
      const artScale = 0.14;
      const art = this.node(n, 'Nine-slice plaque', 0, 0, w / artScale, h / artScale);
      art.setScale(artScale, artScale, 1);
      const sprite = art.addComponent(Sprite);
      sprite.spriteFrame = this.plaque;
      sprite.type = Sprite.Type.SLICED;
      sprite.sizeMode = Sprite.SizeMode.CUSTOM;
      art.getComponent(UITransform)!.setContentSize(w / artScale, h / artScale);
    } else {
      const g = n.addComponent(Graphics);
      g.fillColor = color('#E9BD74');
      g.roundRect(-w / 2, -h / 2, w, h, 18);
      g.fill();
      g.fillColor = color('#F5E2B9');
      g.roundRect(-w / 2 + 5, -h / 2 + 5, w - 10, h - 10, 14);
      g.fill();
    }
    return n;
  }
  private button(
    parent: Node,
    text: string,
    x: number,
    y: number,
    w: number,
    h: number,
    action: () => void,
    modal = false,
  ): void {
    this.panel(parent, x, y, w, h);
    this.text(parent, text, x, y, 27, COLORS.ink, w - 38, 'center', true);
    (modal ? this.modalHits : this.hits).push({ x, y, w, h, action });
  }
  private roundButton(text: string, x: number, y: number, action: () => void): void {
    const n = this.node(this.layout, 'Brass button', x, y, 76, 76);
    const g = n.addComponent(Graphics);
    for (const [r, fill] of [
      [38, '#633D21'],
      [36, '#D4A355'],
      [32, '#F8D99A'],
      [29, '#164844'],
      [25, '#24534B'],
    ] as const) {
      g.fillColor = color(fill);
      g.circle(0, 0, r);
      g.fill();
    }
    this.text(n, text, 0, 1, 30, COLORS.white, 56, 'center');
    this.hits.push({ x, y, w: 84, h: 84, action });
  }
  build(
    level: LevelSpec,
    index: number,
    progress: Progress,
    sound: boolean,
    inset = 0,
    topInset = 0,
    bottomInset = 0,
  ): void {
    this.cancelMapGesture();
    this.closeMapDetail();
    this.mapBackdrops = [];
    this.route = undefined;
    this.routeRows = [];
    this.routeScroll = undefined;
    if (this.menu) this.menuVisibility(false);
    for (const child of [...this.layout.children]) {
      child.active = false;
      child.destroy();
    }
    this.layout.removeAllChildren();
    this.awards = undefined;
    this.result = null;
    this.finishedRound = undefined;
    this.menu = null;
    this.hits = [];
    this.modalHits = [];
    this.lastText = '';
    this.current = index;
    this.progress = progress;
    this.soundOn = sound;
    const size = view.getVisibleSize();
    this.width = size.width;
    this.height = size.height;
    const margin = Math.max(28, size.width * inset + 10);
    const left = -size.width / 2 + margin,
      right = size.width / 2 - margin;
    this.top = size.height / 2 - Math.max(56, size.height * topInset + 12);
    this.bottom = -size.height / 2 + Math.max(28, size.height * bottomInset + 12);
    this.panel(this.layout, 0, this.top - 82, Math.min(650, size.width - 2 * margin), 164);
    this.text(
      this.layout,
      `${String(index + 1).padStart(2, '0')}  ${level.title}`,
      -144,
      this.top - 60,
      36,
      COLORS.ink,
      260,
      'left',
      true,
    );
    this.text(this.layout, missionText(level), -144, this.top - 109, 19, '#805D35', 285, 'left');
    this.panel(this.layout, 0, this.top - 210, 620, 82);
    this.ammunition = this.text(
      this.layout,
      '',
      0,
      this.top - 198,
      29,
      COLORS.ink,
      590,
      'center',
      true,
    );
    this.challenge = this.text(this.layout, '', 0, this.top - 230, 17, '#805D35', 590);
    this.text(
      this.layout,
      level.mission === 'coral' || level.mission === 'mint' ? '已收集' : '已击落',
      216,
      this.top - 54,
      18,
      '#805D35',
      138,
    );
    this.score = this.text(
      this.layout,
      '0 / 8',
      216,
      this.top - 95,
      32,
      COLORS.ink,
      145,
      'center',
      true,
    );
    this.meter = this.node(
      this.layout,
      'Knockdown progress',
      146,
      this.top - 126,
      140,
      7,
    ).addComponent(Graphics);
    this.roundButton('☰', left + 40, this.bottom + 42, () => this.showMap());
    this.button(this.layout, '↻ 重来', right - 76, this.bottom + 42, 164, 90, () => {
      this.closeMenu();
      this.retry();
    });
    this.instructions = this.node(
      this.layout,
      'First-play instructions',
      0,
      this.bottom + 155,
      500,
      106,
    );
    this.instructions.active = !this.instructionsDismissed;
    this.panel(this.instructions, 0, 0, Math.min(500, size.width - 70), 106);
    this.text(this.instructions, '按住连发 · 拖动瞄准', 0, 20, 25, COLORS.ink, 440, 'center', true);
    this.text(this.instructions, '逐发扣弹 · 松手停火', 0, -20, 19, '#79572E', 350);
    this.aim = this.node(this.layout, 'Aim ring', 0, 0, 60, 60).addComponent(Graphics);
  }
  dismissInstructions(): void {
    this.instructionsDismissed = true;
    if (this.instructions) this.instructions.active = false;
  }
  update(round: Round, dt: number): void {
    this.awards?.update(dt);
    if (!this.instructionsDismissed) {
      this.instructionElapsed += dt;
      if (this.instructionElapsed >= 8 || round.shots > 0) this.dismissInstructions();
    }
    const level = LEVELS[this.current];
    this.ammunition.string = `炮弹 ${round.remainingAmmo} / ${level.ammo}  ·  已发射 ${round.shots}`;
    this.ammunition.color = color(round.remainingAmmo <= 5 ? '#A33D2D' : COLORS.ink);
    this.challenge.string =
      round.remainingAmmo === 0 && round.phase === 'playing'
        ? '弹药用尽 · 等待倒塌结果…'
        : `${Math.floor(round.elapsed)} 秒  |  加星目标 ${level.parShots} 炮 / ${level.parTime} 秒`;
    this.score.string = `${round.clearedCount} / ${round.total}`;
    const key = String(round.clearedCount);
    if (this.lastText !== key) {
      this.lastText = key;
      this.meter.clear();
      this.meter.fillColor = color('#D7BD88');
      this.meter.roundRect(0, 0, 140, 6, 3);
      this.meter.fill();
      if (round.clearedCount) {
        this.meter.fillColor = color('#2F7262');
        this.meter.roundRect(0, 0, (140 * round.clearedCount) / round.total, 6, 3);
        this.meter.fill();
      }
    }
  }
  reticle(position: Vec3 | null, ready: boolean): void {
    if (!this.aim) return;
    this.aim.clear();
    if (!position) return;
    this.aim.node.setPosition(position.x - this.width / 2, position.y - this.height / 2, 0);
    this.aim.strokeColor = color(ready ? '#FFE4A4' : '#D86643');
    this.aim.lineWidth = 2;
    this.aim.circle(0, 0, 18);
    this.aim.stroke();
    this.aim.fillColor = color('#FFF3CC');
    this.aim.circle(0, 0, 3);
    this.aim.fill();
  }
  private overlay(name: string): Node {
    const n = this.node(this.layout, name, 0, 0, this.width, this.height);
    const g = n.addComponent(Graphics);
    g.fillColor = new Color(17, 31, 26, 190);
    g.rect(-this.width / 2, -this.height / 2, this.width, this.height);
    g.fill();
    return n;
  }
  private closeMenu(): void {
    this.cancelMapGesture();
    this.closeMapDetail();
    this.mapBackdrops = [];
    this.route = undefined;
    this.routeRows = [];
    this.routeScroll = undefined;
    if (this.menu) {
      this.menu.active = false;
      this.menu.destroy();
      this.menu = null;
      this.modalHits = [];
      this.menuVisibility(false);
    }
  }
  showMap(chapter?: number, selected = this.current, offset?: number): void {
    if (selected < 0 || selected >= LEVELS.length) selected = this.current;
    const page = chapter ?? LEVELS[selected].chapter;
    if (LEVELS[selected].chapter !== page) selected = page * CHAPTER_SIZE;
    this.closeMenu();
    this.awards = undefined;
    if (this.result) {
      this.result.active = false;
      this.result.destroy();
      this.result = null;
    }
    this.menu = this.overlay('Carnival journey map');
    this.modalHits = [];
    this.menuVisibility(true);
    const root = this.menu;
    if (this.mapFrame) {
      const ratio = this.mapFrame.texture.width / this.mapFrame.texture.height;
      const tile = mapBackdropLayout(0, this.width, this.height, ratio);
      this.mapBackdrops = tile.centers.map((y, i) => {
        const bg = this.node(root, `Scrolling park scenery ${i}`, 0, y, tile.width, tile.height);
        const sprite = bg.addComponent(Sprite);
        sprite.spriteFrame = this.mapFrame!;
        sprite.sizeMode = Sprite.SizeMode.CUSTOM;
        // A subpixel overlap avoids hairline cracks when adjacent tiles are rasterized.
        bg.getComponent(UITransform)!.setContentSize(tile.width, tile.height + 1);
        return bg;
      });
    }
    const total = Object.values(this.progress.stars).reduce((sum, v) => sum + v, 0);
    this.panel(root, 0, this.top - 49, 654, 108);
    this.text(root, '星灯游乐场', 0, this.top - 30, 32, COLORS.ink, 420, 'center', true);
    this.text(root, `★  ${total} / ${LEVELS.length * 3}`, 0, this.top - 72, 21, '#A7742D', 360);
    this.mapIcon(root, 'back', -279, this.top - 49, () => {
      this.closeMenu();
      if (this.finishedRound)
        this.showResult(this.finishedRound, LEVELS[this.current], this.current);
    });
    this.mapIcon(root, 'help', 279, this.top - 49, () => this.showMapGuide());
    this.routeSelected = selected;
    this.routeTop = this.top - 126;
    // Draw the route through the bottom edge; only the floating buttons intercept input.
    this.routeBottom = -this.height / 2;
    const height = this.routeTop - this.routeBottom;
    const clip = this.node(
      root,
      'Scrollable route viewport',
      0,
      (this.routeTop + this.routeBottom) / 2,
      650,
      height,
    );
    clip.addComponent(Mask).type = Mask.Type.GRAPHICS_RECT;
    this.route = this.node(
      clip,
      'Continuous 99-stage route',
      0,
      height / 2,
      650,
      routeDistance(LEVELS.length - 1) + 90,
    );
    // At the end, allow the last node to rise above the controls and device safe area.
    const endPadding = this.bottom - this.routeBottom + 140;
    this.routeScroll = new RouteScroll(
      Math.max(0, routeDistance(LEVELS.length - 1) + endPadding - height),
    );
    this.routeScroll.jump(offset ?? Math.max(0, routeDistance(selected) - height * 0.46));
    const points = LEVELS.map((_, i) => ({ x: i % 2 ? 110 : -110, y: -routeDistance(i) }));
    const path = this.node(
      this.route,
      'Continuous brass path',
      0,
      0,
      650,
      routeDistance(LEVELS.length - 1) + 100,
    ).addComponent(Graphics);
    for (const [stroke, width] of [
      ['#B99050', 17],
      ['#F4DC9D', 9],
    ] as const) {
      path.strokeColor = color(stroke);
      path.lineWidth = width;
      path.moveTo(points[0].x, points[0].y);
      for (let i = 1; i < points.length; i++) {
        const p = points[i - 1],
          q = points[i],
          mid = (p.y + q.y) / 2;
        if (i % CHAPTER_SIZE === 0) {
          // Let the trail flow around the chapter caption instead of underneath its letters.
          const chapterY = -(Math.floor(i / CHAPTER_SIZE) * CHAPTER_SPAN + 65);
          const side = p.x > 0 ? 225 : -225;
          path.bezierCurveTo(p.x, p.y - 60, side, chapterY + 65, side, chapterY);
          path.bezierCurveTo(side, chapterY - 95, q.x, q.y + 55, q.x, q.y);
        } else path.bezierCurveTo(p.x, mid, q.x, mid, q.x, q.y);
      }
      path.stroke();
    }
    for (let c = 0; c < CHAPTERS.length; c++) {
      const info = CHAPTERS[c],
        distance = c * CHAPTER_SPAN + 65;
      const row = this.node(this.route, `Chapter ${c + 1} caption`, 0, -distance, 400, 100);
      this.routeRows.push({ node: row, distance, padding: 58 });
      const number = this.text(
        row,
        `第 ${String(c + 1).padStart(2, '0')} 站`,
        0,
        26,
        16,
        '#96764D',
        180,
      );
      const title = this.text(row, info.title, -12, -7, 26, '#765B38', 230, 'center', true);
      for (const label of [number, title]) {
        const outline = label.node.addComponent(LabelOutline);
        outline.color = new Color(247, 232, 199, 230);
        outline.width = 3;
      }
      const ornament = this.node(row, 'Fine brass chapter ornament', 0, 0, 400, 60).addComponent(
        Graphics,
      );
      ornament.strokeColor = new Color(172, 132, 68, 160);
      ornament.lineWidth = 1.4;
      for (const side of [-1, 1]) {
        ornament.moveTo(side * 165, 0);
        ornament.lineTo(side * 190, 0);
        ornament.stroke();
      }
      this.text(row, chapterLit(this.progress, c) ? '✦' : 'i', 132, -7, 18, '#A1804D', 30);
      ornament.circle(132, -7, 14);
      ornament.stroke();
    }
    for (let i = 0; i < LEVELS.length; i++) {
      const level = LEVELS[i],
        p = points[i],
        unlocked = isUnlocked(i, this.progress),
        stars = this.progress.stars[level.id] || 0;
      const row = this.node(this.route, `Stage ${i + 1} route row`, 0, p.y, 650, 120);
      this.routeRows.push({ node: row, distance: -p.y, padding: 65 });
      const marker = this.node(row, `Stage ${i + 1}`, p.x, 0, 96, 96).addComponent(Graphics);
      if (i === selected) {
        marker.fillColor = color('#FFE5A0');
        marker.circle(0, 0, 49);
        marker.fill();
      }
      for (const [r, hex] of [
        [41, '#67482E'],
        [38, '#D4A250'],
        [33, unlocked ? CHAPTERS[level.chapter].color : '#9A9B8C'],
      ] as const) {
        marker.fillColor = color(hex);
        marker.circle(0, 0, r);
        marker.fill();
      }
      this.text(
        row,
        String(i + 1),
        p.x,
        1,
        31,
        unlocked ? '#FFF2D0' : '#E6E1CE',
        70,
        'center',
        true,
      );
      const labelX = p.x < 0 ? p.x + 169 : p.x - 169;
      const title = this.text(
        row,
        level.title,
        labelX,
        13,
        24,
        unlocked ? '#244D46' : '#8F8878',
        205,
        'center',
        true,
      );
      const status = this.text(
        row,
        unlocked ? (stars ? '★'.repeat(stars) + '☆'.repeat(3 - stars) : '☆ ☆ ☆') : '',
        labelX,
        -23,
        20,
        stars ? '#B67A25' : '#9C8060',
        205,
      );
      // Moving scenery can pass under a label; a quiet paper-colored edge keeps it legible.
      for (const label of [title, status]) {
        const outline = label.node.addComponent(LabelOutline);
        outline.color = new Color(247, 232, 199, 230);
        outline.width = 3;
      }
      if (!unlocked) {
        const lock = this.node(row, 'Locked stage', labelX, -23, 28, 28).addComponent(Graphics);
        lock.strokeColor = color('#9A8D73');
        lock.fillColor = color('#9A8D73');
        lock.lineWidth = 2;
        lock.roundRect(-5, -1, 10, 13, 5);
        lock.stroke();
        lock.roundRect(-9, -10, 18, 14, 3);
        lock.fill();
        lock.fillColor = color('#F2DFB5');
        lock.circle(0, -3, 2);
        lock.fill();
      }
    }
    this.positionRoute();
    this.mapIcon(root, this.soundOn ? 'sound' : 'muted', -279, this.bottom + 42, () => {
      const savedOffset = this.routeScroll?.offset;
      this.closeMenu();
      this.sound();
      this.showMap(undefined, selected, savedOffset);
    });
    this.mapIcon(root, 'locate', 279, this.bottom + 42, () => {
      const next = nextPlayable(this.progress);
      this.showMap(undefined, next < 0 ? this.current : next);
    });
  }
  /** Small brass controls retain generous touch targets without adding permanent copy. */
  private mapIcon(
    parent: Node,
    kind: 'back' | 'help' | 'sound' | 'muted' | 'locate' | 'close',
    x: number,
    y: number,
    action: () => void,
    hits = this.modalHits,
  ): void {
    const g = this.node(parent, `${kind} control`, x, y, 72, 72).addComponent(Graphics);
    for (const [r, hex] of [
      [32, '#71502D'],
      [30, '#EAC782'],
      [26, '#24534B'],
    ] as const) {
      g.fillColor = color(hex);
      g.circle(0, 0, r);
      g.fill();
    }
    g.strokeColor = color('#FFF0C8');
    g.fillColor = color('#FFF0C8');
    g.lineWidth = 3;
    const line = (ax: number, ay: number, bx: number, by: number) => {
      g.moveTo(ax, ay);
      g.lineTo(bx, by);
      g.stroke();
    };
    if (kind === 'help') this.text(parent, '?', x, y, 29, '#FFF0C8', 50);
    else if (kind === 'back') {
      line(12, 0, -12, 0);
      line(-12, 0, -2, 10);
      line(-12, 0, -2, -10);
    } else if (kind === 'close') {
      line(-9, -9, 9, 9);
      line(-9, 9, 9, -9);
    } else if (kind === 'locate') {
      g.circle(0, 0, 12);
      g.stroke();
      g.circle(0, 0, 3);
      g.fill();
      line(-19, 0, -10, 0);
      line(10, 0, 19, 0);
      line(0, -19, 0, -10);
      line(0, 10, 0, 19);
    } else {
      g.moveTo(-13, -5);
      g.lineTo(-7, -5);
      g.lineTo(1, -12);
      g.lineTo(1, 12);
      g.lineTo(-7, 5);
      g.lineTo(-13, 5);
      g.close();
      g.fill();
      if (kind === 'muted') {
        line(7, -6, 17, 6);
        line(7, 6, 17, -6);
      } else {
        g.moveTo(7, -7);
        g.bezierCurveTo(14, -4, 14, 4, 7, 7);
        g.stroke();
        g.moveTo(12, -13);
        g.bezierCurveTo(24, -7, 24, 7, 12, 13);
        g.stroke();
      }
    }
    hits.unshift({ x, y, w: 80, h: 80, action });
  }
  private closeMapDetail(): void {
    if (this.mapDetail) {
      this.mapDetail.active = false;
      this.mapDetail.destroy();
    }
    this.mapDetail = undefined;
    this.detailHits = [];
  }
  private detailPanel(title: string, close = () => this.closeMapDetail()): Node {
    this.cancelMapGesture();
    this.closeMapDetail();
    const root = (this.mapDetail = this.node(
      this.menu!,
      'Map details on demand',
      0,
      0,
      this.width,
      this.height,
    ));
    const shade = root.addComponent(Graphics);
    shade.fillColor = new Color(17, 31, 26, 175);
    shade.rect(-this.width / 2, -this.height / 2, this.width, this.height);
    shade.fill();
    this.panel(root, 0, 0, 588, 490);
    this.text(root, title, 0, 161, 31, COLORS.ink, 450, 'center', true);
    this.mapIcon(root, 'close', 246, 211, close, this.detailHits);
    // Only the exposed backdrop dismisses; a tap on card copy does nothing.
    this.detailHits.push({ x: 0, y: 0, w: 588, h: 490, action: () => {} });
    this.detailHits.push({ x: 0, y: 0, w: this.width, h: this.height, action: close });
    return root;
  }
  private showMapGuide(): void {
    const root = this.detailPanel('游园小贴士');
    [
      '上下滑动，寻找下一座摊位',
      '点击关卡，查看任务并开始挑战',
      '★ 通关集星，为游乐场点亮灯饰',
      '每章的 i 标记可查看点灯进度',
    ].forEach((line, i) => this.text(root, line, 0, 72 - i * 65, 24, '#805D35', 500));
  }
  private showChapterInfo(chapter: number): void {
    const info = CHAPTERS[chapter],
      lit = chapterLit(this.progress, chapter);
    const root = this.detailPanel(info.title);
    this.text(root, info.reward, 0, 77, 30, '#A7742D', 480, 'center', true);
    this.text(
      root,
      `★ ${chapterStars(this.progress, chapter)} / ${chapterStarGoal(chapter)}`,
      0,
      6,
      34,
      '#A7742D',
      460,
    );
    this.text(
      root,
      lit ? '灯饰已点亮' : '集齐所需星星，并通过本章全部关卡',
      0,
      -70,
      24,
      '#805D35',
      510,
    );
    this.text(
      root,
      lit ? '继续向下一片灯光出发' : '完成后，为游乐场点亮这盏灯',
      0,
      -131,
      22,
      '#956B36',
      500,
    );
  }
  private showStageDetail(index: number): void {
    this.routeSelected = index;
    const level = LEVELS[index],
      unlocked = isUnlocked(index, this.progress);
    const root = this.detailPanel(`${String(index + 1).padStart(2, '0')} · ${level.title}`);
    const stars = this.progress.stars[level.id] || 0;
    this.text(root, '★'.repeat(stars) + '☆'.repeat(3 - stars), -20, 85, 38, '#B67A25', 260);
    this.mapIcon(
      root,
      'help',
      135,
      85,
      () => {
        const tip = this.detailPanel('摘星挑战', () => this.showStageDetail(index));
        [
          `★ ${missionText(level)}`,
          `★ ${level.parShots} 炮内完成`,
          `★ ${level.parTime} 秒内完成`,
          `难度 ${level.rank} / 5 · ${level.role}`,
        ].forEach((line, i) => this.text(tip, line, 0, 76 - i * 65, 24, '#805D35', 510));
      },
      this.detailHits,
    );
    this.text(root, missionText(level), 0, 8, 26, '#805D35', 510);
    this.text(root, `本关炮弹  ${level.ammo} 发`, 0, -49, 23, '#956B36', 480);
    if (level.approachPrompt) this.text(root, level.approachPrompt, 0, -89, 20, '#805D35', 510);
    // Insert before the card/backdrop blockers so the primary action wins hit testing.
    const action = () => {
      if (!unlocked) return;
      this.closeMenu();
      this.select(index);
    };
    this.panel(root, 0, -153, 470, 82);
    this.text(
      root,
      unlocked ? '开始挑战 →' : `先通过第 ${index} 关`,
      0,
      -153,
      28,
      COLORS.ink,
      420,
      'center',
      true,
    );
    this.detailHits.unshift({ x: 0, y: -153, w: 470, h: 82, action });
  }
  private positionRoute(): void {
    if (!this.route || !this.routeScroll) return;
    const height = this.routeTop - this.routeBottom,
      offset = this.routeScroll.offset;
    this.route.setPosition(0, height / 2 + offset, 0);
    if (this.mapFrame) {
      const tile = mapBackdropLayout(
        offset,
        this.width,
        this.height,
        this.mapFrame.texture.width / this.mapFrame.texture.height,
      );
      this.mapBackdrops.forEach((bg, i) => {
        bg.setPosition(0, tile.centers[i], 0);
        bg.active = Math.abs(tile.centers[i]) < (this.height + tile.height) / 2 + 1;
      });
    }
    for (const row of this.routeRows)
      row.node.active =
        row.distance + row.padding >= offset && row.distance - row.padding <= offset + height;
  }
  tickMap(dt: number): void {
    if (this.menu && !this.mapDetail && this.routeScroll?.tick(dt)) this.positionRoute();
  }
  private inRoute(x: number, y: number): boolean {
    return Math.abs(x) < 325 && y < this.routeTop && y > this.routeBottom;
  }
  mapTouchStart(point: Vec2, id: number | null): boolean {
    if (!this.menu) return false;
    if (this.mapPointer) return true;
    const x = point.x - this.width / 2,
      y = point.y - this.height / 2,
      hit = (this.mapDetail ? this.detailHits : this.modalHits).find(
        (h) => Math.abs(x - h.x) < h.w / 2 && Math.abs(y - h.y) < h.h / 2,
      ),
      route = !this.mapDetail && !hit && this.inRoute(x, y);
    this.routeScroll?.cancel();
    this.mapPointer = {
      id,
      x,
      y,
      route,
      hit,
    };
    if (route) this.routeScroll?.begin(x, y, Date.now());
    return true;
  }
  mapTouchMove(point: Vec2, id: number | null): boolean {
    if (!this.menu) return false;
    if (this.mapPointer?.id === id && this.mapPointer.route) {
      this.routeScroll?.move(point.x - this.width / 2, point.y - this.height / 2, Date.now());
      this.positionRoute();
    }
    return true;
  }
  mapTouchEnd(point: Vec2, id: number | null): boolean {
    if (!this.menu) return false;
    const gesture = this.mapPointer;
    if (!gesture || gesture.id !== id) return true;
    this.mapPointer = undefined;
    const x = point.x - this.width / 2,
      y = point.y - this.height / 2;
    if (gesture.route) {
      if (this.routeScroll?.end(Date.now()) && this.inRoute(x, y)) {
        const distance = this.routeTop + this.routeScroll.offset - y;
        const index = LEVELS.findIndex(
          (_, i) =>
            Math.abs(distance - routeDistance(i)) < 58 && Math.abs(x - (i % 2 ? 110 : -110)) < 60,
        );
        if (index >= 0) this.showStageDetail(index);
        else {
          const chapter = CHAPTERS.findIndex(
            (_, c) => Math.abs(distance - (c * CHAPTER_SPAN + 65)) < 42,
          );
          if (chapter >= 0 && Math.abs(x) < 200) this.showChapterInfo(chapter);
        }
      }
    } else if (Math.hypot(x - gesture.x, y - gesture.y) < 12) {
      const h = gesture.hit;
      if (h && Math.abs(x - h.x) < h.w / 2 && Math.abs(y - h.y) < h.h / 2) h.action();
    }
    return true;
  }
  cancelMapGesture(): void {
    this.mapPointer = undefined;
    this.routeScroll?.cancel();
  }
  mapWheel(point: Vec2, delta: number): void {
    if (
      !this.menu ||
      !!this.mapDetail ||
      !this.routeScroll ||
      !this.inRoute(point.x - this.width / 2, point.y - this.height / 2)
    )
      return;
    this.routeScroll.jump(this.routeScroll.offset - delta / 5 / Math.max(0.1, view.getScaleY()));
    this.positionRoute();
  }
  showResult(round: Round, level: LevelSpec, index: number): void {
    if (this.result || round.phase === 'playing') return;
    this.finishedRound = round;
    this.closeMenu();
    this.result = this.overlay('Stage result');
    this.modalHits = [];
    const won = round.phase === 'won';
    const root = this.result;
    this.panel(root, 0, 0, 650, 840);
    this.text(
      root,
      `第 ${String(index + 1).padStart(2, '0')} 关  ·  ${level.title}`,
      0,
      365,
      24,
      '#8D6C43',
      540,
    );
    // Painted fairground ribbon: the victory headline is the visual anchor.
    const ribbon = this.node(root, 'Victory ribbon', 0, 284, 620, 98).addComponent(Graphics);
    ribbon.fillColor = color('#783E2B');
    for (const side of [-1, 1]) {
      ribbon.moveTo(side * 236, 24);
      ribbon.lineTo(side * 307, 24);
      ribbon.lineTo(side * 285, -10);
      ribbon.lineTo(side * 307, -45);
      ribbon.lineTo(side * 236, -45);
      ribbon.close();
      ribbon.fill();
    }
    ribbon.fillColor = color(won ? '#246158' : '#7C6651');
    ribbon.roundRect(-273, -38, 546, 80, 10);
    ribbon.fill();
    ribbon.strokeColor = color('#DDB866');
    ribbon.lineWidth = 3;
    ribbon.roundRect(-265, -30, 530, 64, 6);
    ribbon.stroke();
    const headline = won
      ? ['', '顺利过关！', '漂亮过关！', '满星喝彩！'][round.stars]
      : round.failure === 'ammo'
        ? '再瞄准一次'
        : '礼物需要你守护';
    this.text(root, headline, 0, 286, 47, '#FFF0BE', 520, 'center', true);
    this.text(
      root,
      won
        ? ['', '好戏，才刚刚开始', '再添一星，就更漂亮了', '这一局，值得满场喝彩'][round.stars]
        : '调整一下顺序，好戏再来一场',
      0,
      222,
      23,
      '#936338',
      560,
    );
    const goals = [
      won,
      won && round.shots <= level.parShots,
      won && round.elapsed <= level.parTime,
    ];
    this.awards = new StarAward(
      root,
      goals,
      this.awardChime,
      this.celebratedRound === round || !won,
    );
    if (won) this.celebratedRound = round;
    const names = ['顺利通关', '精准炮手', '闪电手速'];
    const details = ['完成任务', `${level.parShots}炮以内`, `${level.parTime}秒以内`];
    for (let i = 0; i < 3; i++) {
      this.text(
        root,
        names[i],
        (i - 1) * 164,
        -7,
        25,
        goals[i] ? '#80551F' : '#9B8B70',
        158,
        'center',
        true,
      );
      this.text(
        root,
        `${goals[i] ? '✓ ' : ''}${details[i]}`,
        (i - 1) * 164,
        -42,
        18,
        goals[i] ? '#976B2C' : '#A3947A',
        158,
      );
    }
    for (const [x, caption, value] of [
      [-146, '本局发射', `${round.shots} / ${level.ammo} 炮`],
      [146, '完成用时', `${round.elapsed.toFixed(1)} 秒`],
    ] as const) {
      const plate = this.node(root, 'Result stat', x, -118, 270, 100).addComponent(Graphics);
      plate.fillColor = color('#EAD6AE');
      plate.roundRect(-132, -46, 264, 92, 12);
      plate.fill();
      this.text(root, caption, x, -96, 18, '#937449', 240);
      this.text(root, value, x, -131, 29, COLORS.ink, 240, 'center', true);
    }
    const lit = chapterLit(this.progress, level.chapter);
    const reward = !won
      ? round.failure === 'ammo'
        ? '炮弹用完了，试着先拆支点'
        : '礼物掉下去了，试着先拆两侧'
      : lit
        ? `✦ ${CHAPTERS[level.chapter].reward}已点亮 ✦`
        : `本章星光 ${chapterStars(this.progress, level.chapter)} / ${chapterStarGoal(level.chapter)} · 点亮${CHAPTERS[level.chapter].reward}`;
    this.text(root, reward, 0, -203, 22, '#9B6B30', 570);
    const next = won && index < LEVELS.length - 1;
    const primary = this.node(root, 'Continue fairground', 0, -287, 544, 96).addComponent(Graphics);
    primary.fillColor = color('#A87832');
    primary.roundRect(-272, -49, 544, 96, 17);
    primary.fill();
    primary.fillColor = color('#246158');
    primary.roundRect(-267, -40, 534, 86, 13);
    primary.fill();
    primary.strokeColor = color('#E7BF6E');
    primary.lineWidth = 2;
    primary.roundRect(-260, -34, 520, 74, 10);
    primary.stroke();
    this.text(
      root,
      next ? '下一站，好戏继续 →' : won ? '回到游乐场 →' : '再试一次 →',
      0,
      -284,
      32,
      '#FFF0BE',
      500,
      'center',
      true,
    );
    this.modalHits.push({
      x: 0,
      y: -287,
      w: 544,
      h: 96,
      action: () =>
        next ? this.select(index + 1) : won ? this.showMap(level.chapter, index) : this.retry(),
    });
    this.button(
      root,
      won ? '再玩一次' : '游乐场地图',
      -143,
      -374,
      258,
      65,
      () => (won ? this.retry() : this.showMap(level.chapter, index)),
      true,
    );
    this.button(
      root,
      won ? '游乐场地图' : '查看任务',
      143,
      -374,
      258,
      65,
      () => this.showMap(level.chapter, index),
      true,
    );
  }

  click(point: Vec2): boolean {
    const x = point.x - this.width / 2,
      y = point.y - this.height / 2;
    for (const h of this.result || this.menu ? this.modalHits : this.hits)
      if (Math.abs(x - h.x) < h.w / 2 && Math.abs(y - h.y) < h.h / 2) {
        h.action();
        return true;
      }
    return !!(this.result || this.menu);
  }
  blocksInput(point: Vec2): boolean {
    const x = point.x - this.width / 2,
      y = point.y - this.height / 2;
    return (
      !!(this.result || this.menu) ||
      y > this.top - 260 ||
      y < this.bottom + (this.instructionsDismissed ? 92 : 211) ||
      this.hits.some((h) => Math.abs(x - h.x) < h.w / 2 && Math.abs(y - h.y) < h.h / 2)
    );
  }
  destroy(): void {
    this.awards = undefined;
    this.cancelMapGesture();
    this.plaque?.destroy();
    this.mapFrame?.destroy();
  }
}
