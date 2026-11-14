import { Point3 } from './config';
import { BlockShape } from './BlockGeometry';
import { SHAPE_SOLUTIONS } from './ShapeSolutions';

export type BlockKind = 'wood' | 'mint' | 'coral' | 'gold';
export interface BlockSpec {
  id: string;
  position: Point3;
  size: Point3;
  kind: BlockKind;
  mass: number;
  shape?: BlockShape;
  protected?: boolean;
}
export interface LevelSpec {
  id: string;
  title: string;
  subtitle: string;
  hint: string;
  approachPrompt?: string;
  blocks: readonly BlockSpec[];
  chapter: number;
  difficulty: '轻松' | '进阶' | '挑战' | '高手' | '大师';
  ammo: number;
  rank: number;
  role: string;
  mechanic: string;
  mission: 'all' | 'coral' | 'mint' | 'protect';
  parShots: number;
  parTime: number;
  /** Reproducible baseline solution; these are world-space aim points, not forced outcomes. */
  solution: readonly Point3[];
}

function b(
  id: string,
  x: number,
  y: number,
  w = 0.72,
  h = 0.72,
  kind: BlockKind = 'wood',
  z = 0,
  d = 0.72,
): BlockSpec {
  return { id, position: [x, y, z], size: [w, h, d], kind, mass: Math.max(0.3, w * h * d * 1.8) };
}

const ORIGINAL: readonly Omit<
  LevelSpec,
  | 'chapter'
  | 'difficulty'
  | 'mission'
  | 'parShots'
  | 'parTime'
  | 'ammo'
  | 'rank'
  | 'role'
  | 'mechanic'
>[] = [
  {
    id: 'first-crack',
    title: '支点',
    subtitle: '找到让整座塔倾倒的那一点',
    hint: '试着瞄准底部的薄荷色支柱',
    blocks: [
      b('stem', 0, 0.65, 0.62, 1.3, 'mint'),
      b('beam', 0, 1.49, 3.2, 0.38, 'gold'),
      ...[-1.02, 0, 1.02].map((x, i) => b(`row-${i}`, x, 2.155, 0.95, 0.95)),
      ...[-0.51, 0.51].map((x, i) => b(`top-${i}`, x, 3.105, 0.95, 0.95, 'coral')),
      b('crown', 0, 4.055, 0.95, 0.95, 'mint'),
    ],
    solution: [
      [0.18, 0.55, 0],
      [0, 0.45, 0],
    ],
  },
  {
    id: 'big-head',
    title: '失衡',
    subtitle: '两条腿，撑着一个大脑袋',
    hint: '从一侧下手，让重心离开支撑',
    blocks: [
      b('left-leg', -1.1, 0.75, 0.5, 1.5, 'mint'),
      b('right-leg', 1.1, 0.75, 0.5, 1.5, 'mint'),
      b('chin', 0, 1.7, 3.4, 0.4, 'gold'),
      ...[-1.1, 0, 1.1].flatMap((x, i) => [
        b(`face-${i}`, x, 2.26, 0.9, 0.72, 'coral'),
        b(`hair-${i}`, x, 2.98, 0.9, 0.72),
      ]),
    ],
    solution: [
      [-1.1, 0.65, 0],
      [1.1, 0.65, 0],
      [0, 0.35, 0],
    ],
  },
  {
    id: 'cargo-bridge',
    title: '断桥',
    subtitle: '让桥面，带走桥上的一切',
    hint: '打掉一端支撑，观察桥面的倾斜',
    blocks: [
      b('pier-left', -1.65, 0.6, 0.6, 1.2, 'mint'),
      b('pier-right', 1.65, 0.6, 0.6, 1.2, 'mint'),
      b('deck', 0, 1.38, 4.2, 0.36, 'gold'),
      ...[-1.5, -0.5, 0.5, 1.5].flatMap((x, i) => [
        b(`cargo-${i}`, x, 1.94, 0.75, 0.76),
        b(`upper-${i}`, x, 2.7, 0.75, 0.76, 'coral'),
      ]),
    ],
    solution: [
      [-1.65, 0.5, 0],
      [1.65, 0.5, 0],
      [0, 0.25, 0],
    ],
  },
  {
    id: 'chain-reaction',
    title: '连锁',
    subtitle: '一块倒下，下一块会发生什么',
    hint: '击打高处和侧边，让长条发生旋转',
    blocks: [
      ...[-2.8, -1.4, 0, 1.4, 2.8].map((x, i) =>
        b(`domino-${i}`, x, 1.15, 0.46, 2.3, i % 2 ? 'coral' : 'mint', 0, 0.66),
      ),
      b('link-left', -2.1, 2.46, 2.05, 0.32, 'gold'),
      b('link-right', 2.1, 2.46, 2.05, 0.32, 'gold'),
      b('center', 0, 2.66, 0.8, 0.72),
    ],
    solution: [
      [-2.65, 1.7, 0],
      [2.65, 1.7, 0],
      [0.15, 1.4, 0],
    ],
  },
  {
    id: 'through-the-gate',
    title: '破局',
    subtitle: '外框之内，还有真正的支点',
    hint: '从门框中间瞄准后方支柱',
    blocks: [
      b('gate-left', -1.8, 1.05, 0.55, 2.1, 'coral', 0.35, 0.6),
      b('gate-right', 1.8, 1.05, 0.55, 2.1, 'coral', 0.35, 0.6),
      b('gate-lintel', 0, 2.28, 4.2, 0.36, 'gold', 0.35, 0.6),
      b('inner-stem', 0, 0.65, 0.6, 1.3, 'mint', -0.35, 0.6),
      b('inner-deck', 0, 1.48, 2.4, 0.36, 'gold', -0.35, 0.6),
      ...[-0.8, 0, 0.8].map((x, i) => b(`inner-${i}`, x, 1.96, 0.62, 0.6, 'wood', -0.35, 0.6)),
      ...[-1.4, -0.7, 0, 0.7, 1.4].map((x, i) =>
        b(`roof-${i}`, x, 2.82, 0.64, 0.72, 'wood', 0.35, 0.6),
      ),
    ],
    solution: [
      [0.15, 0.6, -0.35],
      [-1.8, 0.7, 0.35],
      [1.8, 0.7, 0.35],
      [0, 0.3, 0],
    ],
  },
];

