import { SHAPES } from './shapes.mjs';

const byId = new Map(SHAPES.map((shape) => [shape.id, shape]));
export const freight = (id) => byId.get(id);

const profiles = {
  trolley: {
    style: '窄板平衡',
    intro: '窄板平衡 · 居中叠稳',
    safe: ['square', 'flat', 'long'],
    specials: ['pot'],
    advanced: ['pot', 'long'],
    pace: [null, null, 'special', null, null, null],
    begins: 4,
  },
  flatbed: {
    style: '两侧铺装',
    intro: '宽板铺底 · 留出两侧支撑',
    safe: ['square', 'flat', 'long', 'small'],
    specials: ['stool', 'pot', 'basket'],
    advanced: ['stool', 'pot', 'long'],
    pace: ['special', null, 'special', null, 'special'],
    begins: 2,
  },
  tricycle: {
    style: '利用挡边',
    intro: '利用挡边 · 轻件穿插',
    safe: ['square', 'flat', 'long', 'small'],
    specials: ['foam', 'basket', 'stool', 'pot'],
    advanced: ['tall', 'stool', 'basket', 'pot'],
    pace: ['special', 'special', null, 'special', null],
    begins: 2,
  },
  shortbed: {
    style: '分散重货',
    intro: '长货台 · 分开摆放重货',
    safe: ['square', 'flat', 'long', 'small', 'foam', 'tall'],
    specials: ['heavy', 'toolbox', 'ballast', 'ballast', 'pot', 'basket'],
    advanced: ['ballast', 'toolbox', 'heavy', 'long'],
    opening: ['basket', 'pot'],
    late: ['fridge', 'gramophone'],
    pace: ['special', null, 'special', 'late', 'special', null],
    begins: 2,
  },
};

export function loadingProfile(vehicle) {
  return profiles[vehicle.id];
}

const classicFreeV2 = {
  ...profiles.trolley,
  specials: ['pot', 'basket'],
  advanced: ['pot', 'basket', 'long'],
  pace: ['special', null, 'special', null, null, 'special'],
};

export function expandedSupply(vehicle, seed, shuffle, saferDraw, random, version = 1) {
  const profile = version === 2 && vehicle.id === 'trolley' ? classicFreeV2 : loadingProfile(vehicle);
  const safe = profile.safe.map(freight);
  const specials = profile.specials.map(freight);
  const palettes = {
    special: specials,
    advanced: profile.advanced.map(freight),
    opening: (profile.opening ?? profile.specials).map(freight),
    late: (profile.late ?? []).map(freight),
  };
  let previous = null;
  const bags = {};

  function freightLane(round) {
    const index = round - profile.begins + (seed % profile.pace.length);
    const base = profile.pace[index % profile.pace.length];
    if (round < 4) return base && 'opening';
    if (round < 10) return base;
    // Slots alternate between vehicle staples and its more demanding options.
    // Even in long runs one of the two offers always remains a familiar shape.
    if (round >= 15 && profile.late && round % 6 === 5) return 'late';
    return base === 'special' && (round >= 15 || index % 2 === 0) ? 'advanced' : base;
  }
  return {
    pool: [...new Set([...safe, ...Object.values(palettes).flat()])],
    pair(round, drawSafe) {
      if (round < profile.begins) return drawSafe();
      const lane = freightLane(round);
      if (!lane) return drawSafe();
      if (!bags[lane]?.length) bags[lane] = shuffle(palettes[lane]);
      const index = bags[lane].findIndex((shape) => shape !== previous);
      const special = bags[lane].splice(Math.max(0, index), 1)[0];
      previous = special;
      const easy = saferDraw(safe, special);
      return random() < 0.5 ? [easy, special] : [special, easy];
    },
  };
}
