import { VEHICLES } from './routes.mjs';
import { canUseVehicle } from './career.mjs';
import { COSMETICS } from './cosmetic-catalog.mjs';
import { skillCards } from './skill-challenges.mjs';
import { currentFriendSeed, dailyOrder, friendOrder, ROUNDS } from './hauling-challenges.mjs';
import { transportOrders } from './transport-orders.mjs';

export const pages = Object.freeze({
  home: '主大厅',
  'classic-game': '经典装载',
  'classic-result': '经典结算',
  'challenge-hub': '挑战中心',
  'challenge-setup': '挑战准备',
  'transport-game': '运输挑战',
  'transport-result': '运输结算',
  garage: '我的车库',
  'vehicle-detail': '车辆详情',
  'activity-hub': '活动中心',
  'activity-detail': '活动详情',
  records: '纪录与成就',
});
export const tabs = [
  ['home', '首页'],
  ['challenge-hub', '挑战'],
  ['garage', '车库'],
  ['activity-hub', '活动'],
];
const runPages = new Set(['classic-game', 'classic-result', 'transport-game', 'transport-result']);
const status = { locked: '未达成', ready: '可领取', claimed: '已领取' };

export function transportRecords(keys, read) {
  const rows = [];
  for (const key of keys) {
    const [prefix, rule, mode, vehicle, seed, supply, model, profile, route, outcome, ...extra] =
      key.split('/');
    const car = VEHICLES.find((v) => v.id === vehicle);
    if (
      prefix !== 'one-more-transport-preview-v1' ||
      mode !== 'C' ||
      !car ||
      !/^\d+$/.test(seed) ||
      !route ||
      extra.length ||
      (outcome && outcome !== 'retained')
    )
      continue;
    try {
      const raw = read(key);
      const record = typeof raw === 'string' ? JSON.parse(raw) : raw;
      const amount = outcome ? record?.last : record?.amount;
      if (!Number.isSafeInteger(amount) || amount < 0) continue;
      const kind = { gentle: '平缓', standard: '标准' }[profile] ?? profile;
      rows.push({
        title: car.name + ' · ' + kind + (outcome ? ' · 保留 ¥' : ' · 最佳实收 ¥') + amount,
        detail: '货组 ' + seed + ' · ' + [rule, '供货' + supply, model, route].join(' / '),
        vehicle,
        profile,
        retained: !!outcome,
      });
    } catch {
      /* A damaged record does not hide the rest of the shelf. */
    }
  }
  return rows;
}

