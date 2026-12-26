import {
  $,
  card,
  escapeHtml,
  fmtDate,
  kpiCard,
  money,
  money2,
  num,
  pageHead,
  pct,
} from './formatters.js';
import { BG_VISUALS } from './bg-visuals.js';
import { cityBreakEvenChart, waterfallChart } from './charts-core.js';
import { weeklyLiftChart } from './charts-trends.js';
import { hourlyOrderChart, kpiProgressBar, kpiSparkline } from './charts-ops.js';

export function renderNightTicket(data, mode = 'restored') {
  const o = data.overview;
  const e = data.cfoMemo.evidence;
  const isRestored = mode === 'restored';
  const totalRestoredNet = e.cityRestoredFeeSimulation.reduce((s, c) => s + c.restoredNetMargin, 0);
  const overallCm = isRestored ? totalRestoredNet / (e.nightOrders || 1) : o.nightCM;
  const beOrders = isRestored ? e.controlBreakEvenOrders : e.breakEvenOrders;

  const cityMiniHtml = e.cityRestoredFeeSimulation
    .map(c => {
      const cm = isRestored ? c.restoredCmPerOrder : c.currentCmPerOrder;
      const cls = cm >= 0 ? 'color:var(--positive-bright)' : 'color:var(--negative-bright)';
      return `<div class="city-mini"><span>${escapeHtml(c.city)}</span><strong style="${cls}">${money2(cm, true)}/ord</strong></div>`;
    })
    .join('');

  return `
    <div class="ticket-head">
      <span class="ticket-label">Night Owl · 00:00–03:59 IST</span>
      <span class="ticket-time">n=${num(o.nightCount)} orders</span>
    </div>
    <div class="seg-control no-print" role="group" aria-label="Fee policy scenario">
      <button type="button" class="seg-btn" data-ticket-mode="current" aria-pressed="${!isRestored}">Current 50/50 Blend</button>
      <button type="button" class="seg-btn" data-ticket-mode="restored" aria-pressed="${isRestored}">Restored ₹25 Fee</button>
    </div>
    <div class="ticket-stat-row">
      <div class="ticket-stat">
        <small>${isRestored ? 'Simulated Night CM / Ord' : 'Current Night CM / Ord'}</small>
        <strong style="color:${overallCm >= 0 ? 'var(--positive-bright)' : 'var(--negative-bright)'}">${money2(overallCm, true)}</strong>
      </div>
      <div class="ticket-stat">
        <small>Break-Even / Store-Night</small>
        <strong style="color:var(--lime)">${beOrders} ord/night</strong>
      </div>
    </div>
    <div class="city-mini-grid">${cityMiniHtml}</div>
    <p class="ticket-note">${
      isRestored
        ? 'Restoring ₹25 turns Bengaluru (+₹86k) &amp; Mumbai (+₹12k) positive assuming stable demand. Consolidate Gurugram &amp; Hyderabad.'
        : 'Under the 50/50 free-delivery test, every city loses money after ₹20,60,800 fixed night store costs.'
    }</p>`;
}