export const CHAPTER_SIZE = 9;
export const CHAPTERS = [
  { title: '迎宾集市', subtitle: '支点、倾斜与目标识别', reward: '迎宾灯串', color: '#2D7568' },
  { title: '玩具工坊', subtitle: '多塔与礼物保护', reward: '旋转木马', color: '#A8513D' },
  { title: '彩糖街道', subtitle: '颜色目标与取舍', reward: '糖果招牌', color: '#A65B52' },
  { title: '木桥码头', subtitle: '桥面与双端支撑', reward: '码头风灯', color: '#427B86' },
  { title: '平衡剧场', subtitle: '偏载与高低重心', reward: '剧场金星', color: '#896342' },
  { title: '秘密橱窗', subtitle: '前后层次与射击窗口', reward: '橱窗彩灯', color: '#557A70' },
  { title: '礼物邮局', subtitle: '避开礼物，拆除两翼', reward: '礼物邮戳', color: '#A45C45' },
  { title: '云端积木', subtitle: '高塔与阶梯组合', reward: '热气球灯', color: '#52788E' },
  { title: '双层舞台', subtitle: '上下层支撑传递', reward: '舞台灯环', color: '#8B647F' },
  { title: '黄铜工场', subtitle: '重块与支点选择', reward: '黄铜风车', color: '#967238' },
  { title: '星灯庆典', subtitle: '全机制组合考验', reward: '星光摩天轮', color: '#3F6471' },
] as const;
export function chapterLevels(chapter: number): readonly LevelSpec[] {
  return LEVELS.filter((level) => level.chapter === chapter);
}
export function chapterStarGoal(chapter: number): number {
  return chapterLevels(chapter).length * 2;
}
const ROLES = ['入门', '练习', '练习', '变化', '挑战', '缓冲', '组合', '进阶', '章末考验'];
export function objectiveBlocks(level: LevelSpec): readonly BlockSpec[] {
  return level.blocks.filter((block) =>
    level.mission === 'protect'
      ? !block.protected
      : level.mission === 'coral' || level.mission === 'mint'
        ? block.kind === level.mission
        : true,
  );
}
export function missionText(level: LevelSpec): string {
  const count = objectiveBlocks(level).length;
  return level.mission === 'coral'
    ? `收集 ${count} 块红色积木`
    : level.mission === 'mint'
      ? `收集 ${count} 块薄荷积木`
      : level.mission === 'protect'
        ? '清空目标，保住蓝色礼物'
        : '击落全部积木';
}
function tower(
  prefix: string,
  x: number,
  floors: number,
  kind: BlockKind = 'wood',
  z = 0,
): BlockSpec[] {
  return Array.from({ length: floors }, (_, i) =>
    b(`${prefix}-${i}`, x, 0.4 + i * 0.8, 0.78, 0.8, i % 2 ? 'coral' : kind, z, 0.65),
  );
}
function arch(prefix: string, x: number, height: number, span: number, z = 0): BlockSpec[] {
  return [
    b(`${prefix}-l`, x - span / 2, height / 2, 0.48, height, 'mint', z, 0.64),
    b(`${prefix}-r`, x + span / 2, height / 2, 0.48, height, 'mint', z, 0.64),
    b(`${prefix}-beam`, x, height + 0.18, span + 0.7, 0.36, 'gold', z, 0.64),
    ...[-0.55, 0.55].map((dx, i) =>
      b(`${prefix}-gift-${i}`, x + dx, height + 0.73, 0.72, 0.74, 'coral', z, 0.64),
    ),
  ];
}
function gift(x: number, z = 0): BlockSpec {
  return { ...b('protected-gift', x, 0.48, 0.82, 0.96, 'mint', z, 0.72), protected: true };
}
function make(
  id: string,
  title: string,
  blocks: BlockSpec[],
  solution: Point3[],
  mission: LevelSpec['mission'],
  chapter: number,
  shots: number,
  seconds: number,
  hint: string,
): LevelSpec {
  return {
    ammo: 48,
    rank: 2,
    role: '练习',
    mechanic: hint,
    id,
    title,
    blocks,
    solution,
    mission,
    chapter,
    parShots: shots,
    parTime: seconds,
    hint,
    subtitle: hint,
    difficulty: chapter === 0 ? '进阶' : chapter === 1 ? '进阶' : '挑战',
  };
}
const INTRO_LEVELS: readonly LevelSpec[] = [
  ...ORIGINAL.slice(0, 3).map((level, i) => ({
    ...level,
    ammo: 60,
    rank: 1,
    role: '入门',
    mechanic: '寻找支点',
    chapter: 0,
    difficulty: '轻松' as const,
    mission: 'all' as const,
    parShots: [18, 24, 30][i],
    parTime: 60,
  })),
  {
    ...make(
      'red-ticket',
      '红色入场券',
      [
        { ...b('left-support', -1.26, 0.5, 0.72, 1, 'mint', 0, 0.86), mass: 2 },
        { ...b('right-support', 1.26, 0.5, 0.72, 1, 'mint', 0, 0.86), mass: 2 },
        b('beam', 0, 1.2, 3.8, 0.4, 'gold'),
        { ...b('red-left', -1.15, 1.875, 1.22, 0.95, 'coral', 0, 0.62), mass: 0.7 },
        { ...b('red-right', 1.15, 1.875, 1.22, 0.95, 'coral', 0, 0.62), mass: 0.7 },
      ],
      [[0, 1.2, 0.06]],
      'coral',
      0,
      2,
      35,
      '借桥架一炮带走两块红积木，或逐个点落并保留桥架',
    ),
    approachPrompt: '能借桥架一炮收齐？能留着桥架收齐？',
  },
  make(
    'mint-stamps',
    '薄荷印章',
    [...tower('a', -2, 2, 'mint'), ...tower('b', 0, 4, 'mint'), ...tower('c', 2, 2, 'mint')],
    [
      [-2, 0.4, 0],
      [0, 0.4, 0],
      [2, 0.4, 0],
    ],
    'mint',
    0,
    12,
    40,
    '先找每座小塔的薄荷色支点',
  ),
  {
    ...ORIGINAL[3],
    ammo: 48,
    rank: 2,
    role: '练习',
    mechanic: '连锁支撑',
    chapter: 0,
    difficulty: '进阶',
    mission: 'all',
    parShots: 12,
    parTime: 35,
    title: '集市连锁',
  },
  make(
    'twin-booths',
    '双子摊位',
    [...arch('a', -1.8, 1.2, 1.5), ...arch('b', 1.8, 1.8, 1.5)],
    [
      [-2.55, 0.6, 0],
      [-1.05, 0.6, 0],
      [1.05, 0.8, 0],
      [2.55, 0.8, 0],
    ],
    'all',
    1,
    14,
    40,
    '高矮摊位，分别找准承重点',
  ),
  make(
    'guard-the-gift',
    '镇摊礼物',
    [...tower('a', -2, 3), gift(0), ...tower('b', 2, 3)],
    [
      [-2, 0.4, 0],
      [2, 0.4, 0],
    ],
    'protect',
    1,
    12,
    40,
    '蓝色礼物要留在台上，瞄准两侧',
  ),
  {
    ...ORIGINAL[4],
    ammo: 48,
    rank: 2,
    role: '练习',
    mechanic: '前后遮挡',
    chapter: 1,
    difficulty: '进阶',
    mission: 'all',
    parShots: 16,
    parTime: 45,
    title: '穿过小门',
  },
  make(
    'red-rooftops',
    '红色屋顶',
    [...arch('a', -1.8, 1.4, 1.6), ...arch('b', 1.8, 1.4, 1.6)],
    [
      [-2.6, 0.6, 0],
      [1, 0.6, 0],
    ],
    'coral',
    1,
    10,
    30,
    '只收屋顶上的红积木，试试让屋顶滑落',
  ),
  make(
    'workshop-shelves',
    '工坊货架',
    [
      b('foot-l', -1.5, 0.6, 0.5, 1.2, 'mint'),
      b('foot-r', 1.5, 0.6, 0.5, 1.2, 'mint'),
      b('shelf-low', 0, 1.38, 3.8, 0.36, 'gold'),
      b('post-l', -1.3, 2.11, 0.5, 1.1, 'coral'),
      b('post-r', 1.3, 2.11, 0.5, 1.1, 'coral'),
      b('shelf-high', 0, 2.84, 3.5, 0.36, 'gold'),
      ...[-1, 0, 1].map((x, i) => b(`box-${i}`, x, 3.4, 0.72, 0.76)),
    ],
    [
      [-1.5, 0.6, 0],
      [1.5, 0.6, 0],
      [0, 0.4, 0],
      [-2.729, 0.38, -0.134],
    ],
    'all',
    1,
    12,
    40,
    '双层横梁，一层失衡会带动另一层',
  ),
  make(
    'workshop-finale',
    '工坊谢幕',
    [gift(0), ...arch('a', -2, 1.5, 1.35), ...arch('b', 2, 1.5, 1.35)],
    [
      [-2.675, 0.5, 0],
      [-1.325, 0.5, 0],
      [1.325, 0.5, 0],
      [2.675, 0.5, 0],
    ],
    'protect',
    1,
    16,
    45,
    '左右拆台，守住中央的镇摊礼物',
  ),
  make(
    'festival-stair',
    '庆典阶梯',
    [...tower('a', -2.4, 2), ...tower('b', -0.8, 3), ...tower('c', 0.8, 4), ...tower('d', 2.4, 5)],
    [
      [-2.4, 0.4, 0],
      [-0.8, 0.4, 0],
      [0.8, 0.4, 0],
      [2.4, 0.4, 0],
      [1, 0.4, -0.138],
    ],
    'all',
    2,
    14,
    40,
    '从高到低，试着让倒下的积木帮忙',
  ),
  make(
    'hidden-mint',
    '藏起来的印章',
    [
      ...arch('front', 0, 2.5, 3.9, 0.32),
      ...tower('back-l', -0.65, 3, 'mint', -0.32),
      ...tower('back-r', 0.65, 3, 'mint', -0.32),
    ],
    [
      [-1.95, 0.6, 0.32],
      [1.95, 0.6, 0.32],
      [-0.65, 0.4, -0.32],
      [0.65, 0.4, -0.32],
    ],
    'mint',
    2,
    12,
    40,
    '前后两排，先打开视野再收薄荷积木',
  ),
  make(
    'lantern-bridges',
    '灯桥相连',
    [
      ...[-2.7, -0.9, 0.9, 2.7].map((x, i) => b(`post-${i}`, x, 0.9, 0.45, 1.8, 'mint')),
      ...[-1.8, 0, 1.8].map((x, i) => b(`bridge-${i}`, x, 1.96, 1.78, 0.32, 'gold')),
      ...[-2.6, -1.3, 0, 1.3, 2.6].map((x, i) => b(`lantern-${i}`, x, 2.5, 0.65, 0.76, 'coral')),
    ],
    [
      [-2.7, 0.7, 0],
      [-0.9, 0.7, 0],
      [0.9, 0.7, 0],
      [2.7, 0.7, 0],
    ],
    'coral',
    2,
    12,
    35,
    '桥上的红灯笼都要收齐，支柱可以留下',
  ),
  make(
    'precious-pair',
    '礼物与高塔',
    [gift(-0.25), ...tower('a', -2.5, 4), ...tower('b', 1.6, 5), ...tower('c', 3, 2)],
    [
      [-2.5, 0.4, 0],
      [1.6, 0.4, 0],
      [3, 0.4, 0],
      [-2.729, 0.325, -0.347],
      [1.831, 0.325, 0.097],
    ],
    'protect',
    2,
    15,
    40,
    '先拆远离礼物的一侧，留意倒塌方向',
  ),
  make(
    'star-castle',
    '星星城堡',
    [
      ...arch('castle', 0, 1.5, 3.6),
      b('roof', 0, 2.78, 2.7, 0.36, 'gold'),
      ...[-0.9, 0, 0.9].map((x, i) => b(`crown-${i}`, x, 3.36, 0.72, 0.8, 'mint')),
      b('star', 0, 4.12, 0.64, 0.72, 'coral'),
    ],
    [
      [-1.8, 0.65, 0],
      [1.8, 0.65, 0],
      [0, 0.4, 0],
      [-1.75, 0.36, 0.015],
    ],
    'all',
    2,
    14,
    40,
    '多层城堡，别被高处的星星分散注意',
  ),
  make(
    'grand-opening',
    '星灯开幕',
    [
      ...arch('a', -2, 1.3, 1.25),
      ...arch('b', 2, 1.9, 1.25),
      ...tower('center', 0, 5, 'mint', -0.2),
    ],
    [
      [-2.625, 0.6, 0],
      [-1.375, 0.6, 0],
      [0, 0.4, -0.2],
      [1.375, 0.8, 0],
      [2.625, 0.8, 0],
      [0.208, 0.325, 0.014],
    ],
    'all',
    2,
    18,
    50,
    '三座结构，完成最后的开幕礼炮',
  ),
];

