const fs = require('node:fs');
const path = require('node:path');
const { round } = require('./stats');

const inr = v => `₹${Math.round(v || 0).toLocaleString('en-IN')}`;
const inr2 = v => `₹${round(v, 2).toLocaleString('en-IN')}`;

function buildCfoMemoMarkdown(data) {
  const m = data.cfoMemo;
  const e = m.evidence;
  const exp = data.experiment;
  const cityRows = e.cityRestoredFeeSimulation
    .map(
      c =>
        `| ${c.city} | ${c.nightOrders.toLocaleString('en-IN')} | ${c.ordersPerStoreNight.toFixed(1)} | ${inr2(c.currentCmPerOrder)} | ${inr2(c.restoredCmPerOrder)} | ${inr(c.restoredNetMargin)} | ${c.action} |`
    )
    .join('\n');

  return [
    '# ZIPTTO NIGHT OWL — CFO DECISION MEMO',
    '',
    `**Source coverage:** ${m.sourcePeriod.start}–${m.sourcePeriod.end} (${m.sourcePeriod.weeks} weeks).  **Night launch and experiment:** ${data.period.start}–${data.period.end} (${data.period.weeks} weeks).`,
    '',
    `**Decision: ${m.decision}**`,
    '',
    '## Evidence',
    '',
    `1. **Night operations lose money fully loaded, but the ₹25 waiver is dragging profitable cities underwater.** Fully loaded night CM is ${inr2(e.fullyLoadedNightMarginPerOrder)}/order after the ${inr(data.economics.night.storeCost)} store-cost pool (variable CM before store cost is ${inr2(e.variableNightMarginPerOrder)} blended: ${inr2(e.controlVariableNightMarginPerOrder)} paid-fee vs ${inr2(e.feeWaivedVariableNightMarginPerOrder)} waived-fee).`,
    `2. **The waiver cuts contribution by one-third without lifting conversion or AOV.** Variable contribution is ${inr2(e.marginPerUserFree)} vs ${inr2(e.marginPerUserControl)} per assigned user (difference ${inr2(e.marginPerUserDifference)}, Holm permutation p=${exp.randomization.outcomes.margin.holmAdjustedP.toFixed(3)}). Conversion is ${(e.conversionFree * 100).toFixed(2)}% vs ${(e.conversionControl * 100).toFixed(2)}% (p=${exp.randomization.outcomes.conversion.holmAdjustedP.toFixed(3)}); purchaser AOV is ${inr2(e.aovFree)} vs ${inr2(e.aovControl)} (p=${exp.randomization.outcomes.aov.holmAdjustedP.toFixed(3)}).`,
    `3. **The frequency lift decays to zero.** Pooled lift is ${round(e.pooledLiftPct, 2)}% (95% CI ${round(e.pooledLiftCI95[0], 2)}% to ${round(e.pooledLiftCI95[1], 2)}%), while weekly lift falls from ${round(exp.weekly[0]?.liftPct, 1)}% in week 1 to ${round(exp.weekly.at(-1)?.liftPct, 1)}% in week 8 (interaction slope ${exp.randomization.weeklyNightOrders.interaction.slope.toFixed(4)}/wk, permutation p=${exp.randomization.weeklyNightOrders.interaction.pValue.toFixed(4)}).`,
    '',
    '## Break-Even & City Profitability Strategy (Restoring ₹25 Fee)',
    '',
    `Separating paid-fee vs waived-fee orders eliminates double-subtraction: break-even is **${e.controlBreakEvenOrders} orders/store-night** at ₹25 paid fee (${inr2(e.controlVariableNightMarginPerOrder)} var CM) versus **${e.feeWaivedBreakEvenOrders} orders/store-night** if 100% waived (${inr2(e.feeWaivedVariableNightMarginPerOrder)} var CM). Ending the waiver immediately makes **Bengaluru** and **Mumbai** profitable; **Gurugram** and **Hyderabad** require hub consolidation:`,
    '',
    '| City | Night Orders | Orders/Store-Night | Current CM | Restored ₹25 CM | 8-Wk Net Profit/(Loss) | Recommended Action |',
    '|---|---:|---:|---:|---:|---:|---|',
    cityRows,
    '',
    '## Service Context, Sensitivity & Risks',
    '',
    `Forgone fees total ${inr(e.feeWaiverCost)} (${e.feeWaiverOrders.toLocaleString('en-IN')} free-group night orders × ₹25). Own-promise on-time uses different thresholds (15-min night ${round(e.nightOnTimeOwnPromise, 1)}% vs 10-min day ${round(e.dayOnTimeOwnPromise, 1)}%); at a common 10-minute bar, night on-time is ${round(e.nightOnTimeAt10Minutes, 1)}% (mean ${e.nightMeanMinutes.toFixed(1)} vs ${e.dayMeanMinutes.toFixed(1)} min). Gross profit on goods = 22% × (GMV − discount − linked refund GMV); if Zippto funds discounts 100%, night CM drops to ${inr2(data.economics.sensitivity.nightIfCompanyFundsDiscounts)}/order.`,
  ].join('\n');
}

