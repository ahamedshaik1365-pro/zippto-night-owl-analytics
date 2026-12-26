import {
  $,
  card,
  escapeHtml,
  fmtDate,
  money,
  money2,
  num,
  pageHead,
  pct,
} from './formatters.js';
import { BG_VISUALS } from './bg-visuals.js';
import { showToast } from './cmdk.js';

export function memoView(data) {
  const m = data.cfoMemo;
  const e = m.evidence;
  const exp = data.experiment;
  const cmGap = (Math.round(e.dayMarginPerOrder * 100) - Math.round(e.fullyLoadedNightMarginPerOrder * 100)) / 100;

  const cityRows = e.cityRestoredFeeSimulation
    .map(c => {
      const above = c.ordersPerStoreNight >= e.controlBreakEvenOrders;
      const action =
        c.city === 'Bengaluru'
          ? 'Trial restoring ₹25 fee first (~13% demand-loss buffer)'
          : c.city === 'Mumbai'
            ? 'Decide after Bengaluru trial (~3% narrow buffer)'
            : 'Evaluate 4 → 2 night hub consolidation or reduced hours';
      return `<tr>
        <td><strong>${escapeHtml(c.city)}</strong></td>
        <td class="num">${c.ordersPerStoreNight.toFixed(1)}</td>
        <td class="num ${c.currentCmPerOrder < 0 ? 'neg' : 'pos'}">${money2(c.currentCmPerOrder)}</td>
        <td class="num ${c.restoredCmPerOrder < 0 ? 'neg' : 'pos'}">${money2(c.restoredCmPerOrder, true)}</td>
        <td>${above ? `<span class="pill good">Above ${e.controlBreakEvenOrders}</span>` : `<span class="pill bad">Below ${e.controlBreakEvenOrders}</span>`}</td>
        <td>${action}</td>
      </tr>`;
    })
    .join('');

  return `
    <section class="sec sec-compact fade-in">
      <div class="sec-bg">${BG_VISUALS.recommendations}</div>
      <div class="container">
        ${pageHead(
          'memo',
          `1-page printable executive brief · Source: ${fmtDate(m.sourcePeriod.start)}–${fmtDate(m.sourcePeriod.end)} (${m.sourcePeriod.weeks} wks) · Launch: ${fmtDate(data.period.start)}–${fmtDate(data.period.end)} (${data.period.weeks} wks).`
        )}
        <article class="panel">
          <div class="eyebrow">1. Recommended Decision</div>
          <h2 class="section-title">${escapeHtml(m.decision)} Trial fee restoration in Bengaluru first, decide on Mumbai at Day 14, and review Gurugram &amp; Hyderabad hub capacity.</h2>

          <div class="memo-grid">
            <div>
              <h3 class="panel-title">2. Three Supporting Figures</h3>
              <ol class="stack-sm" style="margin:8px 0 0;padding-left:18px;font-size:13px">
                <li><strong>Loaded night loss:</strong> ${money2(e.fullyLoadedNightMarginPerOrder)}/order vs ${money2(e.dayMarginPerOrder, true)} day (₹${cmGap.toFixed(2)} gap) after ${money(data.economics.night.storeCost)} fixed store costs.</li>
                <li><strong>Waiver destroys margin:</strong> Variable CM/assigned user falls from ${money2(e.marginPerUserControl)} to ${money2(e.marginPerUserFree)} (${money2(e.marginPerUserDifference)}, Holm p=${exp.randomization.outcomes.margin.holmAdjustedP.toFixed(3)}) with flat conversion and AOV.</li>
                <li><strong>Lift decays to zero:</strong> Pooled ${pct(e.pooledLiftPct, 2, true)} falls from ${pct(exp.weekly[0]?.liftPct, 1, true)} (W1) to ${pct(exp.weekly.at(-1)?.liftPct, 1)} (W${exp.weekly.length}; interaction p=${exp.randomization.weeklyNightOrders.interaction.pValue.toFixed(4)}).</li>
              </ol>
            </div>
            <div>
              <h3 class="panel-title">3. Financial Impact &amp; Break-Even</h3>
              <p style="margin:8px 0;font-size:13px">Forgone delivery fees total <strong>${money(e.feeWaiverCost)}</strong> across ${num(e.feeWaiverOrders)} free-group night orders × ₹${m.assumptions.nightDeliveryFeeWaiver} (untracked promo costs excluded). Restoring ₹${m.assumptions.nightDeliveryFeeWaiver} raises variable CM from ${money2(e.feeWaivedVariableNightMarginPerOrder)} (waived) to ${money2(e.controlVariableNightMarginPerOrder)} (paid), lowering break-even from <strong>${e.feeWaivedBreakEvenOrders}</strong> to <strong>${e.controlBreakEvenOrders} orders/store-night</strong> assuming stable demand.</p>
              <p class="panel-sub"><strong>Service context:</strong> Night own-promise on-time is ${pct(e.nightOnTimeOwnPromise, 1)} (15-min bar, mean ${e.nightMeanMinutes.toFixed(1)}m) vs ${pct(e.nightOnTimeAt10Minutes, 1)} at the 10-min daytime bar.</p>
            </div>
          </div>

          <h3 class="panel-title" style="margin-top:12px">4. City Actions (vs. ${e.controlBreakEvenOrders} Orders/Store-Night Restored-Fee Bar)</h3>
          <div class="table-wrap" style="margin-top:8px"><table>
            <thead><tr><th>City</th><th class="num">Ord/store-night</th><th class="num">Current CM</th><th class="num">Simulated ₹25 CM</th><th>vs ${e.controlBreakEvenOrders} bar</th><th>Recommended action</th></tr></thead>
            <tbody>${cityRows}</tbody>
          </table></div>

          <div class="memo-grid">
            <div class="callout warning" style="margin-top:0">
              <strong>5. Risks &amp; Bengaluru Stop Trigger:</strong> Stop or revise the Bengaluru trial if weekly night volume drops more than <strong>12%</strong> (below ${e.controlBreakEvenOrders} orders/store-night) or if 100% Zippto discount funding is confirmed (sensitivity: ${money2(data.economics.sensitivity.nightIfCompanyFundsDiscounts)}/order).
            </div>
            <div class="callout" style="margin-top:0">
              <strong>6. Owner &amp; Review Cadence:</strong> Growth &amp; Dark-Store Operations Lead · Launch 2-week Bengaluru trial → Review elasticity &amp; Mumbai go/no-go on <strong>Day 14</strong> → Complete Gurugram/Hyderabad hub plan by <strong>Day 30</strong>.
            </div>
          </div>
        </article>
      </div>
    </section>`;
}