export function overviewView(data, dash, filters, ticketMode = 'restored') {
  const o = data.overview;
  const e = data.cfoMemo.evidence;
  const assumptions = data.cfoMemo.assumptions;
  const cmGap = (Math.round(o.dayCM * 100) - Math.round(o.nightCM * 100)) / 100;

  const cities = [...new Set(dash.map(x => x.city))].sort();
  const weeks = [...new Set(dash.map(x => x.week))].sort();
  const groups = [...new Set(dash.map(x => x.group))].sort();
  const hourOpts = Array.from(
    { length: 24 },
    (_, h) => `<option value="${h}" ${filters.hour === String(h) ? 'selected' : ''}>${String(h).padStart(2, '0')}:00</option>`
  ).join('');

  const liftSeries = data.experiment.weekly.map(w => w.liftPct);
  const nightCmSeries = data.weekly.map(w => w.nightCmPerOrder).filter(Number.isFinite);
  const totalUsers = data.experiment.groups.free_delivery.assigned + data.experiment.groups.control.assigned;

  return `
    <section class="band band-hero fade-in">
      <div class="container split-hero">
        <div>
          <div class="kicker">Night Owl Decision · ${data.period.weeks}-Week Launch</div>
          <h1 class="display-title">End the ₹${assumptions.nightDeliveryFeeWaiver} night waiver. Keep Bengaluru open.</h1>
          <p class="lead">Across ${num(o.orders)} delivered orders, night orders lose ${money2(o.nightCM)}/order after ${money(data.economics.night.storeCost)} in fixed store costs, while the waiver lift fades from ${pct(data.experiment.weekly[0]?.liftPct, 1, true)} to ${pct(data.experiment.weekly.at(-1)?.liftPct, 1)} by Week ${data.experiment.weekly.length}.</p>
          <div class="btn-row no-print">
            <button type="button" class="btn primary" data-route="memo">Read 1-Page CFO Memo →</button>
            <a class="btn" href="#slice-explorer">Filter Live Data ↓</a>
          </div>
        </div>

        <aside class="night-ticket" id="night-ticket" aria-label="Interactive Night Owl fee policy simulator">
          ${renderNightTicket(data, ticketMode)}
        </aside>
      </div>
    </section>

    <section aria-label="Headline financial ledger">
      <div class="ledger-strip">
        ${kpiCard({
          label: 'Night Profit / Order (CM)',
          value: money2(o.nightCM),
          comparison: `−₹${cmGap.toFixed(2)} vs Day`,
          period: '8 wks · loaded',
          tone: 'neg',
          proofQuery: 'Q6',
          visual: nightCmSeries.length >= 2 ? kpiSparkline(nightCmSeries, 'var(--negative)') : '',
          tooltip: 'Contribution Margin (CM): profit per order after goods margin, rider, packaging, and fixed night store costs.',
        })}
        ${kpiCard({
          label: 'Day Profit / Order (CM)',
          value: money2(o.dayCM, true),
          comparison: 'No night store cost',
          period: '8 wks · 04–23h',
          tone: 'pos',
          proofQuery: 'Q6',
          tooltip: 'Daytime contribution margin per delivered order (04:00–23:59 IST).',
        })}
        ${kpiCard({
          label: 'Free-Delivery Lift (All Users)',
          value: pct(data.experiment.lift, 2, true),
          comparison: `Week ${data.experiment.weekly.length}: ${pct(data.experiment.weekly.at(-1)?.liftPct, 1)}`,
          period: `${num(totalUsers)} users (ITT)`,
          tone: 'warn',
          proofQuery: 'Q12',
          visual: kpiSparkline(liftSeries, 'var(--amber)'),
          tooltip: 'Intention-to-Treat (ITT): measures lift across all 42,000 randomized users, including non-buyers.',
        })}
        ${kpiCard({
          label: 'Night On-Time Rate',
          value: pct(o.nightOnTime, 1),
          comparison: `${pct(o.nightOnTime10Min, 1)} at 10-min bar`,
          period: '15-min promise',
          proofQuery: 'Q5',
          visual: kpiProgressBar(o.nightOnTime, o.nightOnTime10Min),
          tooltip: `Charcoal bar: 15-min own promise (${pct(o.nightOnTime, 1)}). Amber bar: common 10-min bar (${pct(o.nightOnTime10Min, 1)}).`,
        })}
      </div>
    </section>

    <section class="band band-night reveal">
      <div class="container">
        <div class="kicker">Midnight Economics · 00:00–03:59 IST</div>
        <h2 class="section-title">Variable margin is positive, but fixed store nights pull night orders underwater.</h2>
        <p class="lead">Every night order contributes ${money2(e.variableNightMarginPerOrder, true)} before fixed overhead. Allocating ${money(data.economics.night.storeCost)} across ${num(o.nightCount)} night orders subtracts ${money2(data.economics.night.storeCost / o.nightCount)}/order.</p>
        <div class="split-2">
          ${waterfallChart(data.economics.night, data.economics.day, true, assumptions)}
          ${hourlyOrderChart(data.hours, true)}
        </div>
      </div>
    </section>

    <section class="band reveal">
      <div class="container">
        <div class="kicker">Experiment &amp; City Strategy</div>
        <h2 class="section-title">Waiver lift decays to zero while Bengaluru &amp; Mumbai clear the paid-fee bar.</h2>
        <p class="lead">Pooled lift (+${data.experiment.lift.toFixed(2)}%) hides rapid novelty decay from Week 1 to Week ${data.experiment.weekly.length}, cutting variable margin per assigned user by one-third.</p>
        <div class="split-60-40">
          ${weeklyLiftChart(data.experiment.weekly, data.experiment.randomization.weeklyNightOrders.interaction, true)}
          ${cityBreakEvenChart(e.cityRestoredFeeSimulation, e.controlBreakEvenOrders, true, assumptions, e.controlVariableNightMarginPerOrder)}
        </div>
      </div>
    </section>

    <section class="band band-alt no-print reveal" id="slice-explorer">
      <div class="container">
        <div class="kicker">Interactive Slice Explorer</div>
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-end;gap:12px;margin-bottom:16px">
          <div>
            <h2 class="section-title" style="margin-bottom:4px">Filter by city, hour band, launch week, or cohort.</h2>
            <p class="panel-sub">Powered by the privacy-safe pre-aggregated cube (zero PII).</p>
          </div>
          <button type="button" class="btn compact" id="filter-reset">Reset filters</button>
        </div>

        <div class="filter-strip">
          <div class="filter-row">
            <div class="filter-field">
              <label for="f-city">City</label>
              <select id="f-city">
                <option value="">All cities</option>
                ${cities.map(c => `<option value="${escapeHtml(c)}" ${filters.city === c ? 'selected' : ''}>${escapeHtml(c)}</option>`).join('')}
              </select>
            </div>
            <div class="filter-field">
              <label for="f-hour">Hour band</label>
              <select id="f-hour">
                <option value="">All hours</option>
                <option value="night" ${filters.hour === 'night' ? 'selected' : ''}>Night · 00:00–03:59</option>
                <option value="day" ${filters.hour === 'day' ? 'selected' : ''}>Day · 04:00–23:59</option>
                ${hourOpts}
              </select>
            </div>
            <div class="filter-field">
              <label for="f-week">Launch week</label>
              <select id="f-week">
                <option value="">All weeks (W01–W08)</option>
                ${weeks.map(w => `<option value="${escapeHtml(w)}" ${filters.week === w ? 'selected' : ''}>${escapeHtml(w)}</option>`).join('')}
              </select>
            </div>
            <div class="filter-field">
              <label for="f-group">Experiment group</label>
              <select id="f-group">
                <option value="">All groups</option>
                ${groups.map(g => `<option value="${escapeHtml(g)}" ${filters.group === g ? 'selected' : ''}>${escapeHtml(g)}</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="filter-status" id="filter-status"></div>
        </div>
        <div id="filtered-slice"></div>
      </div>
    </section>`;
}

export function renderFilteredSlice(data, dash, filters) {
  const { city, hour, week, group } = filters;
  const rows = dash.filter(
    x =>
      (!city || x.city === city) &&
      (!week || x.week === week) &&
      (!group || x.group === group) &&
      (!hour || (hour === 'night' ? x.hour < 4 : hour === 'day' ? x.hour >= 4 : x.hour === Number(hour)))
  );

  const activeLabels = [
    city && `City: ${city}`,
    hour && `Hour: ${hour === 'night' ? 'Night 00–03' : hour === 'day' ? 'Day 04–23' : `${hour.padStart(2, '0')}:00`}`,
    week && `Week: ${week}`,
    group && `Group: ${group}`,
  ].filter(Boolean);

  const statusEl = $('#filter-status');
  const sliceEl = $('#filtered-slice');
  const n = rows.reduce((s, x) => s + x.orders, 0);

  if (statusEl) {
    statusEl.textContent = activeLabels.length
      ? `Filtered slice (${activeLabels.join(' · ')}) — ${num(n)} matching orders`
      : `Full launch-period slice — ${num(n)} orders`;
  }
  const announcer = $('#live-announcer');
  if (announcer) announcer.textContent = `Updated filtered slice: ${num(n)} orders.`;
  if (!sliceEl) return;

  if (n === 0) {
    sliceEl.innerHTML = `
      <div class="state-box">
        <h2>No matching launch-period orders</h2>
        <p>The current filter combination returned zero rows.</p>
        <button type="button" class="btn primary" id="empty-reset">Reset all filters</button>
      </div>`;
    return;
  }

  const gmv = rows.reduce((s, x) => s + x.gmv, 0);
  const margin = rows.reduce((s, x) => s + x.contributionMargin, 0);
  const on = rows.reduce((s, x) => s + x.onTimeNumerator, 0);
  const known = rows.reduce((s, x) => s + x.onTimeDenominator, 0);

  const isSingleHour = hour !== '' && hour !== 'night' && hour !== 'day';
  let repeatVal = 'Not available';
  let repeatNote = 'Select All hours, Night, or Day';
  if (!isSingleHour) {
    const bandKey = hour === 'night' ? 'Night' : hour === 'day' ? 'Day' : 'ALL';
    const r = data.repeatCube?.find(
      x => x.city === (city || 'ALL') && x.band === bandKey && x.week === (week || 'ALL') && x.group === (group || 'ALL')
    );
    if (r) {
      repeatVal = pct((r.repeatUsers / (r.activeUsers || 1)) * 100, 1);
      repeatNote = `${num(r.repeatUsers)} repeat / ${num(r.activeUsers)} active`;
    }
  }

  const byHour = new Map();
  rows.forEach(x => {
    const cur = byHour.get(x.hour) || { hour: x.hour, orders: 0, gmv: 0, margin: 0 };
    cur.orders += x.orders;
    cur.gmv += x.gmv;
    cur.margin += x.contributionMargin;
    byHour.set(x.hour, cur);
  });

  const hourRows = [...byHour.values()]
    .sort((a, b) => a.hour - b.hour)
    .map(
      x =>
        `<tr><td>${String(x.hour).padStart(2, '0')}:00</td><td class="num">${num(x.orders)}</td><td class="num">${money(x.gmv)}</td><td class="num ${x.margin < 0 ? 'neg' : 'pos'}">${money(x.margin, true)}</td></tr>`
    )
    .join('');

  sliceEl.innerHTML =
    (n < 30 ? `<div class="callout warning" style="margin-bottom:14px"><strong>Small sample (n=${num(n)}):</strong> Fewer than 30 orders carries high variance.</div>` : '') +
    `<div class="ledger-strip" style="margin-bottom:16px">
      ${kpiCard({ label: activeLabels.length ? 'Filtered orders' : 'Launch orders', value: num(n), comparison: `GMV: ${money(gmv)} · AOV: ${money2(gmv / n)}` })}
      ${kpiCard({ label: 'Slice CM / order', value: money2(margin / n, true), comparison: `Total CM: ${money(margin, true)}`, tone: margin < 0 ? 'neg' : 'pos' })}
      ${kpiCard({ label: 'Slice repeat rate', value: repeatVal, comparison: repeatNote })}
      ${kpiCard({ label: 'Slice on-time rate', value: known ? pct((on / known) * 100, 1) : 'Not available', comparison: `${num(known)} known-timing` })}
    </div>` +
    card(
      'Hourly drill-down (filtered slice)',
      'Expand to inspect hour-by-hour contribution and export CSV',
      `<details class="disclosure">
        <summary>Expand hourly breakdown (${byHour.size} IST hours)</summary>
        <div style="margin:8px 0"><button type="button" class="btn compact" id="export-slice-csv">Download CSV</button></div>
        <div class="table-wrap"><table>
          <thead><tr><th>Hour IST</th><th class="num">Orders</th><th class="num">GMV</th><th class="num">Contribution margin</th></tr></thead>
          <tbody>${hourRows}</tbody>
        </table></div>
      </details>`
    );
}

export function economicsView(data) {
  const n = data.economics.night;
  const d = data.economics.day;
  const e = data.cfoMemo.evidence;
  const assumptions = data.cfoMemo.assumptions;

  const cmGap = (Math.round(d.cmPer * 100) - Math.round(n.cmPer * 100)) / 100;

  return `
    <section class="sec sec-compact fade-in">
      <div class="sec-bg">${BG_VISUALS.dataInsights}</div>
      <div class="container">
        ${pageHead('economics', 'Reconciled night vs. day margin waterfall, city break-even sensitivity, and sortable City × Hour ledger.')}
        <div class="tldr-bar"><strong>In plain English</strong><span>Every night order makes ${money2(e.variableNightMarginPerOrder, true)} before store overhead, but paying ${money(assumptions.storeCostPerEnabledStoreNight)}/night per dark store pulls night orders to ${money2(n.cmPer)} each.</span></div>
        <div class="ledger-strip">
          ${kpiCard({ label: 'Night Profit / Order (CM)', value: money2(n.cmPer), comparison: `−₹${cmGap.toFixed(2)} vs Day`, period: '8 wks · loaded', tone: 'neg', proofQuery: 'Q6' })}
          ${kpiCard({ label: 'Fixed Store Pool', value: money(n.storeCost), comparison: `${num(data.economics.storeNights)} store-nights`, period: `${data.economics.enabledStores} stores`, proofQuery: 'Q6' })}
          ${kpiCard({ label: 'Paid-Fee Break-Even', value: `${e.controlBreakEvenOrders} ord/night`, comparison: `At ${money2(e.controlVariableNightMarginPerOrder, true)} var CM`, tone: 'pos' })}
          ${kpiCard({ label: '100% Waived Break-Even', value: `${e.feeWaivedBreakEvenOrders} ord/night`, comparison: `At ${money2(e.feeWaivedVariableNightMarginPerOrder, true)} var CM`, tone: 'neg' })}
        </div>
      </div>
    </section>

    <section class="sec sec-dark reveal">
      <div class="container">
        ${waterfallChart(n, d, false, assumptions)}
      </div>
    </section>

    <section class="sec reveal" id="economics-cities">
      <div class="sec-bg">${BG_VISUALS.simulation}</div>
      <div class="container stack">
        ${cityBreakEvenChart(e.cityRestoredFeeSimulation, e.controlBreakEvenOrders, false, assumptions, e.controlVariableNightMarginPerOrder)}
        ${card(
          'City × Hour unit economics (sortable & paginated)',
          `Store fixed cost reconciled exactly to ${money(n.storeCost)} across night orders; click any column header to sort`,
          `<details class="disclosure" open>
            <summary>Toggle City × Hour evidence table (${data.economics.byCityHour.length} cells)</summary>
            <div id="cityhour-table-mount"></div>
          </details>
          <div class="callout"><strong>Sensitivity:</strong> If Zippto funds discounts 100%, night CM drops to ${money2(data.economics.sensitivity.nightIfCompanyFundsDiscounts)}/order. If refunds are not netted, night CM rises to ${money2(data.economics.sensitivity.nightIfRefundsNotNetted)}/order.</div>`
        )}
      </div>
    </section>`;
}
