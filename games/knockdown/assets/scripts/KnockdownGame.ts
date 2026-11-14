import { addBlockColliders } from './view/BlockColliders';
import {
  _decorator,
  AudioClip,
  AudioSource,
  BoxCollider,
  Camera,
  EffectAsset,
  Component,
  DirectionalLight,
  EventTouch,
  EventMouse,
  geometry,
  input,
  Input,
  Layers,
  Node,
  PhysicsSystem,
  resources,
  screen,
  RigidBody,
  SphereCollider,
  Vec2,
  Vec3,
  Vec4,
  view,
  ResolutionPolicy,
  profiler,
} from 'cc';
import { PHYSICS, shotVelocity } from './core/config';
import { LEVELS, validateLevels } from './core/levels';
import { Round } from './core/Round';
import { AutoFire } from './core/AutoFire';
import { Platform } from './platform/Platform';
import { isUnlocked, nextPlayable } from './core/Campaign';
import { Shapes, COLORS, color } from './view/Shapes';
import { Hud } from './view/Hud';
import { Carnival } from './view/Carnival';

const { ccclass, property } = _decorator;
interface TargetBody {
  id: string;
  node: Node;
  body: RigidBody;
  cleared: boolean;
}
interface Ball {
  node: Node;
  age: number;
}
interface Spark {
  node: Node;
  velocity: Vec3;
  age: number;
  duration: number;
}

@ccclass('KnockdownGame')
export class KnockdownGame extends Component {
  /** Explicit scene dependencies prevent build-time stripping of procedural materials. */
  @property([EffectAsset])
  effects: EffectAsset[] = [];
  private shapes = new Shapes();
  private carnival = new Carnival();
  private platform = new Platform();
  private camera!: Camera;
  private world!: Node;
  private structure!: Node;
  private cannon!: Node;
  private dots: Node[] = [];
  private targets: TargetBody[] = [];
  private balls: Ball[] = [];
  private sparks: Spark[] = [];
  private hud!: Hud;
  private round!: Round;
  private levelIndex = 0;
  private age = 0;
  private dragging = false;
  private autoFire = new AutoFire();
  private pointerPosition = new Vec2();
  private touchId: number | null = null;
  private aimPoint = new Vec3(0, 0.6, 0);
  private muzzleOrigin = new Vec3();
  private recoil = 0;
  private shake = 0;
  private paused = false;
  // Leave breathing room around the whole counter; the camera-mounted cannon keeps its size.
  private cameraHome = new Vec3(0, 6.2, 24.5);
  private audio!: AudioSource;
  private clips: Record<string, AudioClip> = {};
  private lastImpact = 0;
  private disposeVisibility?: () => void;
  private disposeViewport?: () => void;

  onLoad(): void {
    void this.startGame().catch((error) => console.error('Carnival assets failed to load', error));
  }

