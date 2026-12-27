import { $, ROUTES, fmtDate } from './formatters.js';
import { bindChartTooltips } from './charts-core.js';
import { exportCityHourCsv, exportFilteredSliceCsv, exportQualityCsv, mountCityHourTable } from './table-utils.js';
import { initCmdk, showToast } from './cmdk.js';
import { animateThemeEclipse, captureMorphSource, initScrollAndTilt, runRoutePresence, staggerEntrance } from './motion.js';
import { guideView } from './views-guide.js';
import { landingView, renderHeroPreview, renderSimulationOutput } from './views-landing.js';
import { economicsView, renderFilteredSlice } from './views-core.js';
import { customersView, experimentView, forecastView } from './views-analysis.js';
import { aiLogView, memoView, qualityView, questionsView, renderAskAnswer, renderQuestionResults } from './views-executive.js';

const state = {
  data: null,
  dash: [],
  route: 'overview',
  subAnchor: null,
  ticketMode: 'restored',
  simDrop: 0,
  qTab: 'ask',
  filters: { city: '', hour: '', week: '', group: '' },
  sqlQuery: '',
};

let rotatorTimer = null;

const THEME_KEY = 'zippto-theme';

function applyTheme(theme, persist = false) {
  const next = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.dataset.theme = next;
  if (persist) {
    try { localStorage.setItem(THEME_KEY, next); } catch { /* ignore storage errors */ }
  }
  const btn = $('#theme-toggle');
  const label = $('#theme-label');
  if (btn) btn.setAttribute('aria-pressed', String(next === 'dark'));
  if (label) label.textContent = next === 'dark' ? 'Light' : 'Dark';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', next === 'dark' ? '#171713' : '#f7f5f0');
}

function initTheme() {
  let saved = 'light';
  try {
    const stored = localStorage.getItem(THEME_KEY);
    if (stored === 'dark' || stored === 'light') saved = stored;
  } catch { /* ignore */ }
  applyTheme(saved, false);
  const btn = $('#theme-toggle');
  btn?.addEventListener('click', () => {
    const cur = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
    const next = cur === 'dark' ? 'light' : 'dark';
    animateThemeEclipse(btn, () => applyTheme(next, true));
    showToast(`Switched to ${next} mode`);
  });
}

function startHeroRotator() {
  clearInterval(rotatorTimer);
  const wrap = $('#hero-rotator');
  if (!wrap) return;
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const items = [...wrap.querySelectorAll('.rotator-phrase')];
  if (items.length < 2 || reduced) return;
  let idx = 0;
  rotatorTimer = setInterval(() => {
    const prev = items[idx];
    idx = (idx + 1) % items.length;
    const next = items[idx];
    prev.classList.remove('active');
    prev.classList.add('exit');
    setTimeout(() => prev.classList.remove('exit'), 550);
    next.classList.add('active');
  }, 2700);
}

function syncNavIndicator() {
  const ind = $('#nav-indicator');
  const active = document.querySelector('.primary-nav .nav-link[aria-current="page"]');
  if (!ind) return;
  if (!active || active.offsetWidth === 0) {
    ind.style.opacity = '0';
    return;
  }
  ind.style.width = `${active.offsetWidth}px`;
  ind.style.transform = `translateX(${active.offsetLeft}px)`;
  ind.style.opacity = '1';
}

function observeReveals() {
  const els = document.querySelectorAll('.reveal');
  if (!els.length) return;
  if (!('IntersectionObserver' in window)) {
    els.forEach(el => el.classList.add('in'));
    return;
  }
  const io = new IntersectionObserver(
    entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('in');
          io.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.08 }
  );
  els.forEach(el => io.observe(el));
}

function setMobileNav(open) {
  $('#mobile-nav')?.classList.toggle('open', open);
  $('#menu-btn')?.setAttribute('aria-expanded', String(open));
}

