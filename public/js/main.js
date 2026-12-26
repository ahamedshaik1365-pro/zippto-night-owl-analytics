import { $, NAV_NAMES } from './formatters.js';
import { customersView, economicsView, overviewView, renderDashboardPanel } from './views-core.js';
import { experimentView, qualityView, questionsView } from './views-analysis.js';
import {
  aiView,
  explorerView,
  forecastView,
  memoView,
  renderExplorerResults,
} from './views-executive.js';

let DATA = null;
let DASH = [];
let page = 'overview';

async function fetchWithFallback(staticUrl, apiUrl) {
  const staticRes = await fetch(staticUrl);
  if (staticRes.ok) return staticRes.json();
  const apiRes = await fetch(apiUrl);
  if (apiRes.ok) return apiRes.json();
  throw new Error('Analysis files not found. Run `node src/ingest.js` first.');
}

async function load() {
  try {
    const [analysis, cubeData] = await Promise.all([
      fetchWithFallback('./data/analysis.json', '/api/analysis'),
      fetchWithFallback('./data/dashboard-cube.json', '/api/dashboard-cube'),
    ]);
    DATA = analysis;
    DATA.repeatCube = cubeData.repeat;
    DASH = cubeData.cube;
    $('#period').textContent = `◷  ${DATA.period.start} — ${DATA.period.end}`;
    render();
  } catch (err) {
    const box = $('#content');
    box.textContent = '';
    const wrap = document.createElement('div');
    wrap.className = 'error';
    const b = document.createElement('b');
    b.textContent = 'Could not load analytical results';
    const p = document.createElement('p');
    p.textContent = err.message;
    wrap.append(b, p);
    box.append(wrap);
  }
}

function render() {
  if (!DATA) return;
  const views = {
    overview: () => overviewView(DATA, DASH),
    economics: () => economicsView(DATA),
    customers: () => customersView(DATA),
    experiment: () => experimentView(DATA),
    quality: () => qualityView(DATA),
    questions: () => questionsView(DATA),
    ask: () => explorerView(),
    memo: () => memoView(DATA),
    forecast: () => forecastView(DATA),
    ai: () => aiView(DATA),
  };

  $('#crumb').textContent = NAV_NAMES[page];
  $('#content').innerHTML = views[page]();
  document
    .querySelectorAll('.nav-item')
    .forEach(btn => btn.classList.toggle('active', btn.dataset.page === page));

  if (page === 'overview') {
    renderDashboardPanel(DATA, DASH);
    ['#f-city', '#f-hour', '#f-week', '#f-group'].forEach(sel => {
      $(sel)?.addEventListener('change', () => renderDashboardPanel(DATA, DASH));
    });
  } else if (page === 'ask') {
    renderExplorerResults(DATA, '');
    const input = $('#explorer-input');
    input?.addEventListener('input', e => renderExplorerResults(DATA, e.target.value));
    $('#explorer-clear')?.addEventListener('click', () => {
      if (input) input.value = '';
      renderExplorerResults(DATA, '');
    });
  } else if (page === 'quality') {
    $('#download-quality-btn')?.addEventListener('click', downloadQuality);
  }
}

function downloadQuality() {
  const blob = new Blob([JSON.stringify(DATA.quality, null, 2)], { type: 'application/json' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = 'zippto-quality-report.json';
  link.click();
  URL.revokeObjectURL(link.href);
}

document.addEventListener('click', e => {
  const nav = e.target.closest('.nav-item');
  if (nav) {
    page = nav.dataset.page;
    render();
    $('#sidebar').classList.remove('open');
    return;
  }
  const tag = e.target.closest('[data-search-tag]');
  if (tag && DATA) {
    const input = $('#explorer-input');
    if (input) input.value = tag.dataset.searchTag;
    renderExplorerResults(DATA, tag.dataset.searchTag);
    return;
  }
  const sqlBtn = e.target.closest('[data-toggle-sql]');
  if (sqlBtn) {
    const sqlBox = sqlBtn.nextElementSibling;
    if (sqlBox) sqlBox.style.display = sqlBox.style.display === 'block' ? 'none' : 'block';
  }
});

$('#menu').addEventListener('click', () => $('#sidebar').classList.toggle('open'));
$('#refresh').addEventListener('click', load);
load();
