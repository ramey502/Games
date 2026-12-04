export const SHAPES = [
  {
    id: 'square',
    name: '标准箱',
    tag: '好摆放',
    width: 62,
    height: 58,
    mass: 2.6,
    value: 12,
    color: '#ddb384',
    tape: '#f0d4a5',
    mark: 'up',
  },
  {
    id: 'flat',
    name: '扁平箱',
    tag: '铺个底',
    width: 108,
    height: 32,
    mass: 2.4,
    value: 16,
    color: '#dbbb91',
    tape: '#f1d6aa',
    mark: 'fragile',
  },
  {
    id: 'long',
    name: '长条箱',
    tag: '横着搭',
    width: 144,
    height: 26,
    mass: 3.2,
    value: 22,
    color: '#d49970',
    tape: '#efc196',
    mark: 'long',
  },
  {
    id: 'tall',
    name: '高个箱',
    tag: '重心高',
    width: 42,
    height: 94,
    mass: 3.6,
    value: 26,
    color: '#c89e76',
    tape: '#e2bf91',
    mark: 'up',
  },
  {
    id: 'heavy',
    name: '加重箱',
    tag: '压得住？',
    width: 76,
    height: 65,
    mass: 8.6,
    value: 38,
    color: '#a7b5a0',
    tape: '#d0d8bd',
    mark: 'weight',
  },
  {
    id: 'small',
    name: '小包裹',
    tag: '轻便件',
    width: 38,
    height: 38,
    mass: 1.2,
    value: 12,
    texture: 'square',
  },
  {
    id: 'foam',
    name: '泡沫包裹',
    tag: '大件很轻',
    width: 120,
    height: 74,
    mass: 0.75,
    value: 18,
    artwork: 'foam',
    restitution: 0.12,
  },
  {
    id: 'toolbox',
    name: '工具箱',
    tag: '小件很沉',
    width: 58,
    height: 38,
    mass: 9.4,
    value: 38,
    artwork: 'toolbox',
    restitution: 0.035,
    friction: 0.75,
  },
  {
    id: 'ballast',
    name: '偏重包裹',
    tag: '加固端更重',
    width: 126,
    height: 35.5,
    mass: 4.8,
    value: 32,
    artwork: 'ballast',
    ballast: { split: 18, fraction: 0.84 },
  },
  {
    id: 'stool',
    name: '木凳',
    tag: '凳腿之间可以搭货',
    width: 98,
    height: 60,
    mass: 2.8,
    value: 28,
    artwork: 'stool',
    geometry: [
      [
        [-49, -30],
        [49, -30],
        [49, -16],
        [-49, -16],
      ],
      [
        [-43, -16],
        [-29, -16],
        [-29, 30],
        [-43, 30],
      ],
      [
        [29, -16],
        [43, -16],
        [43, 30],
        [29, 30],
      ],
    ],
    outline: [
      [-49, -30],
      [49, -30],
      [49, -16],
      [43, -16],
      [43, 30],
      [29, 30],
      [29, -16],
      [-29, -16],
      [-29, 30],
      [-43, 30],
      [-43, -16],
      [-49, -16],
    ],
  },
  {
    id: 'pot',
    name: '陶盆',
    tag: '宽口窄底，倒着放也可以',
    width: 62,
    height: 54.5,
    mass: 4.2,
    value: 30,
    artwork: 'pot',
    geometry: [
      [
        [-31, -27.25],
        [31, -27.25],
        [31, -9],
        [17, 27.25],
        [-17, 27.25],
        [-31, -9],
      ],
    ],
  },
  {
    id: 'basket',
    name: '收纳筐',
    tag: '大件轻巧',
    width: 94,
    height: 43.5,
    mass: 1.8,
    value: 20,
    artwork: 'basket',
    friction: 0.8,
    geometry: [
      [
        [-47, -21.75],
        [47, -21.75],
        [42, 21.75],
        [-42, 21.75],
      ],
    ],
  },
  {
    id: 'fridge',
    name: '小冰箱',
    tag: '高个子很沉',
    width: 48,
    height: 100,
    mass: 10.5,
    value: 46,
    artwork: 'fridge',
    restitution: 0.04,
  },
  {
    id: 'gramophone',
    name: '留声机',
    tag: '高价大单，喇叭口偏重',
    width: 102,
    height: 98,
    mass: 5.8,
    value: 88,
    artwork: 'gramophone',
    rare: true,
    restitution: 0.04,
    geometry: [
      [
        [-49, 20],
        [49, 20],
        [49, 49],
        [-49, 49],
      ],
      [
        [-37, -10],
        [-29, -10],
        [-29, 22],
        [-37, 22],
      ],
      [
        [-33, -8],
        [6, -43],
        [18, -49],
        [36, -43],
        [49, -21],
        [51, -9],
        [45, 8],
        [32, 14],
        [18, 10],
      ],
    ],
  },
];

