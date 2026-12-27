/**
 * Number, currency, date, CSV-safety, and editorial UI helpers.
 */

export const ROUTES = {
  overview: { label: 'Overview', group: 'Overview', question: 'Is Zippto Night Owl profitable?' },
  guide: { label: 'Reading Guide', group: 'Reading Guide', question: 'How do I navigate this analysis in 3 minutes?' },
  memo: { label: 'CFO Memo', group: 'CFO Decision Memo', question: 'What decision should Zippto take?' },
  economics: { label: 'Economics', group: 'Unit Economics', question: 'Where does the night margin go?' },
  experiment: { label: 'Experiment', group: 'Experiment Readout', question: 'Does the free-delivery lift last?' },
  customers: { label: 'Customers', group: 'Customer Retention', question: 'Who orders at night, and do they return?' },
  forecast: { label: 'Forecast', group: 'Demand Outlook', question: 'Where is night demand heading?' },
  quality: { label: 'Data Quality', group: 'Data Quality Audit', question: 'Can the underlying data be trusted?' },
  questions: { label: 'Ask & SQL', group: 'Ask & SQL Proofs', question: 'Ask the data or inspect all 12 SQL queries' },
  'ai-log': { label: 'AI Verification', group: 'AI Verification Log', question: 'Where did I verify or override AI suggestions?' },
};

export const $ = selector => document.querySelector(selector);

export function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function num(v) {
  if (v == null || !Number.isFinite(Number(v))) return 'Not available';
  return Math.round(Number(v)).toLocaleString('en-IN');
}

export function money(v, showPlus = false) {
  if (v == null || !Number.isFinite(Number(v))) return 'Not available';
  const n = Number(v);
  const abs = Math.round(Math.abs(n)).toLocaleString('en-IN');
  if (n < 0) return `−₹${abs}`;
  if (n > 0 && showPlus) return `+₹${abs}`;
  return `₹${abs}`;
}

export function money2(v, showPlus = false) {
  if (v == null || !Number.isFinite(Number(v))) return 'Not available';
  const n = Number(v);
  const abs = Math.abs(n).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (n < 0) return `−₹${abs}`;
  if (n > 0 && showPlus) return `+₹${abs}`;
  return `₹${abs}`;
}

export function pct(v, digits = 1, showPlus = false) {
  if (v == null || !Number.isFinite(Number(v))) return 'Not available';
  const n = Number(v);
  const abs = Math.abs(n).toFixed(digits);
  if (Number(abs) === 0) return `${abs}%`;
  if (n < 0) return `−${abs}%`;
  if (n > 0 && showPlus) return `+${abs}%`;
  return `${abs}%`;
}

export function pp(v, digits = 1) {
  if (v == null || !Number.isFinite(Number(v))) return 'Not available';
  const n = Number(v);
  const abs = Math.abs(n).toFixed(digits);
  return `${n < 0 ? '−' : n > 0 ? '+' : ''}${abs} pp`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function fmtDate(iso) {
  if (!iso || typeof iso !== 'string') return 'Not available';
  const parts = iso.slice(0, 10).split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return iso;
  return `${String(parts[2]).padStart(2, '0')} ${MONTHS[parts[1] - 1] || ''} ${parts[0]}`;
}

export function sanitizeCsvCell(val) {
  let s = String(val ?? '');
  if (/^[=+\-@]/.test(s) && Number.isNaN(Number(s))) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

export function downloadSafeCsv(filename, headers, rows) {
  const lines = [
    headers.map(sanitizeCsvCell).join(','),
    ...rows.map(row => row.map(sanitizeCsvCell).join(',')),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
  URL.revokeObjectURL(link.href);
}

export function pageHead(route, subtitle, actionsHtml = '') {
  const meta = ROUTES[route] || { group: 'Zippto', question: route };
  return `
    <div style="display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:14px;margin-bottom:20px">
      <div>
        <div class="eyebrow"><span class="eyebrow-dot"></span>${escapeHtml(meta.group)}</div>
        <h1 class="display-title">${escapeHtml(meta.question)}</h1>
        ${subtitle ? `<p class="lead" style="margin:0">${subtitle}</p>` : ''}
      </div>
      ${actionsHtml ? `<div class="btn-row no-print">${actionsHtml}</div>` : ''}
    </div>`;
}

export function kpiCard({ label, value, comparison, period = '', tone = '', proofQuery = '', visual = '', tooltip = '' }) {
  const pillClass = tone === 'pos' ? 'good' : tone === 'neg' ? 'bad' : tone === 'warn' ? 'warn' : '';
  return `
    <article class="ledger-cell" ${tooltip ? `title="${escapeHtml(tooltip)}"` : ''}>
      <div class="ledger-top">
        <span class="ledger-label">${escapeHtml(label)}</span>
        ${proofQuery ? `<button type="button" class="proof-link no-print" data-proof="${escapeHtml(proofQuery)}">SQL ↗</button>` : ''}
      </div>
      <div class="ledger-main">
        <div class="ledger-value">${value}</div>
        ${visual ? `<div class="kpi-visual">${visual}</div>` : ''}
      </div>
      <div class="ledger-foot">
        ${pillClass ? `<span class="pill ${pillClass}">${comparison}</span>` : `<span>${comparison}</span>`}
        ${period ? `<span>${escapeHtml(period)}</span>` : ''}
      </div>
    </article>`;
}

export function card(title, subtitle, bodyHtml, extraClass = '') {
  return `
    <section class="panel ${extraClass}">
      <div class="panel-head">
        <div>
          <h2 class="panel-title">${title}</h2>
          ${subtitle ? `<p class="panel-sub">${subtitle}</p>` : ''}
        </div>
      </div>
      ${bodyHtml}
    </section>`;
}