  private async startGame(): Promise<void> {
    validateLevels(LEVELS);
    view.setDesignResolutionSize(720, 1280, ResolutionPolicy.FIXED_WIDTH);
    await this.carnival.load(this.shapes);
    if (!this.isValid) return;
    profiler.hideStats();
    const physics = PhysicsSystem.instance;
    physics.enable = true;
    physics.gravity = new Vec3(0, PHYSICS.gravity, 0);
    physics.fixedTimeStep = PHYSICS.step;
    physics.maxSubSteps = PHYSICS.maxSubSteps;
    physics.allowSleep = true;
    physics.defaultMaterial.friction = PHYSICS.friction;
    physics.defaultMaterial.restitution = PHYSICS.restitution;
    for (const group of [1, 2, 4]) physics.collisionMatrix[group] = 7;
    physics.collisionMatrix[4] = 3;
    this.world = new Node('Playfield');
    this.node.addChild(this.world);
    this.createStage();
    this.hud = new Hud(
      this.node,
      (i) => this.loadLevel(i),
      () => this.loadLevel(this.levelIndex),
      () => {
        this.platform.progress.sound = !this.platform.progress.sound;
        this.platform.save();
        this.rebuildHud();
      },
      (open) => {
        this.touchCancel();
        this.paused = open;
        PhysicsSystem.instance.enable = !open;
      },
      this.carnival.plaqueTexture,
      this.carnival.mapTexture,
      (order) => {
        this.sound(`star-${order + 1}`, 0.8);
        this.platform.haptic();
      },
    );
    this.audio = this.node.addComponent(AudioSource);
    for (const name of ['shot', 'impact', 'win', 'star-1', 'star-2', 'star-3'])
      resources.load(`audio/${name}`, AudioClip, (error, clip) => {
        if (!error && this.isValid) this.clips[name] = clip;
      });
    this.loadLevel(this.platform.progress.lastLevel);
    // Creator 3.8 translates mouse input into touch events before dispatching it.
    // Subscribe only once so UI actions cannot also shoot in a newly loaded level.
    input.on(Input.EventType.TOUCH_START, this.touchStart, this);
    input.on(Input.EventType.TOUCH_MOVE, this.touchMove, this);
    input.on(Input.EventType.TOUCH_END, this.touchEnd, this);
    input.on(Input.EventType.TOUCH_CANCEL, this.touchCancel, this);
    input.on(Input.EventType.MOUSE_WHEEL, this.mouseWheel, this);
    view.on('canvas-resize', this.resize, this);
    this.disposeViewport = this.platform.bindViewport();
    this.disposeVisibility = this.platform.onVisibility(
      () => {
        this.paused = true;
        this.touchCancel();
        PhysicsSystem.instance.enable = false;
        this.audio.stop();
      },
      () => {
        this.paused = this.hud.isMenuOpen;
        PhysicsSystem.instance.enable = !this.paused;
      },
    );
    this.resize();
    this.hud.showMap(undefined, nextPlayable(this.platform.progress));
  }

  private createStage(): void {
    const scene = this.node.scene;
    scene.globals.skybox.enabled = false;
    scene.globals.skybox.useIBL = true;
    scene.globals.fog.enabled = false;
    scene.globals.fog.type = 0;
    scene.globals.fog.fogColor = color('#112E3B');
    scene.globals.fog.fogStart = 20;
    scene.globals.fog.fogEnd = 70;
    scene.globals.ambient.skyColor = new Vec4(1, 0.88, 0.7, 1);
    scene.globals.ambient.skyIllum = 22000;
    scene.globals.shadows.enabled = true;
    scene.globals.shadows.type = 1;
    scene.globals.ambient.groundAlbedo = new Vec4(0.58, 0.4, 0.23, 1);
    const lightNode = new Node('Key Light');
    this.node.addChild(lightNode);
    lightNode.setRotationFromEuler(-55, -30, 0);
    const light = lightNode.addComponent(DirectionalLight);
    light.color = color('#FFE0AF');
    light.illuminance = 52000;
    light.shadowEnabled = true;
    light.shadowDistance = 35;
    light.shadowNormalBias = 0.04;
    light.shadowBias = 0.001;
    light.shadowPcf = 2;
    const camNode = new Node('Game Camera');
    this.node.addChild(camNode);
    camNode.setPosition(this.cameraHome);
    camNode.lookAt(new Vec3(0, 1.2, 0));
    this.camera = camNode.addComponent(Camera);
    this.camera.fov = 45;
    this.camera.near = 0.1;
    this.camera.far = 120;
    this.camera.clearColor = color('#112E3B');
    this.camera.visibility = Layers.Enum.DEFAULT;
    this.carnival.backdrop(this.camera);
    const table = this.carnival.stage(this.world, this.shapes);
    const tableBody = table.addComponent(RigidBody);
    tableBody.type = RigidBody.Type.STATIC;
    tableBody.group = 2;
    table.addComponent(BoxCollider).size = new Vec3(
      PHYSICS.platformWidth,
      0.42,
      PHYSICS.platformDepth,
    );
    tableBody.setMask(7);
    this.cannon = this.carnival.cannon(this.camera.node, this.shapes);
    this.positionCannon();
    for (let i = 0; i < 16; i++) {
      const dot = this.shapes.mesh(
        this.world,
        'Aim bead',
        [0.055, 0.055, 0.055],
        [0, 0, 0],
        COLORS.mint,
        'sphere',
        true,
      );
      dot.active = false;
      this.dots.push(dot);
    }
  }

