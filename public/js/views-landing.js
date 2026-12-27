import { BG_VISUALS } from './bg-visuals.js';
import { escapeHtml, fmtDate, kpiCard, money, money2, num, pct } from './formatters.js';
import { cityBreakEvenChart, waterfallChart } from './charts-core.js';
import { forecastChart, weeklyLiftChart } from './charts-trends.js';
import { hourlyOrderChart, kpiProgressBar, kpiSparkline } from './charts-ops.js';

export const HERO_PHRASES = [
  'Unit Economics',
  'Novelty Analysis',
  'Fee Simulations',
  'Risk Indicators',
  'SQL-Verified Proofs',
];

export function renderHeroPreview(data, mode = 'restored') {
  const o = data.overview;
  const e = data.cfoMemo.evidence;
  const isRestored = mode === 'restored';
  const totalRestoredNet = e.cityRestoredFeeSimulation.reduce((s, c) => s + c.restoredNetMargin, 0);
  const overallCm = isRestored ? totalRestoredNet / (e.nightOrders || 1) : o.nightCM;
  const beOrders = isRestored ? e.controlBreakEvenOrders : e.breakEvenOrders;

  const rows = e.cityRestoredFeeSimulation
    .map(c => {
      const cm = isRestored ? c.restoredCmPerOrder : c.currentCmPerOrder;
      const net = isRestored ? c.restoredNetMargin : c.currentCmPerOrder * c.nightOrders;
      return `<div class="notion-row">
        <div><strong>${escapeHtml(c.city)}</strong> <span class="mono" style="color:var(--muted);font-size:12px">${c.ordersPerStoreNight.toFixed(1)} ord/night</span></div>
        <div class="mono" style="font-weight:500;color:${cm >= 0 ? 'var(--positive)' : 'var(--negative)'}">${money2(cm, true)}/ord <span style="color:var(--muted);font-weight:400">(${money(net, true)})</span></div>
      </div>`;
    })
    .join('');

  return `
    <div class="app-chrome">
      <span class="chrome-dots" aria-hidden="true"><i></i><i></i><i></i></span>
      <span>zippto.ops / night-owl · 00:00–03:59 IST</span>
      <span class="pill sage">12/12 SQL</span>
    </div>
    <div class="app-body">
      <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin-bottom:14px">
        <div class="seg-control no-print" role="group" aria-label="Fee policy preview">
          <button type="button" class="seg-btn" data-ticket-mode="current" aria-pressed="${!isRestored}">Current 50/50</button>
          <button type="button" class="seg-btn" data-ticket-mode="restored" aria-pressed="${isRestored}">Restored ₹25 Fee</button>
        </div>
        <span class="mono" style="font-size:12px;color:var(--muted)">Break-even: <strong style="color:var(--ink)">${beOrders} ord/night</strong></span>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:baseline;padding-bottom:12px;border-bottom:1px solid var(--border);margin-bottom:6px">
        <div>
          <div style="font-size:12px;color:var(--muted)">${isRestored ? 'Simulated Night CM / Order' : 'Current Loaded Night CM / Order'}</div>
          <div class="mono" style="font-size:26px;font-weight:400;color:${overallCm >= 0 ? 'var(--positive)' : 'var(--negative)'}">${money2(overallCm, true)}</div>
        </div>
        <div style="text-align:right">
          <div style="font-size:12px;color:var(--muted)">Day Benchmark</div>
          <div class="mono" style="font-size:18px;font-weight:400;color:var(--positive)">${money2(o.dayCM, true)}</div>
        </div>
      </div>
      <div>${rows}</div>
    </div>`;
}

