import { Point3 } from './config';
export type BlockShape = 'box' | 'cylinder' | 'arch' | 'roof';
export type CollisionPart =
  | { type: 'box'; size: Point3; center: Point3 }
  | { type: 'cylinder'; radius: number; height: number }
  | { type: 'tetra'; vertices: [Point3, Point3, Point3, Point3] };
export const CYLINDER_SEGMENTS = 12; // Creator 3.8.8 Cannon configuration.
export const TOY_PALETTE = {
  wood: '#FFF6E2',
  mint: '#58A18B',
  coral: '#D46348',
  gold: '#D6A83E',
  gift: '#5595C4',
} as const;
export function archProfile(size: Point3, x: number): { top: number; bottom: number } {
  const [w, h] = size,
    rx = w / 2,
    ry = h * 0.65,
    spring = -h / 2 + h * 0.35;
  const innerX = rx * 0.58,
    innerY = ry * 0.58;
  return {
    top: spring + ry * Math.sqrt(Math.max(0, 1 - (x / rx) ** 2)),
    bottom:
      Math.abs(x) < innerX
        ? spring + innerY * Math.sqrt(Math.max(0, 1 - (x / innerX) ** 2))
        : -h / 2,
  };
}
function orientedTetra(vertices: [Point3, Point3, Point3, Point3]): typeof vertices {
  const [a, b, c, d] = vertices;
  const u = b.map((v, i) => v - a[i]),
    v = c.map((n, i) => n - a[i]),
    q = d.map((n, i) => n - a[i]);
  const determinant =
    (u[1] * v[2] - u[2] * v[1]) * q[0] +
    (u[2] * v[0] - u[0] * v[2]) * q[1] +
    (u[0] * v[1] - u[1] * v[0]) * q[2];
  return determinant > 0 ? vertices : [a, c, b, d];
}
export function blockCollision(shape: BlockShape = 'box', size: Point3): CollisionPart[] {
  const [w, h, d] = size;
  if (shape === 'box') return [{ type: 'box', size, center: [0, 0, 0] }];
  if (shape === 'cylinder') return [{ type: 'cylinder', radius: Math.min(w, d) / 2, height: h }];
  if (shape === 'roof') {
    const a: Point3 = [-w / 2, -h / 2, -d / 2],
      b: Point3 = [w / 2, -h / 2, -d / 2],
      c: Point3 = [0, h / 2, -d / 2];
    const A: Point3 = [-w / 2, -h / 2, d / 2],
      B: Point3 = [w / 2, -h / 2, d / 2],
      C: Point3 = [0, h / 2, d / 2];
    return [
      [a, b, c, C],
      [a, b, B, C],
      [a, A, B, C],
    ].map((vertices) => ({
      type: 'tetra',
      vertices: orientedTetra(vertices as [Point3, Point3, Point3, Point3]),
    }));
  }
  // Vertical strips keep the tunnel open and both feet flat. All parts share one rigid body.
  // The analytic profile is also used by the visual mesh, with finer tessellation there.
  const n = 16,
    step = w / n;
  return Array.from({ length: n }, (_, i) => {
    const x = -w / 2 + step * (i + 0.5),
      { top, bottom } = archProfile(size, x);
    return {
      type: 'box' as const,
      size: [step, top - bottom, d] as Point3,
      center: [x, (top + bottom) / 2, 0] as Point3,
    };
  });
}
export function blockMesh(shape: 'arch' | 'roof', size: Point3) {
  const positions: number[] = [],
    normals: number[] = [],
    uvs: number[] = [],
    indices: number[] = [];
  const [w, h, d] = size;
  function face(points: Point3[]) {
    const a = points[0],
      b = points[1],
      c = points[2],
      u = b.map((v, i) => v - a[i]),
      v = c.map((n, i) => n - a[i]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const length = Math.hypot(...n);
    if (length < 1e-9) return;
    const base = positions.length / 3;
    for (const p of points) {
      positions.push(...p);
      normals.push(...n.map((v) => v / length));
      uvs.push(p[0] / w + 0.5, 0.5 - p[1] / h);
    }
    for (let i = 1; i < points.length - 1; i++) indices.push(base, base + i, base + i + 1);
  }
  if (shape === 'roof') {
    const a: Point3 = [-w / 2, -h / 2, d / 2],
      b: Point3 = [w / 2, -h / 2, d / 2],
      c: Point3 = [0, h / 2, d / 2];
    const A: Point3 = [-w / 2, -h / 2, -d / 2],
      B: Point3 = [w / 2, -h / 2, -d / 2],
      C: Point3 = [0, h / 2, -d / 2];
    face([a, b, c]);
    face([B, A, C]);
    face([a, A, B, b]);
    face([a, c, C, A]);
    face([c, b, B, C]);
  } else {
    // Ring plus straight legs; continuous, genuinely hollow curved silhouette.
    const rx = w / 2,
      ry = h * 0.65,
      cy = -h / 2 + h * 0.35;
    const segments = 32;
    for (let i = 0; i < segments; i++) {
      const t = (i * Math.PI) / segments,
        q = ((i + 1) * Math.PI) / segments;
      const section = (angle: number, inner: boolean, z: number): Point3 => [
        Math.cos(angle) * rx * (inner ? 0.58 : 1),
        cy + Math.sin(angle) * ry * (inner ? 0.58 : 1),
        z,
      ];
      const a = section(t, true, d / 2),
        b = section(t, false, d / 2),
        c = section(q, false, d / 2),
        e = section(q, true, d / 2);
      const A = section(t, true, -d / 2),
        B = section(t, false, -d / 2),
        C = section(q, false, -d / 2),
        E = section(q, true, -d / 2);
      face([a, b, c, e]);
      face([E, C, B, A]);
      face([b, B, C, c]);
      face([a, e, E, A]);
    }
    for (const side of [-1, 1]) {
      const l = side < 0 ? -rx : rx * 0.58,
        r = side < 0 ? -rx * 0.58 : rx;
      const a: Point3 = [l, -h / 2, d / 2],
        b: Point3 = [r, -h / 2, d / 2],
        c: Point3 = [r, cy, d / 2],
        e: Point3 = [l, cy, d / 2];
      const A: Point3 = [l, -h / 2, -d / 2],
        B: Point3 = [r, -h / 2, -d / 2],
        C: Point3 = [r, cy, -d / 2],
        E: Point3 = [l, cy, -d / 2];
      face([a, b, c, e]);
      face([E, C, B, A]);
      face([a, A, B, b]);
      face([a, e, E, A]);
      face([b, B, C, c]);
    }
  }
  return { positions, normals, uvs, indices };
}
