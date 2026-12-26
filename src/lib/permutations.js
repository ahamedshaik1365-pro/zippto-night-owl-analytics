const { createPrng, trendSlope } = require('./stats');

/**
 * Runs fixed-seed 1,999-iteration Monte Carlo permutation tests with Holm correction
 * for both weekly night-order effects (including week×treatment interaction slope)
 * and user-level experiment outcomes.
 */
function runPermutationSuite({ assign, groups, expWeekly, weeklyUserCounts, metricStats, numWeeks }) {
  const permUsers = assign.rows.map(x => ({
    group: x.experiment_group === 'free_delivery' ? 1 : 0,
    counts: weeklyUserCounts.get(x.customer_id) || Array(numWeeks).fill(0),
  }));
  const nFree = groups.free_delivery.assigned;
  const labels = permUsers.map(x => x.group);
  const observed = expWeekly.map(x => Math.abs(x.difference));
  const exceed = Array(observed.length).fill(0);
  const observedInteractionSlope = trendSlope(expWeekly.map(x => x.difference));
  let interactionExtreme = 0;
  const rand = createPrng(947031);

  for (let it = 0; it < 1999; it++) {
    for (let j = labels.length - 1; j > 0; j--) {
      const k = (rand() * (j + 1)) | 0;
      [labels[j], labels[k]] = [labels[k], labels[j]];
    }
    const sf = Array(observed.length).fill(0);
    const sc = Array(observed.length).fill(0);
    for (let u = 0; u < permUsers.length; u++) {
      const target = labels[u] ? sf : sc;
      const cs = permUsers[u].counts;
      for (let w = 0; w < cs.length; w++) target[w] += cs[w];
    }
    for (let w = 0; w < observed.length; w++) {
      if (Math.abs(sf[w] / nFree - sc[w] / (labels.length - nFree)) >= observed[w] - 1e-12) {
        exceed[w]++;
      }
    }
    const permSlope = trendSlope(sf.map((v, w) => v / nFree - sc[w] / (labels.length - nFree)));
    if (Math.abs(permSlope) >= Math.abs(observedInteractionSlope) - 1e-12) interactionExtreme++;
  }

  const interactionP = (interactionExtreme + 1) / 2000;
  const permP = exceed.map(x => (x + 1) / 2000);
  const holmOrder = permP.map((p, i) => ({ p, i })).sort((a, b) => a.p - b.p);
  let holmMax = 0;
  for (let rank = 0; rank < holmOrder.length; rank++) {
    const q = Math.min(1, (holmOrder.length - rank) * holmOrder[rank].p);
    holmMax = Math.max(holmMax, q);
    expWeekly[holmOrder[rank].i].holmAdjustedP = holmMax;
  }
  expWeekly.forEach((x, i) => {
    x.randomizationP = permP[i];
    x.significant = x.holmAdjustedP < 0.05;
  });

  // Outcome-level permutation tests + Holm correction
  const metricIx = { free_delivery: 0, control: 0 };
  const metricRows = assign.rows.map(x => {
    const g = x.experiment_group;
    const i = metricIx[g]++;
    const u = groups[g].userValues;
    return {
      conversion: u.conversion[i],
      frequency: u.frequency[i],
      aov: u.aovAll[i],
      purchased: u.conversion[i],
      margin: u.margin[i],
    };
  });
  const metricKeys = ['conversion', 'frequency', 'aov', 'margin'];
  const metricObserved = {
    conversion: metricStats.conversion.difference,
    frequency: groups.free_delivery.perUser - groups.control.perUser,
    aov: metricStats.aov.difference,
    margin: metricStats.margin.difference,
  };
  const metricExtreme = Object.fromEntries(metricKeys.map(k => [k, 0]));

  for (let it = 0; it < 1999; it++) {
    for (let j = labels.length - 1; j > 0; j--) {
      const k = (rand() * (j + 1)) | 0;
      [labels[j], labels[k]] = [labels[k], labels[j]];
    }
    const sums = {
      free: { conversion: 0, frequency: 0, aov: 0, purchased: 0, margin: 0 },
      control: { conversion: 0, frequency: 0, aov: 0, purchased: 0, margin: 0 },
    };
    for (let u = 0; u < labels.length; u++) {
      const z = labels[u] ? sums.free : sums.control;
      const m = metricRows[u];
      z.conversion += m.conversion;
      z.frequency += m.frequency;
      z.aov += m.aov;
      z.purchased += m.purchased;
      z.margin += m.margin;
    }
    const nCtrl = labels.length - nFree;
    const diffs = {
      conversion: sums.free.conversion / nFree - sums.control.conversion / nCtrl,
      frequency: sums.free.frequency / nFree - sums.control.frequency / nCtrl,
      aov: sums.free.aov / (sums.free.purchased || 1) - sums.control.aov / (sums.control.purchased || 1),
      margin: sums.free.margin / nFree - sums.control.margin / nCtrl,
    };
    for (const k of metricKeys) {
      if (Math.abs(diffs[k]) >= Math.abs(metricObserved[k]) - 1e-12) metricExtreme[k]++;
    }
  }

  const outcomes = Object.fromEntries(
    metricKeys.map(k => [
      k,
      {
        pValue: (metricExtreme[k] + 1) / 2000,
        permutations: 1999,
        statistic:
          k === 'aov'
            ? 'Difference in purchaser-level AOV; conditional on purchasers'
            : 'Difference in assigned-user mean',
      },
    ])
  );

  const outcomeOrder = metricKeys.map(k => ({ k, p: outcomes[k].pValue })).sort((a, b) => a.p - b.p);
  let outcomeHolm = 0;
  outcomeOrder.forEach((x, i) => {
    outcomeHolm = Math.max(outcomeHolm, Math.min(1, (outcomeOrder.length - i) * x.p));
    outcomes[x.k].holmAdjustedP = outcomeHolm;
  });

  return { outcomes, observedInteractionSlope, interactionP };
}

module.exports = { runPermutationSuite };
