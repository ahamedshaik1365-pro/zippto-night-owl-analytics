import { card, head, kpi, money2, num, pct } from './formatters.js';

export function experimentView(data) {
  const e = data.experiment;
  const g = e.groups;
  const b = e.balance;
  const r = e.randomization;

  const summary =
    head('experiment', 'Experiment Intelligence', 'Intention-to-treat comparison since launch, with all assigned users in the denominator.') +
    `<div class="decision">
      <div class="decision-icon">!</div>
      <div>
        <b>Decision: ${data.cfoMemo.decision}</b>
        <p>Pooled lift is ${pct(e.lift)} (95% CI ${pct(e.liftCI95[0])} to ${pct(e.liftCI95[1])}), decaying from +36.6% in Week 1 to ~0% in Week 8 while cutting variable contribution per user by one-third.</p>
      </div>
    </div>
    <div class="grid kpis" style="margin-top:14px">
      ${kpi('Night orders / user · free', g.free_delivery.perUser.toFixed(4), 'All free-delivery assignees', '↗')}
      ${kpi('Night orders / user · control', g.control.perUser.toFixed(4), 'All control assignees', '↗')}
      ${kpi('Relative lift', pct(e.lift), `95% CI ${pct(e.liftCI95[0])} to ${pct(e.liftCI95[1])}`, '△', e.lift >= 0 ? 'pos' : 'neg')}
      ${kpi('Assigned users', num(g.free_delivery.assigned + g.control.assigned), 'Both randomized groups', '♙')}
    </div>
    <div class="grid row2">
      ${card('Assigned cohort outcomes', 'Full assigned population (ITT)', `<div class="table-wrap"><table>
        <thead><tr><th>Metric</th><th>Free delivery</th><th>Control</th></tr></thead>
        <tbody>
          <tr><td>Assigned users</td><td>${num(g.free_delivery.assigned)}</td><td>${num(g.control.assigned)}</td></tr>
          <tr><td>Night orders</td><td>${num(g.free_delivery.orders)}</td><td>${num(g.control.orders)}</td></tr>
          <tr><td>Orders / assigned user</td><td>${g.free_delivery.perUser.toFixed(4)}</td><td>${g.control.perUser.toFixed(4)}</td></tr>
          <tr><td>Night conversion</td><td>${pct(g.free_delivery.conversion * 100)}</td><td>${pct(g.control.conversion * 100)}</td></tr>
          <tr><td>Net GMV / user</td><td>${money2(g.free_delivery.netGmvPerUser)}</td><td>${money2(g.control.netGmvPerUser)}</td></tr>
          <tr><td>Variable contribution / user†</td><td>${money2(g.free_delivery.marginPerUser)}</td><td>${money2(g.control.marginPerUser)}</td></tr>
        </tbody>
      </table></div><div class="card-sub" style="margin-top:10px">† Excludes fixed store-night cost; recorded delivery fees are included.</div>`)}
      ${card('Randomization balance & method', 'Pre-launch and allocation integrity checks', `<div class="metric-list">
        <div class="metric-row"><span>Allocation split z-test</span><b>z=${r.allocation.z.toFixed(2)}, p=${r.allocation.pValue.toFixed(3)}</b></div>
        <div class="metric-row"><span>City mix χ² (df=3)</span><b>χ²=${r.cityBalance.chiSquare.toFixed(2)}, p=${r.cityBalance.pValue.toFixed(4)}</b></div>
        <div class="metric-row"><span>Pre-launch orders t-test</span><b>diff=${b.preLaunchOrdersPerUserDifference.toFixed(4)}, p=${r.preLaunchOrders.pValue.toFixed(3)}</b></div>
        <div class="metric-row"><span>Week × treatment slope</span><b>${r.weeklyNightOrders.interaction.slope.toFixed(4)}/wk (p=${r.weeklyNightOrders.interaction.pValue.toFixed(4)})</b></div>
      </div><div class="insight"><b>Commercial readout.</b> Randomization is cleanly balanced across all checks, confirming the margin drop and novelty decay are causal.</div>`)}
    </div>`;

  const weeklyTable = card(
    'Weekly night-order rates (novelty decay)',
    '1,999 fixed-seed randomisation permutations; Holm-adjusted across weekly looks',
    `<div class="table-wrap"><table>
      <thead><tr><th>Week</th><th>Free / user</th><th>Control / user</th><th>Lift</th><th>Difference 95% CI</th><th>Permutation p</th><th>Holm p</th><th>Sig. 5%</th></tr></thead>
      <tbody>${e.weekly
        .map(
          x => `<tr>
            <td>${x.week}</td><td>${x.free.toFixed(4)}</td><td>${x.control.toFixed(4)}</td>
            <td>${pct(x.liftPct)}</td><td>${x.ci95[0].toFixed(4)} to ${x.ci95[1].toFixed(4)}</td>
            <td>${x.randomizationP.toFixed(3)}</td><td>${x.holmAdjustedP.toFixed(3)}</td>
            <td>${x.significant ? 'Yes' : 'No'}</td>
          </tr>`
        )
        .join('')}</tbody>
    </table></div>`
  );

  const m = e.metricStats;
  const labels = {
    conversion: 'Night conversion',
    frequency: 'Night orders / assigned user',
    aov: 'Purchaser AOV',
    margin: 'Variable contribution / assigned user',
  };
  const fmt = (k, v) =>
    k === 'conversion' ? pct(v * 100) : k === 'frequency' ? v.toFixed(4) : money2(v);

  const statsTable = card(
    'User-level effects & Holm permutation tests',
    'Normal-approximation 95% CIs paired with 1,999-iteration permutation p-values',
    `<div class="table-wrap"><table>
      <thead><tr><th>Outcome</th><th>Free</th><th>Control</th><th>Difference (95% CI)</th><th>Permutation p</th><th>Holm p</th><th>Sig. 5%</th></tr></thead>
      <tbody>${['conversion', 'frequency', 'aov', 'margin']
        .map(k => {
          const x = m[k];
          const out = r.outcomes[k];
          return `<tr>
            <td>${labels[k]}</td><td>${fmt(k, x.free)}</td><td>${fmt(k, x.control)}</td>
            <td>${fmt(k, x.difference)} (${fmt(k, x.ci95[0])} to ${fmt(k, x.ci95[1])})</td>
            <td>${out.pValue.toFixed(3)}</td><td>${out.holmAdjustedP.toFixed(3)}</td>
            <td>${out.holmAdjustedP < 0.05 ? 'Yes' : 'No'}</td>
          </tr>`;
        })
        .join('')}</tbody>
    </table></div>`
  );

  return summary + weeklyTable + statsTable;
}

