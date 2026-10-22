import {
  Camera,
  ImageAsset,
  Material,
  Mesh,
  MeshRenderer,
  Node,
  primitives,
  resources,
  Texture2D,
  utils,
  Vec4,
  Vec3,
} from 'cc';
import { PHYSICS } from '../core/config';
import { color, Shapes } from './Shapes';

/** An illustrated environment plate behind independently lit, moving 3D toys. */
export class Carnival {
  private textures: Texture2D[] = [];
  private plate?: Node;
  private muzzle?: Node;
  private plateMaterial?: Material;
  private plateMesh?: Mesh;
  private imageAspect = 9 / 16;
  get plaqueTexture(): Texture2D {
    return this.textures[2];
  }
  get mapTexture(): Texture2D {
    return this.textures[3];
  }
  async load(shapes: Shapes): Promise<void> {
    const images = await Promise.all(
      ['carnival-portrait', 'toy-materials', 'ivory-plaque', 'park-map-scroll'].map(
        (name) =>
          new Promise<ImageAsset>((resolve, reject) => {
            resources.load(`art/${name}`, ImageAsset, (error, image) =>
              error ? reject(error) : resolve(image),
            );
          }),
      ),
    );
    this.textures = images.map((image) => {
      const t = new Texture2D();
      t.image = image;
      t.setFilters(Texture2D.Filter.LINEAR, Texture2D.Filter.LINEAR);
      return t;
    });
    this.imageAspect = images[0].width / images[0].height;
    shapes.setAtlas(this.textures[1]);
  }
  backdrop(camera: Camera): void {
    const node = new Node('Painted carnival backdrop');
    camera.node.addChild(node);
    node.setPosition(0, 0, -80);
    this.plateMesh = utils.createMesh(primitives.quad());
    const material = new Material();
    material.initialize({ effectName: 'builtin-unlit', defines: { USE_TEXTURE: true } });
    material.setProperty('mainTexture', this.textures[0]);
    material.setProperty('mainColor', color('#FFFFFF'));
    material.setProperty('tilingOffset', new Vec4(1, -1, 0, 1));
    const render = node.addComponent(MeshRenderer);
    render.mesh = this.plateMesh;
    render.setMaterial(material, 0);
    render.receiveShadow = 0;
    this.plate = node;
    this.plateMaterial = material;
  }
  resize(camera: Camera, aspect: number): void {
    const height = 160 * Math.tan((camera.fov * Math.PI) / 360);
    const scale = Math.max(height, (height * aspect) / this.imageAspect);
    this.plate?.setScale(scale * this.imageAspect, scale, 1);
  }
  stage(parent: Node, s: Shapes): Node {
    const table = s.painted(
      parent,
      'Stage / solid collision deck',
      [PHYSICS.platformWidth, 0.42, PHYSICS.platformDepth],
      [0, -0.21, 0],
      'timber',
    );
    // A shallow decorated fairground counter, with clear edges for falling targets.
    s.painted(
      parent,
      'Golden tabletop edge',
      [PHYSICS.platformWidth + 0.03, 0.065, PHYSICS.platformDepth + 0.025],
      [0, -0.38, 0],
      'brass',
    );
    s.painted(
      parent,
      'Teal stage apron',
      [PHYSICS.platformWidth - 0.2, 0.72, 0.15],
      [0, -0.79, 0.32],
      'mint',
      'box',
      '#65968D',
    );
    s.painted(
      parent,
      'Apron lower moulding',
      [PHYSICS.platformWidth, 0.085, 0.22],
      [0, -1.16, 0.34],
      'timber',
    );
    for (let x = -3.8; x < 4; x += 0.62) {
      s.painted(
        parent,
        'Individual deck board',
        [0.59, 0.045, PHYSICS.platformDepth - 0.03],
        [x, -0.014, 0],
        'timber',
        'box',
        x % 1 > 0.4 ? '#E9B77C' : '#FAD6A2',
      );
      for (const z of [-0.33, 0.33])
        s.mesh(
          parent,
          'Deck nail',
          [0.025, 0.012, 0.025],
          [x + 0.21, 0.011, z],
          '#6A4B2D',
          'cylinder',
        );
    }
    for (const x of [-3.8, -2.8, -1.8, 1.8, 2.8, 3.8])
      s.ornament(parent, 'Painted apron star', 'star', 0.12, [x, -0.79, 0.407], '#CC984C');
    const badge = s.painted(
      parent,
      'Brass stage medallion',
      [0.66, 0.08, 0.66],
      [0, -0.78, 0.47],
      'brass',
      'cylinder',
    );
    badge.setRotationFromEuler(90, 0, 0);
    const core = s.mesh(
      parent,
      'Medallion inset',
      [0.51, 0.025, 0.51],
      [0, -0.78, 0.518],
      '#805022',
      'cylinder',
    );
    core.setRotationFromEuler(90, 0, 0);
    s.ornament(parent, 'Medallion star', 'star', 0.21, [0, -0.78, 0.54], '#EAC37A');
    // Visible ends need their own supports once the counter sits farther into the scene.
    for (const x of [-3.65, 3.65]) {
      s.painted(parent, 'Counter wooden leg', [0.24, 1.65, 0.32], [x, -1.96, 0.08], 'mint');
      s.painted(parent, 'Counter brass foot', [0.3, 0.12, 0.38], [x, -2.73, 0.08], 'brass');
      s.painted(parent, 'Counter foot plinth', [0.5, 0.1, 0.56], [x, -2.83, 0.08], 'timber');
    }
    return table;
  }
  cannon(parent: Node, s: Shapes): Node {
    const barrel = new Node('Aiming toy cannon');
    parent.addChild(barrel);
    barrel.setScale(0.68, 0.68, 0.68);
    // The upper cheeks of the cradle frame the barrel; the chassis stays below view.
    for (const x of [-0.43, 0.43]) {
      s.painted(barrel, 'Teal cannon cradle cheek', [0.17, 0.48, 1.03], [x, -0.24, 0.26], 'mint');
      s.painted(barrel, 'Brass cradle rim', [0.2, 0.055, 1.06], [x, 0.025, 0.26], 'brass');
      const axle = s.painted(
        barrel,
        'Brass barrel pivot',
        [0.24, 0.12, 0.24],
        [x, -0.04, 0.08],
        'brass',
        'cylinder',
      );
      axle.setRotationFromEuler(0, 0, 90);
    }
    const tube = s.painted(
      barrel,
      'Ivory painted barrel',
      [0.68, 1.48, 0.68],
      [0, 0, 0.2],
      'wood',
      'cylinder',
    );
    tube.setRotationFromEuler(90, 0, 0);
    for (const z of [-0.51, -0.42, 0.79, 0.9]) {
      const band = s.painted(
        barrel,
        'Polished brass barrel ring',
        [0.78, 0.075, 0.78],
        [0, 0, z],
        'brass',
        'cylinder',
      );
      band.setRotationFromEuler(90, 0, 0);
    }
    for (const z of [-0.15, 0.55]) {
      const stripe = s.painted(
        barrel,
        'Vermilion barrel stripe',
        [0.703, 0.16, 0.703],
        [0, 0, z],
        'coral',
        'cylinder',
      );
      stripe.setRotationFromEuler(90, 0, 0);
    }
    const muzzle = s.mesh(
      barrel,
      'Dark muzzle',
      [0.49, 0.012, 0.49],
      [0, 0, -0.557],
      '#211F19',
      'cylinder',
    );
    muzzle.setRotationFromEuler(90, 0, 0);
    this.muzzle = new Node('Projectile exit');
    barrel.addChild(this.muzzle);
    this.muzzle.setPosition(0, 0, -0.64);
    return barrel;
  }
  /** Show the barrel and upper cradle while keeping the chassis below the phone edge. */
  poseCannon(camera: Camera, barrel: Node, target: Vec3, recoil: number): void {
    const depth = 4;
    const halfHeight = depth * Math.tan((camera.fov * Math.PI) / 360);
    barrel.setPosition(0, -halfHeight + 0.22 - recoil * 0.05, -depth + recoil * 0.12);
    barrel.lookAt(target);
  }
  muzzlePosition(out: Vec3): Vec3 {
    return this.muzzle!.getWorldPosition(out);
  }
  destroy(): void {
    this.plateMaterial?.destroy();
    this.plateMesh?.destroy();
    for (const t of this.textures) t.destroy();
  }
}