const REFERENCE_FINISHES: Record<string, readonly Point3[]> = {
  'park-020': [
    [-1.4386655536770767, 0.40279872770530367, -0.13190828708078642],
    [-0.008017993725814809, 0.40279876153840555, -0.14459365443227265],
  ],
  'park-021': [[-1.5650309387377677, 0.4055982309471668, 0.00026748685284096554]],
  'park-024': [[-1.4097623488136077, 0.3249984210334716, 0.21609340639035637]],
  'park-026': [
    [-1.4308490485491798, 0.41959864403945074, -0.04398998628250719],
    [0.031103569500134397, 0.4195981687170903, -0.10590928650443195],
  ],
  'park-027': [[-2.251397385513425, 1.339750222583964, 0.14722262558092883]],
  'park-033': [[-1.3889418155695015, 0.38294855580809894, -0.18730917590762167]],
  'park-034': [[1.0463674439192545, 0.3199986679199417, -0.20037571598511697]],
  'park-036': [[0.8858601111996589, 0.31999861101517346, -0.2821344982010488]],
  'park-038': [
    [-2.274108738323775, 0.3323091864344686, -0.1693513161361398],
    [-1.3734296933884709, 0.332309307108406, -0.24856047901131684],
  ],
  'park-039': [
    [-3.60597849259736, 0.3050389112576066, -0.017601583808929514],
    [2.550890094060848, 0.3050388620256691, -0.20254119393374542],
  ],
  'park-040': [
    [-3.104507502431746, 0.33692896137556105, -0.012961091537800963],
    [-2.225202098136745, 0.3369291690332856, -0.16225214944362681],
    [-1.4234031416229216, 0.3369288154160704, -0.0035626366280829187],
  ],
  'park-041': [
    [-2.948677477668203, 0.359998943825395, 0.09618838986209559],
    [3.6756714798846897, 0.30503898301421944, 0.09726997923773761],
  ],
  'park-044': [
    [-3.6972245642660693, 0.30503899415924307, 0.20407547521671685],
    [-2.2501142098061, 0.3599986509623461, -0.2177398184121496],
  ],
  'park-045': [[-2.4141929315162387, 0.30503912557115537, -0.0653112375871526]],
  'park-049': [[-1.676611861636442, 0.3249562644446389, -0.3606793073159152]],
  'park-064': [[1.3742903591385445, 0.3249985549733218, 0.2703257572276321]],
  'park-065': [
    [-1.532645108733976, 0.40279876559050654, -0.15517782803884256],
    [0.022725679379142213, 0.40279884933709453, -0.15060440419984286],
    [2.0699138287902845, 0.32499852547119384, -0.2619516667507767],
  ],
  'park-066': [
    [-2.0493730081780033, 0.32499869814271953, 0.05982865076626766],
    [-0.005586944479023923, 0.40551134687165163, -0.03802304185160623],
  ],
  'park-067': [
    [-3.404602186739532, 0.32499832067641443, -0.3518579776367424],
    [-1.7567788540102884, 0.4083985003637601, 0.19531233449117003],
  ],
  'park-069': [[1.4944811512608895, 0.3249984870569473, 0.21270858050907146]],
  'park-070': [
    [-2.3361541099471177, 0.3249987728121516, -0.21294711066821698],
    [0.0013470373027709048, 0.4167013639443823, 0.10484553715310559],
  ],
  'park-071': [[-1.8563944006072524, 0.49589711033174944, 0.11528681528547581]],
  'park-072': [[-0.42471636913592165, 0.37439881382643164, 0.2855018657887787]],
  'park-075': [
    [0.526587574262048, 0.23799868616410505, -0.13118242926681034],
    [3.2961776357861865, 0.40559889849012204, 0.12950256029626017],
  ],
  'park-080': [[-1.7811727819092271, 0.33319917314187414, -0.03128041655039845]],
  'park-081': [[2.703376593474757, 0.32498716767926, -0.3612698281536659]],
  'park-083': [[-1.7712195774988473, 0.3398382887557769, -0.042871854418490736]],
  'park-086': [[-1.1144583351839323, 0.3398378985417043, -0.1123861359557597]],
  'park-089': [[-2.5992296843716503, 0.3249984528940908, 0.20314508252041433]],
  'park-090': [
    [0.08315197607967724, 0.22655880476735285, -0.37516196102170135],
    [-1.1369132703827292, 0.3199983264986488, 0.1315551280196753],
  ],
  'park-094': [[-1.53795566554841, 0.3249985854333218, -0.279710966619377]],
  'park-095': [[1.2874918226462122, 0.1850388137826891, 0.1360615111090521]],
  'park-096': [[1.4983231138779287, 0.3249985241007603, 0.20972937696259217]],
  'park-097': [[0.392847048580107, 0.23399839151202348, 0.06725232647199217]],
  'park-098': [[-2.564992472624732, 0.3249984658699963, 0.21987593447813125]],
  'park-099': [[0.015368027834609924, 0.42229365342490055, 0.27075761532704923]],
};