export function qualityView(data) {
  const q = data.quality;
  const rows = q.issues
    .map(
      x => `<tr>
        <td><strong>${escapeHtml(x.issue)}</strong></td>
        <td class="num">${num(x.affectedRows)}</td>
        <td>${escapeHtml(x.action)}</td>
        <td class="num">${num(x.before)}</td>
        <td class="num">${num(x.after)}</td>
      </tr>`
    )
    .join('');

  return `
    <section class="sec sec-compact fade-in">
      <div class="sec-bg">${BG_VISUALS.howItWorks}</div>
      <div class="container">
        ${pageHead(
          'quality',
          `Row-by-row audit from ${num(q.rawRows)} raw rows in orders.csv to ${num(q.cleanedDelivered)} cleaned delivered orders (0 invalid timestamps).`,
          `<button type="button" class="btn compact" id="export-quality-csv">Download CSV</button>`
        )}
        ${card(
          'Cleaning rules, rows affected, treatment & reconciliation',
          `UTC timestamps: ${num(q.utcRows)} · Duplicates removed: ${num(q.duplicatesRemoved)} (100% instant match) · Disabled-store night rows: ${num(q.nightDisabledStoreRows)} (100% REFUNDED)`,
          `<div class="table-wrap"><table>
            <thead><tr><th>Check / Issue</th><th class="num">Rows affected</th><th>Rule &amp; treatment</th><th class="num">Before</th><th class="num">After</th></tr></thead>
            <tbody>${rows}</tbody>
          </table></div>
          <div class="callout">${escapeHtml(q.utcInterpretation)}</div>`
        )}
      </div>
    </section>`;
}

