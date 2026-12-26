import { $, card, head, money, money2, num, pct } from './formatters.js';

export function memoView(data) {
  const m = data.cfoMemo;
  const e = m.evidence;
  const s = e.steadyState;
  const simRows = e.cityRestoredFeeSimulation
    .map(
      c => `<tr>
        <td><strong>${c.city}</strong></td>
        <td>${num(c.nightOrders)}</td>
        <td>${c.ordersPerStoreNight.toFixed(1)}</td>
        <td class="${c.currentCmPerOrder < 0 ? 'neg' : 'pos'}">${money2(c.currentCmPerOrder)}</td>
        <td class="${c.restoredCmPerOrder < 0 ? 'neg' : 'pos'}">${money2(c.restoredCmPerOrder)}</td>
        <td class="${c.restoredNetMargin < 0 ? 'neg' : 'pos'}">${money(c.restoredNetMargin)}</td>
        <td>${c.action}</td>
      </tr>`
    )
    .join('');

  return (
    head(
      'memo',
      'ZIPTTO NIGHT OWL — CFO DECISION MEMO',
      `Full source period ${m.sourcePeriod.start}–${m.sourcePeriod.end}; night launch ${data.period.start}–${data.period.end} (${data.period.weeks} weeks).`,
      `<button class="btn" onclick="window.print()">⇩ &nbsp;Print / PDF</button>`
    ) +
    `<div class="card memo-page">
      <div class="eyebrow">DECISION</div>
      <div class="card-sub">Source: ${m.sourcePeriod.start}–${m.sourcePeriod.end} (${m.sourcePeriod.weeks} wks) · Night launch: ${data.period.start}–${data.period.end} (${data.period.weeks} wks)</div>
      <h2 style="font:800 20px Manrope;margin:6px 0 8px">${m.decision}</h2>
      <p class="subtitle">Ending the waiver lowers break-even to 39 orders/store-night and turns Bengaluru &amp; Mumbai profitable immediately; consolidate Gurugram &amp; Hyderabad hubs.</p>
      <h3 class="card-title">Evidence</h3>
      <ol class="memo-evidence">
        <li><b>Night delivery loses money fully loaded, driven by the waiver and underutilized hubs.</b> Fully loaded CM is ${money2(e.fullyLoadedNightMarginPerOrder)}/order after fixed store costs (${money(data.economics.night.storeCost)}). Variable CM is ${money2(e.controlVariableNightMarginPerOrder)} when customers pay ₹25 vs ${money2(e.feeWaivedVariableNightMarginPerOrder)} when waived.</li>
        <li><b>The free-delivery lift fades to zero.</b> Pooled lift is ${pct(e.pooledLiftPct)} (95% CI ${pct(e.pooledLiftCI95[0])} to ${pct(e.pooledLiftCI95[1])}); steady-state weeks ${s.weeks[0]}–${s.weeks.at(-1)} drop to ${pct(s.liftPct)} (interaction slope p=${data.experiment.randomization.weeklyNightOrders.interaction.pValue.toFixed(4)}).</li>
        <li><b>The waiver cuts variable margin by one-third without lifting conversion or AOV.</b> Variable contribution is ${money2(e.marginPerUserFree)} vs ${money2(e.marginPerUserControl)} per assigned user (p=${e.marginP.toFixed(3)}); conversion (${pct(e.conversionFree * 100)} vs ${pct(e.conversionControl * 100)}, p=${e.conversionP.toFixed(3)}) and purchaser AOV (${money2(e.aovFree)} vs ${money2(e.aovControl)}, p=${e.aovP.toFixed(3)}) are flat. Forgone fees: ${money(e.feeWaiverCost)}.</li>
      </ol>
      <h3 class="card-title" style="margin-top:12px">Break-even &amp; City Profitability (Restoring ₹25 Fee)</h3>
      <p>Break-even is <b>${e.controlBreakEvenOrders} orders/store-night</b> at ₹25 paid fee vs <b>${e.feeWaivedBreakEvenOrders} orders/store-night</b> if 100% waived (blended: ${e.breakEvenOrders}).</p>
      <div class="table-wrap"><table>
        <thead><tr><th>City</th><th>Night orders</th><th>Ord/store-night</th><th>Current CM</th><th>Restored ₹25 CM</th><th>8-Wk profit</th><th>Action</th></tr></thead>
        <tbody>${simRows}</tbody>
      </table></div>
      <div class="callout" style="margin-top:12px">
        <b>Service &amp; Sensitivity.</b> Night own-promise on-time (${pct(e.nightOnTimeOwnPromise)}, 15-min, mean ${e.nightMeanMinutes.toFixed(1)}m) vs Day (${pct(e.dayOnTimeOwnPromise)}, 10-min, mean ${e.dayMeanMinutes.toFixed(1)}m); common 10-min night on-time is <b>${pct(e.nightOnTimeAt10Minutes)}</b>. If Zippto funds discounts 100%, night CM falls to ${money2(data.economics.sensitivity.nightIfCompanyFundsDiscounts)}/order.
      </div>
    </div>`
  );
}

