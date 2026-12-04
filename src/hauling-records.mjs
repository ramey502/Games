import {
  CHALLENGE_VERSION,
  SEQUENCE_VERSION,
  chinaDate,
  settledHaul,
  validHaul,
} from './hauling-challenges.mjs';

export function createHaulingRecords({ read, write, now = Date.now }) {
  const key = (mode) => `one-more-${mode}-challenges-v1`;
  const hydrate = (mode) => {
    try {
      const value = read(key(mode));
      if (
        value?.version === 1 &&
        value.rule === CHALLENGE_VERSION &&
        value.sequence === SEQUENCE_VERSION &&
        Array.isArray(value.entries)
      )
        return value.entries;
    } catch {}
    return null;
  };
  const readDaily = () =>
    hydrate('daily')
      ?.filter(
        (record) =>
          /^\d{4}-\d{2}-\d{2}$/.test(record?.date) &&
          Number.isSafeInteger(record.count) &&
          record.count > 0 &&
          validHaul(record.best) &&
          validHaul(record.latest) &&
          record.best.score >= record.latest.score,
      )
      .map(({ date, count, best, latest }) => ({
        date,
        count,
        best: settledHaul(best),
        latest: settledHaul(latest),
      }));
  const readFriends = () =>
    hydrate('friend')
      ?.filter(
        (record) =>
          Number.isInteger(record?.seed) &&
          record.seed >= 0 &&
          record.seed <= 0xffffffff &&
          validHaul(record.result) &&
          (!record.opponent || validHaul(record.opponent)),
      )
      .slice(0, 7)
      .map(({ seed, result, opponent }) => ({
        seed,
        result: settledHaul(result),
        opponent: opponent ? settledHaul(opponent) : null,
      }));
  let daily = readDaily() ?? [],
    friends = readFriends() ?? [];
  let dailyUnsaved = false,
    friendUnsaved = false;
  function dailyHistory() {
    const time = now();
    const byDate = new Map(daily.map((record) => [record.date, record]));
    daily = Array.from({ length: 7 }, (_, index) => byDate.get(chinaDate(time, index))).filter(
      Boolean,
    );
    return daily;
  }
  dailyHistory();
  function save(mode, entries) {
    try {
      write(key(mode), {
        version: 1,
        rule: CHALLENGE_VERSION,
        sequence: SEQUENCE_VERSION,
        entries,
      });
      return true;
    } catch {
      return false;
    }
  }
  return {
    today: () => dailyHistory().find(({ date }) => date === chinaDate(now())) ?? null,
    dailyHistory,
    friendHistory: () => friends,
    finish(order, settlement) {
      const result = settledHaul(settlement);
      if (order.mode === 'friend') {
        if (!friendUnsaved) friends = readFriends() ?? friends;
        friends = [
          { seed: order.seed, result, opponent: order.opponent ?? null },
          ...friends,
        ].slice(0, 7);
        friendUnsaved = !save('friend', friends);
        return { saved: !friendUnsaved };
      }
      if (!dailyUnsaved) daily = readDaily() ?? daily;
      const history = dailyHistory();
      const previous = history.find(({ date }) => date === order.date);
      const newBest = !previous || result.score > previous.best.score;
      const best = newBest ? result : previous.best;
      if (order.date < chinaDate(now(), 6) || order.date > chinaDate(now()))
        return { best, newBest, saved: false };
      daily = [
        {
          date: order.date,
          count: Math.min(Number.MAX_SAFE_INTEGER, (previous?.count ?? 0) + 1),
          best,
          latest: result,
        },
        ...history.filter(({ date }) => date !== order.date),
      ];
      dailyUnsaved = !save('daily', dailyHistory());
      return { best, newBest, saved: !dailyUnsaved };
    },
  };
}
