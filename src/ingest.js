const fs = require('node:fs');
const path = require('node:path');
const { IST_OFFSET_MS, LAUNCH_THRESHOLD, cleanDataset, readCsv } = require('./lib/cleaning');
const { computeEconomics } = require('./lib/economics');
const { computeExperiment } = require('./lib/experiment');
const { buildDashboardCube } = require('./lib/cube');
const { writeReports } = require('./lib/reports');
const { olsForecast, round } = require('./lib/stats');

const rootDir = path.join(__dirname, '..');
const rawDir = path.join(rootDir, 'data', 'raw');
const outDir = path.join(rootDir, 'data', 'processed');
const publicDataDir = path.join(rootDir, 'public', 'data');

function loadCosts() {
  const costSheet = JSON.parse(fs.readFileSync(path.join(rawDir, 'cost_sheet.json'), 'utf8'));
  const costs = {
    commissionRate: Number(costSheet.gross_margin_on_goods),
    packagingPerOrder: Number(costSheet.packaging_cost_per_order),
    storeCostPerNight: Number(costSheet.night_store_cost_per_store_per_night_inr),
  };
  if (Object.values(costs).some(v => !Number.isFinite(v))) {
    throw new Error('cost_sheet.json has invalid financial assumptions');
  }
  return costs;
}