export function createStation(host) {
  const { career, records, haulingRecords, skillRecords, p3, sound } = host;
  let stack = [{ id: 'home' }];
  let modal = null,
    notice = '',
    pending = false;
  const current = () => stack.at(-1);
  const changed = () => host.changed?.();
  function clear() {
    modal = null;
    notice = '';
    changed();
  }
  function tab(id) {
    stack = id === 'home' ? [{ id }] : [{ id: 'home' }, { id }];
    clear();
  }
  function go(id, data = {}) {
    stack.push({ id, ...data });
    clear();
  }
  function back() {
    if (pending) return;
    if (modal) modal = modal.parent ?? null;
    else if (stack.length > 1) stack.pop();
    notice = '';
    changed();
  }
  function output(message) {
    notice = message;
    changed();
  }
  function confirm(title, run, parent = null) {
    modal = {
      title,
      parent,
      actions: [
        action('取消', back),
        action('确认', () => {
          modal = null;
          run();
          changed();
        }),
      ],
    };
    changed();
  }
  function resultAction(result, ok) {
    output(result?.ok ? ok : '操作未保存，请重试');
  }
  const action = (label, run, detail = '', icon, primary = false) => ({
    label,
    run,
    detail,
    icon,
    primary,
  });
  const info = (label, detail) => ({ label, detail });
  const recordLink = () =>
    action('纪录与成就', () => go('records'), '查看分类成绩与收藏', 'achievements');
  function setup(kind, data = {}) {
    go('challenge-setup', {
      kind,
      vehicle: career.snapshot.preferred.vehicle,
      profile: 'gentle',
      ...data,
    });
  }
  function returnFromRun() {
    while (stack.length > 1 && (runPages.has(current().id) || current().id === 'challenge-setup'))
      stack.pop();
    clear();
  }
  function phase(id) {
    if (!runPages.has(id) || !runPages.has(current().id)) return;
    if (current().id !== id) {
      current().id = id;
      clear();
    }
  }
  async function begin(config) {
    if (pending || runPages.has(current().id)) return;
    pending = true;
    go(config.kind === 'transport' ? 'transport-game' : 'classic-game');
    try {
      await host.start(config);
    } catch {
      stack.pop();
      output('暂时无法开工，请重试');
    } finally {
      pending = false;
      changed();
    }
  }
  function pause() {
    if (!['classic-game', 'transport-game'].includes(current().id) || pending) return;
    const pausePanel = { title: '已暂停', body: '继续本局，或重新装这一组货。' };
    const transport = current().id === 'transport-game';
    const exit = () => {
      host.exit(transport);
      if (!transport) returnFromRun();
    };
    const retry = () => host.retry(transport);
    pausePanel.actions = [
      action('继续游戏', back),
      action('重新开始', () => confirm('放弃当前进度并重试？', retry, pausePanel)),
      action('退出本局', () => confirm('放弃本局并返回？', exit, pausePanel)),
    ];
    if (transport)
      pausePanel.actions.splice(
        1,
        0,
        action('切换落点精调', () => {
          pausePanel.body = host.ride().fineTune() ? '落点精调已开启' : '落点精调已关闭';
          changed();
        }),
        action('切换减少动态效果', () => {
          pausePanel.body = host.ride().reduceMotion() ? '已减少动态效果' : '已恢复动态效果';
          changed();
        }),
      );
    modal = pausePanel;
    changed();
  }
  function settings() {
    modal = {
      title: '设置',
      actions: [
        action(sound.enabled ? '关闭音效' : '开启音效', () => {
          sound.toggle();
          settings();
        }),
        action('完成', back),
      ],
    };
    changed();
  }
  function challengeModel(p, car) {
    const list = [],
      kind = p.kind;
    let title,
      description,
      eligible = true,
      config = { ...p };
    if (kind === 'daily' || kind === 'friend') {
      const order = p.order;
      title = kind === 'daily' ? '每日搬运单' : '好友同货';
      description = '经典推车 · 固定货组 · 最多 ' + ROUNDS + ' 件';
      list.push(
        info(
          '按最终实收比较',
          order.opponent
            ? '好友实收 ¥' + order.opponent.score
            : kind === 'daily'
              ? order.date
              : '好友将使用相同的供货顺序',
        ),
      );
      if (kind === 'daily')
        list.push(
          info(
            '今日成绩',
            haulingRecords.today() ? '最佳 ¥' + haulingRecords.today().best.score : '尚未完成',
          ),
        );
      eligible = kind !== 'friend' || currentFriendSeed(order.seed);
      if (!eligible) list.push(info('好友单已过期', '请好友重新分享'));
    } else if (kind === 'skill') {
      title = '技巧训练';
      description = '选择一项训练，使用指定车辆和货组';
      const cards = skillCards(career.snapshot, skillRecords.get);
      const selected = cards.find((c) => c.challenge.id === p.choice) ?? cards[0];
      config.choice = selected.challenge.id;
      eligible = selected.unlocked;
      for (const c of cards)
        list.push(
          action(
            (c === selected ? '✓ ' : '') + c.challenge.title,
            () => {
              p.choice = c.challenge.id;
              changed();
            },
            c.vehicle.name + ' · ' + (c.unlocked ? c.challenge.summary : '尚未解锁'),
          ),
        );
      list.push(info('训练纪录', selected.record ? '最佳 ¥' + selected.record.best : '尚未完成'));
    } else if (kind === 'transport') {
      title = '运输挑战';
      description = '同组货物 · 自动行驶，到站停稳后清点';
      list.push(
        action(
          (p.profile === 'gentle' ? '✓ ' : '') + '平缓运输 · 推荐',
          () => {
            p.profile = 'gentle';
            changed();
          },
          '平缓起步，缓慢停车',
        ),
        action(
          (p.profile === 'standard' ? '✓ ' : '') + '标准运输 · 进阶',
          () => {
            p.profile = 'standard';
            changed();
          },
          '更快行驶，更考验装载结构',
        ),
      );
      list.push(
        action(
          '车辆 · ' + car.name,
          () => {
            const usable = VEHICLES.filter((v) => canUseVehicle(career.snapshot, v.id));
            p.vehicle = usable[(usable.indexOf(car) + 1) % usable.length].id;
            changed();
          },
          '点按切换已解锁车辆',
        ),
      );
      const groups = host
        .trips()
        .filter((r) => r.vehicle === car.id && r.profile === p.profile && !r.retained);
      list.push(
        info(
          '初始货组 · 可同组重试',
          groups.length
            ? '该车与工况已记录 ' + groups.length + ' 组送达成绩'
            : '该车与工况暂无送达纪录',
        ),
      );
    } else if (kind === 'order') {
      title = '运输订单';
      description = car.name + ' · 指定货物与摆放目标';
      const orders = transportOrders(car.id);
      config.choice = p.choice ?? orders[0].id;
      for (const o of orders)
        list.push(
          action(
            (config.choice === o.id ? '✓ ' : '') + o.title,
            () => {
              p.choice = o.id;
              changed();
            },
            o.detail,
          ),
        );
    } else {
      const token = p3.live.start(kind);
      title = token?.title ?? '活动已结束';
      description = token?.description ?? '返回活动中心查看本期目标';
      eligible = !!token;
      config.token = token;
      list.push(info('报名车辆', car.name), info('供货规则', '沿用本期活动供货'));
    }
    if (eligible)
      list.push(
        action(kind === 'transport' ? '开始装货' : '开始挑战', () => begin(config), '', null, true),
      );
    return { title, description, list, hero: kind === 'transport' ? car : null };
  }
  function model() {
    const p = current(),
      state = career.snapshot;
    const car =
      VEHICLES.find((v) => v.id === (p.vehicle ?? state.preferred.vehicle)) ?? VEHICLES[0];
    const owned = VEHICLES.filter((v) => canUseVehicle(state, v.id));
    const collected = COSMETICS.filter((c) => p3.mon.hasEntitlement(c.cosmeticId));
    const sections = () => p3.live.sections();
    const today = haulingRecords.today();
    const daily = () => setup('daily', { order: dailyOrder() });
    const data = { title: pages[p.id], list: [] },
      list = data.list;
    switch (p.id) {
      case 'home':
        return {
          title: car.name,
          description: car.subtitle,
          hero: car,
          list: [
            action('开始搬运', () => begin({ kind: 'classic', vehicle: car.id }), '', null, true),
            action(
              '今日搬运单',
              () => {
                tab('challenge-hub');
                daily();
              },
              today
                ? '已完成 ' + today.count + ' 次 · 最佳 ¥' + today.best.score
                : '今日待接单 · 同车同货',
              'daily',
            ),
            action(
              '我的纪录',
              () => go('records'),
              '本车最佳 ¥' +
                records.best(car.id) +
                '   累计运费 ¥' +
                state.total +
                '   车辆 ' +
                owned.length +
                '/4',
              'achievements',
            ),
          ],
        };
      case 'challenge-hub':
        list.push(
          action(
            '每日搬运单',
            daily,
            today ? '今日最佳 ¥' + today.best.score : '今日固定货组 · 待挑战',
            'daily',
          ),
          action(
            '好友同货',
            () => setup('friend', { order: p.invite ?? friendOrder() }),
            '使用相同的车和货物比实收',
            'event',
          ),
          action('技巧训练', () => setup('skill'), '练习搭桥、旋转和稳稳送达', 'weekly'),
        );
        if (host.transport)
          list.push(
            action('运输挑战', () => setup('transport'), '平缓运输推荐 · 标准运输进阶', 'cargo'),
          );
        list.push(
          action('运输订单', () => setup('order'), '按要求摆放指定货物', 'cargo'),
          recordLink(),
        );
        break;
      case 'challenge-setup':
        return challengeModel(p, car);
      case 'garage':
        data.description = '已解锁 ' + owned.length + '/4 辆 · 累计运费 ¥' + state.total;
        for (const v of VEHICLES)
          list.push({
            ...action(
              v.name,
              () => go('vehicle-detail', { vehicle: v.id }),
              v.id === state.preferred.vehicle
                ? '当前车辆'
                : owned.includes(v)
                  ? '已拥有 · ' + v.subtitle
                  : '累计 ¥' + v.unlockAt + ' 解锁 · 还差 ¥' + (v.unlockAt - state.total),
            ),
            vehicle: v,
          });
        break;
      case 'vehicle-detail': {
        data.title = car.name;
        data.description = car.subtitle;
        data.hero = car;
        const equipped = p3.mon.equipped(car.id).vehicle;
        const id = p.skin ?? equipped;
        data.skin = id;
        if (owned.includes(car))
          list.push(
            action(car.id === state.preferred.vehicle ? '当前出车车辆' : '设为出车车辆', () => {
              career.prefer({ vehicle: car.id });
              changed();
            }),
          );
        else list.push(info('车辆尚未解锁', '累计运费 ¥' + state.total + ' / ¥' + car.unlockAt));
        if (p3.flags.cosmeticsEnabled) {
          for (const item of COSMETICS.filter((c) => c.category === 'vehicle')) {
            const has = p3.mon.hasEntitlement(item.cosmeticId);
            list.push(
              action(
                (id === item.cosmeticId ? '✓ ' : '') + item.displayName,
                () => {
                  p.skin = item.cosmeticId;
                  changed();
                },
                item.cosmeticId === equipped
                  ? '已装备'
                  : has
                    ? '已收藏 · 可试装'
                    : item.acquisitionSources.includes('free')
                      ? '商店免费领取'
                      : item.acquisitionLabel,
              ),
            );
          }
          if (owned.includes(car) && p3.mon.hasEntitlement(id) && id !== equipped)
            list.push(
              action(
                '装备此外观',
                () => resultAction(p3.mon.equipCosmetic(id, car.id), '已装备'),
                '',
                null,
                true,
              ),
            );
          list.push(
            action('外观搭配与商店', () => host.shop(car.id), '包装、主题、配件与收藏'),
            action('恢复默认外观', () =>
              confirm('恢复这辆车的默认搭配？', () => {
                p.skin = undefined;
                resultAction(p3.mon.restoreDefaults(car.id), '已恢复默认搭配');
              }),
            ),
          );
        }
        break;
      }
      case 'activity-hub':
        for (const s of sections())
          list.push(
            action(
              s.title,
              () => go('activity-detail', { section: s.id }),
              s.rows.some((r) => r.status === 'ready') ? '有奖励可领取' : s.subtitle,
              s.id,
            ),
          );
        if (!list.length) list.push(info('暂无开放活动', '开放后可在这里查看任务与奖励'));
        list.push(recordLink());
        break;
      case 'activity-detail': {
        const section = sections().find((s) => s.id === p.section);
        if (!section) {
          list.push(info('本期活动已结束', '返回活动中心查看当前内容'));
          break;
        }
        data.title = section.title;
        data.description = section.subtitle;
        for (const row of section.rows) {
          const detail = row.description + ' · ' + row.progress + '/' + row.target;
          const reward = status[row.status] + ' · ' + row.rewardLabel;
          const claim =
            row.status === 'ready'
              ? () =>
                  confirm('领取' + row.rewardLabel + '？', () => {
                    output(p3.live.claim(row.id).message);
                  })
              : undefined;
          list.push({ label: row.title, detail, reward, run: claim, controlLabel: reward });
          if (row.canStart) list.push(action('挑战准备', () => setup(section.id), row.description));
          if (row.canShare)
            list.push(action('分享本周战绩', () => host.share(p3.live.weeklyShare())));
        }
        break;
      }
      case 'records': {
        data.description = '本机纪录 · 按玩法与车辆分别展示';
        for (const v of VEHICLES)
          list.push(
            info(v.name, records.best(v.id) ? '经典最佳 ¥' + records.best(v.id) : '暂无经典成绩'),
          );
        const trips = host.trips();
        for (const [retained, title] of [
          [false, '运输 · 正常送达'],
          [true, '运输 · 未完成配送'],
        ]) {
          const rows = trips.filter((r) => r.retained === retained);
          list.push(info(title, rows.length ? '按同车、同组、同规则分别记录' : '暂无记录'));
          for (const row of rows) list.push(info(row.title, row.detail));
        }
        for (const s of skillCards(state, skillRecords.get))
          list.push(
            info(s.challenge.title, s.record ? '技巧最佳 ¥' + s.record.best : '暂无训练成绩'),
          );
        list.push(
          info(
            '每日与好友成绩',
            haulingRecords.dailyHistory().length || haulingRecords.friendHistory().length
              ? '本机最近记录'
              : '暂无挑战记录',
          ),
        );
        for (const h of haulingRecords.dailyHistory())
          list.push(info(h.date, '每日最佳 ¥' + h.best.score + ' · 最近 ¥' + h.latest.score));
        for (const h of haulingRecords.friendHistory())
          list.push(info('好友同货 · ' + h.seed, '本局实收 ¥' + h.result.score));
        list.push(
          info('车辆与外观收藏', owned.length + '/4 辆 · 已拥有 ' + collected.length + ' 款外观'),
          info(
            '已获徽章',
            collected
              .filter((c) => c.category === 'badge')
              .map((c) => c.displayName)
              .join('、') || '尚未获得徽章',
          ),
        );
        break;
      }
    }
    return data;
  }
  return {
    model,
    back,
    tab,
    phase,
    pause,
    settings,
    returnFromRun,
    reselect() {
      if (runPages.has(current().id)) stack.pop();
      clear();
    },
    get page() {
      return current().id;
    },
    get vehicle() {
      return current().vehicle;
    },
    get section() {
      return stack.find((p) => p.id !== 'home' && tabs.some(([id]) => p.id === id))?.id ?? 'home';
    },
    get modal() {
      return modal;
    },
    get loading() {
      return pending;
    },
    get active() {
      return pending || !!modal || !runPages.has(current().id);
    },
    get notice() {
      return notice;
    },
    get parentLabel() {
      return (
        pages[stack.filter((p) => !runPages.has(p.id) && p.id !== 'challenge-setup').at(-1)?.id] ??
        '主大厅'
      );
    },
    invitation(entry) {
      tab('challenge-hub');
      if (entry.page === 'invite') {
        current().invite = entry.order;
        setup('friend', { order: entry.order });
      }
      if (entry.page === 'invalid') output(entry.message);
    },
  };
}