const PRESET_CHIPS = ['Q6', 'Q12', 'Q5', 'Q8', 'Hyderabad', 'UTC', 'duplicate', 'refund', 'margin'];

export function questionsView(activeTab = 'ask') {
  const isAsk = activeTab === 'ask';
  return `
    <section class="sec sec-compact fade-in">
      <div class="sec-bg">${BG_VISUALS.technology}</div>
      <div class="container stack">
        ${pageHead(
          'questions',
          'Ask plain-English questions about Zippto Night Owl or inspect all 12 verified SQL queries.'
        )}
        <section class="panel">
          <div class="panel-head">
            <div class="seg-control no-print" role="tablist" aria-label="Ask or SQL mode">
              <button type="button" class="seg-btn" role="tab" data-qtab="ask" aria-pressed="${isAsk}">Ask in Plain English</button>
              <button type="button" class="seg-btn" role="tab" data-qtab="sql" aria-pressed="${!isAsk}">Browse 12 SQL Proofs</button>
            </div>
          </div>

          <div id="qtab-ask" style="display:${isAsk ? 'block' : 'none'}">
            <form id="ask-form" class="filter-row" autocomplete="off">
              <div class="filter-field" style="flex:1 1 320px">
                <label for="ask-input">Ask Zippto Data</label>
                <input id="ask-input" class="search-input" type="text" placeholder="e.g., Why is night margin negative? / How is Bengaluru doing? / Do night users order more by day?">
              </div>
              <button type="submit" class="btn primary compact">Ask</button>
            </form>
            <div class="chip-row" aria-label="Sample data questions">
              <button type="button" class="chip" data-ask-q="Why is night margin negative?">Why is night margin negative?</button>
              <button type="button" class="chip" data-ask-q="Which cities turn profitable without the waiver?">Profitable cities?</button>
              <button type="button" class="chip" data-ask-q="Does the free delivery lift last?">Does lift last?</button>
              <button type="button" class="chip" data-ask-q="Do night users order more during the day?">Night users by day?</button>
              <button type="button" class="chip" data-ask-q="What is the 4-week night forecast?">4-week forecast?</button>
            </div>
            <div id="ask-output"></div>
          </div>

          <div id="qtab-sql" style="display:${isAsk ? 'none' : 'block'}">
            <div class="filter-row">
              <div class="filter-field" style="flex:1 1 320px">
                <label for="sql-search">Filter 12 verified SQL queries</label>
                <input id="sql-search" class="search-input" type="search" placeholder="Filter by Q#, city, metric, or keyword (e.g., Q6, Hyderabad, UTC)…">
              </div>
              <button type="button" class="btn compact" id="sql-clear">Clear</button>
            </div>
            <div class="chip-row" aria-label="Quick search presets">
              ${PRESET_CHIPS.map(tag => `<button type="button" class="chip" data-sql-chip="${escapeHtml(tag)}">${escapeHtml(tag)}</button>`).join('')}
            </div>
            <div id="sql-results"></div>
          </div>
        </section>
      </div>
    </section>`;
}