  private loadLevel(index: number): void {
    if (!isUnlocked(index, this.platform.progress)) return;
    this.platform.progress.lastLevel = index;
    this.platform.save();
    this.paused = false;
    PhysicsSystem.instance.enable = true;
    this.unscheduleAllCallbacks();
    this.touchCancel();
    if (this.structure) {
      this.structure.active = false;
      this.structure.destroy();
    }
    for (const ball of this.balls) {
      ball.node.active = false;
      ball.node.destroy();
    }
    this.balls = [];
    for (const spark of this.sparks) spark.node.destroy();
    this.sparks = [];
    this.levelIndex = index;
    const level = LEVELS[index];
    this.age = 0;
    this.shake = 0;
    this.round = new Round(level);
    this.structure = new Node(`Structure-${level.id}`);
    this.world.addChild(this.structure);
    this.targets = level.blocks.map((spec) => {
      const node = this.shapes.block(this.structure, spec);
      const body = node.addComponent(RigidBody);
      body.type = RigidBody.Type.DYNAMIC;
      body.mass = spec.mass;
      body.group = 1;
      body.linearDamping = PHYSICS.linearDamping;
      body.angularDamping = PHYSICS.angularDamping;
      body.allowSleep = true;
      body.sleepThreshold = 0.1;
      for (const collider of addBlockColliders(node, spec))
        collider.on('onCollisionEnter', this.onImpact, this);
      body.setMask(7);
      return { id: spec.id, node, body, cleared: false };
    });
    this.rebuildHud();
  }
  private rebuildHud(): void {
    this.hud.build(
      LEVELS[this.levelIndex],
      this.levelIndex,
      this.platform.progress,
      this.platform.progress.sound,
      this.platform.safeInset(),
      this.platform.safeTopInset(),
      this.platform.safeBottomInset(),
    );
    if (this.round.phase !== 'playing')
      this.hud.showResult(this.round, LEVELS[this.levelIndex], this.levelIndex);
  }
  private resize(): void {
    if (!this.camera) return;
    // Fixed portrait width: taller phones reveal more vertical scene, never shrink the toys.
    const size = screen.windowSize;
    const aspect = size.width / Math.max(1, size.height);
    this.camera.fov =
      (2 * Math.atan((Math.tan((22.5 * Math.PI) / 180) * (9 / 16)) / aspect) * 180) / Math.PI;
    this.carnival.resize(this.camera, aspect);
    this.positionCannon();
    const mapPosition = this.hud.mapPosition;
    this.rebuildHud();
    if (mapPosition) this.hud.showMap(undefined, mapPosition.selected, mapPosition.offset);
  }
  private sound(name: string, volume = 1): void {
    if (this.platform.progress.sound && this.clips[name])
      this.audio.playOneShot(this.clips[name], volume);
  }
  private onImpact(): void {
    if (this.round.shots === 0 || this.age - this.lastImpact < 0.085) return;
    this.lastImpact = this.age;
    this.sound('impact', 0.36);
  }
  private aim(screen: Vec2): void {
    const ray = this.camera.screenPointToRay(screen.x, screen.y, new geometry.Ray());
    const physics = PhysicsSystem.instance;
    if (physics.raycastClosest(ray, 1, 100))
      this.aimPoint.set(physics.raycastClosestResult.hitPoint);
    else {
      const t = -ray.o.z / ray.d.z;
      this.aimPoint.set(
        Math.max(-4.7, Math.min(4.7, ray.o.x + ray.d.x * t)),
        Math.max(0.16, Math.min(4.5, ray.o.y + ray.d.y * t)),
        0,
      );
    }
    this.positionCannon();
    const origin = this.muzzleOrigin;
    const velocity = shotVelocity(
      [this.aimPoint.x, this.aimPoint.y, this.aimPoint.z],
      [origin.x, origin.y, origin.z],
    );
    const duration = (this.aimPoint.z - origin.z) / velocity[2];
    this.dots.forEach((dot, i) => {
      const t = (duration * (i + 1)) / (this.dots.length + 1);
      dot.active = true;
      dot.setPosition(
        origin.x + velocity[0] * t,
        origin.y + velocity[1] * t + 0.5 * PHYSICS.gravity * t * t,
        origin.z + velocity[2] * t,
      );
    });
    // worldToScreen returns framebuffer pixels; convert into design-space HUD coordinates.
    const projected = this.camera.worldToScreen(this.aimPoint);
    const viewport = view.getViewportRect();
    projected.x = (projected.x - viewport.x) / view.getScaleX();
    projected.y = (projected.y - viewport.y) / view.getScaleY();
    this.hud.reticle(projected, this.round.canShoot);
  }
  private positionCannon(): void {
    this.carnival.poseCannon(this.camera, this.cannon, this.aimPoint, this.recoil);
    this.carnival.muzzlePosition(this.muzzleOrigin);
  }
  private shoot(): void {
    if (this.paused || !this.round.fire()) return;
    this.hud.dismissInstructions();
    this.positionCannon();
    const ball = this.shapes.mesh(
      this.world,
      'Cannonball',
      [PHYSICS.ballRadius * 2, PHYSICS.ballRadius * 2, PHYSICS.ballRadius * 2],
      PHYSICS.launch,
      '#564C3D',
      'sphere',
    );
    // Keep transforms at unit scale for the physics sphere; visual remains a child.
    const projectile = new Node('Projectile');
    this.world.addChild(projectile);
    projectile.setPosition(this.muzzleOrigin);
    ball.setParent(projectile);
    ball.setPosition(0, 0, 0);
    const body = projectile.addComponent(RigidBody);
    body.mass = PHYSICS.ballMass;
    body.group = 4;
    body.linearDamping = 0;
    body.angularDamping = 0.05;
    projectile.addComponent(SphereCollider).radius = PHYSICS.ballRadius;
    // Rapid taps can spawn balls together; they hit targets and the table, not each other.
    body.setMask(3);
    body.setLinearVelocity(
      new Vec3(
        ...shotVelocity(
          [this.aimPoint.x, this.aimPoint.y, this.aimPoint.z],
          [this.muzzleOrigin.x, this.muzzleOrigin.y, this.muzzleOrigin.z],
        ),
      ),
    );
    this.balls.push({ node: projectile, age: 0 });
    this.recoil = 1;
    this.shake = 0.025;
    this.sound('shot', 0.7);
    this.platform.haptic();
    // Stop the held gesture at zero; no phantom repeats can consume or spawn extra balls.
    if (this.round.remainingAmmo === 0) this.touchCancel();
  }
  private touchStart(e: EventTouch): void {
    if (this.touchId !== null) return;
    const ui = e.getUILocation();
    if (this.hud.mapTouchStart(ui, e.getID())) return;
    if (this.hud.click(ui) || this.hud.blocksInput(ui)) return;
    this.touchId = e.getID();
    this.dragging = true;
    this.pointerPosition.set(e.getLocation());
    this.aim(this.pointerPosition);
    if (this.autoFire.press()) this.shoot();
  }
  private mouseWheel(e: EventMouse): void {
    this.hud?.mapWheel(e.getUILocation(), e.getScrollY());
  }
  private touchMove(e: EventTouch): void {
    if (this.hud.mapTouchMove(e.getUILocation(), e.getID())) return;
    if (e.getID() === this.touchId && this.dragging) {
      if (this.hud.blocksInput(e.getUILocation())) {
        this.touchCancel();
        return;
      }
      this.pointerPosition.set(e.getLocation());
      this.aim(this.pointerPosition);
    }
  }
  private touchEnd(e: EventTouch): void {
    if (this.hud.mapTouchEnd(e.getUILocation(), e.getID())) return;
    if (e.getID() !== this.touchId) return;
    this.touchCancel();
  }
  private touchCancel(): void {
    this.hud?.cancelMapGesture();
    this.dragging = false;
    this.autoFire.release();
    this.touchId = null;
    for (const dot of this.dots) dot.active = false;
    this.hud?.reticle(null, false);
  }