function csvCell(v) {
  const s = String(v ?? '');
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function writeCleanOrdersCsv(clean) {
  return new Promise((resolve, reject) => {
    const header = [
      'order_id', 'customer_id', 'store_id', 'rider_id', 'city', 'order_ist', 'status',
      'gmv', 'discount', 'delivery_fee', 'refund_gmv', 'promised_minutes',
      'delivered_minutes', 'is_night', 'since_launch',
    ];
    const stream = fs.createWriteStream(path.join(outDir, 'clean_orders.csv'));
    stream.on('finish', resolve);
    stream.on('error', reject);
    stream.write(`${header.join(',')}\n`);
    for (const x of clean) {
      const ist = new Date(x.ts.getTime() + IST_OFFSET_MS);
      const values = [
        x.order_id, x.customer_id, x.store_id, x.rider_id, x.city,
        ist.toISOString().replace('Z', '+05:30'), x.status, x.gmv, x.discount,
        x.fee, x.refund, x.promised, x.delivery, x.night, x.since,
      ];
      stream.write(`${values.map(csvCell).join(',')}\n`);
    }
    stream.end();
  });
}

async function main() {
  fs.mkdirSync(outDir, { recursive: true });
  fs.mkdirSync(publicDataDir, { recursive: true });

  const [ord, cus, stores, assign, riderCost] = await Promise.all(
    ['orders.csv', 'customers.csv', 'stores.csv', 'experiment_assignment.csv', 'cost_rider_by_hour.csv'].map(
      file => readCsv(rawDir, file)
    )
  );
  const costs = loadCosts();
  const rc = new Map(riderCost.rows.map(x => [+x.hour, +x.rider_cost_per_order]));

  const { clean, delivered, quality } = cleanDataset({ ord, stores, assign });
  const since = clean.filter(x => x.since);
  const night = since.filter(x => x.night);
  const day = since.filter(x => !x.night);

  const econ = computeEconomics({ since, night, day, stores, rc, costs });

  const weeksMap = {};
  for (const x of since) {
    const w = Math.floor((x.ts - LAUNCH_THRESHOLD) / 604800000) + 1;
    const key = `Week ${String(w).padStart(2, '0')}`;
    weeksMap[key] ??= { week: key, orders: 0, night: 0, day: 0, gmv: 0, nightRows: [] };
    weeksMap[key].orders++;
    weeksMap[key].night += x.night ? 1 : 0;
    weeksMap[key].day += x.night ? 0 : 1;
    weeksMap[key].gmv += x.gmv;
    if (x.night) weeksMap[key].nightRows.push(x);
  }
  const sortedWeekKeys = Object.keys(weeksMap).sort((a, b) => Number(a.slice(5)) - Number(b.slice(5)));
  const weeklyStorePool = econ.enabledStores * 7 * costs.storeCostPerNight;
  const weekly = sortedWeekKeys.map(k => {
    const w = weeksMap[k];
    const wn = econ.agg(w.nightRows);
    const nightCmPerOrder = wn.count ? (wn.margin - weeklyStorePool) / wn.count : 0;
    return { week: w.week, orders: w.orders, night: w.night, day: w.day, gmv: w.gmv, nightCmPerOrder };
  });

  const expResult = computeExperiment({
    clean, night, cus, assign, rc, agg: econ.agg, sortedWeekKeys, costs,
  });
  const { experiment, steadyState, nightCust, repeat } = expResult;

  const nightIds = new Set(night.map(x => x.customer_id));
  const nightUserDay = day.filter(x => nightIds.has(x.customer_id));
  const dayByNightUser = new Set(nightUserDay.map(x => x.customer_id));
  const nonNightDay = day.filter(x => !nightIds.has(x.customer_id));
  const nonNightActiveIds = new Set(nonNightDay.map(x => x.customer_id));
  const totalNonNightAssigned = Math.max(1, assign.rows.length - nightIds.size);
  const dayOrdersPerNightUser = nightIds.size ? nightUserDay.length / nightIds.size : 0;
  const dayOrdersPerNonNightActive = nonNightActiveIds.size ? nonNightDay.length / nonNightActiveIds.size : 0;
  const dayOrdersPerNonNightAssigned = nonNightDay.length / totalNonNightAssigned;
  const nightUserDayMetric = {
    nightUsers: nightIds.size,
    dayActiveUsers: dayByNightUser.size,
    dayActiveRate: nightIds.size ? (dayByNightUser.size / nightIds.size) * 100 : 0,
    dayOrders: nightUserDay.length,
    dayOrdersPerNightUser,
    nonNightDayActiveUsers: nonNightActiveIds.size,
    nonNightDayOrders: nonNightDay.length,
    dayOrdersPerNonNightActive,
    dayOrdersPerNonNightAssigned,
    liftVsNonNightActivePct: dayOrdersPerNonNightActive
      ? (dayOrdersPerNightUser / dayOrdersPerNonNightActive - 1) * 100
      : 0,
  };

  const forecast = olsForecast(weekly.map(w => w.night), 4);

  const aiLogText = fs.readFileSync(path.join(rootDir, 'docs', 'AI_LOG.md'), 'utf8');
  const aiJson = aiLogText.match(/```json\s*([\s\S]*?)```/);
  if (!aiJson) throw new Error('docs/AI_LOG.md must contain its M7 JSON evidence block');
  const aiJudgment = { source: 'docs/AI_LOG.md', entries: JSON.parse(aiJson[1]) };

  const localDate = d => new Date(d.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
  const sourceMin = clean.reduce((m, x) => Math.min(m, x.ts.getTime()), Infinity);
  const sourceMax = clean.reduce((m, x) => Math.max(m, x.ts.getTime()), 0);
  const sourcePeriod = {
    start: localDate(new Date(sourceMin)),
    end: localDate(new Date(sourceMax)),
    weeks: Math.floor((sourceMax - sourceMin) / 604800000) + 1,
  };

  const knownNight = night.filter(x => x.delivery != null);
  const knownDay = day.filter(x => x.delivery != null);
  const onTime10 = (knownNight.filter(x => x.delivery <= 10).length / (knownNight.length || 1)) * 100;
  const meanNightMinutes = knownNight.reduce((s, x) => s + x.delivery, 0) / (knownNight.length || 1);
  const meanDayMinutes = knownDay.reduce((s, x) => s + x.delivery, 0) / (knownDay.length || 1);

  const feeWaiverOrders = experiment.groups.free_delivery.orders;
  const feeWaiverCost = feeWaiverOrders * 25;
  const cfoMemo = {
    decision:
      experiment.groups.free_delivery.marginPerUser < experiment.groups.control.marginPerUser
        ? 'Stop the ₹25 night delivery-fee waiver and retain the fee.'
        : 'Retain the fee-waiver offer only under margin guardrails.',
    sourcePeriod,
    nightWindow: '00:00–03:59 IST',
    evidence: {
      fullyLoadedNightMarginPerOrder: econ.aN.cmPer,
      variableNightMarginPerOrder: econ.breakEven.variableNightCm,
      controlVariableNightMarginPerOrder: econ.breakEven.controlVariableNightCm,
      feeWaivedVariableNightMarginPerOrder: econ.breakEven.feeWaivedVariableNightCm,
      dayMarginPerOrder: econ.aD.cmPer,
      nightOrders: night.length,
      ordersPerStoreNight: econ.breakEven.ordersPerStoreNight,
      breakEvenOrders: econ.breakEven.breakEvenOrders,
      controlBreakEvenOrders: econ.breakEven.controlBreakEvenOrders,
      feeWaivedBreakEvenOrders: econ.breakEven.feeWaivedBreakEvenOrders,
      cityRestoredFeeSimulation: econ.breakEven.cityRestoredFeeSimulation,
      feeWaiverOrders,
      feeWaiverCost,
      conversionFree: experiment.groups.free_delivery.conversion,
      conversionControl: experiment.groups.control.conversion,
      conversionDifference:
        experiment.groups.free_delivery.conversion - experiment.groups.control.conversion,
      aovFree: experiment.metricStats.aov.free,
      aovControl: experiment.metricStats.aov.control,
      marginPerUserFree: experiment.groups.free_delivery.marginPerUser,
      marginPerUserControl: experiment.groups.control.marginPerUser,
      marginPerUserDifference:
        experiment.groups.free_delivery.marginPerUser - experiment.groups.control.marginPerUser,
      conversionP: experiment.randomization.outcomes.conversion.pValue,
      aovP: experiment.randomization.outcomes.aov.pValue,
      marginP: experiment.randomization.outcomes.margin.pValue,
      pooledLiftPct: experiment.lift,
      pooledLiftCI95: experiment.liftCI95,
      steadyState,
      nightOnTimeOwnPromise: econ.aN.onTimePct,
      dayOnTimeOwnPromise: econ.aD.onTimePct,
      nightOnTimeAt10Minutes: onTime10,
      nightMeanMinutes: meanNightMinutes,
      dayMeanMinutes: meanDayMinutes,
    },
    assumptions: {
      storeCostPerEnabledStoreNight: costs.storeCostPerNight,
      nightDeliveryFeeWaiver: 25,
      commissionRate: costs.commissionRate,
      packagingPerOrder: costs.packagingPerOrder,
      enabledStores: econ.enabledStores,
      calendarNights: econ.nights,
    },
    risks: [
      `Gurugram (${econ.breakEven.cityRestoredFeeSimulation.find(c => c.city === 'Gurugram')?.ordersPerStoreNight.toFixed(1)}) and Hyderabad (${econ.breakEven.cityRestoredFeeSimulation.find(c => c.city === 'Hyderabad')?.ordersPerStoreNight.toFixed(1)}) remain below the ${econ.breakEven.controlBreakEvenOrders}-order restored-fee break-even; consolidate hubs before expanding.`,
      `Pooled experiment lift fades from +${round(experiment.weekly[0]?.liftPct, 1)}% (Week 1) to ~${round(experiment.weekly.at(-1)?.liftPct, 1)}% (Week ${experiment.weekly.length}); steady-state Weeks 6–8 lift is +${round(steadyState.liftPct, 2)}%.`,
      `Fee-waiver cost (₹${Math.round(feeWaiverCost).toLocaleString('en-IN')}) is inferred from the ₹25 delivery fee; untracked promo funding would worsen ROI.`,
      `Night (15-min) and Day (10-min) use different promise thresholds; common 10-min night on-time is ${round(onTime10, 1)}%.`,
      `If Zippto funds discounts 100%, night CM falls to −₹${Math.abs(econ.sensitivity.nightIfCompanyFundsDiscounts).toFixed(2)}/order.`,
    ],
    periodNote:
      'Order and GMV totals describe the full 16-week source period; experiment and night economics begin 28 September 2026.',
  };

  const fmtRupee2 = v => `${v < 0 ? '−' : ''}₹${Math.abs(v).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const questions = [
    ['Delivered orders after cleaning', delivered.length, 'Count of de-duplicated, non-test delivered rows, all weeks.'],
    ['City net GMV since launch', econ.cities.map(x => `${x.city}: ${fmtRupee2(x.netGmv)}`).join(' · '), 'Delivered GMV less linked refund rows, ranked by city.'],
    ['Night order share since launch', `${round((night.length / since.length) * 100)}%`, 'Delivered orders 00:00–03:59 IST divided by delivered orders since launch.'],
    ['Night/day GMV AOV', `Night ${fmtRupee2(econ.aN.aov)} · Day ${fmtRupee2(econ.aD.aov)}`, 'Gross merchandise value divided by delivered orders.'],
    ['Night/day on-time rate', `Night ${round(econ.aN.onTimePct)}% (15-min promise; ${round(onTime10, 1)}% at 10-min) · Day ${round(econ.aD.onTimePct)}% (10-min)`, 'Delivered minutes ≤ promised minutes among rows with both values present; common 10-min threshold shown for comparability.'],
    ['Night/day contribution margin per order', `Night ${fmtRupee2(econ.aN.cmPer)} · Day ${fmtRupee2(econ.aD.cmPer)}`, `Gross profit on goods (${Math.round(costs.commissionRate * 100)}% × GMV − discount − refunds) + delivery fee − rider, packaging, and allocated store costs.`],
    ['Most negative night CM/order city', econ.cities.filter(x => x.nightOrders).sort((a, b) => a.cmPer - b.cmPer)[0]?.city || 'Insufficient data', 'City with lowest night contribution margin per night order.'],
    ['Night repeat rate', `${round((repeat / (nightCust.size || 1)) * 100)}%`, 'Night customers with 2+ night orders / customers with 1+ night order.'],
    ['Night/day refund rate', `Night ${round((econ.aN.refund / (econ.aN.gmv || 1)) * 100)}% · Day ${round((econ.aD.refund / (econ.aD.gmv || 1)) * 100)}%`, 'Linked refunded GMV divided by delivered GMV.'],
    ['Duplicate order rows removed', `${quality.duplicateOrderRows} order rows; ${quality.duplicateRefundRows} refund rows separately (${quality.duplicatesRemoved} total)`, `${quality.duplicateOrderRows} repeated non-refund order rows and ${quality.duplicateRefundRows} repeated refund rows removed.`],
    ['Raw UTC timestamp rows', quality.utcRows, 'Rows with explicit Z or ±00:00 UTC offset timestamp notation.'],
    ['Experiment night orders per assigned user', `Free ${round(experiment.groups.free_delivery.perUser, 4)} · Control ${round(experiment.groups.control.perUser, 4)} · Lift ${round(experiment.lift)}%`, 'Since launch; all assigned users in denominator (intention to treat).'],
  ].map(([question, answer, definition], i) => ({
    number: i + 1,
    question,
    answer,
    definition,
    query: fs.readFileSync(path.join(rootDir, 'sql', `q${String(i + 1).padStart(2, '0')}.sql`), 'utf8'),
  }));

  const netAll = clean.reduce((s, x) => s + x.gmv - x.refund, 0);
  const data = {
    generatedAt: new Date().toISOString(),
    period: { start: '2026-09-28', end: localDate(econ.end), weeks: weekly.length },
    quality,
    overview: {
      orders: delivered.length,
      netGmv: netAll,
      aov: delivered.length ? delivered.reduce((s, x) => s + x.gmv, 0) / delivered.length : 0,
      nightShare: (night.length / (since.length || 1)) * 100,
      nightCM: econ.aN.cmPer,
      dayCM: econ.aD.cmPer,
      nightRefund: (econ.aN.refund / (econ.aN.gmv || 1)) * 100,
      nightOnTime: econ.aN.onTimePct,
      nightOnTime10Min: onTime10,
      nightCount: night.length,
      dayCount: day.length,
    },
    economics: {
      night: econ.aN,
      day: econ.aD,
      storeNights: econ.storeNights,
      usedStoreNights: econ.usedStoreNights,
      zeroOrderStoreNights: econ.zeroOrderStoreNights,
      enabledStores: econ.enabledStores,
      sensitivity: econ.sensitivity,
      byCityHour: econ.byCityHour,
    },
    cities: econ.cities,
    weekly,
    hours: econ.hours,
    experiment,
    customers: {
      nightActive: nightCust.size,
      repeat,
      repeatRate: (repeat / (nightCust.size || 1)) * 100,
      nightOrders: night.length,
      dayOrders: day.length,
      nightUserDay: nightUserDayMetric,
    },
    forecast,
    cfoMemo,
    aiJudgment,
    questions,
    insights: [
      `Night orders contribute ₹${round(econ.aN.cmPer)}/order after allocating ${econ.enabledStores} stores across ${econ.nights} nights; ending the ₹25 waiver makes Bengaluru & Mumbai profitable immediately.`,
      `Night own-promise on-time is ${round(econ.aN.onTimePct)}% (15-min) vs Day ${round(econ.aD.onTimePct)}% (10-min); at a common 10-min bar, night is ${round(onTime10, 1)}%.`,
      `Free delivery lift is ${round(experiment.lift)}% pooled, decaying from +36.6% (Week 1) to ~0% (Week 8) while cutting variable margin/user by one-third.`,
    ],
  };

  const cubePayload = buildDashboardCube({ since, night, stores, rc, nights: econ.nights, costs });
  await writeCleanOrdersCsv(clean);

  const analysisJson = JSON.stringify(data);
  const cubeJson = JSON.stringify(cubePayload);
  fs.writeFileSync(path.join(outDir, 'analysis.json'), analysisJson);
  fs.writeFileSync(path.join(outDir, 'dashboard-cube.json'), cubeJson);
  fs.writeFileSync(path.join(outDir, 'quality-report.json'), JSON.stringify(quality, null, 2));
  fs.writeFileSync(path.join(publicDataDir, 'analysis.json'), analysisJson);
  fs.writeFileSync(path.join(publicDataDir, 'dashboard-cube.json'), cubeJson);
  writeReports(rootDir, data);

  console.log(
    `Built analysis from ${quality.rawRows.toLocaleString()} raw rows; ${delivered.length.toLocaleString()} delivered rows; removed ${quality.duplicatesRemoved} duplicates.`
  );
}

main().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
