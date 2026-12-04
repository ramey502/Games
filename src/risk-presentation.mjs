export function describeLoss(parcel) {
  const value = parcel.shape.value;
  return parcel.secured ? { deducted: value, unearned: 0 } : { deducted: 0, unearned: value };
}

export function summarizeFreight(game) {
  const summary = { score: game.score, lost: game.lost, deducted: 0, unearned: 0 };
  for (const parcel of game.parcels) {
    if (!parcel.lost) continue;
    const { deducted, unearned } = describeLoss(parcel);
    summary.deducted += deducted;
    summary.unearned += unearned;
  }
  return summary;
}

export function lossDetails({ deducted, unearned }) {
  return [deducted > 0 ? `已扣回 ¥${deducted}` : '', unearned > 0 ? `未赚 ¥${unearned}` : '']
    .filter(Boolean)
    .join(' · ');
}

export function describeCheckout({ phase, placed, score }, activePointer = null) {
  const ready = phase === 'ready';
  const label = { settling: '稳一稳…', closing: '清点中', finished: '已收工' }[phase] ?? '收工';
  const amount = ready && placed > 0 ? `¥${score}` : '';
  return {
    label,
    amount,
    disabled: !ready || placed === 0 || activePointer !== null,
  };
}

export function recordDetail(progress, score, target) {
  return progress.exceeded ? `当前超 ¥${score - target} · 可以收工` : progress.detail;
}

export function createRiskPresentation() {
  const seenLosses = new Set();
  let notice = null;
  let remaining = 0;
  let count = 0;
  let deducted = 0;
  let unearned = 0;
  let credited = 0;
  let settled = false;
  function show(kind, lines, duration) {
    notice = { kind, lines };
    remaining = duration;
  }
  function showLosses() {
    const notes = [
      deducted > 0 ? `扣回 ¥${deducted}` : '',
      unearned > 0 ? `未赚 ¥${unearned}` : '',
    ].filter(Boolean);
    const first = [`掉落 ${count} 件`, notes.shift()].filter(Boolean).join(' · ');
    if (credited > 0) notes.push(`落稳 +¥${credited}`);
    show(deducted > 0 ? 'deduction' : 'unearned', [first, notes.join(' · ')].filter(Boolean), 1.8);
  }
  function newRound() {
    notice = null;
    count = 0;
    deducted = 0;
    unearned = 0;
    credited = 0;
    settled = false;
  }
  return {
    get notice() {
      return notice;
    },
    clear() {
      notice = null;
    },
    reset() {
      seenLosses.clear();
      newRound();
    },
    advance(dt) {
      if (notice && (remaining -= dt) <= 0) notice = null;
    },
    observe(event, guided = false) {
      if (event.type === 'drop') newRound();
      if (event.type === 'wobble' && count === 0 && !settled) show('wobble', ['货物在晃动'], 0.64);
      if (event.type === 'lost') {
        if (seenLosses.has(event.parcel.id)) return false;
        seenLosses.add(event.parcel.id);
        const loss = describeLoss(event.parcel);
        count++;
        deducted += loss.deducted;
        unearned += loss.unearned;
        showLosses();
      }
      if (event.type === 'stable') {
        if (settled) return false;
        settled = true;
        if (notice?.kind === 'wobble') notice = null;
        if (event.earned > 0) {
          credited = event.earned;
          if (count > 0) showLosses();
          else if (!guided) {
            const lead = event.closeCall ? '险险稳住！ ' : event.bridge ? '搭住了！ ' : '';
            show('income', [`${lead}+¥${event.earned}`], 1.08);
          }
        }
      }
      if (event.type === 'finished') notice = null;
      return true;
    },
  };
}