/** Authored chapter recipes: deterministic geometry, never random runtime difficulty. */
function campaignStage(chapter: number, slot: number): LevelSpec {
  const rank = Math.min(5, 2 + Math.floor((chapter - 2) / 2) + (slot === 8 ? 1 : 0));
  const light = slot === 0 || slot === 5;
  const tier = light ? 0 : slot === 8 ? 3 : (slot % 3) + 1;
  const blocks: BlockSpec[] = [],
    solution: Point3[] = [];
  let mission: LevelSpec['mission'] = 'all';
  const style = chapter === 10 ? [2, 3, 4, 5, 6, 7, 8, 9, 10][slot] : chapter;
  const addTower = (key: string, x: number, floors: number, z = 0, kind: BlockKind = 'wood') => {
    blocks.push(...tower(key, x, floors, kind, z));
    solution.push([x, 0.36, z]);
  };
  const addArch = (key: string, x: number, height: number, span: number, z = 0) => {
    blocks.push(...arch(key, x, height, span, z));
    solution.push([x - span / 2, height * 0.35, z], [x + span / 2, height * 0.35, z]);
  };
  const addPedestal = (key: string, x: number, height: number, width: number, offset: number) => {
    blocks.push(b(key + '-foot', x, height / 2, 0.62, height, 'mint'));
    blocks.push(b(key + '-deck', x + offset, height + 0.16, width, 0.32, 'gold'));
    const count = Math.floor(width / 0.65);
    for (let i = 0; i < count; i++)
      blocks.push(
        b(
          key + '-load-' + i,
          x + offset + (i - (count - 1) / 2) * 0.65,
          height + 0.65,
          0.62,
          0.66,
          'coral',
        ),
      );
    solution.push([x, height * 0.35, 0]);
  };
  switch (style) {
    case 2: {
      // Colour collection; the non-target wood is a deliberate distraction.
      mission = slot % 2 ? 'mint' : 'coral';
      const n = light ? 2 : 3 + (slot === 8 ? 1 : 0);
      for (let i = 0; i < n; i++)
        addTower(
          'sweet-' + i,
          (i - (n - 1) / 2) * (n === 4 ? 1.55 : 2),
          2 + ((i + slot) % 3) + (tier === 3 ? 1 : 0),
          0,
          'mint',
        );
      break;
    }
    case 3: {
      if (light) addArch('bridge', 0, 1.1 + slot * 0.04, 2.2);
      else {
        addArch('left', -1.9, 1.1 + tier * 0.2, 1.2);
        addArch('right', 1.9, 1.3 + slot * 0.08, 1.2);
      }
      if (slot === 4 || slot === 7) mission = 'coral';
      break;
    }
    case 4: {
      const offset = (slot % 2 ? 1 : -1) * (0.06 + tier * 0.025);
      if (light) addPedestal('balance', 0, 1.2 + slot * 0.03, 2.1, offset);
      else {
        addPedestal('left', -1.9, 1.1 + tier * 0.18, 2.1, offset);
        addPedestal('right', 1.9, 1.6 + slot * 0.07, 2.1, -offset);
      }
      break;
    }
    case 5: {
      // Front arch opens a sightline onto an independent rear tower.
      addArch('window', 0, 2.2 + tier * 0.16, 3.6, 0.34);
      addTower('hidden', -0.45 + slot * 0.1, light ? 2 : 3, -0.34, 'mint');
      if (!light) addTower('side', slot % 2 ? -2.8 : 2.8, 2 + (slot % 2), -0.34);
      mission = slot % 3 === 1 ? 'coral' : slot % 3 === 2 ? 'mint' : 'all';
      break;
    }
    case 6: {
      mission = 'protect';
      const present = gift(((slot % 3) - 1) * 0.2);
      blocks.push(present);
      if (light) {
        addTower('left', -2.3, 2 + (slot % 2));
        addTower('right', 2.3, 2 + (slot % 2));
      } else {
        addArch('left', -2.2, 1.1 + tier * 0.16, 1);
        addArch('right', 2.2, 1.3 + slot * 0.06, 1);
      }
      break;
    }
    case 7: {
      const n = light ? 2 : 3 + (slot === 8 ? 1 : 0);
      for (let i = 0; i < n; i++)
        addTower('cloud-' + i, (i - (n - 1) / 2) * (n === 4 ? 1.6 : 2.1), 2 + ((i + slot) % 4));
      if (slot === 4 || slot === 7) mission = 'coral';
      break;
    }
    case 8: {
      const width = 3.8;
      blocks.push(
        b('lower-l', -1.5, 0.6, 0.5, 1.2, 'mint'),
        b('lower-r', 1.5, 0.6, 0.5, 1.2, 'mint'),
        b('lower-deck', 0, 1.38, width, 0.36, 'gold'),
      );
      blocks.push(
        b('upper-l', -1, 2.06, 0.48, 1, 'mint'),
        b('upper-r', 1, 2.06, 0.48, 1, 'mint'),
        b('upper-deck', 0, 2.74, 2.8, 0.36, 'gold'),
      );
      const n = light ? 2 : 3;
      for (let i = 0; i < n; i++)
        blocks.push(b('roof-' + i, (i - (n - 1) / 2) * 0.78, 3.28, 0.7, 0.72, 'coral'));
      if (!light) addTower('wing', slot % 2 ? -2.8 : 2.8, 2 + (slot % 3));
      // Upper supports first reduces lateral debris for the lower deck.
      solution.unshift([-1, 1.9, 0], [1, 1.9, 0], [-1.5, 0.4, 0], [1.5, 0.4, 0]);
      if (slot % 3 === 1) mission = 'coral';
      break;
    }
    case 9: {
      addArch('brass', 0, 1.3 + tier * 0.2, 2.4 + slot * 0.06);
      if (!light) {
        addTower('left', -2.8, 2 + (slot % 2));
        addTower('right', 2.8, 2 + ((slot + 1) % 2));
      }
      for (const block of blocks)
        if (block.kind === 'coral') {
          block.kind = 'gold';
          block.mass *= 1.6;
        }
      break;
    }
    default: {
      addArch('final-left', -2, 1.4, 1.2);
      addArch('final-right', 2, 1.8, 1.2);
      addTower('final-center', 0, 5, -0.2, 'mint');
    }
  }
  // Chapter scale and roof height distinguish reprises without changing contact topology.
  const sx = 1 - (chapter - 2) * 0.008;
  const sy = 1 + slot * 0.007;
  for (const block of blocks) {
    block.position = [block.position[0] * sx, block.position[1] * sy, block.position[2]];
    block.size = [block.size[0] * sx, block.size[1] * sy, block.size[2]];
    block.mass *= sx * sy;
  }
  for (let i = 0; i < solution.length; i++)
    solution[i] = [solution[i][0] * sx, solution[i][1] * sy, solution[i][2]];
  const base = make(
    `park-${String(chapter * 9 + slot + 1).padStart(3, '0')}`,
    `${['初访', '双响', '错落', '巧拆', '试炼', '小憩', '交错', '协奏', '谢幕'][slot]}·${CHAPTERS[chapter].title.slice(0, 2)}`,
    blocks,
    solution,
    mission,
    chapter,
    Math.max(12, solution.length * 4 + (light ? 8 : 2)),
    Math.max(45, solution.length * 7 + 20),
    CHAPTERS[chapter].subtitle,
  );
  return {
    ...base,
    solution: [...solution, ...(REFERENCE_FINISHES[base.id] || [])],
    parTime: Math.max(
      base.parTime,
      (solution.length + (REFERENCE_FINISHES[base.id]?.length || 0)) * 5 + 5,
    ),
    rank: light ? Math.max(1, rank - 1) : rank,
    difficulty: (['轻松', '进阶', '挑战', '高手', '大师'] as const)[
      (light ? Math.max(1, rank - 1) : rank) - 1
    ],
    role: ROLES[slot],
    mechanic: CHAPTERS[chapter].subtitle,
    ammo: Math.max(24, blocks.length * 2 + 12 + (light ? 8 : 0)),
  };
}
const BASE_LEVELS: readonly LevelSpec[] = [
  ...INTRO_LEVELS.map<LevelSpec>((level, i) => ({
    ...level,
    chapter: Math.floor(i / 9),
    rank: i < 3 ? 1 : i < 9 ? 2 : 3,
    difficulty: i < 3 ? '轻松' : i < 9 ? '进阶' : '挑战',
    role: i < 3 ? '入门' : ROLES[i % 9],
    mechanic: level.hint,
    ammo: i < 3 ? [60, 60, 72][i] : Math.max(32, level.blocks.length * 3 + 12),
  })),
  ...Array.from({ length: 81 }, (_, i) => campaignStage(2 + Math.floor(i / 9), i % 9)),
];

