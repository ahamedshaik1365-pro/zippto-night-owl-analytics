import { downloadSafeCsv, escapeHtml, money, money2, num } from './formatters.js';

export function exportCityHourCsv(rows) {
  const headers = ['City', 'Hour_IST', 'Band', 'Orders', 'GMV', 'Goods_GP', 'Delivery_Fee', 'Rider', 'Packaging', 'Store_Fixed', 'CM_Per_Order'];
  const out = rows.map(x => [
    x.city, `${String(x.hour).padStart(2, '0')}:00`, x.band, x.orders,
    x.gmv.toFixed(2), x.grossProfitOnGoods.toFixed(2), x.deliveryRevenue.toFixed(2),
    x.riderCost.toFixed(2), x.packagingCost.toFixed(2), x.storeCost.toFixed(2), x.cmPerOrder.toFixed(2),
  ]);
  downloadSafeCsv('zippto-city-hour-economics.csv', headers, out);
}

export function exportFilteredSliceCsv(dash, filters) {
  const { city, hour, week, group } = filters;
  const rows = dash.filter(
    x =>
      (!city || x.city === city) &&
      (!week || x.week === week) &&
      (!group || x.group === group) &&
      (!hour || (hour === 'night' ? x.hour < 4 : hour === 'day' ? x.hour >= 4 : x.hour === Number(hour)))
  );
  const byHour = new Map();
  rows.forEach(x => {
    const cur = byHour.get(x.hour) || { hour: x.hour, orders: 0, gmv: 0, margin: 0 };
    cur.orders += x.orders;
    cur.gmv += x.gmv;
    cur.margin += x.contributionMargin;
    byHour.set(x.hour, cur);
  });
  downloadSafeCsv(
    'zippto-filtered-hourly-slice.csv',
    ['Hour_IST', 'Orders', 'GMV', 'Contribution_Margin'],
    [...byHour.values()]
      .sort((a, b) => a.hour - b.hour)
      .map(x => [`${String(x.hour).padStart(2, '0')}:00`, x.orders, x.gmv.toFixed(2), x.margin.toFixed(2)])
  );
}

export function exportQualityCsv(issues) {
  const headers = ['Issue', 'Rows_Affected', 'Treatment', 'Before', 'After'];
  const rows = issues.map(x => [x.issue, x.affectedRows, x.action, x.before, x.after]);
  downloadSafeCsv('zippto-data-quality.csv', headers, rows);
}

/**
 * Interactive sortable & paginated table controller for dense evidence tables (City x Hour).
 */
export function mountCityHourTable(containerEl, rows) {
  if (!containerEl) return;
  const state = {
    sortKey: 'cmPerOrder',
    sortDir: 'asc',
    bandFilter: 'ALL',
    page: 1,
    pageSize: 12,
  };

  function render() {
    const filtered = rows.filter(r => state.bandFilter === 'ALL' || r.band === state.bandFilter);
    const sorted = [...filtered].sort((a, b) => {
      const av = a[state.sortKey];
      const bv = b[state.sortKey];
      const cmp = typeof av === 'string' ? av.localeCompare(bv) : av - bv;
      return state.sortDir === 'asc' ? cmp : -cmp;
    });

    const totalPages = Math.max(1, Math.ceil(sorted.length / state.pageSize));
    state.page = Math.min(state.page, totalPages);
    const slice = sorted.slice((state.page - 1) * state.pageSize, state.page * state.pageSize);

    const arrow = key =>
      state.sortKey === key ? (state.sortDir === 'asc' ? ' ↑' : ' ↓') : '';

    containerEl.innerHTML = `
      <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin:8px 0 10px">
        <div class="chip-row" style="margin:0">
          ${['ALL', 'Night', 'Day']
            .map(
              b =>
                `<button type="button" class="chip" data-band="${b}" style="${state.bandFilter === b ? 'border-color:var(--violet);color:var(--violet);background:var(--violet-soft)' : ''}">${b === 'ALL' ? 'All bands' : b}</button>`
            )
            .join('')}
        </div>
        <button type="button" class="btn compact" id="export-cityhour-csv">Download CSV</button>
      </div>
      <div class="table-wrap"><table>
        <thead><tr>
          <th class="sortable" data-sort="city">City${arrow('city')}</th>
          <th class="sortable" data-sort="hour">Hour${arrow('hour')}</th>
          <th class="sortable" data-sort="band">Band${arrow('band')}</th>
          <th class="sortable num" data-sort="orders">Orders${arrow('orders')}</th>
          <th class="sortable num" data-sort="gmv">GMV${arrow('gmv')}</th>
          <th class="sortable num" data-sort="grossProfitOnGoods">Goods GP${arrow('grossProfitOnGoods')}</th>
          <th class="sortable num" data-sort="deliveryRevenue">Fee${arrow('deliveryRevenue')}</th>
          <th class="sortable num" data-sort="riderCost">Rider${arrow('riderCost')}</th>
          <th class="sortable num" data-sort="storeCost">Store${arrow('storeCost')}</th>
          <th class="sortable num" data-sort="cmPerOrder">CM/ord${arrow('cmPerOrder')}</th>
        </tr></thead>
        <tbody>${slice
          .map(
            x => `<tr>
              <td>${escapeHtml(x.city)}</td>
              <td>${String(x.hour).padStart(2, '0')}:00</td>
              <td>${x.band}</td>
              <td class="num">${num(x.orders)}</td>
              <td class="num">${money(x.gmv)}</td>
              <td class="num">${money(x.grossProfitOnGoods)}</td>
              <td class="num">${money(x.deliveryRevenue)}</td>
              <td class="num">${money(x.riderCost)}</td>
              <td class="num">${money(x.storeCost)}</td>
              <td class="num ${x.cmPerOrder < 0 ? 'neg' : 'pos'}">${money2(x.cmPerOrder, true)}</td>
            </tr>`
          )
          .join('')}</tbody>
      </table></div>
      <div class="pager">
        <span>Showing ${(state.page - 1) * state.pageSize + 1}–${Math.min(state.page * state.pageSize, sorted.length)} of ${sorted.length} cells</span>
        <div style="display:flex;gap:6px">
          <button type="button" class="btn compact" data-page-delta="-1" ${state.page <= 1 ? 'disabled' : ''}>← Prev</button>
          <button type="button" class="btn compact" data-page-delta="1" ${state.page >= totalPages ? 'disabled' : ''}>Next →</button>
        </div>
      </div>`;

    containerEl.querySelectorAll('[data-sort]').forEach(th => {
      th.addEventListener('click', () => {
        const key = th.dataset.sort;
        if (state.sortKey === key) state.sortDir = state.sortDir === 'asc' ? 'desc' : 'asc';
        else {
          state.sortKey = key;
          state.sortDir = key === 'city' || key === 'band' ? 'asc' : 'desc';
        }
        render();
      });
    });

    containerEl.querySelectorAll('[data-band]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.bandFilter = btn.dataset.band;
        state.page = 1;
        render();
      });
    });

    containerEl.querySelectorAll('[data-page-delta]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.page += Number(btn.dataset.pageDelta);
        render();
      });
    });
  }

  render();
}
