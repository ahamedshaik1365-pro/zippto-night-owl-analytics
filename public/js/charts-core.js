import { card, escapeHtml, money2, num } from './formatters.js';

/**
 * Pure inline SVG charts: Night Margin Waterfall & City Break-Even Chart.
 * Uses proportional 1:1 coordinate widths (540 compact / 920 full) so text never inflates,
 * bars stay sleek (<=44px), and hover/focus shows a vertical crosshair + tooltip.
 */

export function buildWaterfallSteps(nightEcon) {
  const n = nightEcon.count || 1;
  const gp = nightEcon.grossProfitGoods / n;
  const fee = nightEcon.deliveryRevenue / n;
  const rider = -(nightEcon.riderCost / n);
  const pack = -(nightEcon.packagingCost / n);
  const varCm = gp + fee + rider + pack;
  const store = -(nightEcon.storeCost / n);
  const total = varCm + store;

  return [
    { label: 'Goods GP', short: 'Goods GP', delta: gp, start: 0, end: gp, kind: 'pos' },
    { label: 'Delivery fee', short: 'Fee', delta: fee, start: gp, end: gp + fee, kind: 'pos' },
    { label: 'Rider cost', short: 'Rider', delta: rider, start: gp + fee, end: gp + fee + rider, kind: 'neg' },
    { label: 'Packaging', short: 'Pack', delta: pack, start: gp + fee + rider, end: varCm, kind: 'neg' },
    { label: 'Variable CM', short: 'Var CM', delta: varCm, start: 0, end: varCm, kind: 'sub' },
    { label: 'Store fixed', short: 'Store', delta: store, start: varCm, end: total, kind: 'neg' },
    { label: 'Loaded CM', short: 'Loaded', delta: total, start: 0, end: total, kind: 'total' },
  ];
}

