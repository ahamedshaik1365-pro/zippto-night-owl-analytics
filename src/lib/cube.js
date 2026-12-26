const { canon, LAUNCH_THRESHOLD } = require('./cleaning');

/**
 * Builds the privacy-safe aggregated dashboard cube (zero customer_id / order_id fields)
 * and a full marginal-rollup repeatCube supporting ANY combination of partial or full filters
 * via 'ALL' wildcard keys (fixes N-07).
 */
function buildDashboardCube({ since, night, stores, rc, nights, costs }) {
  const { commissionRate, packagingPerOrder, storeCostPerNight } = costs;

  const cityNightCounts = new Map();
  for (const x of night) {
    cityNightCounts.set(x.city, (cityNightCounts.get(x.city) || 0) + 1);
  }

  const enabledByCity = new Map();
  for (const s of stores.rows) {
    if (s.night_enabled === 'True') {
      const c = canon(s.city);
      enabledByCity.set(c, (enabledByCity.get(c) || 0) + 1);
    }
  }

  const cubeMap = new Map();
  const repeatCounts = new Map();

  for (const x of since) {
    const hour = (x.hm / 60) | 0;
    const week = `Week ${String(Math.floor((x.ts - LAUNCH_THRESHOLD) / 604800000) + 1).padStart(2, '0')}`;
    const group = x.group || 'Unassigned';
    const band = hour < 4 ? 'Night' : 'Day';
    const key = [x.city, hour, week, group].join('|');

    let cell = cubeMap.get(key);
    if (!cell) {
      cell = {
        city: x.city,
        hour,
        band,
        week,
        group,
        orders: 0,
        gmv: 0,
        refund: 0,
        discount: 0,
        grossProfitGoods: 0,
        deliveryRevenue: 0,
        riderCost: 0,
        packagingCost: 0,
        storeCost: 0,
        onTimeNumerator: 0,
        onTimeDenominator: 0,
      };
      cubeMap.set(key, cell);
    }

    cell.orders++;
    cell.gmv += x.gmv || 0;
    cell.refund += x.refund || 0;
    cell.discount += x.discount || 0;
    cell.grossProfitGoods += commissionRate * ((x.gmv || 0) - x.discount - (x.refund || 0));
    cell.deliveryRevenue += x.fee;
    cell.riderCost += rc.get(hour) || 0;
    cell.packagingCost += packagingPerOrder;
    if (x.delivery != null && x.promised != null) {
      cell.onTimeDenominator++;
      if (x.delivery <= x.promised) cell.onTimeNumerator++;
    }
    if (hour < 4) {
      const enabled = enabledByCity.get(x.city) || 0;
      cell.storeCost +=
        (enabled * nights * storeCostPerNight) / Math.max(1, cityNightCounts.get(x.city) || 1);
    }

    // Emit all 16 combinations of (city|ALL, band|ALL, week|ALL, group|ALL) for exact repeat rate
    const cities = [x.city, 'ALL'];
    const bands = [band, 'ALL'];
    const weeks = [week, 'ALL'];
    const groups = [group, 'ALL'];
    for (const c of cities) {
      for (const b of bands) {
        for (const w of weeks) {
          for (const g of groups) {
            const rkey = `${c}|${b}|${w}|${g}|${x.customer_id}`;
            repeatCounts.set(rkey, (repeatCounts.get(rkey) || 0) + 1);
          }
        }
      }
    }
  }

  const cube = [...cubeMap.values()].map(z => ({
    ...z,
    contributionMargin:
      z.grossProfitGoods + z.deliveryRevenue - z.riderCost - z.packagingCost - z.storeCost,
  }));

  const repeatCubeMap = new Map();
  for (const [key, count] of repeatCounts.entries()) {
    const [city, band, week, group] = key.split('|');
    const rkey = `${city}|${band}|${week}|${group}`;
    let aggRow = repeatCubeMap.get(rkey);
    if (!aggRow) {
      aggRow = { city, band, week, group, activeUsers: 0, repeatUsers: 0 };
      repeatCubeMap.set(rkey, aggRow);
    }
    aggRow.activeUsers++;
    if (count >= 2) aggRow.repeatUsers++;
  }

  return { cube, repeat: [...repeatCubeMap.values()] };
}

module.exports = { buildDashboardCube };