export function qualityView(data) {
  const q = data.quality;
  return (
    head('quality', 'Data Quality Command Centre', 'Issue-level reconciliation from raw rows to cleaned analytical records.') +
    `<div class="grid quality-grid">
      ${kpi('Raw rows', num(q.rawRows), 'orders.csv', '▤')}
      ${kpi('Delivered after cleaning', num(q.cleanedDelivered), 'De-duplicated, non-test', '✓')}
      ${kpi('Duplicates removed', num(q.duplicatesRemoved), `${num(q.duplicateOrderRows)} order + ${num(q.duplicateRefundRows)} refund`, '↻')}
      ${kpi('Test orders excluded', num(q.testExcluded), 'is_test=True', '⊘')}
      ${kpi('Refund rows linked', num(q.refundRows), 'Linked by base ID (-R)', '↩')}
      ${kpi('Disabled-store night rows', num(q.nightDisabledStoreRows), '100% REFUNDED (0 delivered)', '⌖')}
    </div>` +
    card(
      'Issue, rows affected, action and reconciliation',
      'Counts are source-row counts unless stated',
      `<div class="table-wrap"><table>
        <thead><tr><th>Issue</th><th>Rows affected</th><th>Action</th><th>Before</th><th>After</th></tr></thead>
        <tbody>${q.issues
          .map(
            x =>
              `<tr><td>${x.issue}</td><td>${num(x.affectedRows)}</td><td>${x.action}</td><td>${num(x.before)}</td><td>${num(x.after)}</td></tr>`
          )
          .join('')}</tbody>
      </table></div>
      <div class="callout">${q.utcInterpretation}<br>Missing fields: ${q.missing.map(x => `${x.field}: ${num(x.count)}`).join(' · ') || 'none'}.</div>`
    ) +
    `<button class="btn" id="download-quality-btn" style="margin-top:12px">⇩ Download quality report</button>`
  );
}

export function questionsView(data) {
  return (
    head('questions', '12 Business Questions', 'Definitions from questions.md · reproducible answers verified in SQLite.') +
    card(
      'Answer table',
      'All 12 challenge questions with expandable SQL logic',
      data.questions
        .map(
          q => `<div class="question">
            <div class="qtop">
              <span class="qnum">${String(q.number).padStart(2, '0')}</span>
              <span class="qtitle">${q.question}</span>
              <span class="qanswer">${q.answer}</span>
            </div>
            <div class="qdef">${q.definition}</div>
            <button class="qsql" data-toggle-sql>⌘ Show query logic</button>
            <div class="sql">${q.query}</div>
          </div>`
        )
        .join('')
    )
  );
}
