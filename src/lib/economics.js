const { canon, IST_OFFSET_MS, LAUNCH_THRESHOLD } = require('./cleaning');

function createAggregator({ rc, commissionRate, packagingPerOrder }) {
  return function agg(arr) {
    const count = arr.length;
    const gmv = arr.reduce((s, x) => s + (x.gmv || 0), 0);
    const discount = arr.reduce((s, x) => s + x.discount, 0);
    const refund = arr.reduce((s, x) => s + x.refund, 0);
    const fees = arr.reduce((s, x) => s + x.fee, 0);
    const known = arr.filter(x => x.delivery != null && x.promised != null).length;
    const onTime = arr.filter(
      x => x.delivery != null && x.promised != null && x.delivery <= x.promised
    ).length;
    const riderCost = arr.reduce((s, x) => s + (rc.get((x.hm / 60) | 0) || 0), 0);
    const packagingCost = count * packagingPerOrder;
    const grossProfitGoods = arr.reduce(
      (s, x) => s + commissionRate * ((x.gmv || 0) - x.discount - x.refund),
      0
    );
    const revenue = grossProfitGoods + fees;
    return {
      count,
      gmv,
      netGmv: gmv - refund,
      discount,
      refund,
      fees,
      onTime,
      onTimeDenominator: known,
      onTimePct: known ? (onTime / known) * 100 : 0,
      aov: count ? gmv / count : 0,
      riderCost,
      packagingCost,
      grossProfitGoods,
      deliveryRevenue: fees,
      revenue,
      margin: revenue - riderCost - packagingCost,
    };
  };
}