export function renderAskAnswer(data, rawText) {
  const out = $('#ask-output');
  if (!out) return;
  out.textContent = '';
  const q = String(rawText || '').trim();
  if (!q) return;
  const s = q.toLowerCase();
  const e = data.cfoMemo.evidence;
  const dx = data.customers.nightUserDay;
  let answer = '';
  let ref = 'Source: analysis.json';

  if (/bengaluru|bangalore|mumbai|gurugram|gurgaon|hyderabad|city|cities|profit/.test(s)) {
    const sim = e.cityRestoredFeeSimulation
      .map(c => `${c.city}: ${c.ordersPerStoreNight.toFixed(1)} ord/night (current ${money2(c.currentCmPerOrder)}, restored ₹25 ${money2(c.restoredCmPerOrder, true)})`)
      .join(' · ');
    answer = `Restoring ₹25 lowers break-even from ${e.feeWaivedBreakEvenOrders} to ${e.controlBreakEvenOrders} orders/store-night. ${sim}.`;
    ref = 'Source: Q7 & City Break-Even Simulation';
  } else if (/novelty|lift|last|experiment|waiver|free|decision|keep|stop|recommend/.test(s)) {
    answer = `${data.cfoMemo.decision} Pooled ITT lift is ${pct(e.pooledLiftPct, 2, true)}, decaying from ${pct(data.experiment.weekly[0]?.liftPct, 1, true)} (Week 1) to ${pct(data.experiment.weekly.at(-1)?.liftPct, 1)} (Week 8; interaction p=${data.experiment.randomization.weeklyNightOrders.interaction.pValue.toFixed(4)}). Variable margin/user drops by one-third (${money2(e.marginPerUserFree)} vs ${money2(e.marginPerUserControl)}, Holm p=${data.experiment.randomization.outcomes.margin.holmAdjustedP.toFixed(3)}).`;
    ref = 'Source: Q12, CFO Memo & Experiment Readout';
  } else if (/day|crossover|more/.test(s)) {
    answer = `${pct(dx.dayActiveRate, 1)} of night users (${num(dx.dayActiveUsers)}/${num(dx.nightUsers)}) also order by day, averaging ${dx.dayOrdersPerNightUser.toFixed(2)} day orders/user vs ${(dx.dayOrdersPerNonNightActive ?? 0).toFixed(2)} for non-night daytime buyers (${pct(dx.liftVsNonNightActivePct ?? 0, 1, true)}).`;
    ref = 'Source: Bonus Daytime Crossover';
  } else if (/forecast|predict|demand|next|trend|future/.test(s)) {
    answer = `${data.forecast[0].method}. Projected night orders for Weeks +1 to +4: ${data.forecast.map(f => num(f.orders)).join(' → ')}.`;
    ref = 'Source: Bonus OLS Demand Forecast';
  } else if (/clean|duplicate|utc|refund|disabled|quality|test|order/.test(s)) {
    answer = `Raw ${num(data.quality.rawRows)} rows → ${num(data.quality.cleanedDelivered)} delivered orders. Removed ${num(data.quality.duplicateOrderRows)} duplicate order rows + ${num(data.quality.duplicateRefundRows)} duplicate refund rows (100% instant match), normalized ${num(data.quality.utcRows)} UTC rows, and verified 640/640 disabled-store night rows are REFUNDED.`;
    ref = 'Source: Q1, Q9, Q10, Q11 & Quality Audit';
  } else if (/on-time|ontime|promise|late|speed|delivery/.test(s)) {
    answer = `Night own-promise on-time is ${pct(e.nightOnTimeOwnPromise, 1)} (15-min promise, mean ${e.nightMeanMinutes.toFixed(1)}m) vs Day ${pct(e.dayOnTimeOwnPromise, 1)} (10-min, mean ${e.dayMeanMinutes.toFixed(1)}m). At a common 10-min bar, night on-time is ${pct(e.nightOnTimeAt10Minutes, 1)}.`;
    ref = 'Source: Q5 & Service Comparison';
  } else if (/margin|cm|cost|loss|lose|negative|break.?even|store|rider|pack|aov|gmv|night|repeat/.test(s)) {
    answer = `Night orders earn ${money2(e.variableNightMarginPerOrder, true)} variable CM before fixed store cost, but ${money(data.economics.night.storeCost)} across 16 stores × 56 nights subtracts ${money2(data.economics.night.storeCost / e.nightOrders)}/order, leaving ${money2(e.fullyLoadedNightMarginPerOrder)}/order loaded (vs ${money2(e.dayMarginPerOrder, true)} daytime).`;
    ref = 'Source: Q6 & Unit Economics';
  } else {
    answer = 'That question is outside the Zippto Night Owl dataset. I can answer verified questions on night vs. day margins, break-even, Bengaluru/Mumbai/Gurugram/Hyderabad, experiment lift & novelty, data cleaning, on-time rate, 4-week forecast, or daytime crossover.';
    ref = 'Out of scope — try one of the preset questions above';
  }

  const box = document.createElement('div');
  box.className = 'callout';
  const qLine = document.createElement('div');
  qLine.style.fontWeight = '700';
  qLine.textContent = `Q: ${q}`;
  const aLine = document.createElement('div');
  aLine.style.marginTop = '4px';
  aLine.textContent = answer;
  const rLine = document.createElement('div');
  rLine.style.fontSize = '11px';
  rLine.style.color = 'var(--muted)';
  rLine.style.marginTop = '4px';
  rLine.textContent = ref;
  box.append(qLine, aLine, rLine);
  out.append(box);
}

