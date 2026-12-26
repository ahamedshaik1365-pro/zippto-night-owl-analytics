import { $, bars, card, compare, head, kpi, money, money2, num, pct } from './formatters.js';

export function dashboardFilters(dash) {
  const cities = [...new Set(dash.map(x => x.city))].sort();
  const weeks = [...new Set(dash.map(x => x.week))].sort();
  const groups = [...new Set(dash.map(x => x.group))].sort();
  const hourOpts = Array.from(
    { length: 24 },
    (_, h) => `<option value="${h}">${String(h).padStart(2, '0')}:00</option>`
  ).join('');

  return card(
    'Interactive dashboard filters',
    'Metrics and drill-down recalculate from the privacy-safe launch-period cube',
    `<div class="filters">
      <label>City
        <select id="f-city">
          <option value="">All cities</option>
          ${cities.map(x => `<option>${x}</option>`).join('')}
        </select>
      </label>
      <label>Hour band
        <select id="f-hour">
          <option value="">All hours</option>
          <option value="night">Night · 00–03</option>
          <option value="day">Day · 04–23</option>
          ${hourOpts}
        </select>
      </label>
      <label>Week
        <select id="f-week">
          <option value="">All weeks</option>
          ${weeks.map(x => `<option>${x}</option>`).join('')}
        </select>
      </label>
      <label>Experiment group
        <select id="f-group">
          <option value="">All groups</option>
          ${groups.map(x => `<option>${x}</option>`).join('')}
        </select>
      </label>
    </div>
    <div id="dashboard-results"></div>`
  );
}

export function renderDashboardPanel(data, dash) {
  const city = $('#f-city')?.value || '';
  const hour = $('#f-hour')?.value || '';
  const week = $('#f-week')?.value || '';
  const group = $('#f-group')?.value || '';

  const rows = dash.filter(
    x =>
      (!city || x.city === city) &&
      (!week || x.week === week) &&
      (!group || x.group === group) &&
      (!hour || (hour === 'night' ? x.hour < 4 : hour === 'day' ? x.hour >= 4 : x.hour === Number(hour)))
  );

  const n = rows.reduce((s, x) => s + x.orders, 0);
  const gmv = rows.reduce((s, x) => s + x.gmv, 0);
  const margin = rows.reduce((s, x) => s + x.contributionMargin, 0);
  const on = rows.reduce((s, x) => s + x.onTimeNumerator, 0);
  const known = rows.reduce((s, x) => s + x.onTimeDenominator, 0);

  // Resolve repeat rate for ANY combination of partial or full filters via ALL wildcards (N-07)
  const isSingleHour = hour !== '' && hour !== 'night' && hour !== 'day';
  let repeatRate = '—';
  let repeatNote = 'Select All hours, Night, or Day for repeat rate';
  if (!isSingleHour) {
    const bandKey = hour === 'night' ? 'Night' : hour === 'day' ? 'Day' : 'ALL';
    const match = data.repeatCube?.find(
      x =>
        x.city === (city || 'ALL') &&
        x.band === bandKey &&
        x.week === (week || 'ALL') &&
        x.group === (group || 'ALL')
    );
    if (match) {
      repeatRate = pct((match.repeatUsers / (match.activeUsers || 1)) * 100);
      repeatNote = `${num(match.repeatUsers)} repeat / ${num(match.activeUsers)} active`;
    }
  }

  const byHour = new Map();
  rows.forEach(x => {
    const a = byHour.get(x.hour) || { hour: x.hour, orders: 0, gmv: 0, margin: 0 };
    a.orders += x.orders;
    a.gmv += x.gmv;
    a.margin += x.contributionMargin;
    byHour.set(x.hour, a);
  });

  const box = $('#dashboard-results');
  if (!box) return;
  box.innerHTML =
    `<div class="grid kpis">
      ${kpi('Orders', num(n), 'Filtered launch-period orders', '↗')}
      ${kpi('GMV', money(gmv), 'Gross merchandise value', '₹')}
      ${kpi('AOV', money(gmv / (n || 1)), 'GMV / filtered orders', '◫')}
      ${kpi('Margin / order', money2(margin / (n || 1)), 'Includes allocated night store costs', '◉', margin < 0 ? 'neg' : 'pos')}
      ${kpi('Repeat rate', repeatRate, repeatNote, '↻')}
      ${kpi('On-time', pct((on / (known || 1)) * 100), `${num(known)} with known timing`, '✓')}
    </div>` +
    card(
      'Filtered drill-down',
      'Contribution after allocated fixed store costs, by IST hour',
      `<div class="table-wrap"><table>
        <thead><tr><th>Hour IST</th><th>Orders</th><th>GMV</th><th>Contribution margin</th></tr></thead>
        <tbody>${[...byHour.values()]
          .sort((a, b) => a.hour - b.hour)
          .map(
            x =>
              `<tr><td>${String(x.hour).padStart(2, '0')}:00</td><td>${num(x.orders)}</td><td>${money(x.gmv)}</td><td>${money(x.margin)}</td></tr>`
          )
          .join('')}</tbody>
      </table></div>`
    );
}