/** Introduce silhouettes in the opening levels, then reprise them on unloaded tower tops. */
function withToyShapes(level: LevelSpec, index: number): LevelSpec {
  const blocks = level.blocks.map((block, i): BlockSpec => {
    if (block.protected) return { ...block, shape: 'box' };
    const top = block.position[1] + block.size[1] / 2;
    const supportsAnother = level.blocks.some(
      (other) =>
        other !== block &&
        Math.abs(other.position[1] - other.size[1] / 2 - top) < 0.05 &&
        Math.abs(other.position[0] - block.position[0]) <
          (other.size[0] + block.size[0]) / 2 - 0.04 &&
        Math.abs(other.position[2] - block.position[2]) <
          (other.size[2] + block.size[2]) / 2 - 0.04,
    );
    let shape: BlockShape = 'box';
    if (index < 3 && /stem|leg|pier/.test(block.id)) shape = 'cylinder';
    if (!supportsAnother && level.mission !== 'protect' && block.kind !== 'gold') {
      if ((index < 3 || index % 3 === 0) && block.size[0] < 1.2)
        shape = i % 2 ? 'roof' : 'cylinder';
    }
    return { ...block, shape };
  });
  const shaped = (block: BlockSpec, shape: BlockShape): BlockSpec => ({ ...block, shape });
  if (index === 6)
    return {
      ...level,
      blocks: [
        shaped(b('arch-left', -1.8, 0.7, 1.65, 1.4, 'mint', 0, 0.8), 'arch'),
        shaped(b('arch-right', 1.8, 0.9, 1.65, 1.8, 'coral', 0, 0.8), 'arch'),
        shaped(b('center-pillar', 0, 0.65, 0.75, 1.3, 'gold', 0, 0.75), 'cylinder'),
        b('center-cube', 0, 1.66, 0.72, 0.72, 'wood', 0, 0.72),
      ],
      solution: [
        [-2.4, 0.35, 0],
        [2.4, 0.4, 0],
        [0, 0.4, 0],
      ],
      hint: '拱洞可以穿过，试着击打两侧拱脚',
      mechanic: '弧形拱门与圆柱支点',
    };
  if (index === 27)
    return {
      ...level,
      blocks: [
        shaped(b('bridge-arch', 0, 0.8, 2.5, 1.6, 'mint', 0, 0.85), 'arch'),
        ...[-2.3, 2.3].flatMap((x, i) => [
          b(`pier-${i}`, x, 0.5, 0.8, 1, 'wood', 0, 0.8),
          shaped(b(`roof-${i}`, x, 1.3, 0.9, 0.6, 'coral', 0, 0.8), 'roof'),
        ]),
      ],
      solution: [
        [-1, 0.35, 0],
        [-2.3, 0.4, 0],
        [2.3, 0.4, 0],
      ],
      hint: '先拆拱脚，再推倒两边的屋顶',
      mechanic: '拱门与三角屋顶',
    };
  if (index === 45)
    return {
      ...level,
      blocks: [
        shaped(b('window-arch', 0, 1.2, 2.8, 2.4, 'gold', 0.45, 0.6), 'arch'),
        shaped(b('hidden-column', 0, 0.55, 0.8, 1.1, 'mint', -0.4, 0.8), 'cylinder'),
        ...[-2.3, 2.3].map((x, i) => b(`side-cube-${i}`, x, 0.4, 0.8, 0.8, 'wood', 0, 0.8)),
      ],
      solution: [
        [0, 0.5, -0.4],
        [-1.1, 0.4, 0.45],
        [-2.3, 0.35, 0],
        [2.3, 0.35, 0],
      ],
      hint: '从拱洞中射向后面的圆柱，再拆除拱门',
      mechanic: '真实拱洞与前后层次',
      parShots: 18,
      parTime: 60,
    };
  return { ...level, blocks };
}
export const LEVELS: readonly LevelSpec[] = BASE_LEVELS.map(withToyShapes).map((level) => ({
  ...level,
  solution: [...level.solution, ...(SHAPE_SOLUTIONS[level.id] || [])],
}));

