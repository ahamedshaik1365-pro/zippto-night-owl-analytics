import { card, escapeHtml, num, pct } from './formatters.js';

/**
 * Pure inline SVG trend charts: Weekly Lift (+95% CI) and OLS Demand Forecast.
 * Proportional coordinate widths + horizontal inset prevent axis label collisions.
 */

export function weeklyLiftChart(weekly, interaction, compact = true) {
  const W = compact ? 540 : 920;
  const H = 232;
  const pad = { top: 24, right: 20, bottom: 36, left: 52 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const pts = weekly.map((w, i) => {
    const ctrl = w.control || 1;
    const lowPct = (w.ci95[0] / ctrl) * 100;
    const highPct = (w.ci95[1] / ctrl) * 100;
    return { ...w, idx: i, lowPct, highPct };
  });

  const yMin = Math.min(-15, ...pts.map(p => Math.floor(p.lowPct / 10) * 10));
  const yMax = Math.max(50, ...pts.map(p => Math.ceil(p.highPct / 10) * 10));
  const inset = 18;
  const xScale = i => pad.left + inset + (i / Math.max(1, pts.length - 1)) * (plotW - inset * 2);
  const yScale = v => pad.top + ((yMax - v) / (yMax - yMin)) * plotH;

  const gridVals = [-10, 0, 10, 20, 30, 40, 50].filter(v => v >= yMin && v <= yMax);
  const gridSvg = gridVals
    .map(v => {
      const y = yScale(v);
      const isZero = v === 0;
      return `
        <line x1="${pad.left}" y1="${y}" x2="${W - pad.right}" y2="${y}"
              stroke="${isZero ? 'var(--border-strong)' : 'var(--chart-grid)'}"
              stroke-width="${isZero ? 1.2 : 1}" stroke-dasharray="${isZero ? '4 4' : '2 3'}" />
        <text x="${pad.left - 8}" y="${y + 4}" text-anchor="end" font-size="11" fill="var(--muted)">${v > 0 ? '+' : ''}${v}%</text>`;
    })
    .join('');

  const upper = pts.map(p => `${xScale(p.idx)},${yScale(p.highPct)}`).join(' ');
  const lower = [...pts].reverse().map(p => `${xScale(p.idx)},${yScale(p.lowPct)}`).join(' ');
  const linePts = pts.map(p => `${xScale(p.idx)},${yScale(p.liftPct)}`).join(' ');

  const markersSvg = pts
    .map(p => {
      const cx = xScale(p.idx);
      const cy = yScale(p.liftPct);
      const tip = `Week ${p.week}: ${pct(p.liftPct, 1, true)} (95% CI ${pct(p.lowPct, 1, true)} to ${pct(p.highPct, 1, true)}; Holm p=${p.holmAdjustedP.toFixed(3)})`;
      return `
        <g tabindex="0" data-tip="${escapeHtml(tip)}" data-cx="${cx}" aria-label="${escapeHtml(tip)}">
          <circle cx="${cx}" cy="${cy}" r="4.5" fill="${p.significant ? 'var(--chart-line)' : 'var(--surface)'}" stroke="var(--chart-line)" stroke-width="2" />
          <text x="${cx}" y="${cy - 10}" text-anchor="middle" font-size="10" font-weight="500" fill="var(--ink)">${pct(p.liftPct, 0, true)}</text>
          <text x="${cx}" y="${H - 10}" text-anchor="middle" font-size="11" fill="var(--muted)">W${p.week}</text>
        </g>`;
    })
    .join('');

  const rows = pts
    .map(
      p => `<tr>
        <td>Week ${p.week}</td>
        <td class="num">${p.free.toFixed(4)}</td>
        <td class="num">${p.control.toFixed(4)}</td>
        <td class="num">${pct(p.liftPct, 1, true)}</td>
        <td class="num">${p.holmAdjustedP.toFixed(3)}</td>
        <td>${p.significant ? '<span class="pill good">Significant</span>' : '<span class="pill">Not sig.</span>'}</td>
      </tr>`
    )
    .join('');

  return card(
    `Free-delivery lift decays from ${pct(pts[0]?.liftPct, 1, true)} (W1) to ${pct(pts.at(-1)?.liftPct, 1)} (W8)`,
    'Weekly ITT lift (%) with 95% CI band · Filled circles are Holm-significant (p < 0.05)',
    `<div class="chart-wrap">
      <svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Weekly free delivery lift decay from Week 1 to Week 8">
        <title>Weekly Experiment Lift Decay</title>
        <desc>Lift falls from +36.6% in Week 1 to 0.0% in Week 8 with a significant negative interaction slope.</desc>
        ${gridSvg}
        <polygon points="${upper} ${lower}" fill="var(--chart-ci)" />
        <line class="chart-crosshair" x1="0" y1="${pad.top}" x2="0" y2="${H - pad.bottom}" />
        <polyline points="${linePts}" fill="none" stroke="var(--chart-line)" stroke-width="2" />
        ${markersSvg}
      </svg>
      <div class="chart-tooltip" role="tooltip"></div>
    </div>
    <p class="chart-note">Method: 42,000 assigned users (ITT). Slope = ${interaction.slope.toFixed(4)} ord/user/wk (1,999-iteration permutation p=${interaction.pValue.toFixed(4)}).</p>
    <details class="disclosure">
      <summary>View weekly lift table</summary>
      <div class="table-wrap"><table>
        <thead><tr><th>Week</th><th class="num">Free / user</th><th class="num">Control / user</th><th class="num">Lift</th><th class="num">Holm p</th><th>Sig. 5%</th></tr></thead>
        <tbody>${rows}</tbody>
      </table></div>
    </details>`
  );
}

export function forecastChart(weekly, forecast) {
  const W = 920;
  const H = 240;
  const pad = { top: 24, right: 20, bottom: 36, left: 56 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const actuals = weekly.map((w, i) => ({ x: i + 1, label: `W${i + 1}`, val: w.night, kind: 'actual' }));
  const proj = forecast.map(f => ({
    x: actuals.length + f.weekAhead,
    label: `W${actuals.length + f.weekAhead}*`,
    val: f.orders,
    low: f.lower,
    high: f.upper,
    kind: 'forecast',
  }));
  const all = [...actuals, ...proj];

  const yMin = Math.floor(Math.min(...all.map(p => p.low ?? p.val), 2800) / 200) * 200;
  const yMax = Math.ceil(Math.max(...all.map(p => p.high ?? p.val), 4100) / 200) * 200;
  const inset = 16;
  const xScale = x => pad.left + inset + ((x - 1) / Math.max(1, all.length - 1)) * (plotW - inset * 2);
  const yScale = v => pad.top + ((yMax - v) / (yMax - yMin)) * plotH;

  const gridSvg = [3000, 3400, 3800, 4200]
    .filter(v => v >= yMin && v <= yMax)
    .map(v => {
      const y = yScale(v);
      return `
        <line x1="${pad.left}" y1="${y}" x2="${W - pad.right}" y2="${y}" stroke="var(--chart-grid)" stroke-width="1" stroke-dasharray="2 3" />
        <text x="${pad.left - 8}" y="${y + 4}" text-anchor="end" font-size="11" fill="var(--muted)">${num(v)}</text>`;
    })
    .join('');

  const lastAct = actuals.at(-1);
  const actualLine = actuals.map(p => `${xScale(p.x)},${yScale(p.val)}`).join(' ');
  const forecastLine = [lastAct, ...proj].map(p => `${xScale(p.x)},${yScale(p.val)}`).join(' ');

  const piUpper = [lastAct, ...proj].map(p => `${xScale(p.x)},${yScale(p.high ?? p.val)}`).join(' ');
  const piLower = [...proj, lastAct].reverse().map(p => `${xScale(p.x)},${yScale(p.low ?? p.val)}`).join(' ');

  const pointsSvg = all
    .map(p => {
      const cx = xScale(p.x);
      const cy = yScale(p.val);
      const tip =
        p.kind === 'actual'
          ? `${p.label} actual: ${num(p.val)} night orders`
          : `${p.label} projected: ${num(p.val)} (95% PI ${num(p.low)}–${num(p.high)})`;
      return `
        <g tabindex="0" data-tip="${escapeHtml(tip)}" data-cx="${cx}" aria-label="${escapeHtml(tip)}">
          <circle cx="${cx}" cy="${cy}" r="4.5" fill="${p.kind === 'actual' ? 'var(--chart-line)' : 'var(--chart-secondary)'}" />
          <text x="${cx}" y="${H - 10}" text-anchor="middle" font-size="11" fill="var(--muted)">${p.label}</text>
        </g>`;
    })
    .join('');

  const rows = proj
    .map(
      p => `<tr>
        <td>${p.label.replace('*', '')} (Projected)</td>
        <td class="num">${num(p.val)}</td>
        <td class="num">${num(p.low)} – ${num(p.high)}</td>
      </tr>`
    )
    .join('');

  const w1 = actuals[0]?.val || 0;
  const wLast = lastAct?.val || 0;
  const dropPct = w1 ? Math.round(Math.abs(((wLast - w1) / w1) * 100)) : 0;

  return card(
    `Observed night demand fell ~${dropPct}% (${num(w1)} → ${num(wLast)}); OLS projects ${num(proj.at(-1)?.val)} by Week ${all.length}`,
    `Solid: Weeks 1–${actuals.length} observed · Dashed + shaded band: ${proj.length}-week OLS projection (95% prediction interval)`,
    `<div class="chart-wrap">
      <svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Observed weekly night orders and 4-week OLS linear trend forecast">
        <title>OLS Night Demand Forecast</title>
        <desc>Observed night orders decline from ${num(w1)} in Week 1 to ${num(wLast)} in Week ${actuals.length}; projected weeks continue downward with a 95% prediction band.</desc>
        ${gridSvg}
        <polygon points="${piUpper} ${piLower}" fill="var(--chart-pi)" />
        <line class="chart-crosshair" x1="0" y1="${pad.top}" x2="0" y2="${H - pad.bottom}" />
        <polyline points="${actualLine}" fill="none" stroke="var(--chart-line)" stroke-width="2" />
        <polyline points="${forecastLine}" fill="none" stroke="var(--chart-secondary)" stroke-width="2" stroke-dasharray="5 4" />
        ${pointsSvg}
      </svg>
      <div class="chart-tooltip" role="tooltip"></div>
    </div>
    <p class="chart-note"><strong>Caveat:</strong> Linear trend fitted on 8 weekly points (slope ${forecast[0]?.slope} orders/week). Indicative only; does not model seasonality or fee changes.</p>
    <details class="disclosure">
      <summary>View forecast projection table</summary>
      <div class="table-wrap"><table>
        <thead><tr><th>Week</th><th class="num">Projected night orders</th><th class="num">95% prediction interval</th></tr></thead>
        <tbody>${rows}</tbody>
      </table></div>
    </details>`
  );
}