function cityTable(cities) {
  return `<div class="table-wrap"><table>
    <thead><tr><th>City</th><th>Net GMV</th><th>Night orders</th><th>Night CM / order</th><th>Signal</th></tr></thead>
    <tbody>${cities
      .map(
        c => `<tr>
          <td><strong>${c.city}</strong></td>
          <td>${money(c.netGmv)}</td>
          <td>${num(c.nightOrders)}</td>
          <td class="${c.cmPer < 0 ? 'neg' : 'pos'}">${money2(c.cmPer)}</td>
          <td><span class="pill ${c.cmPer < 0 ? 'bad' : 'good'}">${c.cmPer < 0 ? 'Needs attention' : 'Positive'}</span></td>
        </tr>`
      )
      .join('')}</tbody>
  </table></div>`;
}

export function overviewView(data, dash) {
  const o = data.overview;
  return (
    dashboardFilters(dash) +
    head(
      'overview',
      'Business Performance Overview',
      "Executive snapshot of Zippto's performance, focused on late-night unit economics.",
      `<button class="btn" onclick="window.print()">⇩ &nbsp;Print view</button>`
    ) +
    `<div class="hero">
      <div>
        <h2>Are Late-Night Orders Making or Losing Money?</h2>
        <p>Turn delivery operations data into profitable business decisions.</p>
      </div>
      <div class="hero-badge">
        <small>THE NIGHT OWL QUESTION</small>
        <b>${o.nightCM < 0 ? 'Night orders are diluting margin' : 'Night orders are contributing margin'}</b>
      </div>
    </div>
    <div class="grid kpis">
      ${kpi('Delivered orders', num(o.orders), 'All 16 weeks · cleaned delivered records', '↗')}
      ${kpi('Net GMV', money(o.netGmv), 'GMV less linked refunded value', '₹')}
      ${kpi('Overall AOV', money(o.aov), 'Gross GMV / delivered orders', '◫')}
      ${kpi('Night order share', pct(o.nightShare), `${num(o.nightCount)} night orders since launch`, '☾')}
    </div>
    <div class="grid row2">
      ${card('Contribution margin per order', '22% gross profit on goods + delivery fee, less operating costs', compare(o.nightCM, o.dayCM, '', money2, money2, 'After fixed store-night allocation', 'No night store cost'))}
      ${card('Weekly order trend', 'Night and day delivered order mix', `<div class="legend"><span>Night</span><span class="l-teal">Day</span></div>${bars(data.weekly, 'night', 'day')}`)}
    </div>
    <div class="grid row2">
      ${card('City-wise net GMV', 'Since night launch · ranked by city', cityTable(data.cities))}
      ${card('Refund & delivery performance', 'Night orders since launch (15-min promise vs 10-min day)', `<div class="metric-list">
        <div class="metric-row"><span>Night refund rate</span><b>${pct(o.nightRefund)}</b></div>
        <div class="metric-row"><span>Night on-time (15-min promise)</span><b>${pct(o.nightOnTime)}</b></div>
        <div class="metric-row"><span>Night on-time (common 10-min bar)</span><b>${pct(o.nightOnTime10Min)}</b></div>
        <div class="metric-row"><span>Night delivered orders</span><b>${num(o.nightCount)}</b></div>
        <div class="metric-row"><span>Day delivered orders</span><b>${num(o.dayCount)}</b></div>
      </div><div class="insight"><b>Executive readout</b><br>${data.insights[0]}</div>`)}
    </div>`
  );
}