export function waterfallChart(nightEcon, dayEcon, compact = false, assumptions = null) {
  const steps = buildWaterfallSteps(nightEcon);
  const cmGap = (Math.round(dayEcon.cmPer * 100) - Math.round(nightEcon.cmPer * 100)) / 100;
  const gpPct = assumptions ? Math.round(assumptions.commissionRate * 100) : 22;
  const packAmt = assumptions ? assumptions.packagingPerOrder : 7;
  const storeAmt = assumptions ? assumptions.storeCostPerEnabledStoreNight : 2300;
  const W = compact ? 540 : 920;
  const H = 232;
  const pad = { top: 24, right: 16, bottom: 36, left: 48 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const yMin = -40;
  const yMax = 120;
  const yScale = v => pad.top + ((yMax - v) / (yMax - yMin)) * plotH;
  const stepW = plotW / steps.length;
  const barW = Math.min(44, stepW * 0.56);

  const gridSvg = [-40, 0, 40, 80, 120]
    .map(v => {
      const y = yScale(v);
      const isZero = v === 0;
      return `
        <line x1="${pad.left}" y1="${y}" x2="${W - pad.right}" y2="${y}"
              stroke="${isZero ? 'var(--border-strong)' : 'var(--chart-grid)'}"
              stroke-width="${isZero ? 1.2 : 1}" stroke-dasharray="${isZero ? '' : '2 3'}" />
        <text x="${pad.left - 8}" y="${y + 4}" text-anchor="end" font-size="11" fill="var(--muted)">${v < 0 ? '−' : ''}₹${Math.abs(v)}</text>`;
    })
    .join('');

  const barsSvg = steps
    .map((s, i) => {
      const cx = pad.left + stepW * (i + 0.5);
      const x = cx - barW / 2;
      const y1 = yScale(Math.max(s.start, s.end));
      const y2 = yScale(Math.min(s.start, s.end));
      const h = Math.max(2, y2 - y1);
      const fill =
        s.kind === 'pos'
          ? 'var(--positive)'
          : s.kind === 'neg'
            ? 'var(--negative)'
            : s.kind === 'sub'
              ? 'var(--chart-line)'
              : s.delta < 0
                ? 'var(--negative)'
                : 'var(--positive)';
      const tip = `${s.label}: ${money2(s.delta, true)} (running: ${money2(s.end, true)})`;
      const valY = s.delta >= 0 ? y1 - 6 : y2 + 13;
      return `
        <g tabindex="0" data-tip="${escapeHtml(tip)}" data-cx="${cx}" aria-label="${escapeHtml(tip)}">
          <rect x="${x}" y="${y1}" width="${barW}" height="${h}" rx="3" fill="${fill}" opacity="${s.kind === 'sub' ? '0.82' : '0.88'}" />
          <text x="${cx}" y="${valY}" text-anchor="middle" font-size="11" font-weight="500" fill="var(--ink)">${money2(s.delta, s.kind !== 'total')}</text>
          <text x="${cx}" y="${H - 10}" text-anchor="middle" font-size="11" fill="var(--muted)">${escapeHtml(s.short)}</text>
        </g>`;
    })
    .join('');

  const summary = `Night orders earn +₹${(nightEcon.grossProfitGoods / nightEcon.count).toFixed(2)} goods GP and +₹${(nightEcon.deliveryRevenue / nightEcon.count).toFixed(2)} fee, leaving +₹${((nightEcon.revenue - nightEcon.riderCost - nightEcon.packagingCost) / nightEcon.count).toFixed(2)} variable CM before −₹${(nightEcon.storeCost / nightEcon.count).toFixed(2)} fixed store cost pulls loaded CM to ${money2(nightEcon.cmPer)}.`;

  const tableRows = steps
    .map(
      s =>
        `<tr><td>${escapeHtml(s.label)}</td><td class="num">${money2(s.delta, true)}</td><td class="num">${money2(s.end, true)}</td></tr>`
    )
    .join('');

  return card(
    `Fixed store cost (−₹${(nightEcon.storeCost / nightEcon.count).toFixed(2)}/order) pulls night margin negative`,
    `Night unit economics per order · Day comparison: ${money2(dayEcon.cmPer, true)} (gap ₹${cmGap.toFixed(2)})`,
    `<div class="chart-wrap">
      <svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Night order contribution margin waterfall">
        <title>Night Contribution Margin Waterfall</title>
        <desc>${escapeHtml(summary)}</desc>
        ${gridSvg}
        <line class="chart-crosshair" x1="0" y1="${pad.top}" x2="0" y2="${H - pad.bottom}" />
        ${barsSvg}
      </svg>
      <div class="chart-tooltip" role="tooltip"></div>
    </div>
    <p class="chart-note">Basis: ${gpPct}% goods GP on (GMV − discount − linked refunds) + fee − hourly rider − ₹${packAmt} pack − ₹${num(storeAmt)}/store-night pool (n=${num(nightEcon.count)}).</p>
    <details class="disclosure">
      <summary>View reconciled waterfall table</summary>
      <div class="table-wrap"><table>
        <thead><tr><th>Component</th><th class="num">₹ / Order</th><th class="num">Running total</th></tr></thead>
        <tbody>${tableRows}</tbody>
      </table></div>
    </details>`
  );
}

export function cityBreakEvenChart(simRows, threshold = 39, compact = false, assumptions = null, paidVarCm = 59.13) {
  const storeAmt = assumptions ? assumptions.storeCostPerEnabledStoreNight : 2300;
  const feeAmt = assumptions ? assumptions.nightDeliveryFeeWaiver : 25;
  const W = compact ? 540 : 920;
  const H = 232;
  const pad = { top: 26, right: 20, bottom: 36, left: 48 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const yMax = Math.max(52, ...simRows.map(c => c.ordersPerStoreNight + 8));
  const yScale = v => pad.top + ((yMax - v) / yMax) * plotH;
  const threshY = yScale(threshold);
  const stepW = plotW / simRows.length;
  const barW = Math.min(compact ? 46 : 54, stepW * 0.44);

  const gridSvg = [0, 15, 30, 45]
    .map(v => {
      const y = yScale(v);
      return `
        <line x1="${pad.left}" y1="${y}" x2="${W - pad.right}" y2="${y}" stroke="var(--chart-grid)" stroke-width="1" stroke-dasharray="2 3" />
        <text x="${pad.left - 8}" y="${y + 4}" text-anchor="end" font-size="11" fill="var(--muted)">${v}</text>`;
    })
    .join('');

  const barsSvg = simRows
    .map((c, i) => {
      const cx = pad.left + stepW * (i + 0.5);
      const x = cx - barW / 2;
      const y = yScale(c.ordersPerStoreNight);
      const h = yScale(0) - y;
      const above = c.ordersPerStoreNight >= threshold;
      const gap = c.ordersPerStoreNight - threshold;
      const tip = `${c.city}: ${c.ordersPerStoreNight.toFixed(1)} ord/store-night (${gap >= 0 ? '+' : '−'}${Math.abs(gap).toFixed(1)} vs ${threshold})`;
      return `
        <g tabindex="0" data-tip="${escapeHtml(tip)}" data-cx="${cx}" aria-label="${escapeHtml(tip)}">
          <rect x="${x}" y="${y}" width="${barW}" height="${h}" rx="4" fill="${above ? 'var(--positive)' : 'var(--negative)'}" opacity="0.86" />
          <text x="${cx}" y="${y - 7}" text-anchor="middle" font-size="11" font-weight="500" fill="var(--ink)">${c.ordersPerStoreNight.toFixed(1)}</text>
          <text x="${cx}" y="${H - 10}" text-anchor="middle" font-size="11" font-weight="500" fill="var(--muted)">${escapeHtml(c.city)}</text>
        </g>`;
    })
    .join('');

  const tableRows = simRows
    .map(c => {
      const bufferPct = ((c.ordersPerStoreNight - threshold) / c.ordersPerStoreNight) * 100;
      const neededPct = ((threshold - c.ordersPerStoreNight) / c.ordersPerStoreNight) * 100;
      const sensitivity =
        c.ordersPerStoreNight >= threshold
          ? `Can absorb ~${Math.round(bufferPct)}% order loss`
          : `Needs ~${Math.round(neededPct)}% more volume`;
      return `<tr>
        <td><strong>${escapeHtml(c.city)}</strong></td>
        <td class="num">${c.ordersPerStoreNight.toFixed(1)}</td>
        <td class="num">${c.ordersPerStoreNight >= threshold ? '<span class="pill good">Above 39</span>' : '<span class="pill bad">Below 39</span>'}</td>
        <td>${sensitivity}</td>
      </tr>`;
    })
    .join('');

  return card(
    'Bengaluru (45.0) and Mumbai (40.1) clear the 39-order restored-fee bar; Gurugram and Hyderabad do not',
    'Observed night orders per enabled store-night vs restored ₹25 fee break-even threshold (39)',
    `<div class="chart-wrap">
      <svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="City night orders per store-night versus break-even threshold of 39">
        <title>City Volume vs Break-Even Threshold</title>
        <desc>Bengaluru at 45.0 and Mumbai at 40.1 are above 39; Gurugram at 23.4 and Hyderabad at 22.6 are below.</desc>
        ${gridSvg}
        <line class="chart-crosshair" x1="0" y1="${pad.top}" x2="0" y2="${H - pad.bottom}" />
        ${barsSvg}
        <line x1="${pad.left}" y1="${threshY}" x2="${W - pad.right}" y2="${threshY}" stroke="var(--amber)" stroke-width="1.5" stroke-dasharray="5 4" />
        <text x="${W - pad.right}" y="${threshY - 6}" text-anchor="end" font-size="11" font-weight="500" fill="var(--amber)">Break-even: ${threshold} ord/store-night (₹${feeAmt} fee)</text>
      </svg>
      <div class="chart-tooltip" role="tooltip"></div>
    </div>
    <p class="chart-note">Assumption: ₹${num(storeAmt)}/store-night ÷ ₹${Number(paidVarCm).toFixed(2)} paid-fee variable CM = ${threshold} orders/store-night (₹${feeAmt} fee), assuming constant demand. Trial Bengaluru first.</p>
    <details class="disclosure">
      <summary>View city sensitivity table</summary>
      <div class="table-wrap"><table>
        <thead><tr><th>City</th><th class="num">Orders / store-night</th><th class="num">Position</th><th>Demand sensitivity</th></tr></thead>
        <tbody>${tableRows}</tbody>
      </table></div>
    </details>`
  );
}

export function bindChartTooltips(rootEl) {
  rootEl.querySelectorAll('.chart-wrap').forEach(wrap => {
    const tip = wrap.querySelector('.chart-tooltip');
    const crosshair = wrap.querySelector('.chart-crosshair');
    if (!tip) return;

    const show = (target, clientX, clientY) => {
      const text = target.getAttribute('data-tip');
      if (!text) return;
      tip.textContent = text;
      tip.style.display = 'block';
      const cx = target.getAttribute('data-cx');
      if (crosshair && cx) {
        crosshair.setAttribute('x1', cx);
        crosshair.setAttribute('x2', cx);
        crosshair.style.opacity = '1';
      }
      const rect = wrap.getBoundingClientRect();
      const tRect = target.getBoundingClientRect();
      const rawX = (clientX ?? tRect.left + tRect.width / 2) - rect.left + 12;
      const rawY = (clientY ?? tRect.top) - rect.top - 36;
      const maxX = Math.max(8, rect.width - tip.offsetWidth - 8);
      tip.style.left = `${Math.max(8, Math.min(rawX, maxX))}px`;
      tip.style.top = `${Math.max(4, rawY)}px`;
    };

    const hide = () => {
      tip.style.display = 'none';
      if (crosshair) crosshair.style.opacity = '0';
    };

    wrap.querySelectorAll('[data-tip]').forEach(el => {
      el.addEventListener('mouseenter', e => show(el, e.clientX, e.clientY));
      el.addEventListener('mousemove', e => show(el, e.clientX, e.clientY));
      el.addEventListener('mouseleave', hide);
      el.addEventListener('focus', () => show(el, null, null));
      el.addEventListener('blur', hide);
    });
  });
}