export function renderQuestionResults(data, rawQuery = '') {
  const container = $('#sql-results');
  if (!container) return;
  container.textContent = '';

  const q = rawQuery.trim().toLowerCase();
  const matches = data.questions.filter(item => {
    if (!q) return true;
    const hay = `q${item.number} ${item.question} ${item.answer} ${item.definition} ${item.query}`.toLowerCase();
    return hay.includes(q);
  });

  if (!matches.length) {
    const empty = document.createElement('div');
    empty.className = 'state-box';
    const h = document.createElement('h2');
    h.textContent = 'No verified questions matched your search';
    const p = document.createElement('p');
    p.textContent = `No entries matched "${rawQuery.trim()}". Clear the search or pick a preset chip above.`;
    empty.append(h, p);
    container.append(empty);
    return;
  }

  for (const item of matches) {
    const box = document.createElement('article');
    box.className = 'sql-row';

    const headRow = document.createElement('div');
    headRow.className = 'panel-head';
    const left = document.createElement('div');
    const title = document.createElement('h3');
    title.className = 'panel-title';
    title.textContent = `Q${item.number}: ${item.question}`;
    const def = document.createElement('p');
    def.className = 'panel-sub';
    def.textContent = item.definition;
    left.append(title, def);

    const ans = document.createElement('span');
    ans.className = 'pill good';
    ans.style.fontSize = '12px';
    ans.textContent = typeof item.answer === 'number' ? item.answer.toLocaleString('en-IN') : String(item.answer);
    headRow.append(left, ans);

    const det = document.createElement('details');
    det.className = 'disclosure';
    if (q) det.open = true;
    const sum = document.createElement('summary');
    sum.textContent = `Inspect reproducible SQL (sql/q${String(item.number).padStart(2, '0')}.sql)`;

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'btn compact';
    copyBtn.style.marginTop = '8px';
    copyBtn.textContent = 'Copy SQL';
    copyBtn.addEventListener('click', () => {
      if (!navigator.clipboard?.writeText) {
        copyBtn.textContent = 'Unavailable';
        return;
      }
      navigator.clipboard
        .writeText(item.query.trim())
        .then(() => {
          copyBtn.textContent = 'Copied';
          showToast(`Copied Q${item.number} SQL to clipboard`);
          setTimeout(() => { copyBtn.textContent = 'Copy SQL'; }, 1400);
        })
        .catch(() => {
          copyBtn.textContent = 'Copy failed';
          setTimeout(() => { copyBtn.textContent = 'Copy SQL'; }, 1400);
        });
    });

    const pre = document.createElement('pre');
    pre.className = 'sql-block';
    pre.textContent = item.query.trim();

    det.append(sum, copyBtn, pre);
    box.append(headRow, det);
    container.append(box);
  }
}

export function aiLogView(data) {
  const rows = data.aiJudgment.entries
    .map(
      x => `<tr>
        <td><strong>${escapeHtml(x.title)}</strong><div class="panel-sub">${escapeHtml(x.aiOutput)}</div></td>
        <td><span class="pill warn">Corrected</span></td>
        <td>${escapeHtml(x.wrong)}</td>
        <td>${escapeHtml(x.checked)}<div class="panel-sub" style="margin-top:4px"><strong>Fix:</strong> ${escapeHtml(x.correction)}</div></td>
      </tr>`
    )
    .join('');

  return `
    <section class="sec sec-compact fade-in">
      <div class="sec-bg">${BG_VISUALS.risk}</div>
      <div class="container">
        ${pageHead('ai-log', `Evidence-backed human verification log loaded directly from ${data.aiJudgment.source}.`)}
        ${card(
          'AI suggestions, human verification checks & corrections',
          'Concrete defects caught during mathematical and reconciliation audits',
          `<div class="table-wrap"><table>
            <thead><tr><th>Suggestion / AI Output</th><th>Decision</th><th>Why it was wrong</th><th>Independent verification &amp; fix</th></tr></thead>
            <tbody>${rows}</tbody>
          </table></div>`
        )}
      </div>
    </section>`;
}