function computeEconomics({ since, night, day, stores, rc, costs }) {
  const { commissionRate, packagingPerOrder, storeCostPerNight } = costs;
  const agg = createAggregator({ rc, commissionRate, packagingPerOrder });

  const aN = agg(night);
  const aD = agg(day);

  const enabledStores = stores.rows.filter(x => x.night_enabled === 'True').length;
  const end = new Date(since.reduce((m, x) => Math.max(m, x.ts.getTime()), 0));
  const endIST = new Date(end.getTime() + IST_OFFSET_MS);
  const startIST = new Date(LAUNCH_THRESHOLD.getTime() + IST_OFFSET_MS);
  const nights =
    Math.floor(
      (Date.UTC(endIST.getUTCFullYear(), endIST.getUTCMonth(), endIST.getUTCDate()) -
        Date.UTC(startIST.getUTCFullYear(), startIST.getUTCMonth(), startIST.getUTCDate())) /
        86400000
    ) + 1;

  const fixedPool = enabledStores * nights * storeCostPerNight;
  aN.storeCost = fixedPool;
  aN.margin -= fixedPool;
  aN.cmPer = aN.count ? aN.margin / aN.count : 0;
  aD.storeCost = 0;
  aD.cmPer = aD.count ? aD.margin / aD.count : 0;

  const cityNames = [...new Set(since.map(x => x.city))];
  const cities = cityNames
    .map(city => {
      const all = since.filter(x => x.city === city);
      const nn = all.filter(x => x.night);
      const a = agg(nn);
      const enabled = stores.rows.filter(
        x => x.night_enabled === 'True' && canon(x.city) === city
      ).length;
      a.storeCost = enabled * nights * storeCostPerNight;
      a.margin -= a.storeCost;
      a.cmPer = a.count ? a.margin / a.count : 0;
      return {
        city,
        enabledStores: enabled,
        netGmv: all.reduce((s, x) => s + x.gmv - x.refund, 0),
        nightOrders: a.count,
        storeCost: a.storeCost,
        nightMargin: a.margin,
        cmPer: a.cmPer,
        orders: all.length,
      };
    })
    .sort((a, b) => b.netGmv - a.netGmv);

  const nightCountsByCity = new Map();
  for (const x of night) {
    nightCountsByCity.set(x.city, (nightCountsByCity.get(x.city) || 0) + 1);
  }

  const byCityHour = [];
  for (const city of cityNames) {
    const enabled = stores.rows.filter(
      x => x.night_enabled === 'True' && canon(x.city) === city
    ).length;
    const cityPool = enabled * nights * storeCostPerNight;
    for (let h = 0; h < 24; h++) {
      const rows = since.filter(x => x.city === city && ((x.hm / 60) | 0) === h);
      if (!rows.length) continue;
      const z = agg(rows);
      const nightBand = h < 4;
      const fixedCost = nightBand
        ? (cityPool * rows.length) / Math.max(1, nightCountsByCity.get(city) || 0)
        : 0;
      const margin = z.revenue - z.riderCost - z.packagingCost - fixedCost;
      byCityHour.push({
        city,
        hour: h,
        band: nightBand ? 'Night' : 'Day',
        orders: z.count,
        gmv: z.gmv,
        discount: z.discount,
        refund: z.refund,
        grossProfitOnGoods: z.grossProfitGoods,
        deliveryRevenue: z.deliveryRevenue,
        riderCost: z.riderCost,
        packagingCost: z.packagingCost,
        storeCost: fixedCost,
        margin,
        cmPerOrder: margin / z.count,
      });
    }
  }

  const hours = Array.from({ length: 24 }, (_, h) => {
    const subset = since.filter(x => ((x.hm / 60) | 0) === h);
    const z = agg(subset);
    return {
      hour: h,
      orders: z.count,
      margin: z.margin - (h < 4 ? fixedPool * (z.count / (aN.count || 1)) : 0),
      revenue: z.revenue,
      cost: z.riderCost + z.packagingCost,
    };
  });

  // Separated variable CM scenarios without double-subtracting the ₹25 delivery fee (N-02)
  const controlNight = night.filter(x => x.group === 'control');
  const freeNight = night.filter(x => x.group === 'free_delivery');
  const aControlNight = agg(controlNight);
  const aFreeNight = agg(freeNight);

  const variableNightCm = night.length
    ? (aN.revenue - aN.riderCost - aN.packagingCost) / night.length
    : 0;
  const controlVariableNightCm = controlNight.length
    ? aControlNight.margin / controlNight.length
    : 0;
  const feeWaivedVariableNightCm = freeNight.length ? aFreeNight.margin / freeNight.length : 0;

  const breakEvenOrders = Math.ceil(storeCostPerNight / (variableNightCm || 1));
  const controlBreakEvenOrders = Math.ceil(storeCostPerNight / (controlVariableNightCm || 1));
  const feeWaivedBreakEvenOrders =
    feeWaivedVariableNightCm > 0 ? Math.ceil(storeCostPerNight / feeWaivedVariableNightCm) : null;

  // City-level simulation assuming ₹25 delivery fee is restored on all night orders
  const restoredFee = 25;
  const cityRestoredFeeSimulation = cities.map(c => {
    const cityNight = night.filter(x => x.city === c.city);
    const a = agg(cityNight);
    const extraFeeRevenue = cityNight.reduce((s, x) => s + Math.max(0, restoredFee - x.fee), 0);
    const restoredVarMargin = a.margin + extraFeeRevenue;
    const restoredNetMargin = restoredVarMargin - c.storeCost;
    const storeNights = c.enabledStores * nights;
    return {
      city: c.city,
      nightOrders: c.nightOrders,
      ordersPerStoreNight: storeNights ? c.nightOrders / storeNights : 0,
      currentCmPerOrder: c.cmPer,
      restoredCmPerOrder: c.nightOrders ? restoredNetMargin / c.nightOrders : 0,
      restoredNetMargin,
      profitable: restoredNetMargin > 0,
      action:
        restoredNetMargin > 0
          ? 'Keep open; end ₹25 waiver'
          : 'Consolidate 4 → 2 night hubs or pause',
    };
  });

  const usedStoreNights = new Set(
    night
      .filter(x => x.store?.night)
      .map(x => `${x.store_id}|${new Date(x.ts.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10)}`)
  ).size;

  return {
    agg,
    aN,
    aD,
    end,
    nights,
    enabledStores,
    fixedPool,
    cities,
    hours,
    byCityHour,
    usedStoreNights,
    storeNights: enabledStores * nights,
    zeroOrderStoreNights: enabledStores * nights - usedStoreNights,
    sensitivity: {
      nightIfCompanyFundsDiscounts:
        aN.cmPer - ((1 - commissionRate) * aN.discount) / (aN.count || 1),
      dayIfCompanyFundsDiscounts:
        aD.cmPer - ((1 - commissionRate) * aD.discount) / (aD.count || 1),
      nightIfRefundsNotNetted: aN.cmPer + (commissionRate * aN.refund) / (aN.count || 1),
    },
    breakEven: {
      variableNightCm,
      controlVariableNightCm,
      feeWaivedVariableNightCm,
      ordersPerStoreNight: aN.storeCost ? night.length / (enabledStores * nights) : 0,
      breakEvenOrders,
      controlBreakEvenOrders,
      feeWaivedBreakEvenOrders,
      cityRestoredFeeSimulation,
    },
  };
}

module.exports = { createAggregator, computeEconomics };
