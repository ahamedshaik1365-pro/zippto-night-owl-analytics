/**
 * Pure math and statistical helpers for Zippto Night Owl analytics.
 */

function round(value, digits = 2) {
  return Number.isFinite(value) ? Number(value.toFixed(digits)) : null;
}

function erf(x) {
  const sign = x < 0 ? -1 : 1;
  const a = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * a);
  const poly =
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t +
      0.254829592) *
    t;
  return sign * (1 - poly * Math.exp(-a * a));
}

function normP(z) {
  return 1 - erf(Math.abs(z) / Math.SQRT2);
}

/**
 * Exact upper-tail p-value for a chi-square distribution with df = 3:
 *   P(chi^2_3 <= x) = erf(sqrt(x / 2)) - sqrt(2x / pi) * exp(-x / 2)
 */
function chiSquare3P(x) {
  if (!Number.isFinite(x) || x <= 0) return 1;
  const z = Math.sqrt(x / 2);
  const cdf = erf(z) - (2 / Math.sqrt(Math.PI)) * z * Math.exp(-x / 2);
  return Math.max(0, Math.min(1, 1 - cdf));
}

function metricCI(freeVals, controlVals) {
  const mean = arr => arr.reduce((sum, x) => sum + x, 0) / (arr.length || 1);
  const variance = (arr, m) =>
    arr.reduce((sum, x) => sum + (x - m) ** 2, 0) / Math.max(1, arr.length - 1);
  const ma = mean(freeVals);
  const mb = mean(controlVals);
  const se = Math.sqrt(
    variance(freeVals, ma) / Math.max(1, freeVals.length) +
      variance(controlVals, mb) / Math.max(1, controlVals.length)
  );
  const difference = ma - mb;
  return {
    free: ma,
    control: mb,
    difference,
    se,
    ci95: [difference - 1.96 * se, difference + 1.96 * se],
    significant: Math.abs(difference) > 1.96 * se,
  };
}

function trendSlope(values) {
  const xm = (values.length - 1) / 2;
  const ym = values.reduce((a, b) => a + b, 0) / (values.length || 1);
  const denom = values.reduce((s, _, i) => s + (i - xm) ** 2, 0);
  if (!denom) return 0;
  return values.reduce((s, y, i) => s + (i - xm) * (y - ym), 0) / denom;
}

function createPrng(initialSeed = 947031) {
  let seed = initialSeed;
  return () => {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  };
}

/**
 * Two-sided 95% t critical values for small degrees of freedom (df = n - 2).
 */
const T_CRIT_95 = {
  1: 12.706,
  2: 4.303,
  3: 3.182,
  4: 2.776,
  5: 2.571,
  6: 2.447,
  7: 2.365,
  8: 2.306,
  9: 2.262,
  10: 2.228,
};

/**
 * Ordinary Least Squares (OLS) linear trend forecast over observed weekly night orders
 * with 95% prediction intervals.
 */
function olsForecast(weeklyCounts, horizon = 4) {
  const n = weeklyCounts.length;
  const xs = weeklyCounts.map((_, i) => i + 1);
  const xBar = xs.reduce((s, x) => s + x, 0) / (n || 1);
  const yBar = weeklyCounts.reduce((s, y) => s + y, 0) / (n || 1);
  const sxx = xs.reduce((s, x) => s + (x - xBar) ** 2, 0);
  const sxy = xs.reduce((s, x, i) => s + (x - xBar) * (weeklyCounts[i] - yBar), 0);
  const slope = sxx ? sxy / sxx : 0;
  const intercept = yBar - slope * xBar;

  const sse = xs.reduce((s, x, i) => {
    const fitted = intercept + slope * x;
    return s + (weeklyCounts[i] - fitted) ** 2;
  }, 0);
  const df = Math.max(1, n - 2);
  const residualSe = Math.sqrt(sse / df);
  const tCrit = T_CRIT_95[df] || 1.96;

  return Array.from({ length: horizon }, (_, idx) => {
    const xFuture = n + idx + 1;
    const predicted = Math.max(0, intercept + slope * xFuture);
    const predSe = residualSe * Math.sqrt(1 + 1 / Math.max(1, n) + (xFuture - xBar) ** 2 / (sxx || 1));
    return {
      weekAhead: idx + 1,
      orders: predicted,
      lower: Math.max(0, predicted - tCrit * predSe),
      upper: predicted + tCrit * predSe,
      slope: round(slope, 2),
      method: `OLS linear trend over ${n} observed launch weeks (slope ${round(slope, 1)} orders/week) with 95% prediction interval (df=${df})`,
    };
  });
}

module.exports = {
  round,
  erf,
  normP,
  chiSquare3P,
  metricCI,
  trendSlope,
  createPrng,
  olsForecast,
};