export function validateLevels(levels: readonly LevelSpec[]): void {
  const ids = new Set<string>();
  for (const level of levels) {
    if (ids.has(level.id)) throw new Error(`Duplicate level: ${level.id}`);
    ids.add(level.id);
    if (!level.blocks.length) throw new Error(`Invalid level: ${level.id}`);
    if (
      !objectiveBlocks(level).length ||
      !Number.isInteger(level.chapter) ||
      level.chapter < 0 ||
      level.chapter >= CHAPTERS.length ||
      !Number.isInteger(level.ammo) ||
      level.ammo < level.parShots ||
      level.rank < 1 ||
      level.rank > 5 ||
      level.parShots <= 0 ||
      level.parTime <= 0
    )
      throw new Error(`Invalid mission: ${level.id}`);
    const blockIds = new Set<string>();
    for (const block of level.blocks) {
      if (
        blockIds.has(block.id) ||
        ![...block.position, ...block.size, block.mass].every(Number.isFinite) ||
        block.size.some((v) => v <= 0) ||
        block.mass <= 0 ||
        (block.shape !== undefined && !['box', 'cylinder', 'arch', 'roof'].includes(block.shape))
      )
        throw new Error(`Invalid block: ${level.id}/${block.id}`);
      blockIds.add(block.id);
      if (block.position[1] - block.size[1] / 2 < -0.001)
        throw new Error(`Block below platform: ${block.id}`);
    }
  }
}
