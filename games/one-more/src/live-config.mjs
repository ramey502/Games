// Shipped content uses UTC+8 civil days and Monday-start weeks.
const rewardDefinitions = {
  'cargo-carnival': '仓库纪念贴',
  'handle-ribbon': '嘉年华缠带',
  'vehicle-festival': '节日庆典',
  'badge-carnival': '嘉年华徽章',
  'badge-bridge': '搭桥徽章',
  'decal-star': '金星车贴',
};

function task(taskId, title, description, metric, target, rewardId, extra = {}) {
  return {
    taskId,
    title,
    description,
    eventType: 'run.finished',
    metric,
    target,
    rewardId,
    ...extra,
  };
}

function config(contentType, title, displayOrder, objectiveDefinitions, extra = {}) {
  return {
    configId: 'warehouse-' + contentType,
    schemaVersion: 1,
    contentVersion: '1.0',
    contentType,
    title,
    displayOrder,
    enabled: true,
    timezone: 'Asia/Shanghai',
    startAt: null,
    endAt: null,
    eligibility: 'all',
    objectiveDefinitions,
    rewardDefinitions,
    assetReferences: ['yard'],
    ...extra,
  };
}

export const LIVE_CONTENT = [
  config(
    'daily',
    '每日任务',
    1,
    [
      task('first-haul', '今日开工', '完成一次搬运结算', 'runs', 1, 'decal-star'),
      task('three-parcels', '三件稳达', '累计送达 3 件货物', 'delivered', 3, 'cargo-carnival'),
      task('daily-income', '运费入账', '当日累计实收 ¥40', 'score', 40, 'handle-ribbon'),
      task('no-loss', '好好收工', '零掉落并送达至少 1 件', 'clean', 1, 'decal-star'),
      task('flatbed', '宽板试手', '用宽板车完成一次搬运', 'flatbedRuns', 1, 'handle-ribbon'),
    ],
    { refreshRule: 'daily', slots: 3 },
  ),
  config(
    'weekly',
    '每周挑战',
    2,
    [
      task(
        'steady',
        '稳稳送达周',
        '报名后单局零掉落送达 3 件',
        'cleanLoad',
        3,
        'vehicle-festival',
        { challenge: true, aggregation: 'best' },
      ),
      task('tower', '仓库堆叠周', '报名后单局送达 5 件货物', 'delivered', 5, 'vehicle-festival', {
        challenge: true,
        aggregation: 'best',
      }),
    ],
    { refreshRule: 'weekly', slots: 1 },
  ),
  config(
    'event',
    '仓库嘉年华',
    3,
    [
      task('opening', '嘉年华开张', '累计完成 2 次搬运', 'runs', 2, 'cargo-carnival'),
      task('delivery', '满车出发', '累计送达 8 件货物', 'delivered', 8, 'cargo-carnival'),
      task(
        'festival-run',
        '庆典专单',
        '报名后单局送达 4 件货物',
        'delivered',
        4,
        'badge-carnival',
        { challenge: true, aggregation: 'best' },
      ),
    ],
    {
      startAt: '2026-12-01T00:00:00+08:00',
      endAt: '2026-12-15T00:00:00+08:00',
      edition: '2026-winter',
    },
  ),
  config('achievements', '长期成就', 4, [
    task('delivery-veteran', '熟练搬运工', '累计送达 25 件货物', 'delivered', 25, 'decal-star'),
    task('bridge-skill', '搭桥能手', '完成一次双点搭桥训练', 'bridge', 1, 'badge-bridge'),
    task('careful', '见好就收', '零掉落送达并收工 5 次', 'clean', 5, 'handle-ribbon'),
  ]),
];

export const localConfigProvider = () => LIVE_CONTENT;
