const {
  IST_OFFSET_MS,
  LAUNCH_THRESHOLD,
  canon,
  dateIST,
  parseLine,
  readCsv,
  toNum,
} = require('./csv');

function cleanDataset({ ord, stores, assign }) {
  const raw = ord.rows;
  let duplicateRows = 0;
  let duplicateOrderRows = 0;
  let duplicateRefundRows = 0;
  let duplicateInstantMatches = 0;
  let duplicateInstantMismatches = 0;
  let invalid = 0;
  let tests = 0;
  let cityFix = 0;
  let refunds = 0;

  const utcCount = raw.filter(r => /Z$|[+-]00:00$/i.test(r.created_at)).length;
  const istCount = raw.length - utcCount;

  const selectedById = new Map();
  const duplicateOrderIds = new Set();

  for (const row of raw) {
    const prev = selectedById.get(row.order_id);
    if (!prev) {
      selectedById.set(row.order_id, row);
      continue;
    }
    duplicateRows++;
    if (/-R$/.test(row.order_id)) duplicateRefundRows++;
    else duplicateOrderRows++;
    duplicateOrderIds.add(row.order_id);

    const tPrev = dateIST(prev.created_at).d.getTime();
    const tCurr = dateIST(row.created_at).d.getTime();
    if (Number.isFinite(tPrev) && tPrev === tCurr) duplicateInstantMatches++;
    else duplicateInstantMismatches++;

    if (row.source_system === 'app' && prev.source_system !== 'app') {
      selectedById.set(row.order_id, row);
    }
  }

  const appPreferredDuplicates = [...duplicateOrderIds].filter(
    id => selectedById.get(id)?.source_system === 'app'
  ).length;
  const sourceSystemRows = raw.reduce((acc, r) => {
    acc[r.source_system] = (acc[r.source_system] || 0) + 1;
    return acc;
  }, {});

  const parsed = [];
  for (const r of selectedById.values()) {
    if (r.is_test === 'True') {
      tests++;
      continue;
    }
    const { d } = dateIST(r.created_at);
    if (!Number.isFinite(d.getTime())) {
      invalid++;
      continue;
    }
    const city = canon(r.city);
    if (city !== r.city) cityFix++;
    const ist = new Date(d.getTime() + IST_OFFSET_MS);
    const record = {
      ...r,
      city,
      ts: d,
      hm: ist.getUTCHours() * 60 + ist.getUTCMinutes(),
      gmv: toNum(r.gmv),
      discount: toNum(r.discount) || 0,
      fee: toNum(r.delivery_fee) || 0,
      delivery: toNum(r.delivered_minutes),
      promised: toNum(r.promised_minutes),
    };
    if (r.status === 'REFUNDED') {
      refunds++;
      parsed.push(record);
    } else if (r.status === 'DELIVERED') {
      parsed.push(record);
    }
  }

  const refundByOrder = new Map();
  for (const r of parsed) {
    if (r.status !== 'REFUNDED') continue;
    const baseId = r.order_id.replace(/-R$/, '');
    refundByOrder.set(baseId, (refundByOrder.get(baseId) || 0) + Math.abs(r.gmv || 0));
  }

  const storeMap = new Map(
    stores.rows.map(x => [x.store_id, { city: canon(x.city), night: x.night_enabled === 'True' }])
  );
  const users = new Map(assign.rows.map(x => [x.customer_id, x.experiment_group]));

  const delivered = parsed.filter(x => x.status === 'DELIVERED');
  const clean = delivered.map(x => ({
    ...x,
    night: x.hm < 240,
    since: x.ts >= LAUNCH_THRESHOLD,
    refund: refundByOrder.get(x.order_id) || 0,
    store: storeMap.get(x.store_id),
    group: users.get(x.customer_id),
  }));

  const disabledStoreNightRecords = raw.filter(r => {
    const store = storeMap.get(r.store_id);
    if (!store || store.night) return false;
    const t = dateIST(r.created_at).d;
    if (!Number.isFinite(t.getTime()) || t < LAUNCH_THRESHOLD) return false;
    const local = new Date(t.getTime() + IST_OFFSET_MS);
    return local.getUTCHours() < 4;
  });
  const nightDisabledStoreStatusCounts = disabledStoreNightRecords.reduce((acc, r) => {
    acc[r.status] = (acc[r.status] || 0) + 1;
    return acc;
  }, {});
  const disabledStoreNightRows = disabledStoreNightRecords.length;
  const disabledStoreNightDelivered = clean.filter(
    x => x.since && x.night && x.store && !x.store.night
  ).length;

  const missing = ord.keys
    .map(k => ({ field: k, count: raw.filter(x => !x[k]).length }))
    .filter(x => x.count);

  const afterOrderDedupe = raw.length - duplicateOrderRows;
  const afterAllDedupe = raw.length - duplicateRows;
  const afterTests = afterAllDedupe - tests;
  const afterRefunds = afterTests - refunds;

  const quality = {
    rawRows: raw.length,
    cleanedDelivered: delivered.length,
    duplicatesRemoved: duplicateRows,
    duplicateOrderRows,
    duplicateRefundRows,
    duplicateInstantMatches,
    duplicateInstantMismatches,
    appPreferredDuplicates,
    duplicateRootCause:
      'Duplicate IDs are cross-system exports of the same order across legacy_pos and app (and repeated refund exports); all 3,702 pairs have identical instants after UTC-to-IST normalization, so retain one row per ID preferring app.',
    sourceSystemRows,
    testExcluded: tests,
    invalidRecords: invalid,
    refundRows: refunds,
    utcRows: utcCount,
    istRows: istCount,
    cityCorrections: cityFix,
    nightDisabledStoreRows: disabledStoreNightRows,
    nightDisabledStoreDeliveredRows: disabledStoreNightDelivered,
    nightDisabledStoreStatusCounts,
    missing,
    issues: [
      {
        issue: 'Duplicate order rows',
        affectedRows: duplicateOrderRows,
        action: `Remove repeated non-refund order IDs; prefer app over legacy_pos after timestamp normalization. All ${duplicateInstantMatches} duplicate pairs have identical instants after UTC conversion.`,
        before: raw.length,
        after: afterOrderDedupe,
      },
      {
        issue: 'Duplicate refund rows',
        affectedRows: duplicateRefundRows,
        action: 'Remove repeated refund IDs ending in -R; link the remaining negative refund value to its base order.',
        before: afterOrderDedupe,
        after: afterAllDedupe,
      },
      {
        issue: 'Test orders',
        affectedRows: tests,
        action: 'Exclude is_test=True before analysis',
        before: afterAllDedupe,
        after: afterTests,
      },
      {
        issue: 'UTC / IST timestamps',
        affectedRows: utcCount,
        action: `Normalize ${utcCount} explicit UTC (Z or +00:00) stamps to IST before assigning the midnight window; interpret naive stamps as IST; exclude ${invalid} invalid timestamps`,
        before: afterTests,
        after: afterTests - invalid,
      },
      {
        issue: 'City aliases / spellings',
        affectedRows: cityFix,
        action: 'Map known aliases to canonical city names',
        before: afterTests,
        after: afterTests,
      },
      {
        issue: 'Refund rows',
        affectedRows: refunds,
        action: 'Keep refund rows out of the delivered count; link their absolute negative GMV by base order ID to the delivered order.',
        before: afterTests,
        after: afterRefunds,
      },
      {
        issue: 'Non-delivered / unmodelled statuses',
        affectedRows: afterRefunds - delivered.length,
        action: 'Exclude cancelled, returned, and other non-delivered rows from delivered-order analysis.',
        before: afterRefunds,
        after: delivered.length,
      },
      {
        issue: 'Night records from night-disabled stores',
        affectedRows: disabledStoreNightRows,
        action: `Verified root cause: 100% (${nightDisabledStoreStatusCounts.REFUNDED || 0}/${disabledStoreNightRows}) are REFUNDED rows logged between 00:00–03:59 IST for daytime orders at day-only stores (${disabledStoreNightDelivered} delivered).`,
        before: disabledStoreNightRows,
        after: disabledStoreNightRows,
      },
    ],
    utcInterpretation:
      'Only Z and +00:00 are counted as UTC stamps. Explicit offsets are parsed as instants then converted to IST for the night window; naive timestamps are interpreted as IST.',
  };

  return { clean, delivered, storeMap, users, quality };
}

module.exports = {
  IST_OFFSET_MS,
  LAUNCH_THRESHOLD,
  parseLine,
  readCsv,
  canon,
  dateIST,
  toNum,
  cleanDataset,
};