export function economicsView(data) {
  const n = data.economics.night;
  const d = data.economics.day;
  const sim = data.cfoMemo.evidence.cityRestoredFeeSimulation;

  return (
    head('economics', 'Night vs Day Profitability', 'Margin build-up, city restored-fee strategy, and city/hour contribution.') +
    `<div class="grid kpis">
      ${kpi('Night contribution / order', money2(n.cmPer), 'Fixed night store cost included', '☾', n.cmPer < 0 ? 'neg' : 'pos')}
      ${kpi('Day contribution / order', money2(d.cmPer), 'No night store allocation', '☀', d.cmPer < 0 ? 'neg' : 'pos')}
      ${kpi('Night store cost', money(n.storeCost), `${num(data.economics.storeNights)} enabled store-nights`, '⌂')}
      ${kpi('Restored-fee break-even', `${data.cfoMemo.evidence.controlBreakEvenOrders} ord/night`, 'Paid ₹25 fee (vs 67 if 100% waived)', '↗')}
    </div>` +
    card(
      'City Profitability Simulation — Restoring ₹25 Delivery Fee',
      'Ending the waiver drops break-even to 39 orders/store-night and turns Bengaluru & Mumbai profitable immediately',
      `<div class="table-wrap"><table>
        <thead><tr><th>City</th><th>Night orders</th><th>Ord/store-night</th><th>Current CM</th><th>Restored ₹25 CM</th><th>8-Wk net profit</th><th>Action</th></tr></thead>
        <tbody>${sim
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
          .join('')}</tbody>
      </table></div>`
    ) +
    card(
      'City and hour band unit economics',
      'Gross profit on goods = 22% × (GMV − discount − linked refunds); delivery fees shown separately',
      `<div class="table-wrap"><table>
        <thead><tr><th>City</th><th>Hour IST</th><th>Band</th><th>Orders</th><th>GMV</th><th>Discount</th><th>Refunds</th><th>Gross profit</th><th>Delivery fee</th><th>Rider</th><th>Packaging</th><th>Store</th><th>CM/order</th></tr></thead>
        <tbody>${data.economics.byCityHour
          .map(
            x => `<tr>
              <td>${x.city}</td><td>${String(x.hour).padStart(2, '0')}:00</td><td>${x.band}</td>
              <td>${num(x.orders)}</td><td>${money(x.gmv)}</td><td>${money(x.discount)}</td>
              <td>${money(x.refund)}</td><td>${money(x.grossProfitOnGoods)}</td><td>${money(x.deliveryRevenue)}</td>
              <td>${money(x.riderCost)}</td><td>${money(x.packagingCost)}</td><td>${money(x.storeCost)}</td>
              <td class="${x.cmPerOrder < 0 ? 'neg' : 'pos'}">${money2(x.cmPerOrder)}</td>
            </tr>`
          )
          .join('')}</tbody>
      </table></div>
      <div class="callout">Discount-funded sensitivity: night ${money2(data.economics.sensitivity.nightIfCompanyFundsDiscounts)}, day ${money2(data.economics.sensitivity.dayIfCompanyFundsDiscounts)}. If refunds are not netted, night is ${money2(data.economics.sensitivity.nightIfRefundsNotNetted)}.</div>`
    )
  );
}

export function customersView(data) {
  const c = data.customers;
  return (
    head('customers', 'Customer Behaviour & Retention', 'Aggregated customer behaviour since launch; no customer IDs are exposed.') +
    `<div class="grid kpis">
      ${kpi('Night active customers', num(c.nightActive), 'At least one delivered night order', '♙')}
      ${kpi('Night repeat rate', pct(c.repeatRate), '2+ night orders / 1+ night orders', '↻')}
      ${kpi('Repeat night customers', num(c.repeat), 'Placed at least two night orders', '◎')}
      ${kpi('Day crossover rate', pct(c.nightUserDay.dayActiveRate), `${num(c.nightUserDay.dayActiveUsers)} also order by day`, '☀')}
    </div>
    <div class="grid row2">
      ${card('Night vs day activity', 'Delivered orders in the launch period', compare(c.nightOrders, c.dayOrders, '', num, num, 'Night orders', 'Day orders'))}
      ${card('Repeat behaviour', 'Night customer frequency', `<div class="metric-list">
        <div class="metric-row"><span>Customers with 1+ night order</span><b>${num(c.nightActive)}</b></div>
        <div class="metric-row"><span>Customers with 2+ night orders</span><b>${num(c.repeat)}</b></div>
        <div class="metric-row"><span>Night repeat rate</span><b>${pct(c.repeatRate)}</b></div>
        <div class="metric-row"><span>Orders per active night customer</span><b>${(c.nightOrders / (c.nightActive || 1)).toFixed(2)}</b></div>
      </div>`)}
    </div>`
  );
}