export const MIN_FREIGHT = Math.min(...SHAPES.map((s) => s.value));
export const MAX_FREIGHT = Math.max(...SHAPES.map((s) => s.value));

const byId = new Map(SHAPES.map((shape) => [shape.id, shape]));
export const OPENING_VARIANTS = 3;
const basic = ['square', 'flat', 'long'].map((id) => byId.get(id));
const size = ['tall', 'small', 'foam'].map((id) => byId.get(id));
const weight = ['heavy', 'toolbox', 'ballast'].map((id) => byId.get(id));
// Difficulty belongs to the selected vehicle for the complete run, including retries.
// These tiers also preserve the original sequence for daily and friend challenges.
export const FREIGHT_TIERS = [
  { level: 1, pool: basic, safer: basic, special: [] },
  { level: 2, pool: [...basic, ...size], safer: basic, special: size },
  { level: 3, pool: [...basic, ...size, ...weight], safer: [...basic, ...size], special: weight },
];
export const freightTier = (level) =>
  FREIGHT_TIERS.find((tier) => tier.level === level) || FREIGHT_TIERS[0];
export const openingPair = (seed, tier = 1) =>
  (tier === 3
    ? [
        ['flat', 'foam'],
        ['square', 'tall'],
        ['long', 'small'],
      ]
    : [
        ['flat', 'square'],
        ['square', 'long'],
        ['long', 'flat'],
      ])[seed % OPENING_VARIANTS].map((id) => byId.get(id));

// Pair physical roles, rather than presenting two near-equivalent silhouettes.
export const freightRole = (shape) =>
  ({
    square: 'compact',
    small: 'compact',
    flat: 'span',
    long: 'span',
    tall: 'upright',
    foam: 'bulky-light',
    heavy: 'dense',
    toolbox: 'dense',
    ballast: 'offset',
    stool: 'open-support',
    pot: 'tapered',
    basket: 'bulky-light',
    fridge: 'upright',
    gramophone: 'irregular',
  })[shape.id] || shape.id;

export function localPolygons(shape) {
  return (
    shape.geometry || [
      [
        [-shape.width / 2, -shape.height / 2],
        [shape.width / 2, -shape.height / 2],
        [shape.width / 2, shape.height / 2],
        [-shape.width / 2, shape.height / 2],
      ],
    ]
  ).map((points) => points.map(([x, y]) => ({ x, y })));
}