export function forecastView(data) {
  const f = data.forecast;
  const c = data.customers.nightUserDay;
  return (
    head('forecast', 'Night Demand Forecast & Day Crossover', 'OLS linear trend over Weeks 1–8 with 95% prediction intervals.') +
    card(
      'Next four weeks — OLS Linear Trend Projection',
      f[0]?.method || '',
      `<div class="table-wrap"><table>
        <thead><tr><th>Week ahead</th><th>Projected night orders</th><th>95% prediction interval</th></tr></thead>
        <tbody>${f
          .map(
            x =>
              `<tr><td>Week +${x.weekAhead}</td><td>${num(x.orders)}</td><td>${num(x.lower)} – ${num(x.upper)}</td></tr>`
          )
          .join('')}</tbody>
      </table></div>
      <div class="callout">Models the observed Week 1→8 decline (3,946 → 3,538 orders/week, slope ${f[0]?.slope} orders/week) rather than repeating a flat 4-week average.</div>`
    ) +
    card(
      'Do night users order in daytime?',
      'Same launch-period cohort crossover',
      `<div class="metric-list">
        <div class="metric-row"><span>Night users</span><b>${num(c.nightUsers)}</b></div>
        <div class="metric-row"><span>Also active by day</span><b>${num(c.dayActiveUsers)} (${pct(c.dayActiveRate)})</b></div>
        <div class="metric-row"><span>Day orders by night users</span><b>${num(c.dayOrders)}</b></div>
        <div class="metric-row"><span>Day orders per night user</span><b>${c.dayOrdersPerNightUser.toFixed(2)}</b></div>
      </div>`
    )
  );
}

export function aiView(data) {
  const a = data.aiJudgment;
  return (
    head('ai', 'AI Judgment & Human Verification Log', `Loaded directly from ${a.source}`) +
    a.entries
      .map(x =>
        card(
          x.title,
          'Prompt, flawed AI output, independent verification, and fix',
          `<div class="metric-list">
            <div class="metric-row"><span>Prompt</span><b>${x.prompt}</b></div>
            <div class="metric-row"><span>AI output</span><b>${x.aiOutput}</b></div>
            <div class="metric-row"><span>Where AI helped</span><b>${x.helped}</b></div>
            <div class="metric-row"><span>How it was checked</span><b>${x.checked}</b></div>
            <div class="metric-row"><span>What was wrong</span><b>${x.wrong}</b></div>
            <div class="metric-row"><span>Correction</span><b>${x.correction}</b></div>
          </div>`
        )
      )
      .join('')
  );
}

const PRESETS = [
  'profitability',
  'break-even',
  'Hyderabad',
  'experiment',
  'UTC',
  'duplicate',
  'on-time',
  'refund',
];

export function explorerView() {
  return (
    head(
      'ask',
      'Metric & SQL Explorer',
      'Search verified Q1–Q12 answers, SQL logic, and CFO metrics deterministically (no mock chatbot).'
    ) +
    `<div class="card chat">
      <div class="chat-input" style="margin-top:0;padding-top:0;margin-bottom:12px">
        <input id="explorer-input" placeholder="Search metrics, cities, SQL questions (e.g., break-even, Hyderabad, UTC, lift)…">
        <button class="btn primary" id="explorer-clear">Clear</button>
      </div>
      <div class="suggestions" style="justify-content:flex-start;margin-top:0;margin-bottom:14px">
        ${PRESETS.map(tag => `<button class="suggestion" data-search-tag="${tag}">${tag}</button>`).join('')}
      </div>
      <div id="explorer-results"></div>
    </div>`
  );
}

export function renderExplorerResults(data, rawQuery = '') {
  const container = $('#explorer-results');
  if (!container) return;
  container.textContent = '';

  const q = rawQuery.trim().toLowerCase();
  const e = data.cfoMemo.evidence;
  const kpiItems = [
    {
      title: 'Restored ₹25 Fee Break-Even & City Profitability',
      answer: `Paid-fee break-even: ${e.controlBreakEvenOrders} orders/store-night (${money2(e.controlVariableNightMarginPerOrder)} var CM) vs ${e.feeWaivedBreakEvenOrders} if 100% waived (${money2(e.feeWaivedVariableNightMarginPerOrder)}). Ending the waiver turns Bengaluru (+₹86,222) and Mumbai (+₹11,932) profitable immediately.`,
      detail: 'Eliminates double-subtraction of ₹25 across free_delivery vs control orders.',
      sql: '',
    },
    {
      title: '640 Night-Disabled Store Records (M1 Root Cause)',
      answer: '100% (640/640) are REFUNDED rows logged between 00:00–03:59 IST for daytime orders at day-only stores (0 delivered).',
      detail: 'Verified directly from raw orders.csv status distribution.',
      sql: '',
    },
    ...data.questions.map(item => ({
      title: `Q${item.number}: ${item.question}`,
      answer: String(item.answer),
      detail: item.definition,
      sql: item.query,
    })),
  ];

  const matches = q
    ? kpiItems.filter(item =>
        `${item.title} ${item.answer} ${item.detail} ${item.sql}`.toLowerCase().includes(q)
      )
    : kpiItems;

  if (!matches.length) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    empty.textContent = `No verified metrics matched "${rawQuery.trim()}". Try "break-even", "Hyderabad", "UTC", or "experiment".`;
    container.append(empty);
    return;
  }

  for (const item of matches) {
    const row = document.createElement('div');
    row.className = 'question';

    const top = document.createElement('div');
    top.className = 'qtop';
    const title = document.createElement('span');
    title.className = 'qtitle';
    title.textContent = item.title;
    const ans = document.createElement('span');
    ans.className = 'qanswer';
    ans.textContent = item.answer;
    top.append(title, ans);

    const def = document.createElement('div');
    def.className = 'qdef';
    def.style.marginLeft = '0';
    def.textContent = item.detail;
    row.append(top, def);

    if (item.sql) {
      const pre = document.createElement('pre');
      pre.className = 'sql';
      pre.style.display = 'block';
      pre.style.marginLeft = '0';
      pre.textContent = item.sql.trim();
      row.append(pre);
    }
    container.append(row);
  }
}
