export const NAV_NAMES = {
  overview: 'Overview',
  economics: 'Night vs Day',
  customers: 'Customer intelligence',
  experiment: 'Experiment lab',
  quality: 'Data quality',
  questions: '12 business questions',
  ask: 'Metric & SQL explorer',
  memo: 'CFO memo',
  forecast: 'Night forecast',
  ai: 'AI judgment',
};

export const $ = selector => document.querySelector(selector);

export const money = v => `₹${Math.round(v || 0).toLocaleString('en-IN')}`;
export const money2 = v => `₹${Number(v || 0).toFixed(2)}`;
export const pct = v => `${Number(v || 0).toFixed(1)}%`;
export const num = v => Math.round(v || 0).toLocaleString('en-IN');

export function head(page, title, sub, actions = '') {
  return `
    <div class="heading-row">
      <div>
        <div class="eyebrow">${NAV_NAMES[page]}</div>
        <h1 class="title">${title}</h1>
        <div class="subtitle">${sub}</div>
      </div>
      <div class="actions">${actions}</div>
    </div>`;
}

export function card(title, sub, body, extra = '') {
  return `
    <section class="card ${extra}">
      <div class="card-head">
        <div>
          <div class="card-title">${title}</div>
          ${sub ? `<div class="card-sub">${sub}</div>` : ''}
        </div>
      </div>
      ${body}
    </section>`;
}

export function kpi(label, value, note, icon = '◉', tone = '') {
  return `
    <section class="card">
      <div class="kpi-top">
        <span class="kpi-label">${label}</span>
        <span class="kpi-icon">${icon}</span>
      </div>
      <div class="kpi-value ${tone}">${value}</div>
      <div class="kpi-note">${note}</div>
    </section>`;
}

export function compare(
  a,
  b,
  label,
  afmt,
  bfmt,
  anote = '',
  bnote = '',
  aLabel = 'Night · 00:00–03:59',
  bLabel = 'Day · 04:00–23:59'
) {
  return `
    <div class="compare">
      <div class="compare-box night">
        <div class="compare-label">${aLabel}</div>
        <div class="compare-value">${afmt(a)}</div>
        <div class="compare-detail">${anote || label}</div>
      </div>
      <div class="compare-box day">
        <div class="compare-label">${bLabel}</div>
        <div class="compare-value">${bfmt(b)}</div>
        <div class="compare-detail">${bnote || label}</div>
      </div>
    </div>`;
}

export function bars(data, key, secondKey = null) {
  const max = Math.max(
    1,
    ...data.map(x => Math.max(x[key] || 0, secondKey ? x[secondKey] || 0 : 0))
  );
  return `
    <div class="bars">
      ${data
        .map(x => {
          const h1 = Math.max(2, ((x[key] || 0) / max) * 100);
          const h2 = secondKey ? Math.max(2, ((x[secondKey] || 0) / max) * 100) : 0;
          const label =
            x.week?.replace('Week ', 'W') ||
            x.city?.slice(0, 3) ||
            String(x.hour).padStart(2, '0');
          return `
            <div class="bar-group">
              <div class="bar" style="height:${h1}%" title="${x.week || x.city || x.hour}: ${num(x[key])}"></div>
              ${secondKey ? `<div class="bar second" style="height:${h2}%" title="${num(x[secondKey])}"></div>` : ''}
              <span class="bar-label">${label}</span>
            </div>`;
        })
        .join('')}
    </div>`;
}