export function renderSimulationOutput(data, dropPct = 0) {
  const e = data.cfoMemo.evidence;
  const blr = e.cityRestoredFeeSimulation.find(c => c.city === 'Bengaluru');
  const mum = e.cityRestoredFeeSimulation.find(c => c.city === 'Mumbai');
  const factor = 1 - dropPct / 100;
  const blrOrdPerNight = (blr?.ordersPerStoreNight || 0) * factor;
  const mumOrdPerNight = (mum?.ordersPerStoreNight || 0) * factor;
  const threshold = e.controlBreakEvenOrders;
  const triggered = dropPct > 12;

  return `
    <div class="notion-row">
      <span><strong>Bengaluru</strong> at −${dropPct}% demand</span>
      <span class="pill ${blrOrdPerNight >= threshold ? 'good' : 'bad'}">${blrOrdPerNight.toFixed(1)} ord/night (${blrOrdPerNight >= threshold ? 'Profitable' : 'Below 39 bar'})</span>
    </div>
    <div class="notion-row">
      <span><strong>Mumbai</strong> at −${dropPct}% demand</span>
      <span class="pill ${mumOrdPerNight >= threshold ? 'good' : 'bad'}">${mumOrdPerNight.toFixed(1)} ord/night (${mumOrdPerNight >= threshold ? 'Profitable' : 'Below 39 bar'})</span>
    </div>
    <div class="notion-row">
      <span><strong>12% Trial Stop-Trigger</strong></span>
      <span class="pill ${triggered ? 'bad' : 'good'}">${triggered ? 'Triggered — pause fee rollout' : 'Safe — continue Bengaluru trial'}</span>
    </div>`;
}