function parseRoute(raw) {
  const cleaned = String(raw || 'overview').replace(/^#/, '');
  if (cleaned === 'economics-cities') return { route: 'economics', subAnchor: 'economics-cities' };
  if (ROUTES[cleaned]) return { route: cleaned, subAnchor: null };
  return { route: 'overview', subAnchor: null };
}

function navigate(rawRoute, options = {}) {
  const { route, subAnchor } = parseRoute(rawRoute);
  const morphSource = options.morphSource || null;
  state.route = route;
  state.subAnchor = subAnchor;
  if (options.sqlQuery !== undefined) {
    state.sqlQuery = options.sqlQuery;
    state.qTab = 'sql';
  }
  if (options.qTab) state.qTab = options.qTab;

  const targetHash = `#${subAnchor || route}`;
  if (window.location.hash !== targetHash) {
    history.pushState(null, '', targetHash);
  }
  setMobileNav(false);
  render(!options.instant, morphSource);
}

async function fetchJson(staticUrl, apiUrl) {
  const first = await fetch(staticUrl);
  if (first.ok) return first.json();
  const fallback = await fetch(apiUrl);
  if (fallback.ok) return fallback.json();
  throw new Error(`Could not fetch ${staticUrl} (HTTP ${first.status}).`);
}

async function loadData() {
  const main = $('#main-content');
  try {
    const [analysis, cube] = await Promise.all([
      fetchJson('./data/analysis.json', '/api/analysis'),
      fetchJson('./data/dashboard-cube.json', '/api/dashboard-cube'),
    ]);
    state.data = analysis;
    state.data.repeatCube = cube.repeat;
    state.dash = cube.cube;

    const launchRange = `${fmtDate(analysis.period.start)} – ${fmtDate(analysis.period.end)} (${analysis.period.weeks} wks)`;
    const srcRange = `${fmtDate(analysis.cfoMemo.sourcePeriod.start)} – ${fmtDate(analysis.cfoMemo.sourcePeriod.end)} (${analysis.cfoMemo.sourcePeriod.weeks} wks)`;
    const footerEl = $('#footer-coverage');
    if (footerEl) footerEl.textContent = `Full source: ${srcRange} · Launch: ${launchRange} · Zero PII`;

    const initial = parseRoute(window.location.hash || 'overview');
    state.route = initial.route;
    state.subAnchor = initial.subAnchor;
    render(false);
  } catch (err) {
    if (!main) return;
    main.textContent = '';
    const band = document.createElement('section');
    band.className = 'band';
    const cont = document.createElement('div');
    cont.className = 'container';
    const box = document.createElement('div');
    box.className = 'state-box';
    box.setAttribute('role', 'alert');
    const h = document.createElement('h2');
    h.textContent = 'Failed to load verified analytics data';
    const p = document.createElement('p');
    p.textContent = `${err.message} Run "node src/ingest.js" if running locally.`;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn primary';
    btn.textContent = 'Retry';
    btn.addEventListener('click', loadData);
    box.append(h, p, btn);
    cont.append(box);
    band.append(cont);
    main.append(band);
  }
}

function bindPageEvents() {
  const main = $('#main-content');
  bindChartTooltips(main);

  if (state.route === 'overview') {
    const syncFilters = () => {
      state.filters = {
        city: $('#f-city')?.value || '',
        hour: $('#f-hour')?.value || '',
        week: $('#f-week')?.value || '',
        group: $('#f-group')?.value || '',
      };
      renderFilteredSlice(state.data, state.dash, state.filters);
      $('#empty-reset')?.addEventListener('click', resetFilters);
      $('#export-slice-csv')?.addEventListener('click', () => {
        exportFilteredSliceCsv(state.dash, state.filters);
        showToast('Filtered slice CSV downloaded');
      });
    };
    const resetFilters = () => {
      state.filters = { city: '', hour: '', week: '', group: '' };
      ['#f-city', '#f-hour', '#f-week', '#f-group'].forEach(sel => {
        const el = $(sel);
        if (el) el.value = '';
      });
      syncFilters();
      showToast('Filters reset to full launch period');
    };
    ['#f-city', '#f-hour', '#f-week', '#f-group'].forEach(sel => {
      $(sel)?.addEventListener('change', syncFilters);
    });
    $('#filter-reset')?.addEventListener('click', resetFilters);
    syncFilters();
    startHeroRotator();
    const simSlider = $('#sim-drop');
    simSlider?.addEventListener('input', e => {
      state.simDrop = Number(e.target.value);
      const valEl = $('#sim-drop-val');
      if (valEl) valEl.textContent = `−${state.simDrop}%`;
      const outEl = $('#sim-output');
      if (outEl) outEl.innerHTML = renderSimulationOutput(state.data, state.simDrop);
    });
  } else if (state.route === 'economics') {
    mountCityHourTable($('#cityhour-table-mount'), state.data.economics.byCityHour);
  } else if (state.route === 'memo') {
    $('#memo-print-btn')?.addEventListener('click', () => window.print());
  } else if (state.route === 'quality') {
    $('#export-quality-csv')?.addEventListener('click', () => {
      exportQualityCsv(state.data.quality.issues);
      showToast('Data quality CSV downloaded');
    });
  } else if (state.route === 'questions') {
    const input = $('#sql-search');
    if (input) {
      input.value = state.sqlQuery;
      input.addEventListener('input', e => {
        state.sqlQuery = e.target.value;
        renderQuestionResults(state.data, state.sqlQuery, null, true);
      });
    }
    $('#sql-clear')?.addEventListener('click', () => {
      state.sqlQuery = '';
      if (input) input.value = '';
      renderQuestionResults(state.data, '', 1, true);
    });
    $('#ask-form')?.addEventListener('submit', e => {
      e.preventDefault();
      const askInp = $('#ask-input');
      const val = askInp?.value || '';
      if (askInp) askInp.value = '';
      renderAskAnswer(state.data, val);
    });
    $('#ask-clear-chat')?.addEventListener('click', () => {
      const out = $('#ask-output');
      if (out) {
        while (out.children.length > 1) out.lastElementChild.remove();
        showToast('Analyst thread cleared');
      }
    });
    renderQuestionResults(state.data, state.sqlQuery);
  }
}

function render(moveFocus, morphSource = null) {
  if (!state.data) return;
  const views = {
    guide: () => guideView(state.data),
    overview: () => landingView(state.data, state.dash, state.filters, state.ticketMode, state.simDrop),
    memo: () => memoView(state.data),
    economics: () => economicsView(state.data),
    experiment: () => experimentView(state.data),
    customers: () => customersView(state.data),
    forecast: () => forecastView(state.data),
    quality: () => qualityView(state.data),
    questions: () => questionsView(state.qTab),
    'ai-log': () => aiLogView(state.data),
  };

  document.querySelectorAll('.nav-link').forEach(btn => {
    const active = btn.dataset.route === state.route;
    if (active) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  });

  const main = $('#main-content');
  const mount = () => {
    main.innerHTML = views[state.route]();
    bindPageEvents();
    requestAnimationFrame(syncNavIndicator);
    observeReveals();

    if (state.subAnchor) {
      document.getElementById(state.subAnchor)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else if (moveFocus) {
      main.focus({ preventScroll: false });
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  };

  if (moveFocus) {
    runRoutePresence(main, mount, morphSource);
  } else {
    mount();
    staggerEntrance(main);
  }
}

document.addEventListener('click', e => {
  const routeEl = e.target.closest('[data-route]');
  if (routeEl) {
    e.preventDefault();
    const morphSource = captureMorphSource(routeEl);
    navigate(routeEl.dataset.route, { morphSource });
    return;
  }
  const proofEl = e.target.closest('[data-proof]');
  if (proofEl) {
    const morphSource = captureMorphSource(proofEl);
    navigate('questions', { sqlQuery: proofEl.dataset.proof, morphSource });
    return;
  }
  const chipEl = e.target.closest('[data-sql-chip]');
  if (chipEl && state.data) {
    state.sqlQuery = chipEl.dataset.sqlChip;
    const input = $('#sql-search');
    if (input) input.value = state.sqlQuery;
    renderQuestionResults(state.data, state.sqlQuery, null, true);
    return;
  }
  const askChip = e.target.closest('[data-ask-q]');
  if (askChip && state.data) {
    const inp = $('#ask-input');
    if (inp) inp.value = '';
    renderAskAnswer(state.data, askChip.dataset.askQ);
    return;
  }
  const qTabBtn = e.target.closest('[data-qtab]');
  if (qTabBtn) {
    state.qTab = qTabBtn.dataset.qtab;
    document.querySelectorAll('[data-qtab]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.qtab === state.qTab)));
    const askPane = $('#qtab-ask');
    const sqlPane = $('#qtab-sql');
    if (askPane) askPane.style.display = state.qTab === 'ask' ? 'block' : 'none';
    if (sqlPane) sqlPane.style.display = state.qTab === 'sql' ? 'block' : 'none';
    return;
  }
  const ticketBtn = e.target.closest('[data-ticket-mode]');
  if (ticketBtn && state.data) {
    state.ticketMode = ticketBtn.dataset.ticketMode;
    const box = $('#night-ticket');
    if (box) box.innerHTML = renderHeroPreview(state.data, state.ticketMode);
    return;
  }
  if (e.target.closest('#export-cityhour-csv') && state.data) {
    exportCityHourCsv(state.data.economics.byCityHour);
    showToast('City × Hour CSV downloaded');
  }
});

window.addEventListener('hashchange', () => {
  const parsed = parseRoute(window.location.hash || 'overview');
  state.route = parsed.route;
  state.subAnchor = parsed.subAnchor;
  render(true);
});

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') setMobileNav(false);
  if ((e.key === 'Enter' || e.key === ' ') && e.target.closest?.('.card-morph[data-route]')) {
    e.preventDefault();
    const cardEl = e.target.closest('.card-morph[data-route]');
    navigate(cardEl.dataset.route, { morphSource: captureMorphSource(cardEl) });
  }
});

$('#menu-btn')?.addEventListener('click', () => {
  const open = !$('#mobile-nav')?.classList.contains('open');
  setMobileNav(open);
});
$('#print-btn')?.addEventListener('click', () => {
  if (state.route !== 'memo') {
    navigate('memo', { instant: true });
    requestAnimationFrame(() => setTimeout(() => window.print(), 80));
  } else {
    window.print();
  }
});

window.addEventListener('resize', () => requestAnimationFrame(syncNavIndicator));

initCmdk({
  getData: () => state.data,
  onNavigate: (route, opts) => navigate(route, opts),
  onAsk: q => {
    navigate('questions', { qTab: 'ask' });
    requestAnimationFrame(() => {
      const inp = $('#ask-input');
      if (inp) inp.value = q;
      renderAskAnswer(state.data, q);
    });
  },
});

initTheme();
initScrollAndTilt();
loadData();