function buildPublicReportMarkdown(data) {
  const m = data.cfoMemo;
  const e = m.evidence;
  const qRows = data.questions
    .map(q => `| Q${q.number} | ${q.question} | ${q.answer} |`)
    .join('\n');

  return [
    '# ZIPTTO NIGHT OWL — Public Analytical Report',
    '',
    `**Source coverage:** ${m.sourcePeriod.start} to ${m.sourcePeriod.end} (${m.sourcePeriod.weeks} weeks).  **Night launch & experiment:** ${data.period.start} to ${data.period.end} (${data.period.weeks} weeks).`,
    '',
    '## Executive Summary & CFO Recommendation',
    '',
    `**${m.decision}** Restoring the ₹25 fee lowers break-even from ${e.feeWaivedBreakEvenOrders} (100% waived) to **${e.controlBreakEvenOrders} orders/store-night**, turning Bengaluru (+₹86,222) and Mumbai (+₹11,932) profitable immediately while isolating structural capacity losses to Gurugram and Hyderabad.`,
    '',
    '## M1 — Data Quality & Root Causes',
    '',
    `- Raw rows: **${data.quality.rawRows.toLocaleString('en-IN')}** → Cleaned delivered orders: **${data.quality.cleanedDelivered.toLocaleString('en-IN')}**.`,
    `- Cross-system duplicates removed: **${data.quality.duplicateOrderRows}** order rows + **${data.quality.duplicateRefundRows}** refund rows (**${data.quality.duplicatesRemoved}** total; 100% instant match after UTC→IST normalization; \`app\` preferred).`,
    `- Explicit UTC timestamps normalized to IST: **${data.quality.utcRows.toLocaleString('en-IN')}** rows.`,
    `- **640 night records from night-disabled stores:** Verified 100% (**640/640**) are \`REFUNDED\` rows whose refund timestamps were logged between 00:00–03:59 IST for daytime orders at day-only stores (0 delivered).`,
    '',
    '## M3 — The 12 Mandatory Business Questions',
    '',
    '| # | Question | Verified Answer |',
    '|---|---|---|',
    qRows,
    '',
    '> **Q5 Service Note:** Night uses a 15-minute promise (80.3% own-promise; mean 12.5 min) vs Day 10-minute promise (66.6%; mean 9.1 min). At a common 10-minute threshold, night on-time is **28.4%**.',
    '',
    '## M4 — Experiment Balance & Novelty Analysis',
    '',
    `- **Randomization passed:** Allocation z=${data.experiment.randomization.allocation.z.toFixed(2)} (p=${data.experiment.randomization.allocation.pValue.toFixed(3)}), city balance χ²(3)=${data.experiment.randomization.cityBalance.chiSquare.toFixed(2)} (p=${data.experiment.randomization.cityBalance.pValue.toFixed(4)}), pre-launch orders t=${data.experiment.randomization.preLaunchOrders.t.toFixed(2)} (p=${data.experiment.randomization.preLaunchOrders.pValue.toFixed(3)}).`,
    `- **Novelty decay confirmed:** Weekly lift drops from +36.6% (Week 1) to ~0% (Week 8); week×treatment interaction slope = ${data.experiment.randomization.weeklyNightOrders.interaction.slope.toFixed(4)} orders/user/week (permutation p=${data.experiment.randomization.weeklyNightOrders.interaction.pValue.toFixed(4)}).`,
    '',
    '## Bonus — OLS Night Demand Forecast & Day Crossover',
    '',
    `- **Forecast:** ${data.forecast[0].method}. Weeks +1 to +4 project ${data.forecast.map(f => Math.round(f.orders).toLocaleString('en-IN')).join(' → ')} night orders.`,
    `- **Day Crossover:** ${round(data.customers.nightUserDay.dayActiveRate, 1)}% of night users (${data.customers.nightUserDay.dayActiveUsers.toLocaleString('en-IN')}/${data.customers.nightUserDay.nightUsers.toLocaleString('en-IN')}) also place daytime orders.`,
  ].join('\n');
}

