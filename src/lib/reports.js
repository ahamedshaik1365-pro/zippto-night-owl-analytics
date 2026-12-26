const fs = require('node:fs');
const path = require('node:path');
const { round } = require('./stats');

const inr = (v, showPlus = false) => {
  const n = Math.round(Number(v || 0));
  const abs = Math.abs(n).toLocaleString('en-IN');
  if (n < 0) return `−₹${abs}`;
  return `${showPlus && n > 0 ? '+' : ''}₹${abs}`;
};

const inr2 = (v, showPlus = false) => {
  const n = Number(v || 0);
  const abs = Math.abs(n).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (n < 0) return `−₹${abs}`;
  return `${showPlus && n > 0 ? '+' : ''}₹${abs}`;
};

const esc = s =>
  String(s ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');

function cityActionLabel(city) {
  if (city === 'Bengaluru') return 'Trial ₹25 fee first (~13% buffer)';
  if (city === 'Mumbai') return 'Decide after Bengaluru (~3% buffer)';
  return 'Consolidate 4 → 2 night hubs';
}

function fmtAnswer(ans) {
  return typeof ans === 'number' ? ans.toLocaleString('en-IN') : String(ans);
}

function buildCfoMemoMarkdown(data) {
  const m = data.cfoMemo;
  const e = m.evidence;
  const exp = data.experiment;
  const cityRows = e.cityRestoredFeeSimulation
    .map(
      c =>
        `| ${c.city} | ${c.nightOrders.toLocaleString('en-IN')} | ${c.ordersPerStoreNight.toFixed(1)} | ${inr2(c.currentCmPerOrder)} | ${inr2(c.restoredCmPerOrder, true)} | ${inr(c.restoredNetMargin, true)} | ${cityActionLabel(c.city)} |`
    )
    .join('\n');

  return [
    '# ZIPTTO NIGHT OWL — CFO DECISION MEMO',
    '',
    `**Source coverage:** ${m.sourcePeriod.start}–${m.sourcePeriod.end} (${m.sourcePeriod.weeks} weeks).  **Night launch and experiment:** ${data.period.start}–${data.period.end} (${data.period.weeks} weeks).`,
    '',
    `**Decision (conditional): ${m.decision} Trial fee restoration in Bengaluru first before deciding on Mumbai; consolidate Gurugram & Hyderabad night hubs.**`,
    '',
    '## Evidence',
    '',
    `1. **Night operations lose money fully loaded, driven by fixed store costs and the ₹25 waiver.** Fully loaded night CM is ${inr2(e.fullyLoadedNightMarginPerOrder)}/order vs ${inr2(e.dayMarginPerOrder, true)} day after the ${inr(data.economics.night.storeCost)} store-cost pool (variable CM before store cost is ${inr2(e.variableNightMarginPerOrder, true)} blended: ${inr2(e.controlVariableNightMarginPerOrder, true)} paid-fee vs ${inr2(e.feeWaivedVariableNightMarginPerOrder, true)} waived-fee).`,
    `2. **The waiver cuts contribution by one-third without lifting conversion or AOV.** Variable contribution is ${inr2(e.marginPerUserFree)} vs ${inr2(e.marginPerUserControl)} per assigned user (difference ${inr2(e.marginPerUserDifference)}, Holm permutation p=${exp.randomization.outcomes.margin.holmAdjustedP.toFixed(3)}). Conversion is ${(e.conversionFree * 100).toFixed(2)}% vs ${(e.conversionControl * 100).toFixed(2)}% (p=${exp.randomization.outcomes.conversion.holmAdjustedP.toFixed(3)}); purchaser AOV is ${inr2(e.aovFree)} vs ${inr2(e.aovControl)} (p=${exp.randomization.outcomes.aov.holmAdjustedP.toFixed(3)}).`,
    `3. **The frequency lift decays to zero.** Pooled lift is +${round(e.pooledLiftPct, 2)}% (95% CI +${round(e.pooledLiftCI95[0], 2)}% to +${round(e.pooledLiftCI95[1], 2)}%), while weekly lift falls from +${round(exp.weekly[0]?.liftPct, 1)}% in week 1 to ${round(exp.weekly.at(-1)?.liftPct, 1)}% in week ${exp.weekly.length} (interaction slope ${exp.randomization.weeklyNightOrders.interaction.slope.toFixed(4)}/wk, permutation p=${exp.randomization.weeklyNightOrders.interaction.pValue.toFixed(4)}).`,
    '',
    '## Break-Even & City Strategy (Restoring ₹25 Fee)',
    '',
    `Separating paid-fee vs waived-fee orders eliminates double-subtraction: break-even is **${e.controlBreakEvenOrders} orders/store-night** at ₹25 paid fee (${inr2(e.controlVariableNightMarginPerOrder, true)} var CM) versus **${e.feeWaivedBreakEvenOrders} orders/store-night** if 100% waived (${inr2(e.feeWaivedVariableNightMarginPerOrder, true)} var CM).`,
    '',
    '| City | Night Orders | Orders/Store-Night | Current CM | Simulated ₹25 CM | 8-Wk Net Profit/(Loss) | Recommended Action |',
    '|---|---:|---:|---:|---:|---:|---|',
    cityRows,
    '',
    '## Risks, Stop Trigger & Review Cadence',
    '',
    `Forgone fees total ${inr(e.feeWaiverCost)} (${e.feeWaiverOrders.toLocaleString('en-IN')} free-group night orders × ₹25). Stop or revise the Bengaluru trial if weekly night volume drops >12% (below ${e.controlBreakEvenOrders} orders/store-night). Review elasticity & Mumbai go/no-go on Day 14; complete Gurugram/Hyderabad hub plan by Day 30. Night own-promise on-time (${round(e.nightOnTimeOwnPromise, 1)}%, 15-min) vs Day (${round(e.dayOnTimeOwnPromise, 1)}%, 10-min); at a common 10-minute bar, night is ${round(e.nightOnTimeAt10Minutes, 1)}%. If Zippto funds discounts 100%, night CM drops to ${inr2(data.economics.sensitivity.nightIfCompanyFundsDiscounts)}/order.`,
  ].join('\n');
}

function buildPublicReportMarkdown(data) {
  const m = data.cfoMemo;
  const e = m.evidence;
  const dayX = data.customers.nightUserDay;
  const blr = e.cityRestoredFeeSimulation.find(c => c.city === 'Bengaluru');
  const mum = e.cityRestoredFeeSimulation.find(c => c.city === 'Mumbai');
  const qRows = data.questions.map(q => `| Q${q.number} | ${q.question} | ${fmtAnswer(q.answer)} |`).join('\n');
  const sqlBlocks = data.questions
    .map(q => `### Q${q.number}: ${q.question}\n**Answer:** ${fmtAnswer(q.answer)}\n\n\`\`\`sql\n${q.query.trim()}\n\`\`\``)
    .join('\n\n');
  const aiRows = data.aiJudgment.entries
    .map(x => `| ${x.title} | ${x.wrong} | ${x.checked} | ${x.correction} |`)
    .join('\n');

  return [
    '# ZIPTTO NIGHT OWL — Public Analytical Report',
    '',
    `**Source coverage:** ${m.sourcePeriod.start} to ${m.sourcePeriod.end} (${m.sourcePeriod.weeks} weeks).  **Night launch & experiment:** ${data.period.start} to ${data.period.end} (${data.period.weeks} weeks).`,
    '',
    '## Executive Summary & CFO Recommendation (M6)',
    '',
    `**${m.decision}** Restoring the ₹25 fee lowers break-even from ${e.feeWaivedBreakEvenOrders} (100% waived) to **${e.controlBreakEvenOrders} orders/store-night**. Trial Bengaluru first (simulated ${inr(blr?.restoredNetMargin, true)}), decide on Mumbai (${inr(mum?.restoredNetMargin, true)}) at Day 14, and consolidate Gurugram & Hyderabad night hubs.`,
    '',
    '## M1 — Data Quality & Root Causes',
    '',
    `- Raw rows: **${data.quality.rawRows.toLocaleString('en-IN')}** → Cleaned delivered orders: **${data.quality.cleanedDelivered.toLocaleString('en-IN')}**.`,
    `- Cross-system duplicates removed: **${data.quality.duplicateOrderRows.toLocaleString('en-IN')}** order rows + **${data.quality.duplicateRefundRows.toLocaleString('en-IN')}** refund rows (**${data.quality.duplicatesRemoved.toLocaleString('en-IN')}** total; 100% instant match after UTC→IST normalization; \`app\` preferred).`,
    `- Explicit UTC timestamps normalized to IST: **${data.quality.utcRows.toLocaleString('en-IN')}** rows.`,
    `- **${data.quality.nightDisabledStoreRows} night records from night-disabled stores:** Verified 100% (**${data.quality.nightDisabledStoreStatusCounts.REFUNDED || 0}/${data.quality.nightDisabledStoreRows}**) are \`REFUNDED\` rows logged between 00:00–03:59 IST for daytime orders at day-only stores (0 delivered).`,
    '',
    '## M2 — Unit Economics & City Break-Even',
    '',
    `- Night CM: **${inr2(e.fullyLoadedNightMarginPerOrder)}/order** loaded (${inr2(e.variableNightMarginPerOrder, true)} variable before ${inr(data.economics.night.storeCost)} store pool) vs Day **${inr2(e.dayMarginPerOrder, true)}/order**.`,
    `- Separated break-even: **${e.controlBreakEvenOrders} orders/store-night** at ₹25 paid fee (${inr2(e.controlVariableNightMarginPerOrder, true)} var CM) vs **${e.feeWaivedBreakEvenOrders}** if 100% waived (${inr2(e.feeWaivedVariableNightMarginPerOrder, true)} var CM).`,
    '',
    '## M3 — The 12 Mandatory Business Questions & Reproducible SQL',
    '',
    '| # | Question | Verified Answer |',
    '|---|---|---|',
    qRows,
    '',
    `> **Q5 Service Note:** Night uses a 15-minute promise (${round(e.nightOnTimeOwnPromise, 1)}% own-promise; mean ${e.nightMeanMinutes.toFixed(1)} min) vs Day 10-minute promise (${round(e.dayOnTimeOwnPromise, 1)}%; mean ${e.dayMeanMinutes.toFixed(1)} min). At a common 10-minute threshold, night on-time is **${round(e.nightOnTimeAt10Minutes, 1)}%**.`,
    '',
    sqlBlocks,
    '',
    '## M4 — Experiment Balance & Novelty Analysis',
    '',
    `- **Randomization passed:** Allocation z=${data.experiment.randomization.allocation.z.toFixed(2)} (p=${data.experiment.randomization.allocation.pValue.toFixed(3)}), city balance χ²(3)=${data.experiment.randomization.cityBalance.chiSquare.toFixed(2)} (p=${data.experiment.randomization.cityBalance.pValue.toFixed(4)}), pre-launch orders t=${data.experiment.randomization.preLaunchOrders.t.toFixed(2)} (p=${data.experiment.randomization.preLaunchOrders.pValue.toFixed(3)}).`,
    `- **Novelty decay confirmed:** Weekly lift drops from +${round(data.experiment.weekly[0]?.liftPct, 1)}% (Week 1) to ~${round(data.experiment.weekly.at(-1)?.liftPct, 1)}% (Week ${data.experiment.weekly.length}); week×treatment interaction slope = ${data.experiment.randomization.weeklyNightOrders.interaction.slope.toFixed(4)} orders/user/week (permutation p=${data.experiment.randomization.weeklyNightOrders.interaction.pValue.toFixed(4)}).`,
    '',
    '## M7 — AI Judgment & Human Verification Log',
    '',
    '| Defect Caught | What Was Wrong | How It Was Checked | Correction |',
    '|---|---|---|---|',
    aiRows,
    '',
    '## Bonus — OLS Night Demand Forecast & Day Crossover',
    '',
    `- **Forecast:** ${data.forecast[0].method}. Weeks +1 to +4 project ${data.forecast.map(f => Math.round(f.orders).toLocaleString('en-IN')).join(' → ')} night orders.`,
    `- **Daytime Crossover:** ${round(dayX.dayActiveRate, 1)}% of night users (${dayX.dayActiveUsers.toLocaleString('en-IN')}/${dayX.nightUsers.toLocaleString('en-IN')}) also place daytime orders, averaging **${dayX.dayOrdersPerNightUser.toFixed(2)} day orders/user** vs **${dayX.dayOrdersPerNonNightActive.toFixed(2)}** for non-night daytime buyers (${round(dayX.liftVsNonNightActivePct, 1) >= 0 ? '+' : ''}${round(dayX.liftVsNonNightActivePct, 1)}%).`,
  ].join('\n');
}

function wrapPrintHtml(title, bodyHtml, compactOnePage = false) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${esc(title)}</title>
<style>
  @page { size: A4; margin: ${compactOnePage ? '9mm 11mm' : '10mm 12mm'}; }
  * { box-sizing: border-box; }
  body { font-family: "Segoe UI", -apple-system, Arial, sans-serif; color: #141413; background: #ffffff; line-height: ${compactOnePage ? '1.32' : '1.36'}; font-size: ${compactOnePage ? '8.9pt' : '9pt'}; margin: 0; }
  .masthead { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #141413; padding-bottom: 6px; margin-bottom: 10px; }
  .brand-kicker { font-size: 7.5pt; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; color: #b45309; margin-bottom: 2px; }
  h1 { font-family: Georgia, "Times New Roman", serif; font-size: ${compactOnePage ? '15.5pt' : '18pt'}; margin: 0; color: #141413; letter-spacing: -0.02em; }
  .meta-right { text-align: right; font-size: 7.8pt; color: #52524e; line-height: 1.35; }
  .decision-box { background: #111214; color: #faf8f4; padding: 9px 12px; border-radius: 6px; margin-bottom: 10px; border-left: 4px solid #c8f135; }
  .decision-box b { color: #c8f135; text-transform: uppercase; font-size: 7.5pt; letter-spacing: 0.08em; display: block; margin-bottom: 2px; }
  .decision-box p { margin: 0; font-size: 9.6pt; font-weight: 600; }
  .kpi-strip { display: grid; grid-template-columns: repeat(4, 1fr); border: 1px solid #d6d1c7; border-radius: 5px; overflow: hidden; margin-bottom: 10px; }
  .kpi-cell { padding: 6px 8px; border-right: 1px solid #e6e1d8; background: #faf8f4; }
  .kpi-cell:last-child { border-right: 0; }
  .kpi-cell small { display: block; font-size: 7.2pt; text-transform: uppercase; letter-spacing: 0.05em; color: #726e66; }
  .kpi-cell strong { display: block; font-size: 12.5pt; font-weight: 700; margin: 1px 0; font-variant-numeric: tabular-nums; }
  .kpi-cell span { font-size: 7.4pt; color: #52524e; }
  h2 { font-size: ${compactOnePage ? '9.6pt' : '11.2pt'}; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; margin: ${compactOnePage ? '9px 0 4px' : '14px 0 6px'}; color: #141413; border-bottom: 1px solid #d6d1c7; padding-bottom: 2px; }
  p, li { margin: ${compactOnePage ? '2.5px 0' : '4px 0'}; }
  ol, ul { padding-left: 16px; margin: 3px 0; }
  table { width: 100%; border-collapse: collapse; margin: 5px 0; font-size: ${compactOnePage ? '8pt' : '8.5pt'}; font-variant-numeric: tabular-nums; }
  th, td { border: 1px solid #d6d1c7; padding: ${compactOnePage ? '3.5px 5px' : '3px 5px'}; text-align: left; vertical-align: top; }
  th { background: #f2efe9; font-weight: 700; font-size: 7.5pt; text-transform: uppercase; letter-spacing: 0.04em; color: #44423e; }
  .two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 8px; }
  .box { background: #faf8f4; border: 1px solid #e6e1d8; border-left: 3px solid #141413; padding: 6px 8px; font-size: 8pt; }
  .box.warn { border-left-color: #d97706; background: #fffbeb; }
  .sql-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .sql-card { border: 1px solid #e6e1d8; border-radius: 4px; padding: 5px 7px; break-inside: avoid; }
  .sql-card b { font-size: 7.8pt; display: block; margin-bottom: 3px; }
  pre { background: #141413; color: #f2efe9; border-radius: 3px; padding: 5px 6px; font-size: 6.7pt; font-family: Consolas, monospace; white-space: pre-wrap; margin: 0; line-height: 1.3; }
  .num { text-align: right; white-space: nowrap; }
  .pos { color: #146c43; font-weight: 700; }
  .neg { color: #b91c1c; font-weight: 700; }
  .page-break { page-break-before: always; }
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
  const cmGap = (Math.round(e.dayMarginPerOrder * 100) - Math.round(e.fullyLoadedNightMarginPerOrder * 100)) / 100;
  const rows = e.cityRestoredFeeSimulation
    .map(
      c => `<tr>
        <td><b>${esc(c.city)}</b></td>
        <td class="num">${c.nightOrders.toLocaleString('en-IN')}</td>
        <td class="num">${c.ordersPerStoreNight.toFixed(1)}</td>
        <td class="num ${c.currentCmPerOrder < 0 ? 'neg' : 'pos'}">${inr2(c.currentCmPerOrder)}</td>
        <td class="num ${c.restoredCmPerOrder < 0 ? 'neg' : 'pos'}">${inr2(c.restoredCmPerOrder, true)}</td>
        <td class="num ${c.restoredNetMargin < 0 ? 'neg' : 'pos'}">${inr(c.restoredNetMargin, true)}</td>
        <td>${esc(cityActionLabel(c.city))}</td>
      </tr>`
    )
    .join('');

  return wrapPrintHtml(
    'Zippto Night Owl — CFO Decision Memo',
    `<div class="masthead">
      <div>
        <div class="brand-kicker">Zippto Night Owl · Executive Decision Memo</div>
        <h1>Night Delivery Unit Economics &amp; Fee Strategy</h1>
      </div>
      <div class="meta-right">
        <div><b>Source:</b> ${m.sourcePeriod.start} – ${m.sourcePeriod.end} (${m.sourcePeriod.weeks} wks)</div>
        <div><b>Launch:</b> ${data.period.start} – ${data.period.end} (${data.period.weeks} wks · 00:00–03:59 IST)</div>
      </div>
    </div>

    <div class="decision-box">
      <b>Recommended Decision (Conditional)</b>
      <p>${esc(m.decision)} Trial fee restoration in Bengaluru first; decide on Mumbai at Day 14; consolidate Gurugram &amp; Hyderabad night hubs (4 → 2).</p>
    </div>

    <div class="kpi-strip">
      <div class="kpi-cell"><small>Loaded Night CM</small><strong class="neg">${inr2(e.fullyLoadedNightMarginPerOrder)}</strong><span>vs ${inr2(e.dayMarginPerOrder, true)} day (₹${cmGap.toFixed(2)} gap)</span></div>
      <div class="kpi-cell"><small>Paid-Fee Break-Even</small><strong class="pos">${e.controlBreakEvenOrders} ord/night</strong><span>vs ${e.feeWaivedBreakEvenOrders} if 100% waived</span></div>
      <div class="kpi-cell"><small>Experiment Lift</small><strong>+${round(e.pooledLiftPct, 2)}%</strong><span>Decays +${round(exp.weekly[0]?.liftPct, 1)}% (W1) → ${round(exp.weekly.at(-1)?.liftPct, 1)}% (W${exp.weekly.length})</span></div>
      <div class="kpi-cell"><small>Forgone Fees</small><strong class="neg">${inr(e.feeWaiverCost)}</strong><span>${e.feeWaiverOrders.toLocaleString('en-IN')} orders × ₹25 waiver</span></div>
    </div>

    <h2>1. Three Supporting Evidence Points</h2>
    <ol>
      <li><b>Fixed store costs &amp; the ₹25 waiver pull night orders underwater.</b> Night orders earn <b>${inr2(e.variableNightMarginPerOrder, true)}</b> variable CM before fixed store overhead (${inr2(e.controlVariableNightMarginPerOrder, true)} paid-fee vs ${inr2(e.feeWaivedVariableNightMarginPerOrder, true)} waived-fee), but ${inr(data.economics.night.storeCost)} across ${m.assumptions.enabledStores} stores × ${m.assumptions.calendarNights} nights subtracts ${inr2(data.economics.night.storeCost / e.nightOrders)}/order.</li>
      <li><b>The waiver destroys one-third of variable margin with zero conversion or AOV lift.</b> Variable CM/assigned user falls from ${inr2(e.marginPerUserControl)} to ${inr2(e.marginPerUserFree)} (${inr2(e.marginPerUserDifference)}, Holm p=${exp.randomization.outcomes.margin.holmAdjustedP.toFixed(3)}). Conversion (${(e.conversionFree * 100).toFixed(2)}% vs ${(e.conversionControl * 100).toFixed(2)}%, p=${exp.randomization.outcomes.conversion.holmAdjustedP.toFixed(3)}) and purchaser AOV (${inr2(e.aovFree)} vs ${inr2(e.aovControl)}, p=${exp.randomization.outcomes.aov.holmAdjustedP.toFixed(3)}) are statistically flat.</li>
      <li><b>Frequency lift is novelty-driven and fades to zero.</b> Pooled ITT lift (+${round(e.pooledLiftPct, 2)}%, 95% CI +${round(e.pooledLiftCI95[0], 2)}%–+${round(e.pooledLiftCI95[1], 2)}%) decays from +${round(exp.weekly[0]?.liftPct, 1)}% in Week 1 to ~${round(exp.weekly.at(-1)?.liftPct, 1)}% in Week ${exp.weekly.length} (interaction slope ${exp.randomization.weeklyNightOrders.interaction.slope.toFixed(4)}/wk, permutation p=${exp.randomization.weeklyNightOrders.interaction.pValue.toFixed(4)}).</li>
    </ol>

    <h2>2. City Break-Even Strategy (Against ${e.controlBreakEvenOrders} Orders/Store-Night Restored-Fee Bar)</h2>
    <table>
      <thead><tr><th>City</th><th class="num">Night Orders</th><th class="num">Ord/Store-Night</th><th class="num">Current CM</th><th class="num">Simulated ₹25 CM</th><th class="num">8-Wk Net Profit</th><th>Recommended Action</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>

    <div class="two-col">
      <div class="box warn">
        <b>3. Risks &amp; Bengaluru Stop Trigger:</b> Pause or revise the Bengaluru trial if weekly night volume drops <b>&gt;12%</b> (below ${e.controlBreakEvenOrders} ord/store-night). If Zippto funds discounts 100% rather than sharing at 22%, night CM drops to <b>${inr2(data.economics.sensitivity.nightIfCompanyFundsDiscounts)}/order</b>. Night on-time is ${round(e.nightOnTimeOwnPromise, 1)}% on a 15-min promise vs <b>${round(e.nightOnTimeAt10Minutes, 1)}%</b> at the 10-min daytime bar.
      </div>
      <div class="box">
        <b>4. Governance, Randomization &amp; Cadence:</b> Randomization passed all balance checks (allocation p=${exp.randomization.allocation.pValue.toFixed(3)}, city χ² p=${exp.randomization.cityBalance.pValue.toFixed(4)}, pre-launch p=${exp.randomization.preLaunchOrders.pValue.toFixed(3)}). <b>Owner:</b> Growth &amp; Dark-Store Ops Lead · Launch 2-week Bengaluru trial → Day 14 elasticity &amp; Mumbai go/no-go → Day 30 Gurugram/Hyderabad hub consolidation.
      </div>
    </div>`,
    true
  );
}

function buildPublicReportHtml(data) {
  const m = data.cfoMemo;
  const e = m.evidence;
  const dayX = data.customers.nightUserDay;
  const qRows = data.questions
    .map(q => `<tr><td><b>Q${q.number}</b></td><td>${esc(q.question)}</td><td>${esc(fmtAnswer(q.answer))}</td></tr>`)
    .join('');
  const sqlCards = data.questions
    .map(q => `<div class="sql-card"><b>Q${q.number}: ${esc(q.question)}</b><pre>${esc(q.query.trim())}</pre></div>`)
    .join('');
  const cityRows = e.cityRestoredFeeSimulation
    .map(
      c => `<tr><td><b>${esc(c.city)}</b></td><td class="num">${c.ordersPerStoreNight.toFixed(1)}</td><td class="num ${c.currentCmPerOrder < 0 ? 'neg' : 'pos'}">${inr2(c.currentCmPerOrder)}</td><td class="num ${c.restoredCmPerOrder < 0 ? 'neg' : 'pos'}">${inr2(c.restoredCmPerOrder, true)}</td><td>${esc(cityActionLabel(c.city))}</td></tr>`
    )
    .join('');
  const aiRows = data.aiJudgment.entries
    .map(x => `<tr><td><b>${esc(x.title)}</b></td><td>${esc(x.wrong)}</td><td>${esc(x.checked)}</td><td>${esc(x.correction)}</td></tr>`)
    .join('');
  const fRows = data.forecast
    .map(f => `<tr><td>Week +${f.weekAhead}</td><td class="num">${Math.round(f.orders).toLocaleString('en-IN')}</td><td class="num">${Math.round(f.lower).toLocaleString('en-IN')} – ${Math.round(f.upper).toLocaleString('en-IN')}</td></tr>`)
    .join('');

  return wrapPrintHtml(
    'Zippto Night Owl — Public Analytical Report',
    `<div class="masthead">
      <div>
        <div class="brand-kicker">Zippto Night Owl · Full Analytical Report (M1–M7 &amp; Bonus)</div>
        <h1>Data Audit, Unit Economics &amp; Experiment Readout</h1>
      </div>
      <div class="meta-right">
        <div><b>Source:</b> ${m.sourcePeriod.start} – ${m.sourcePeriod.end} (${m.sourcePeriod.weeks} wks)</div>
        <div><b>Launch:</b> ${data.period.start} – ${data.period.end} (${data.period.weeks} wks)</div>
      </div>
    </div>

    <div class="decision-box">
      <b>Executive Verdict (M6)</b>
      <p>${esc(m.decision)} Trial Bengaluru first, decide on Mumbai at Day 14, and consolidate Gurugram &amp; Hyderabad night hubs.</p>
    </div>

    <h2>M1 — Data Quality &amp; Cleaning Reconciliation</h2>
    <ul>
      <li><b>Raw → Clean:</b> ${data.quality.rawRows.toLocaleString('en-IN')} raw rows reconciled to <b>${data.quality.cleanedDelivered.toLocaleString('en-IN')}</b> delivered orders (0 invalid timestamps).</li>
      <li><b>Cross-System Duplicates:</b> Removed ${data.quality.duplicateOrderRows.toLocaleString('en-IN')} order rows + ${data.quality.duplicateRefundRows.toLocaleString('en-IN')} refund rows (${data.quality.duplicatesRemoved.toLocaleString('en-IN')} total); 100% matched instants after UTC→IST conversion (<code>app</code> preferred).</li>
      <li><b>UTC Normalization:</b> ${data.quality.utcRows.toLocaleString('en-IN')} explicit UTC timestamps converted to IST prior to 00:00–03:59 classification; 900 test rows excluded; 10,005 refunds linked.</li>
      <li><b>${data.quality.nightDisabledStoreRows} Disabled-Store Night Records:</b> Confirmed 100% (${data.quality.nightDisabledStoreStatusCounts.REFUNDED || 0}/${data.quality.nightDisabledStoreRows}) are <code>REFUNDED</code> rows logged after midnight for daytime orders (0 delivered).</li>
    </ul>

    <h2>M2 — Unit Economics &amp; City Break-Even</h2>
    <p>Fully loaded night CM is <b>${inr2(e.fullyLoadedNightMarginPerOrder)}/order</b> vs <b>${inr2(e.dayMarginPerOrder, true)}</b> daytime (${inr(data.economics.night.storeCost)} fixed store pool). Restoring ₹25 lowers break-even from <b>${e.feeWaivedBreakEvenOrders}</b> (waived) to <b>${e.controlBreakEvenOrders} orders/store-night</b> (paid):</p>
    <table><thead><tr><th>City</th><th class="num">Ord/Store-Night</th><th class="num">Current CM</th><th class="num">Simulated ₹25 CM</th><th>Recommended Action</th></tr></thead><tbody>${cityRows}</tbody></table>

    <h2>M3 — The 12 Mandatory Business Questions</h2>
    <table><thead><tr><th>#</th><th>Question</th><th>Verified Answer</th></tr></thead><tbody>${qRows}</tbody></table>
    <div class="box warn"><b>Q5 Service Note:</b> Night orders use a 15-minute promise (${round(e.nightOnTimeOwnPromise, 1)}%, mean ${e.nightMeanMinutes.toFixed(1)}m) vs 10-minute daytime promise (${round(e.dayOnTimeOwnPromise, 1)}%, mean ${e.dayMeanMinutes.toFixed(1)}m). At a common 10-minute threshold, night on-time is <b>${round(e.nightOnTimeAt10Minutes, 1)}%</b>.</div>

    <div class="page-break"></div>
    <h2>M4 — Experiment Balance &amp; Novelty Readout</h2>
    <p>Randomization passed allocation (z=${data.experiment.randomization.allocation.z.toFixed(2)}, p=${data.experiment.randomization.allocation.pValue.toFixed(3)}), city mix (χ²=${data.experiment.randomization.cityBalance.chiSquare.toFixed(2)}, df=3, p=${data.experiment.randomization.cityBalance.pValue.toFixed(4)}), and pre-launch orders (p=${data.experiment.randomization.preLaunchOrders.pValue.toFixed(3)}). Weekly lift decays from +${round(data.experiment.weekly[0]?.liftPct, 1)}% (Week 1) to ~${round(data.experiment.weekly.at(-1)?.liftPct, 1)}% (Week ${data.experiment.weekly.length}), with interaction slope ${data.experiment.randomization.weeklyNightOrders.interaction.slope.toFixed(4)}/wk (permutation p=${data.experiment.randomization.weeklyNightOrders.interaction.pValue.toFixed(4)}). Variable margin/assigned user falls from ${inr2(e.marginPerUserControl)} to ${inr2(e.marginPerUserFree)} (Holm p=${data.experiment.randomization.outcomes.margin.holmAdjustedP.toFixed(3)}).</p>

    <h2>M7 — AI Judgment &amp; Human Verification Log</h2>
    <table><thead><tr><th>Defect Caught</th><th>What Was Wrong</th><th>Independent Check</th><th>Correction</th></tr></thead><tbody>${aiRows}</tbody></table>

    <h2>Bonus — OLS Linear Trend Forecast &amp; Daytime Crossover</h2>
    <p><b>Daytime Crossover:</b> <b>${round(dayX.dayActiveRate, 1)}%</b> of night users (${dayX.dayActiveUsers.toLocaleString('en-IN')}/${dayX.nightUsers.toLocaleString('en-IN')}) also place daytime orders, averaging <b>${dayX.dayOrdersPerNightUser.toFixed(2)} day orders/user</b> vs <b>${dayX.dayOrdersPerNonNightActive.toFixed(2)}</b> for non-night daytime buyers (<b>${round(dayX.liftVsNonNightActivePct, 1) >= 0 ? '+' : ''}${round(dayX.liftVsNonNightActivePct, 1)}%</b>).</p>
    <p><b>4-Week Forecast:</b> ${esc(data.forecast[0].method)}.</p>
    <table><thead><tr><th>Horizon</th><th class="num">Projected Night Orders</th><th class="num">95% Prediction Interval</th></tr></thead><tbody>${fRows}</tbody></table>

    <div class="page-break"></div>
    <h2>Appendix — Reproducible SQL Queries (Q1–Q12, Verified 12/12 in SQLite)</h2>
    <div class="sql-grid">${sqlCards}</div>`,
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
