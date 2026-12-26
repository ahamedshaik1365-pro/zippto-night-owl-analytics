const { canon, LAUNCH_THRESHOLD } = require('./cleaning');
const { chiSquare3P, metricCI, normP } = require('./stats');
const { runPermutationSuite } = require('./permutations');

function computeExperiment({ clean, night, cus, assign, rc, agg, sortedWeekKeys, costs }) {
  const { commissionRate, packagingPerOrder } = costs;

  const nightCust = new Map();
  for (const x of night) {
    nightCust.set(x.customer_id, (nightCust.get(x.customer_id) || 0) + 1);
  }

  const customerCity = new Map(cus.rows.map(x => [x.customer_id, canon(x.city)]));
  const preCountMap = new Map();
  for (const x of clean) {
    if (x.ts < LAUNCH_THRESHOLD) {
      preCountMap.set(x.customer_id, (preCountMap.get(x.customer_id) || 0) + 1);
    }
  }

  const groups = {};
  const userMetrics = {};

  for (const g of ['free_delivery', 'control']) {
    const ids = assign.rows.filter(x => x.experiment_group === g).map(x => x.customer_id);
    const idSet = new Set(ids);
    const orders = night.filter(x => idSet.has(x.customer_id));
    const aa = agg(orders);
    const counts = ids.map(id => nightCust.get(id) || 0);
    const mean = counts.reduce((s, x) => s + x, 0) / (counts.length || 1);
    const variance =
      counts.reduce((s, x) => s + (x - mean) ** 2, 0) / Math.max(1, counts.length - 1);
    const preMean = ids.reduce((s, id) => s + (preCountMap.get(id) || 0), 0) / (ids.length || 1);

    const cityCounts = {};
    for (const id of ids) {
      const city = customerCity.get(id) || 'Unknown';
      cityCounts[city] = (cityCounts[city] || 0) + 1;
    }

    const byUser = new Map(ids.map(id => [id, []]));
    orders.forEach(x => byUser.get(x.customer_id)?.push(x));
    const vals = [...byUser.values()];

    groups[g] = {
      assigned: ids.length,
      orders: orders.length,
      perUser: mean,
      variance,
      conversion: ids.length ? new Set(orders.map(x => x.customer_id)).size / ids.length : 0,
      aov: aa.aov,
      netGmvPerUser: ids.length ? orders.reduce((s, x) => s + x.gmv - x.refund, 0) / ids.length : 0,
      marginPerUser: ids.length ? aa.margin / ids.length : 0,
      preOrdersPerUser: preMean,
      cityCounts,
      userValues: {
        conversion: vals.map(a => (a.length ? 1 : 0)),
        frequency: vals.map(a => a.length),
        aov: vals.filter(a => a.length).map(a => a.reduce((s, x) => s + x.gmv, 0) / a.length),
        aovAll: vals.map(a => (a.length ? a.reduce((s, x) => s + x.gmv, 0) / a.length : 0)),
        margin: vals.map(a =>
          a.reduce(
            (s, x) =>
              s +
              commissionRate * (x.gmv - x.discount - x.refund) +
              x.fee -
              (rc.get((x.hm / 60) | 0) || 0) -
              packagingPerOrder,
            0
          )
        ),
      },
    };
    userMetrics[g] = { mean, variance, n: ids.length };
  }

  const metricStats = {};
  for (const key of ['conversion', 'frequency', 'aov', 'margin']) {
    metricStats[key] = metricCI(
      groups.free_delivery.userValues[key],
      groups.control.userValues[key]
    );
  }

  const lift = groups.control.perUser
    ? (groups.free_delivery.perUser / groups.control.perUser - 1) * 100
    : 0;
  const seDiff = Math.sqrt(
    userMetrics.free_delivery.variance / userMetrics.free_delivery.n +
      userMetrics.control.variance / userMetrics.control.n
  );
  const diff = groups.free_delivery.perUser - groups.control.perUser;
  const seLog = Math.sqrt(
    userMetrics.free_delivery.variance /
      (userMetrics.free_delivery.n * groups.free_delivery.perUser ** 2) +
      userMetrics.control.variance / (userMetrics.control.n * groups.control.perUser ** 2)
  );
  const logRatio = Math.log(groups.free_delivery.perUser / groups.control.perUser);
  const liftCI = [
    (Math.exp(logRatio - 1.96 * seLog) - 1) * 100,
    (Math.exp(logRatio + 1.96 * seLog) - 1) * 100,
  ];

  const balanceCities = [
    ...new Set([
      ...Object.keys(groups.free_delivery.cityCounts),
      ...Object.keys(groups.control.cityCounts),
    ]),
  ].map(city => ({
    city,
    free: groups.free_delivery.cityCounts[city] || 0,
    control: groups.control.cityCounts[city] || 0,
    freePct: ((groups.free_delivery.cityCounts[city] || 0) / groups.free_delivery.assigned) * 100,
    controlPct: ((groups.control.cityCounts[city] || 0) / groups.control.assigned) * 100,
  }));
  const maxCityGap = balanceCities.reduce((m, x) => Math.max(m, Math.abs(x.freePct - x.controlPct)), 0);
  const preDiff = groups.free_delivery.preOrdersPerUser - groups.control.preOrdersPerUser;

  const weeklyUserCounts = new Map(
    assign.rows.map(x => [x.customer_id, Array(sortedWeekKeys.length).fill(0)])
  );
  for (const o of night) {
    const wi = Math.floor((o.ts - LAUNCH_THRESHOLD) / 604800000);
    const arr = weeklyUserCounts.get(o.customer_id);
    if (arr && wi >= 0 && wi < arr.length) arr[wi]++;
  }

  const expWeekly = sortedWeekKeys.map((_, i) => {
    const byGroup = {};
    for (const g of ['free_delivery', 'control']) {
      const ids = assign.rows.filter(x => x.experiment_group === g).map(x => x.customer_id);
      const counts = ids.map(id => weeklyUserCounts.get(id)?.[i] || 0);
      const mean = counts.reduce((a, b) => a + b, 0) / counts.length;
      const variance =
        counts.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, counts.length - 1);
      byGroup[g] = { n: ids.length, mean, variance };
    }
    const f = byGroup.free_delivery;
    const c = byGroup.control;
    const d = f.mean - c.mean;
    const se = Math.sqrt(f.variance / f.n + c.variance / c.n);
    return {
      week: String(i + 1).padStart(2, '0'),
      free: f.mean,
      control: c.mean,
      difference: d,
      ci95: [d - 1.96 * se, d + 1.96 * se],
      liftPct: c.mean ? 100 * (f.mean / c.mean - 1) : 0,
    };
  });

  const { outcomes, observedInteractionSlope, interactionP } = runPermutationSuite({
    assign,
    groups,
    expWeekly,
    weeklyUserCounts,
    metricStats,
    numWeeks: sortedWeekKeys.length,
  });

  const assignN = groups.free_delivery.assigned + groups.control.assigned;
  const allocZ = (groups.free_delivery.assigned - assignN / 2) / Math.sqrt(assignN * 0.25);
  let chi = 0;
  for (const city of balanceCities) {
    for (const g of ['free', 'control']) {
      const obsCity = city[g];
      const expected =
        ((city.free + city.control) *
          (g === 'free' ? groups.free_delivery.assigned : groups.control.assigned)) /
        assignN;
      chi += (obsCity - expected) ** 2 / expected;
    }
  }

  const preA = assign.rows
    .filter(x => x.experiment_group === 'free_delivery')
    .map(x => preCountMap.get(x.customer_id) || 0);
  const preB = assign.rows
    .filter(x => x.experiment_group === 'control')
    .map(x => preCountMap.get(x.customer_id) || 0);
  const meanA = preA.reduce((s, x) => s + x, 0) / preA.length;
  const meanB = preB.reduce((s, x) => s + x, 0) / preB.length;
  const varA = preA.reduce((s, x) => s + (x - meanA) ** 2, 0) / (preA.length - 1);
  const varB = preB.reduce((s, x) => s + (x - meanB) ** 2, 0) / (preB.length - 1);
  const preT = (meanA - meanB) / Math.sqrt(varA / preA.length + varB / preB.length);

  const steadyWeeks =
    sortedWeekKeys.length >= 3
      ? [sortedWeekKeys.length - 3, sortedWeekKeys.length - 2, sortedWeekKeys.length - 1]
      : sortedWeekKeys.map((_, i) => i);
  const steadyGroup = {};
  for (const g of ['free_delivery', 'control']) {
    const ids = assign.rows.filter(x => x.experiment_group === g).map(x => x.customer_id);
    const values = ids.map(id =>
      steadyWeeks.reduce((sum, wi) => sum + (weeklyUserCounts.get(id)?.[wi] || 0), 0)
    );
    const mean = values.reduce((s, x) => s + x, 0) / (values.length || 1);
    const variance =
      values.reduce((s, x) => s + (x - mean) ** 2, 0) / Math.max(1, values.length - 1);
    steadyGroup[g] = { n: values.length, mean, variance };
  }
  const steadyDiff = steadyGroup.free_delivery.mean - steadyGroup.control.mean;
  const steadySE = Math.sqrt(
    steadyGroup.free_delivery.variance / steadyGroup.free_delivery.n +
      steadyGroup.control.variance / steadyGroup.control.n
  );

  for (const g of ['free_delivery', 'control']) delete groups[g].userValues;

  return {
    nightCust,
    repeat: [...nightCust.values()].filter(x => x >= 2).length,
    experiment: {
      groups,
      metricStats,
      lift,
      difference: diff,
      standardError: seDiff,
      ci95: [diff - 1.96 * seDiff, diff + 1.96 * seDiff],
      liftCI95: liftCI,
      significant: liftCI[0] > 0 || liftCI[1] < 0,
      weekly: expWeekly,
      randomization: {
        allocation: {
          z: allocZ,
          pValue: normP(allocZ),
          free: groups.free_delivery.assigned,
          control: groups.control.assigned,
        },
        cityBalance: { chiSquare: chi, df: 3, pValue: chiSquare3P(chi) },
        preLaunchOrders: {
          difference: meanA - meanB,
          t: preT,
          pValue: normP(preT),
          freeMean: meanA,
          controlMean: meanB,
        },
        outcomes,
        weeklyNightOrders: {
          method:
            'Two-sided Monte Carlo permutation test preserving observed allocation counts; 1,999 permutations, fixed seed; Holm adjustment across weeks.',
          permutations: 1999,
          adjustment: 'Holm',
          interaction: {
            slope: observedInteractionSlope,
            pValue: interactionP,
            permutations: 1999,
            method:
              'Two-sided group-label permutation of the linear week-by-treatment slope; fixed group sizes.',
          },
          significantWeeks: expWeekly.filter(x => x.significant).map(x => x.week),
        },
        method:
          'Outcome and weekly contrasts use fixed-seed Monte Carlo permutation tests with Holm adjustment. Allocation and pre-launch checks use normal approximations; city balance uses exact chi-square (df=3).',
      },
      balance: {
        maxCityShareGapPctPoints: maxCityGap,
        preLaunchOrdersPerUserDifference: preDiff,
        cityShares: balanceCities,
      },
    },
    steadyState: {
      weeks: steadyWeeks.map(i => String(i + 1).padStart(2, '0')),
      free: steadyGroup.free_delivery.mean,
      control: steadyGroup.control.mean,
      difference: steadyDiff,
      ci95: [steadyDiff - 1.96 * steadySE, steadyDiff + 1.96 * steadySE],
      liftPct: steadyGroup.control.mean
        ? 100 * (steadyGroup.free_delivery.mean / steadyGroup.control.mean - 1)
        : 0,
    },
  };
}

module.exports = { computeExperiment };