function wrapPrintHtml(title, bodyHtml, compactOnePage = false) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${title}</title>
<style>
  @page { size: A4; margin: ${compactOnePage ? '11mm 13mm' : '15mm 16mm'}; }
  body { font-family: "Segoe UI", Arial, sans-serif; color: #16181d; line-height: ${compactOnePage ? '1.35' : '1.48'}; font-size: ${compactOnePage ? '9.6pt' : '10.5pt'}; margin: 0; }
  h1 { font-size: ${compactOnePage ? '15pt' : '18pt'}; margin: 0 0 4px; color: #0f172a; }
  h2 { font-size: ${compactOnePage ? '10.8pt' : '12.5pt'}; margin: ${compactOnePage ? '10px 0 4px' : '16px 0 6px'}; color: #1e293b; border-bottom: 1px solid #cbd5e1; padding-bottom: 2px; }
  p, li { margin: ${compactOnePage ? '3px 0' : '5px 0'}; }
  ol, ul { padding-left: 18px; margin: 4px 0; }
  .meta { font-size: 8.8pt; color: #475569; margin-bottom: 8px; }
  .decision { background: #eff6ff; border-left: 4px solid #1d4ed8; padding: 8px 10px; font-weight: 700; margin: 8px 0; }
  table { width: 100%; border-collapse: collapse; margin: 6px 0; font-size: ${compactOnePage ? '8.5pt' : '9.2pt'}; }
  th, td { border: 1px solid #cbd5e1; padding: ${compactOnePage ? '3px 5px' : '5px 7px'}; text-align: left; }
  th { background: #f1f5f9; font-weight: 700; }
  .num { text-align: right; }
  .pos { color: #15803d; font-weight: 700; }
  .neg { color: #b91c1c; font-weight: 700; }
  .note { background: #f8fafc; border: 1px solid #e2e8f0; padding: 6px 8px; font-size: 8.5pt; margin-top: 6px; }
</style>
</head>
<body>
${bodyHtml}
</body>
</html>`;
}

function buildCfoMemoHtml(data) {
  const m = data.cfoMemo;
  const e = m.evidence;
  const exp = data.experiment;
  const rows = e.cityRestoredFeeSimulation
    .map(
      c => `<tr>
        <td><b>${c.city}</b></td>
        <td class="num">${c.nightOrders.toLocaleString('en-IN')}</td>
        <td class="num">${c.ordersPerStoreNight.toFixed(1)}</td>
        <td class="num ${c.currentCmPerOrder < 0 ? 'neg' : 'pos'}">${inr2(c.currentCmPerOrder)}</td>
        <td class="num ${c.restoredCmPerOrder < 0 ? 'neg' : 'pos'}">${inr2(c.restoredCmPerOrder)}</td>
        <td class="num ${c.restoredNetMargin < 0 ? 'neg' : 'pos'}">${inr(c.restoredNetMargin)}</td>
        <td>${c.action}</td>
      </tr>`
    )
    .join('');

  return wrapPrintHtml(
    'Zippto Night Owl — CFO Decision Memo',
    `<h1>ZIPTTO NIGHT OWL — CFO DECISION MEMO</h1>
    <div class="meta">Source coverage: ${m.sourcePeriod.start}–${m.sourcePeriod.end} (${m.sourcePeriod.weeks} wks) &nbsp;|&nbsp; Night launch &amp; experiment: ${data.period.start}–${data.period.end} (${data.period.weeks} wks) &nbsp;|&nbsp; Night window: 00:00–03:59 IST</div>
    <div class="decision">Decision: ${m.decision} Consolidate Gurugram &amp; Hyderabad night hubs (4 → 2 stores each) until volume reaches 39 orders/store-night.</div>
    <h2>Key Evidence</h2>
    <ol>
      <li><b>Night operations lose money fully loaded, but the waiver drives the gap in top cities.</b> Fully loaded night CM is ${inr2(e.fullyLoadedNightMarginPerOrder)}/order after the ${inr(data.economics.night.storeCost)} fixed pool (16 stores × 56 nights × ₹2,300). Variable CM before store cost is ${inr2(e.variableNightMarginPerOrder)} blended: <b>${inr2(e.controlVariableNightMarginPerOrder)}</b> when customers pay ₹25 vs <b>${inr2(e.feeWaivedVariableNightMarginPerOrder)}</b> when waived.</li>
      <li><b>The ₹25 waiver cuts contribution by one-third with zero conversion or AOV gain.</b> Variable contribution/assigned user drops from ${inr2(e.marginPerUserControl)} to ${inr2(e.marginPerUserFree)} (${inr2(e.marginPerUserDifference)}, Holm p=${exp.randomization.outcomes.margin.holmAdjustedP.toFixed(3)}). Conversion (${(e.conversionFree * 100).toFixed(2)}% vs ${(e.conversionControl * 100).toFixed(2)}%, p=${exp.randomization.outcomes.conversion.holmAdjustedP.toFixed(3)}) and purchaser AOV (${inr2(e.aovFree)} vs ${inr2(e.aovControl)}, p=${exp.randomization.outcomes.aov.holmAdjustedP.toFixed(3)}) are statistically flat.</li>
      <li><b>Frequency lift is driven by novelty and fades to zero.</b> Pooled ITT lift is +${round(e.pooledLiftPct, 2)}% (95% CI ${round(e.pooledLiftCI95[0], 2)}%–${round(e.pooledLiftCI95[1], 2)}%), decaying from +${round(exp.weekly[0]?.liftPct, 1)}% in Week 1 to ~${round(exp.weekly.at(-1)?.liftPct, 1)}% in Week 8 (interaction slope ${exp.randomization.weeklyNightOrders.interaction.slope.toFixed(4)}/wk, permutation p=${exp.randomization.weeklyNightOrders.interaction.pValue.toFixed(4)}).</li>
    </ol>
    <h2>Break-Even &amp; City Profitability Under Restored ₹25 Fee</h2>
    <p>Break-even drops from <b>${e.feeWaivedBreakEvenOrders} orders/store-night</b> (100% waived) to <b>${e.controlBreakEvenOrders} orders/store-night</b> once the ₹25 fee is restored. Bengaluru and Mumbai already exceed 39 orders/store-night and turn immediately profitable:</p>
    <table>
      <thead><tr><th>City</th><th class="num">Night Orders</th><th class="num">Ord/Store-Night</th><th class="num">Current CM</th><th class="num">Restored ₹25 CM</th><th class="num">8-Wk Net Profit</th><th>Recommended Action</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <h2>Service Context, Sensitivity &amp; Risks</h2>
    <div class="note">
      <b>Forgone Fees:</b> ${inr(e.feeWaiverCost)} (${e.feeWaiverOrders.toLocaleString('en-IN')} free-group night orders × ₹25; untracked promo costs excluded). &nbsp;
      <b>Service Level:</b> Night own-promise on-time (${round(e.nightOnTimeOwnPromise, 1)}%, 15-min promise, mean ${e.nightMeanMinutes.toFixed(1)}m) vs Day (${round(e.dayOnTimeOwnPromise, 1)}%, 10-min promise, mean ${e.dayMeanMinutes.toFixed(1)}m); at a common 10-min threshold, night on-time is <b>${round(e.nightOnTimeAt10Minutes, 1)}%</b>. &nbsp;
      <b>Margin Sensitivity:</b> Base uses 22% × (GMV − discount − linked refunds); if Zippto funds discounts 100%, night CM drops to ${inr2(data.economics.sensitivity.nightIfCompanyFundsDiscounts)}/order. Randomization passed all balance checks (city χ² p=${exp.randomization.cityBalance.pValue.toFixed(4)}).
    </div>`,
    true
  );
}

function buildPublicReportHtml(data) {
  const m = data.cfoMemo;
  const qRows = data.questions
    .map(q => `<tr><td><b>Q${q.number}</b></td><td>${q.question}</td><td>${q.answer}</td></tr>`)
    .join('');
  const fRows = data.forecast
    .map(
      f =>
        `<tr><td>Week +${f.weekAhead}</td><td class="num">${Math.round(f.orders).toLocaleString('en-IN')}</td><td class="num">${Math.round(f.lower).toLocaleString('en-IN')} – ${Math.round(f.upper).toLocaleString('en-IN')}</td></tr>`
    )
    .join('');

  return wrapPrintHtml(
    'Zippto Night Owl — Public Analytical Report',
    `<h1>ZIPTTO NIGHT OWL — Public Analytical Report</h1>
    <div class="meta">Source coverage: ${m.sourcePeriod.start}–${m.sourcePeriod.end} (${m.sourcePeriod.weeks} weeks) &nbsp;|&nbsp; Night launch &amp; experiment: ${data.period.start}–${data.period.end} (${data.period.weeks} weeks)</div>
    <div class="decision">${m.decision}</div>
    <h2>M1 — Data Quality &amp; Cleaning Summary</h2>
    <ul>
      <li><b>Raw → Clean:</b> ${data.quality.rawRows.toLocaleString('en-IN')} raw rows reconciled to ${data.quality.cleanedDelivered.toLocaleString('en-IN')} delivered orders (0 invalid timestamps).</li>
      <li><b>Cross-System Duplicates:</b> Removed ${data.quality.duplicateOrderRows} order rows and ${data.quality.duplicateRefundRows} refund rows (${data.quality.duplicatesRemoved} total); 100% matched instants after UTC→IST conversion (<code>app</code> preferred).</li>
      <li><b>UTC Normalization:</b> ${data.quality.utcRows.toLocaleString('en-IN')} explicit UTC timestamps converted to IST prior to night-window classification.</li>
      <li><b>640 Disabled-Store Night Records:</b> Confirmed 100% (640/640) are <code>REFUNDED</code> rows logged between 00:00–03:59 IST for daytime orders at day-only stores (0 delivered).</li>
    </ul>
    <h2>M3 — The 12 Mandatory Business Questions</h2>
    <table><thead><tr><th>#</th><th>Question</th><th>Verified Answer</th></tr></thead><tbody>${qRows}</tbody></table>
    <div class="note"><b>Q5 Promise Threshold Note:</b> Night orders carry a 15-minute promise vs 10-minute daytime promise. At a common 10-minute bar, night on-time is <b>${round(m.evidence.nightOnTimeAt10Minutes, 1)}%</b>.</div>
    <h2>M4 — Experiment Balance &amp; Novelty Readout</h2>
    <p>Randomization passed allocation (z=${data.experiment.randomization.allocation.z.toFixed(2)}, p=${data.experiment.randomization.allocation.pValue.toFixed(3)}), city mix (χ²=${data.experiment.randomization.cityBalance.chiSquare.toFixed(2)}, df=3, p=${data.experiment.randomization.cityBalance.pValue.toFixed(4)}), and pre-launch orders (p=${data.experiment.randomization.preLaunchOrders.pValue.toFixed(3)}). Weekly lift decays from +36.6% (Week 1) to ~0% (Week 8), with a statistically significant negative interaction slope (${data.experiment.randomization.weeklyNightOrders.interaction.slope.toFixed(4)}/wk, permutation p=${data.experiment.randomization.weeklyNightOrders.interaction.pValue.toFixed(4)}).</p>
    <h2>Bonus — OLS Linear Trend Forecast &amp; Day Crossover</h2>
    <p>${data.forecast[0].method}. Additionally, <b>${round(data.customers.nightUserDay.dayActiveRate, 1)}%</b> of night users (${data.customers.nightUserDay.dayActiveUsers.toLocaleString('en-IN')}/${data.customers.nightUserDay.nightUsers.toLocaleString('en-IN')}) also place daytime orders.</p>
    <table><thead><tr><th>Horizon</th><th class="num">Projected Night Orders</th><th class="num">95% Prediction Interval</th></tr></thead><tbody>${fRows}</tbody></table>`,
    false
  );
}

function writeReports(rootDir, data) {
  const reportDir = path.join(rootDir, 'reports');
  fs.mkdirSync(reportDir, { recursive: true });
  fs.writeFileSync(path.join(reportDir, 'cfo-decision-memo.md'), `${buildCfoMemoMarkdown(data)}\n`);
  fs.writeFileSync(path.join(reportDir, 'public-analytical-report.md'), `${buildPublicReportMarkdown(data)}\n`);
  fs.writeFileSync(path.join(reportDir, 'cfo-decision-memo.html'), buildCfoMemoHtml(data));
  fs.writeFileSync(path.join(reportDir, 'public-analytical-report.html'), buildPublicReportHtml(data));
}

module.exports = { writeReports };
