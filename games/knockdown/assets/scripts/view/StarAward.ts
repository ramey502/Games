import { Color, Graphics, Layers, Node, UITransform } from 'cc';
import { color } from './Shapes';

/** Frame-driven award: no delayed callbacks survive a retry, resize or map transition. */
export class StarAward {
  private time = 0;
  private done = false;
  private stars: {
    node: Node;
    glow: Graphics;
    x: number;
    y: number;
    radius: number;
    order: number;
    sounded: boolean;
  }[] = [];
  constructor(
    parent: Node,
    earned: readonly boolean[],
    private chime: (order: number) => void,
    instant = false,
  ) {
    let order = 0;
    earned.forEach((yes, i) => {
      const x = (i - 1) * 164,
        y = i === 1 ? 123 : 101,
        radius = i === 1 ? 79 : 67;
      const socket = this.node(parent, 'Carved star socket', x, y);
      const g = socket.addComponent(Graphics);
      this.star(g, radius + 5, '#C4A66C', 0, -5);
      this.star(g, radius, '#E1CCA1');
      this.star(g, radius * 0.8, '#D4BA88');
      if (!yes) return;
      const glow = this.node(parent, 'Golden starburst', x, y).addComponent(Graphics);
      const node = this.node(parent, 'Awarded gold star', x, y);
      const gold = node.addComponent(Graphics);
      this.star(gold, radius + 3, '#8B5424', 0, -7);
      this.star(gold, radius, '#D19A38');
      // Ten faces give the star a carved, faceted brass surface.
      const points = this.points(radius - 4);
      for (let j = 0; j < 10; j++) {
        gold.fillColor = color(['#FFF0AE', '#EDBC55', '#FFD978', '#C98C2F', '#FFE7A0'][j % 5]);
        gold.moveTo(0, 0);
        gold.lineTo(points[j][0], points[j][1]);
        gold.lineTo(points[(j + 1) % 10][0], points[(j + 1) % 10][1]);
        gold.close();
        gold.fill();
      }
      this.stars.push({ node, glow, x, y, radius, order: order++, sounded: instant });
    });
    if (instant) this.time = 10;
    this.update(0);
  }
  private node(parent: Node, name: string, x: number, y: number): Node {
    const n = new Node(name);
    n.layer = Layers.Enum.UI_2D;
    parent.addChild(n);
    n.setPosition(x, y, 0);
    n.addComponent(UITransform).setContentSize(240, 240);
    return n;
  }
  private points(radius: number): number[][] {
    return Array.from({ length: 10 }, (_, i) => {
      const a = Math.PI / 2 + (i * Math.PI) / 5,
        r = i % 2 ? radius * 0.46 : radius;
      return [Math.cos(a) * r, Math.sin(a) * r];
    });
  }
  private star(g: Graphics, r: number, hex: string, x = 0, y = 0): void {
    const points = this.points(r);
    g.fillColor = color(hex);
    g.moveTo(x + points[0][0], y + points[0][1]);
    for (const p of points.slice(1)) g.lineTo(x + p[0], y + p[1]);
    g.close();
    g.fill();
  }
  update(dt: number): void {
    if (this.done) return;
    this.time += Math.max(0, dt);
    for (const s of this.stars) {
      const t = this.time - (0.46 + s.order * 0.52);
      s.node.active = t >= -0.22;
      if (!s.node.active) continue;
      if (t < 0) {
        const p = 1 + t / 0.22;
        s.node.setScale(1.55 - 0.55 * p, 1.55 - 0.55 * p, 1);
        s.node.setPosition(s.x, s.y + 72 * (1 - p) * (1 - p), 0);
        s.node.setRotationFromEuler(0, 0, -18 * (1 - p));
      } else {
        const bounce = t < 0.32 ? Math.sin((t / 0.32) * Math.PI * 2) * 0.13 * Math.exp(-t * 7) : 0;
        s.node.setScale(1 + bounce, 1 + bounce, 1);
        s.node.setPosition(s.x, s.y, 0);
        s.node.setRotationFromEuler(0, 0, 0);
        if (!s.sounded) {
          s.sounded = true;
          this.chime(s.order);
        }
      }
      const g = s.glow;
      g.clear();
      if (t >= 0 && t < 0.7) {
        const p = t / 0.7,
          alpha = Math.floor(220 * (1 - p));
        g.strokeColor = new Color(244, 197, 89, alpha);
        g.lineWidth = 4 * (1 - p) + 1;
        g.circle(0, 0, s.radius + 8 + p * 38);
        g.stroke();
        for (let i = 0; i < 12; i++) {
          const a = (i * Math.PI) / 6 + 0.18,
            r = s.radius + 15 + p * 68;
          g.fillColor = new Color(255, 221, 126, alpha);
          const x = Math.cos(a) * r,
            y = Math.sin(a) * r,
            d = (1 - p) * 5 + 1;
          g.moveTo(x, y + d);
          g.lineTo(x + d * 0.5, y);
          g.lineTo(x, y - d);
          g.lineTo(x - d * 0.5, y);
          g.close();
          g.fill();
        }
      }
    }
    this.done = this.time >= 0.46 + Math.max(0, this.stars.length - 1) * 0.52 + 0.72;
  }
}
