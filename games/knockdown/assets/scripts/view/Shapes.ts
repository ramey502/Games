import {
  Color,
  Material,
  Mesh,
  MeshRenderer,
  Node,
  primitives,
  Texture2D,
  utils,
  Vec3,
  Vec4,
} from 'cc';
import { BlockSpec } from '../core/levels';
import { blockMesh, TOY_PALETTE } from '../core/BlockGeometry';

export const COLORS = {
  wood: '#F4DEAB',
  mint: '#6AAB99',
  coral: '#D9694D',
  gold: '#D9A34B',
  ink: '#153D3C',
  navy: '#132D2A',
  white: '#FFF0CC',
  muted: '#9C7746',
};
export const color = (hex: string): Color => new Color().fromHEX(hex);
export type Finish = 'wood' | 'coral' | 'mint' | 'gold' | 'timber' | 'brass';
const CELLS: Record<Finish, number> = { wood: 0, coral: 1, mint: 2, gold: 3, timber: 4, brass: 5 };

/** Shared atlas, cached bevelled geometry, and small raised woodcut ornaments. */
export class Shapes {
  private materials = new Map<string, Material>();
  private meshes = new Map<string, Mesh>();
  private atlas?: Texture2D;
  private boxMesh = utils.createMesh(primitives.box());
  private sphereMesh = utils.createMesh(primitives.sphere(0.5, { segments: 24 }));
  private cylinderMesh = utils.createMesh(primitives.cylinder(0.5, 0.5, 1, { radialSegments: 40 }));
  setAtlas(texture: Texture2D): void {
    this.atlas = texture;
  }
  material(hex: string, unlit = false, finish?: Finish): Material {
    const key = `${hex}:${unlit}:${finish ?? ''}`;
    let mat = this.materials.get(key);
    if (!mat) {
      mat = new Material();
      mat.initialize({
        effectName: unlit ? 'builtin-unlit' : 'builtin-standard',
        defines: finish && this.atlas ? { USE_ALBEDO_MAP: true } : {},
      });
      // Use the public color property so Creator applies the sRGB-to-linear conversion.
      mat.setProperty('mainColor', color(hex));
      if (!unlit) {
        mat.setProperty('roughness', finish === 'brass' ? 0.24 : 0.64);
        mat.setProperty('metallic', finish === 'brass' ? 0.48 : 0.02);
        if (finish && this.atlas) {
          mat.setProperty('mainTexture', this.atlas);
          const cell = CELLS[finish];
          // Texture coordinates are transformed into one of six padded atlas cells.
          mat.setProperty(
            'tilingOffset',
            new Vec4(0.328, 0.492, (cell % 3) / 3 + 0.0027, Math.floor(cell / 3) / 2 + 0.004),
          );
        }
      }
      this.materials.set(key, mat);
    }
    return mat;
  }
  private render(
    parent: Node,
    name: string,
    mesh: Mesh,
    size: readonly number[],
    pos: readonly number[],
    hex: string,
    unlit = false,
    finish?: Finish,
  ): Node {
    const n = new Node(name);
    parent.addChild(n);
    n.setPosition(pos[0], pos[1], pos[2]);
    n.setScale(size[0], size[1], size[2]);
    const r = n.addComponent(MeshRenderer);
    r.mesh = mesh;
    r.setMaterial(this.material(hex, unlit, finish), 0);
    r.shadowCastingMode = MeshRenderer.ShadowCastingMode.ON;
    r.receiveShadow = 1;
    return n;
  }
  mesh(
    parent: Node,
    name: string,
    size: readonly number[],
    pos: readonly number[],
    hex: string,
    shape: 'box' | 'sphere' | 'cylinder' = 'box',
    unlit = false,
  ): Node {
    return this.render(
      parent,
      name,
      shape === 'box' ? this.boxMesh : shape === 'sphere' ? this.sphereMesh : this.cylinderMesh,
      size,
      pos,
      hex,
      unlit,
    );
  }
  painted(
    parent: Node,
    name: string,
    size: readonly number[],
    pos: readonly number[],
    finish: Finish,
    shape: 'box' | 'cylinder' = 'box',
    tint = '#FFFFFF',
  ): Node {
    return this.render(
      parent,
      name,
      shape === 'box' ? this.rounded(size) : this.cylinderMesh,
      shape === 'box' ? [1, 1, 1] : size,
      pos,
      tint,
      false,
      finish,
    );
  }
  private rounded(size: readonly number[]): Mesh {
    const key = `bevel:${size.join(',')}`;
    const old = this.meshes.get(key);
    if (old) return old;
    const half = size.map((v) => v / 2);
    const r = Math.min(0.045, ...size.map((v) => v * 0.13));
    const positions: number[] = [],
      normals: number[] = [],
      uvs: number[] = [],
      indices: number[] = [];
    // U cross V faces outward; edge vertices project onto a rounded cuboid.
    const faces = [
      [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ],
      [
        [-1, 0, 0],
        [0, 1, 0],
        [0, 0, -1],
      ],
      [
        [0, 0, -1],
        [0, 1, 0],
        [1, 0, 0],
      ],
      [
        [0, 0, 1],
        [0, 1, 0],
        [-1, 0, 0],
      ],
      [
        [1, 0, 0],
        [0, 0, -1],
        [0, 1, 0],
      ],
      [
        [1, 0, 0],
        [0, 0, 1],
        [0, -1, 0],
      ],
    ];
    for (const [u, v, n] of faces) {
      const offset = positions.length / 3;
      const au = u.findIndex((x) => x !== 0),
        av = v.findIndex((x) => x !== 0),
        an = n.findIndex((x) => x !== 0);
      const us = [-half[au], -half[au] + r, 0, half[au] - r, half[au]];
      const vs = [-half[av], -half[av] + r, 0, half[av] - r, half[av]];
      for (let j = 0; j < 5; j++)
        for (let i = 0; i < 5; i++) {
          const p = [0, 0, 0];
          p[au] = us[i] * u[au];
          p[av] = vs[j] * v[av];
          p[an] = half[an] * n[an];
          const inner = p.map((x, k) => Math.max(-half[k] + r, Math.min(half[k] - r, x)));
          const normal = new Vec3(p[0] - inner[0], p[1] - inner[1], p[2] - inner[2]).normalize();
          positions.push(inner[0] + normal.x * r, inner[1] + normal.y * r, inner[2] + normal.z * r);
          normals.push(normal.x, normal.y, normal.z);
          uvs.push((us[i] / half[au] + 1) / 2, 1 - (vs[j] / half[av] + 1) / 2);
        }
      for (let j = 0; j < 4; j++)
        for (let i = 0; i < 4; i++) {
          const a = offset + j * 5 + i;
          indices.push(a, a + 1, a + 6, a, a + 6, a + 5);
        }
    }
    const mesh = utils.createMesh({ positions, normals, uvs, indices });
    this.meshes.set(key, mesh);
    return mesh;
  }
  ornament(
    parent: Node,
    name: string,
    kind: 'star' | 'sun',
    radius: number,
    pos: readonly number[],
    hex = COLORS.wood,
  ): Node {
    const key = `ornament:${kind}`;
    let mesh = this.meshes.get(key);
    if (!mesh) {
      const p = [0, 0, 0],
        ns = [0, 0, 1],
        uv = [0.5, 0.5],
        ix: number[] = [];
      const count = kind === 'star' ? 10 : 32;
      for (let i = 0; i < count; i++) {
        const a = Math.PI / 2 + (i * Math.PI * 2) / count;
        const rad =
          kind === 'star' ? (i % 2 === 0 ? 1 : 0.44) : i % 4 === 0 ? 1 : i % 4 === 2 ? 0.67 : 0.62;
        p.push(Math.cos(a) * rad, Math.sin(a) * rad, 0);
        ns.push(0, 0, 1);
        uv.push(0.5 + Math.cos(a) * rad * 0.5, 0.5 - Math.sin(a) * rad * 0.5);
      }
      for (let i = 0; i < count; i++) ix.push(0, i + 1, ((i + 1) % count) + 1);
      mesh = utils.createMesh({ positions: p, normals: ns, uvs: uv, indices: ix });
      this.meshes.set(key, mesh);
    }
    const node = this.render(parent, name, mesh, [radius, radius, 1], pos, hex);
    node.getComponent(MeshRenderer)!.shadowCastingMode = MeshRenderer.ShadowCastingMode.OFF;
    return node;
  }
  block(parent: Node, spec: BlockSpec): Node {
    const node = new Node(spec.id);
    parent.addChild(node);
    node.setPosition(...spec.position);
    const [w, h, d] = spec.size;
    const shape = spec.shape || 'box';
    const tint = spec.protected ? TOY_PALETTE.gift : TOY_PALETTE[spec.kind];
    if (shape === 'arch' || shape === 'roof') {
      const key = `${shape}:${spec.size.join(',')}`;
      let mesh = this.meshes.get(key);
      if (!mesh) {
        mesh = utils.createMesh(blockMesh(shape, spec.size));
        this.meshes.set(key, mesh);
      }
      this.render(node, 'Sculpted wooden block', mesh, [1, 1, 1], [0, 0, 0], tint, false, 'wood');
    } else {
      const size = shape === 'cylinder' ? [Math.min(w, d), h, Math.min(w, d)] : spec.size;
      this.painted(node, 'Painted wooden block', size, [0, 0, 0], 'wood', shape, tint);
    }
    if (spec.protected) {
      this.painted(
        node,
        'Gift ribbon vertical',
        [w * 0.15, h * 1.01, d * 1.02],
        [0, 0, 0],
        'brass',
      );
      this.painted(
        node,
        'Gift ribbon horizontal',
        [w * 1.01, h * 0.14, d * 1.025],
        [0, 0, 0],
        'brass',
      );
    }
    // Quiet faces let silhouettes and coordinated paint carry the toy identity.
    // Reserve a small emblem for the special crown, never float a decal over an arch opening.
    if (shape === 'box' && /^(crown|star)$/.test(spec.id) && !spec.protected) {
      this.ornament(
        node,
        'Small toy emblem',
        'star',
        Math.min(w, h) * 0.18,
        [0, 0, d / 2 + 0.003],
        '#FFF0CE',
      );
    }
    return node;
  }
  destroy(): void {
    for (const m of this.materials.values()) m.destroy();
    for (const m of this.meshes.values()) m.destroy();
    for (const m of [this.boxMesh, this.sphereMesh, this.cylinderMesh]) m.destroy();
  }
}
