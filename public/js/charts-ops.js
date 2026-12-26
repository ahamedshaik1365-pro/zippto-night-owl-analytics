import { card, escapeHtml, money, money2, num } from './formatters.js';

/**
 * Additional Tremor-inspired SVG visualizations:
 *  - hourlyOrderChart: 24-hour IST order & margin distribution highlighting 00:00–03:59 Night Owl
 *  - horizontalRankChart: Tremor-style bar list for city rankings & customer segments
 *  - kpiSparkline & kpiProgressBar: Compact inline visuals inside primary KPI cards
 */

export function kpiSparkline(values, color = 'var(--sage)') {
  if (!values || values.length < 2) return '';
  const W = 76;
  const H = 28;
  const min = Math.min(...values, 0);
  const max = Math.max(...values, 1);
  const span = max - min || 1;
  const pts = values
    .map((v, i) => {
      const x = 2 + (i / (values.length - 1)) * (W - 4);
      const y = H - 3 - ((v - min) / span) * (H - 6);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  const last = pts.split(' ').at(-1).split(',');
  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true">
    <polyline points="${pts}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
    <circle cx="${last[0]}" cy="${last[1]}" r="2.8" fill="${color}" />
  </svg>`;
}

export function kpiProgressBar(primaryPct, secondaryPct = null) {
  const p1 = Math.max(0, Math.min(100, Number(primaryPct || 0)));
  const p2 = secondaryPct != null ? Math.max(0, Math.min(100, Number(secondaryPct))) : null;
  return `<div class="kpi-progress" aria-hidden="true">
    <div class="kpi-progress-track">
      <div class="kpi-progress-fill" style="width:${p1.toFixed(1)}%"></div>
      ${p2 != null ? `<div class="kpi-progress-sub" style="width:${p2.toFixed(1)}%"></div>` : ''}
    </div>
  </div>`;
}

export function hourlyOrderChart(hours, compact = true) {
  const W = compact ? 540 : 920;
  const H = 232;
  const pad = { top: 22, right: 14, bottom: 34, left: 48 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const yMax = Math.ceil(Math.max(...hours.map(h => h.orders), 1000) / 2000) * 2000;
  const yScale = v => pad.top + ((yMax - v) / yMax) * plotH;
  const stepW = plotW / 24;
  const barW = Math.max(8, stepW * 0.68);

  const gridTicks = [0, yMax / 2, yMax];
  const gridSvg = gridTicks
    .map(v => {
      const y = yScale(v);
      return `
        <line x1="${pad.left}" y1="${y}" x2="${W - pad.right}" y2="${y}" stroke="var(--chart-grid)" stroke-width="1" stroke-dasharray="2 3" />
        <text x="${pad.left - 8}" y="${y + 4}" text-anchor="end" font-size="11" fill="var(--muted)">${v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v}</text>`;
    })
    .join('');

  const nightShadeW = stepW * 4;
  const barsSvg = hours
    .map((h, i) => {
      const cx = pad.left + stepW * (i + 0.5);
      const x = cx - barW / 2;
      const y = yScale(h.orders);
      const barH = Math.max(2, yScale(0) - y);
      const isNight = h.hour < 4;
      const cmPer = h.orders ? h.margin / h.orders : 0;
      const tip = `${String(h.hour).padStart(2, '0')}:00 IST (${isNight ? 'Night Owl' : 'Day'}): ${num(h.orders)} orders · CM ${money2(cmPer, true)}/ord`;
      const showLabel = h.hour % 3 === 0;
      return `
        <g tabindex="0" data-tip="${escapeHtml(tip)}" data-cx="${cx}" aria-label="${escapeHtml(tip)}">
          <rect x="${x}" y="${y}" width="${barW}" height="${barH}" rx="2.5" fill="${isNight ? 'var(--chart-line)' : 'var(--border-strong)'}" opacity="${isNight ? '0.94' : '0.78'}" />
          ${showLabel ? `<text x="${cx}" y="${H - 10}" text-anchor="middle" font-size="10" fill="var(--muted)">${String(h.hour).padStart(2, '0')}h</text>` : ''}
        </g>`;
    })
    .join('');

  const rows = hours
    .map(
      h => `<tr>
        <td>${String(h.hour).padStart(2, '0')}:00</td>
        <td>${h.hour < 4 ? '<span class="pill">Night</span>' : 'Day'}</td>
        <td class="num">${num(h.orders)}</td>
        <td class="num">${money(h.margin, true)}</td>
        <td class="num ${h.margin < 0 ? 'neg' : 'pos'}">${money2(h.orders ? h.margin / h.orders : 0, true)}</td>
      </tr>`
    )
    .join('');

  return card(
    'Night Owl (00:00–03:59 IST) drives 16.9% of launch volume but carries all fixed store losses',
    '24-hour IST order volume · Accent bars highlight the 00:00–03:59 Night Owl window',
    `<div class="chart-wrap">
      <svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Hourly order volume across 24 hours IST highlighting night window">
        <title>Hourly Order Distribution (IST)</title>
        <desc>24-hour order distribution showing night hours 00:00 to 03:59 highlighted in accent color versus daytime peak hours.</desc>
        <rect x="${pad.left}" y="${pad.top}" width="${nightShadeW}" height="${plotH}" fill="var(--chart-ci)" />
        ${gridSvg}
        <line class="chart-crosshair" x1="0" y1="${pad.top}" x2="0" y2="${H - pad.bottom}" />
        ${barsSvg}
      </svg>
      <div class="chart-tooltip" role="tooltip"></div>
    </div>
    <p class="chart-note">Night rider cost is ₹58/order (00:00–03:59) vs ₹34–₹42 during daytime hours; fixed store pool applies exclusively to 00:00–03:59.</p>
    <details class="disclosure">
      <summary>View 24-hour distribution table</summary>
      <div class="table-wrap"><table>
        <thead><tr><th>Hour IST</th><th>Band</th><th class="num">Orders</th><th class="num">Total CM</th><th class="num">CM / order</th></tr></thead>
        <tbody>${rows}</tbody>
      </table></div>
    </details>`
  );
}

export function horizontalRankChart({ title, subtitle, items, note = '' }) {
  const maxVal = Math.max(1, ...items.map(i => Math.abs(i.value)));
  const html = items
    .map(item => {
      const widthPct = Math.max(4, (Math.abs(item.value) / maxVal) * 100);
      return `
        <div class="rank-item">
          <div class="rank-top">
            <span><strong>${escapeHtml(item.label)}</strong> ${item.sub ? `<span style="color:var(--muted);font-size:12px">· ${escapeHtml(item.sub)}</span>` : ''}</span>
            <span style="font-variant-numeric:tabular-nums;font-weight:500">${escapeHtml(item.display)}</span>
          </div>
          <div class="rank-track">
            <div class="rank-fill" style="width:${widthPct.toFixed(1)}%;background:${item.color || 'var(--sage)'}"></div>
          </div>
        </div>`;
    })
    .join('');

  return card(
    title,
    subtitle,
    `<div class="rank-list">${html}</div>${note ? `<p class="chart-note">${note}</p>` : ''}`
  );
}