export const partsOf = (body) => (body.parts.length > 1 ? body.parts.slice(1) : [body]);
// Physics rotates around mass centre; sprites and the held preview use the outline centre.
export function parcelPose(parcel) {
  const { body } = parcel,
    offset = body.plugin.artOffset || { x: 0, y: 0 };
  const c = Math.cos(body.angle),
    s = Math.sin(body.angle);
  return {
    x: body.position.x + offset.x * c - offset.y * s,
    y: body.position.y + offset.x * s + offset.y * c,
    angle: body.angle,
  };
}
export function createParcelBody(Matter, shape, x, y, angle) {
  const { Bodies, Body } = Matter;
  const options = {
    friction: shape.friction ?? 0.65,
    frictionStatic: 1.1,
    frictionAir: 0.006,
    restitution: shape.restitution ?? (shape.id === 'heavy' ? 0.06 : 0.13),
    sleepThreshold: 55,
    label: 'parcel',
  };
  const pieces = shape.geometry?.map((points) => {
    const vertices = points.map(([x, y]) => ({ x, y })),
      centre = Matter.Vertices.centre(vertices);
    return Bodies.fromVertices(centre.x, centre.y, [vertices], options);
  });
  const body = pieces
    ? pieces.length === 1
      ? pieces[0]
      : Body.create({ ...options, parts: pieces })
    : Bodies.rectangle(0, 0, shape.width, shape.height, {
        ...options,
        chamfer: { radius: 2 },
      });
  Body.setMass(body, shape.mass);
  if (shape.ballast) {
    // One rectangular hull, with actual uneven contents inside. No sideways forces.
    const { split, fraction } = shape.ballast;
    const leftWidth = split + shape.width / 2,
      rightWidth = shape.width / 2 - split;
    const leftX = -shape.width / 2 + leftWidth / 2,
      rightX = split + rightWidth / 2;
    const centreX = leftX * (1 - fraction) + rightX * fraction;
    const moment = (width, x) =>
      (width * width + shape.height * shape.height) / 12 + (x - centreX) ** 2;
    const weightedMoment =
      (1 - fraction) * moment(leftWidth, leftX) + fraction * moment(rightWidth, rightX);
    const uniformMoment = (shape.width ** 2 + shape.height ** 2) / 12;
    Body.setCentre(body, { x: centreX, y: 0 });
    // Keep Matter's existing inertia scale; only change the mass distribution.
    Body.setInertia(body, (body.inertia * weightedMoment) / uniformMoment);
  }
  const offset = { x: -body.position.x, y: -body.position.y };
  body.plugin.artOffset = offset;
  Body.setAngle(body, angle);
  const c = Math.cos(angle),
    s = Math.sin(angle);
  Body.setPosition(body, {
    x: x - offset.x * c + offset.y * s,
    y: y - offset.x * s - offset.y * c,
  });
  return body;
}

// First contact during a vertical fall against the actual tilted parcel surfaces.
// Use each real convex part, so a stool can straddle a small parcel through its open legs.
function firstContact(moving, obstacle) {
  let enter = -Infinity,
    exit = Infinity;
  for (const polygon of [moving, obstacle])
    for (let i = 0; i < polygon.length; i++) {
      const a = polygon[i],
        b = polygon[(i + 1) % polygon.length];
      const nx = -(b.y - a.y),
        ny = b.x - a.x;
      const projection = (vertices) => vertices.map((v) => v.x * nx + v.y * ny);
      const p = projection(moving),
        q = projection(obstacle);
      const low = Math.min(...q) - Math.max(...p),
        high = Math.max(...q) - Math.min(...p);
      if (Math.abs(ny) < 1e-8) {
        if (low >= -1e-7 || high <= 1e-7) return Infinity;
        continue;
      }
      const t1 = low / ny,
        t2 = high / ny;
      enter = Math.max(enter, Math.min(t1, t2));
      exit = Math.min(exit, Math.max(t1, t2));
      if (enter > exit) return Infinity;
    }
  return enter;
}
export function landingHeight(shape, x, angle, obstacles) {
  const c = Math.cos(angle),
    s = Math.sin(angle);
  const polygons = localPolygons(shape).map((vertices) =>
    vertices.map(({ x: px, y: py }) => ({ x: x + px * c - py * s, y: px * s + py * c })),
  );
  let landing = Infinity;
  for (const vertices of polygons)
    for (const obstacle of obstacles)
      landing = Math.min(landing, firstContact(vertices, obstacle.vertices));
  return landing;
}