  private burst(pos: Vec3): void {
    for (let i = 0; i < 5; i++) {
      const node = this.shapes.mesh(
        this.world,
        'Chip',
        [0.07, 0.07, 0.07],
        [pos.x, pos.y, pos.z],
        i % 2 ? COLORS.mint : COLORS.gold,
        'box',
        true,
      );
      const angle = (i * Math.PI * 2) / 5;
      this.sparks.push({
        node,
        velocity: new Vec3(Math.cos(angle) * 1.1, 1.5 + 0.2 * i, Math.sin(angle)),
        age: 0,
        duration: 0.55,
      });
    }
  }
  update(dt: number): void {
    this.hud?.tickMap(dt);
    if (this.paused || !this.round) return;
    dt = Math.min(dt, 0.05);
    this.age += dt;
    const phase = this.round.phase;
    for (const target of this.targets) {
      if (target.cleared) continue;
      if (target.node.position.y < PHYSICS.clearHeight) {
        target.cleared = true;
        if (this.round.clear(target.id)) {
          this.burst(target.node.position);
          this.shake = Math.max(this.shake, 0.035);
        }
      }
    }
    for (const ball of this.balls) ball.age += dt;
    this.balls = this.balls.filter((ball) => {
      if (ball.age > 5 || ball.node.position.y < -12) {
        ball.node.destroy();
        return false;
      }
      return true;
    });
    for (const target of this.targets)
      if (target.cleared && target.node.active && target.node.position.y < -8)
        target.node.active = false;
    this.round.tick(dt);
    if (phase !== this.round.phase) {
      this.touchCancel();
      if (this.round.phase === 'won') {
        this.platform.complete(LEVELS[this.levelIndex], this.round.shots, this.round.stars);
        // Award chimes are synchronized to each star landing in the HUD.
      }
      this.platform.haptic();
      this.scheduleOnce(() => {
        if (this.round.phase !== 'playing')
          this.hud.showResult(this.round, LEVELS[this.levelIndex], this.levelIndex);
      }, 0.6);
    }
    if (this.dragging && this.autoFire.tick(dt)) {
      this.aim(this.pointerPosition);
      this.shoot();
    }
    this.hud.update(this.round, dt);
    this.recoil = Math.max(0, this.recoil - dt * 5);
    this.shake = Math.max(0, this.shake - dt * 0.2);
    this.camera.node.setPosition(
      this.cameraHome.x + Math.sin(this.age * 81) * this.shake,
      this.cameraHome.y + Math.cos(this.age * 67) * this.shake,
      this.cameraHome.z,
    );
    this.positionCannon();
    this.sparks = this.sparks.filter((spark) => {
      spark.age += dt;
      if (spark.age > spark.duration) {
        spark.node.destroy();
        return false;
      }
      spark.velocity.y -= 9.81 * dt;
      spark.node.setPosition(
        spark.node.position.clone().add(spark.velocity.clone().multiplyScalar(dt)),
      );
      const scale = 0.07 * (1 - spark.age / spark.duration);
      spark.node.setScale(scale, scale, scale);
      return true;
    });
  }
  onDestroy(): void {
    input.off(Input.EventType.TOUCH_START, this.touchStart, this);
    input.off(Input.EventType.TOUCH_MOVE, this.touchMove, this);
    input.off(Input.EventType.TOUCH_END, this.touchEnd, this);
    input.off(Input.EventType.TOUCH_CANCEL, this.touchCancel, this);
    input.off(Input.EventType.MOUSE_WHEEL, this.mouseWheel, this);
    view.off('canvas-resize', this.resize, this);
    this.disposeVisibility?.();
    this.disposeViewport?.();
    this.hud?.destroy();
    this.shapes.destroy();
    this.carnival.destroy();
  }
}