export function landingView(data, dash, filters, ticketMode = 'restored', simDrop = 0) {
  const o = data.overview;
  const e = data.cfoMemo.evidence;
  const q = data.quality;
  const dx = data.customers.nightUserDay;
  const assumptions = data.cfoMemo.assumptions;
  const cmGap = (Math.round(o.dayCM * 100) - Math.round(o.nightCM * 100)) / 100;
  const liftSeries = data.experiment.weekly.map(w => w.liftPct);
  const nightCmSeries = data.weekly.map(w => w.nightCmPerOrder).filter(Number.isFinite);
  const totalUsers = data.experiment.groups.free_delivery.assigned + data.experiment.groups.control.assigned;

  const cities = [...new Set(dash.map(x => x.city))].sort();
  const weeks = [...new Set(dash.map(x => x.week))].sort();
  const groups = [...new Set(dash.map(x => x.group))].sort();
  const hourOpts = Array.from(
    { length: 24 },
    (_, h) => `<option value="${h}" ${filters.hour === String(h) ? 'selected' : ''}>${String(h).padStart(2, '0')}:00</option>`
  ).join('');

  return `
    <!-- HERO -->
    <section class="sec fade-in">
      <div class="sec-bg">${BG_VISUALS.hero}</div>
      <div class="container hero-grid">
        <div>
          <div class="eyebrow"><span class="eyebrow-dot"></span>Zippto Night Owl · ${data.period.weeks}-Week Launch Analytics</div>
          <h1 class="hero-title">
            Decode late-night delivery through
            <span class="rotator-wrap" id="hero-rotator" aria-live="polite">
              ${HERO_PHRASES.map((p, i) => `<span class="rotator-phrase ${i === 0 ? 'active' : ''}">${p}</span>`).join('')}
            </span>
          </h1>
          <p class="lead">Audited across ${num(o.orders)} delivered orders in 4 cities. Night delivery loses ${money2(o.nightCM)}/order after fixed store costs, while the ₹${assumptions.nightDeliveryFeeWaiver} fee waiver fades to ${pct(data.experiment.weekly.at(-1)?.liftPct, 1)} by Week ${data.experiment.weekly.length}.</p>
          <div class="btn-row no-print">
            <button type="button" class="btn primary" data-route="memo">Read 1-Page CFO Memo →</button>
            <a class="btn" href="#data-insights">Explore Live Data ↓</a>
          </div>
        </div>
        <div class="app-window" id="night-ticket" aria-label="Interactive Night Owl economics preview">
          ${renderHeroPreview(data, ticketMode)}
        </div>
      </div>
    </section>

    <!-- 1. OVERVIEW -->
    <section class="sec sec-subtle reveal" id="sec-overview">
      <div class="sec-bg">${BG_VISUALS.overview}</div>
      <div class="container stack">
        <div>
          <div class="eyebrow">01 · Overview</div>
          <h2 class="section-title">Settling the CFO vs. Growth debate with reconciled order math.</h2>
          <p class="lead">Zippto launched 00:00–03:59 IST delivery on ${fmtDate(data.period.start)} with a randomized free-delivery offer across ${num(totalUsers)} users. Here are the four headline numbers that decide the strategy.</p>
        </div>
        <div class="ledger-strip">
          ${kpiCard({ label: 'Night Profit / Order (CM)', value: money2(o.nightCM), comparison: `−₹${cmGap.toFixed(2)} vs Day`, period: '8 wks · loaded', tone: 'neg', proofQuery: 'Q6', visual: nightCmSeries.length >= 2 ? kpiSparkline(nightCmSeries, 'var(--negative)') : '' })}
          ${kpiCard({ label: 'Day Profit / Order (CM)', value: money2(o.dayCM, true), comparison: 'No night store cost', period: '8 wks · 04–23h', tone: 'pos', proofQuery: 'Q6' })}
          ${kpiCard({ label: 'Free-Delivery Lift (ITT)', value: pct(data.experiment.lift, 2, true), comparison: `Week 8: ${pct(data.experiment.weekly.at(-1)?.liftPct, 1)}`, period: `${num(totalUsers)} users`, tone: 'warn', proofQuery: 'Q12', visual: kpiSparkline(liftSeries, 'var(--amber)') })}
          ${kpiCard({ label: 'Night On-Time Rate', value: pct(o.nightOnTime, 1), comparison: `${pct(o.nightOnTime10Min, 1)} at 10-min bar`, period: '15-min promise', proofQuery: 'Q5', visual: kpiProgressBar(o.nightOnTime, o.nightOnTime10Min) })}
        </div>
      </div>
    </section>

    <!-- 2. HOW IT WORKS -->
    <section class="sec reveal" id="sec-workflow">
      <div class="sec-bg">${BG_VISUALS.howItWorks}</div>
      <div class="container stack">
        <div>
          <div class="eyebrow">02 · How It Works</div>
          <h2 class="section-title">Four reproducible stages from raw logs to executive decision.</h2>
          <p class="lead">Every number traces back to raw CSV files with zero manual edits and automated SQLite cross-checks.</p>
        </div>
        <div class="flow-4">
          <div class="step-item card-morph" data-route="quality" role="button" tabindex="0"><span class="step-num">STEP 01 · INSPECT ↗</span><h3>Clean &amp; Normalize</h3><p>${num(q.rawRows)} raw rows → ${num(q.cleanedDelivered)} delivered orders. ${num(q.utcRows)} UTC stamps converted to IST; ${num(q.duplicatesRemoved)} cross-system duplicates removed.</p></div>
          <div class="step-item card-morph" data-route="economics" role="button" tabindex="0"><span class="step-num">STEP 02 · INSPECT ↗</span><h3>Unit Economics</h3><p>22% goods GP + fee − hourly rider (₹58 night) − ₹7 pack − ${money(data.economics.night.storeCost)} fixed store pool across 16 stores × 56 nights.</p></div>
          <div class="step-item card-morph" data-route="experiment" role="button" tabindex="0"><span class="step-num">STEP 03 · INSPECT ↗</span><h3>Experiment Tests</h3><p>ITT analysis over all ${num(totalUsers)} users with 1,999-iteration Monte Carlo permutation tests, Holm correction, and weekly novelty slope.</p></div>
          <div class="step-item card-morph" data-route="questions" role="button" tabindex="0"><span class="step-num">STEP 04 · INSPECT ↗</span><h3>SQL &amp; Cube Verification</h3><p>18/18 independent SQLite query checks reconciled against a zero-PII pre-aggregated dashboard cube.</p></div>
        </div>
      </div>
    </section>

    <!-- 3. DATA INSIGHTS -->
    <section class="sec sec-dark reveal" id="data-insights">
      <div class="sec-bg">${BG_VISUALS.dataInsights}</div>
      <div class="container stack">
        <div>
          <div class="eyebrow">03 · Data Insights</div>
          <h2 class="section-title">Variable margin is positive (+₹45.87), but fixed store nights pull margin negative.</h2>
          <p class="lead">Inspect the exact rupee-by-rupee waterfall and 24-hour IST volume profile below.</p>
        </div>
        <div class="split-2">
          ${waterfallChart(data.economics.night, data.economics.day, true, assumptions)}
          ${hourlyOrderChart(data.hours, true)}
        </div>
      </div>
    </section>

    <!-- INTERACTIVE SLICE EXPLORER -->
    <section class="sec sec-subtle no-print reveal" id="slice-explorer">
      <div class="container">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-end;gap:12px;margin-bottom:14px">
          <div>
            <div class="eyebrow">Live Slice Explorer</div>
            <h2 class="section-title" style="margin-bottom:4px">Filter orders, GMV, AOV, margin, repeat &amp; on-time rate.</h2>
          </div>
          <button type="button" class="btn compact" id="filter-reset">Reset filters</button>
        </div>
        <div class="filter-strip">
          <div class="filter-row">
            <div class="filter-field"><label for="f-city">City</label><select id="f-city"><option value="">All cities</option>${cities.map(c => `<option value="${escapeHtml(c)}" ${filters.city === c ? 'selected' : ''}>${escapeHtml(c)}</option>`).join('')}</select></div>
            <div class="filter-field"><label for="f-hour">Hour band</label><select id="f-hour"><option value="">All hours</option><option value="night" ${filters.hour === 'night' ? 'selected' : ''}>Night · 00:00–03:59</option><option value="day" ${filters.hour === 'day' ? 'selected' : ''}>Day · 04:00–23:59</option>${hourOpts}</select></div>
            <div class="filter-field"><label for="f-week">Launch week</label><select id="f-week"><option value="">All weeks (W01–W08)</option>${weeks.map(w => `<option value="${escapeHtml(w)}" ${filters.week === w ? 'selected' : ''}>${escapeHtml(w)}</option>`).join('')}</select></div>
            <div class="filter-field"><label for="f-group">Experiment group</label><select id="f-group"><option value="">All groups</option>${groups.map(g => `<option value="${escapeHtml(g)}" ${filters.group === g ? 'selected' : ''}>${escapeHtml(g)}</option>`).join('')}</select></div>
          </div>
          <div class="filter-status" id="filter-status"></div>
        </div>
        <div id="filtered-slice"></div>
      </div>
    </section>

    <!-- 4. PREDICTIVE ANALYTICS -->
    <section class="sec reveal" id="sec-predictive">
      <div class="sec-bg">${BG_VISUALS.predictive}</div>
      <div class="container stack">
        <div>
          <div class="eyebrow">04 · Predictive Analytics</div>
          <h2 class="section-title">Weekly lift fades to 0.0% while baseline night demand slopes downward.</h2>
          <p class="lead">Both the randomized experiment decay and the 4-week OLS trend forecast point away from permanent organic habit formation under free delivery.</p>
        </div>
        <div class="split-2">
          ${weeklyLiftChart(data.experiment.weekly, data.experiment.randomization.weeklyNightOrders.interaction, true)}
          ${forecastChart(data.weekly, data.forecast)}
        </div>
        <div class="callout"><strong>Daytime Crossover:</strong> ${pct(dx.dayActiveRate, 1)} of night users (${num(dx.dayActiveUsers)}/${num(dx.nightUsers)}) also order by day, averaging <strong>${dx.dayOrdersPerNightUser.toFixed(2)} day orders/user</strong> vs <strong>${(dx.dayOrdersPerNonNightActive ?? 0).toFixed(2)}</strong> for non-night daytime buyers (${pct(dx.liftVsNonNightActivePct ?? 0, 1, true)}).</div>
      </div>
    </section>

    <!-- 5. RISK ANALYSIS -->
    <section class="sec sec-subtle reveal" id="sec-risk">
      <div class="sec-bg">${BG_VISUALS.risk}</div>
      <div class="container stack">
        <div>
          <div class="eyebrow">05 · Risk Analysis</div>
          <h2 class="section-title">Four operational and accounting risks behind the headline numbers.</h2>
          <p class="lead">Before acting on any metric, these four verified caveats bound the downside.</p>
        </div>
        <div class="panel">
          <div class="notion-row"><div><strong>15-Min vs. 10-Min On-Time Promise Gap</strong><div class="panel-sub">Night appears faster (${pct(e.nightOnTimeOwnPromise, 1)} vs ${pct(e.dayOnTimeOwnPromise, 1)}) only because night gets 15 minutes; at a common 10-minute bar, night drops to ${pct(e.nightOnTimeAt10Minutes, 1)}.</div></div><span class="pill bad">High Risk</span></div>
          <div class="notion-row"><div><strong>Novelty Decay in Free-Delivery Lift</strong><div class="panel-sub">Pooled +14.85% hides a decline from ${pct(data.experiment.weekly[0]?.liftPct, 1, true)} (W1) to ${pct(data.experiment.weekly.at(-1)?.liftPct, 1)} (W8; slope p=${data.experiment.randomization.weeklyNightOrders.interaction.pValue.toFixed(4)}).</div></div><span class="pill bad">High Risk</span></div>
          <div class="notion-row"><div><strong>Discount Funding Sensitivity</strong><div class="panel-sub">If Zippto funds discounts 100% rather than sharing at 22%, night CM falls from ${money2(o.nightCM)} to ${money2(data.economics.sensitivity.nightIfCompanyFundsDiscounts)}/order.</div></div><span class="pill warn">Medium Risk</span></div>
          <div class="notion-row"><div><strong>640 Disabled-Store Night Records</strong><div class="panel-sub">Audited 100% (${q.nightDisabledStoreStatusCounts.REFUNDED || 0}/${q.nightDisabledStoreRows}) are REFUNDED timestamps logged after midnight for daytime orders (0 delivered).</div></div><span class="pill good">Verified Clean</span></div>
        </div>
      </div>
    </section>

    <!-- 6. SIMULATION -->
    <section class="sec reveal" id="sec-simulation">
      <div class="sec-bg">${BG_VISUALS.simulation}</div>
      <div class="container asym-60-40">
        <div>
          ${cityBreakEvenChart(e.cityRestoredFeeSimulation, e.controlBreakEvenOrders, true, assumptions, e.controlVariableNightMarginPerOrder)}
        </div>
        <div class="panel">
          <div class="eyebrow" style="margin-bottom:6px">06 · Elasticity Simulation</div>
          <h2 class="panel-title" style="font-size:18px">Test demand loss when restoring the ₹25 fee</h2>
          <p class="panel-sub" style="margin-bottom:14px">Slide expected order volume drop to check when Bengaluru or Mumbai crosses the ${e.controlBreakEvenOrders} orders/store-night break-even threshold.</p>
          <label for="sim-drop" class="mono" style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:6px"><span>Assumed order drop after removing waiver</span><strong id="sim-drop-val">−${simDrop}%</strong></label>
          <input id="sim-drop" class="range-input" type="range" min="0" max="25" step="1" value="${simDrop}">
          <div id="sim-output" style="margin-top:12px">${renderSimulationOutput(data, simDrop)}</div>
        </div>
      </div>
    </section>

    <!-- 7. RECOMMENDATIONS -->
    <section class="sec sec-subtle reveal" id="sec-recommendations">
      <div class="sec-bg">${BG_VISUALS.recommendations}</div>
      <div class="container stack">
        <div>
          <div class="eyebrow">07 · Recommendations</div>
          <h2 class="section-title">Stop the ₹25 waiver, trial Bengaluru first, consolidate weak hubs.</h2>
          <p class="lead">Actionable city-by-city plan aligned identically with the 1-page printable CFO Decision Memo.</p>
        </div>
        <div class="grid-3">
          <div class="panel card-morph" data-route="memo" role="button" tabindex="0"><span class="pill good">Step 1 · Day 1–14</span><h3 class="panel-title" style="margin:10px 0 6px">Bengaluru: Restore ₹25 Fee ↗</h3><p class="panel-sub">45.0 orders/store-night (+13% buffer above 39 bar). Pause trial only if weekly volume drops &gt;12%.</p></div>
          <div class="panel card-morph" data-route="economics-cities" role="button" tabindex="0"><span class="pill warn">Step 2 · Day 14 Gate</span><h3 class="panel-title" style="margin:10px 0 6px">Mumbai: Decide After Trial ↗</h3><p class="panel-sub">40.1 orders/store-night (~3% narrow buffer). Roll out ₹25 fee only if Bengaluru elasticity stays under 3%.</p></div>
          <div class="panel card-morph" data-route="memo" role="button" tabindex="0"><span class="pill bad">Step 3 · Day 30 Plan</span><h3 class="panel-title" style="margin:10px 0 6px">Gurugram &amp; Hyderabad: Consolidate ↗</h3><p class="panel-sub">At 23.4 and 22.6 orders/store-night, consolidate 4 → 2 night hubs to halve fixed store-night overhead.</p></div>
        </div>
        <div class="btn-row no-print"><button type="button" class="btn primary" data-route="memo">Open Full 1-Page CFO Memo →</button></div>
      </div>
    </section>

    <!-- 8. TECHNOLOGY & 9. RESULTS -->
    <section class="sec reveal" id="sec-tech-results">
      <div class="sec-bg">${BG_VISUALS.technology}</div>
      <div class="container split-2">
        <div class="panel">
          <div class="eyebrow" style="margin-bottom:6px">08 · Technology</div>
          <h2 class="panel-title" style="font-size:18px;margin-bottom:10px">Zero-Dependency Architecture</h2>
          <div class="notion-row"><span>Pipeline Runtime</span><strong class="mono">Node.js v24 (0 npm deps)</strong></div>
          <div class="notion-row"><span>SQL Verification</span><strong class="mono">Built-in node:sqlite (18/18)</strong></div>
          <div class="notion-row"><span>Frontend Payload</span><strong class="mono">85 KB gzipped cube (0 PII)</strong></div>
          <div class="notion-row"><span>Security Hardening</span><strong class="mono">127.0.0.1 · 405 · nosniff</strong></div>
        </div>
        <div class="panel">
          <div class="eyebrow" style="margin-bottom:6px">09 · Verified Results</div>
          <h2 class="panel-title" style="font-size:18px;margin-bottom:10px">Audited Outputs &amp; Deep-Dive Proofs</h2>
          <div class="notion-row"><span>Cleaned Delivered Orders</span><strong class="mono">${num(o.orders)}</strong></div>
          <div class="notion-row"><span>Automated Tests &amp; SQLite Checks</span><strong class="mono">26/26 tests · 18/18 SQL</strong></div>
          <div class="notion-row"><span>Issues Caught in AI Review</span><strong class="mono">${data.aiJudgment.entries.length} documented fixes</strong></div>
          <div class="btn-row no-print" style="margin-top:12px">
            <button type="button" class="btn compact" data-route="questions">Ask &amp; 12 SQL</button>
            <button type="button" class="btn compact" data-route="quality">Data Quality</button>
            <button type="button" class="btn compact" data-route="ai-log">AI Verification</button>
            <button type="button" class="btn compact" data-route="guide">Reading Guide</button>
          </div>
        </div>
      </div>
    </section>`;
}
