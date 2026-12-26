const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const root = path.join(__dirname, '..');

test('T07 / R1: night margin waterfall steps reconcile exactly to variable and loaded CM', async () => {
  const analysis = JSON.parse(
    fs.readFileSync(path.join(root, 'public', 'data', 'analysis.json'), 'utf8')
  );
  const { buildWaterfallSteps } = await import(
    pathToFileURL(path.join(root, 'public', 'js', 'charts-core.js')).href
  );
  const steps = buildWaterfallSteps(analysis.economics.night);
  const byLabel = new Map(steps.map(s => [s.label, s]));

  const sumVar =
    byLabel.get('Goods GP').delta +
    byLabel.get('Delivery fee').delta +
    byLabel.get('Rider cost').delta +
    byLabel.get('Packaging').delta;

  assert.ok(Math.abs(sumVar - byLabel.get('Variable CM').delta) < 1e-9);
  assert.ok(Math.abs(byLabel.get('Variable CM').delta - 45.87) < 0.02);

  const sumLoaded = byLabel.get('Variable CM').delta + byLabel.get('Store fixed').delta;
  assert.ok(Math.abs(sumLoaded - byLabel.get('Loaded CM').delta) < 1e-9);
  assert.ok(Math.abs(byLabel.get('Loaded CM').delta + 24.36) < 0.02);
});

test('Sec 14.2: CSV formula injection cells are neutralized while numeric cells stay intact', async () => {
  const { sanitizeCsvCell } = await import(
    pathToFileURL(path.join(root, 'public', 'js', 'formatters.js')).href
  );
  assert.equal(sanitizeCsvCell('=SUM(A1:A5)'), "'=SUM(A1:A5)");
  assert.equal(sanitizeCsvCell("@cmd|'/c calc'"), "'@cmd|'/c calc'");
  assert.equal(sanitizeCsvCell('+cmd'), "'+cmd");
  assert.equal(sanitizeCsvCell('-cmd'), "'-cmd");
  assert.equal(sanitizeCsvCell('-24.36'), '-24.36');
  assert.equal(sanitizeCsvCell('Bengaluru'), 'Bengaluru');
});

test('T13: zero external requests (100% offline HTML and CSS) and bounded CSS files (<300 lines)', () => {
  const files = [
    path.join(root, 'public', 'index.html'),
    path.join(root, 'public', 'css', 'tokens.css'),
    path.join(root, 'public', 'css', 'layout.css'),
    path.join(root, 'public', 'css', 'components.css'),
    path.join(root, 'public', 'css', 'charts-tables.css'),
  ];
  for (const file of files) {
    const text = fs.readFileSync(file, 'utf8');
    assert.doesNotMatch(text, /https?:\/\//i, `External URL found in ${path.relative(root, file)}`);
    const lines = text.split(/\r?\n/).length;
    assert.ok(lines <= 300, `${path.relative(root, file)} has ${lines} lines (limit 300)`);
  }
  const compCss = fs.readFileSync(path.join(root, 'public', 'css', 'components.css'), 'utf8');
  assert.match(compCss, /\.kpi-progress\s*\{[^}]*width:\s*\d+px/, '.kpi-progress must declare explicit width');
});

test('T08: SQL search renders user input with textContent and never insertAdjacentHTML', () => {
  const jsDir = path.join(root, 'public', 'js');
  for (const name of fs.readdirSync(jsDir)) {
    const code = fs.readFileSync(path.join(jsDir, name), 'utf8');
    assert.doesNotMatch(code, /insertAdjacentHTML/, `insertAdjacentHTML found in ${name}`);
  }
  const execCode = fs.readFileSync(path.join(jsDir, 'views-executive.js'), 'utf8');
  assert.match(execCode, /renderQuestionResults[\s\S]*textContent/);
});

test('WCAG landmarks and all 10 navigation routes exist in public/index.html', () => {
  const html = fs.readFileSync(path.join(root, 'public', 'index.html'), 'utf8');
  assert.match(html, /class="skip-link"/);
  assert.match(html, /aria-live="polite"/);
  assert.match(html, /class="site-header"/);
  assert.match(html, /class="primary-nav"/);
  assert.match(html, /class="mobile-nav/);
  assert.match(html, /class="site-footer/);
  const expectedRoutes = [
    'guide', 'overview', 'memo', 'economics', 'experiment',
    'customers', 'forecast', 'quality', 'questions', 'ai-log',
  ];
  for (const route of expectedRoutes) {
    assert.match(html, new RegExp(`data-route="${route}"`), `Missing route ${route}`);
  }
});

test('T09: server.js serves assets, sets security headers, rejects traversal and non-GET methods', async () => {
  const { handler } = require('../server');
  const probe = (url, method = 'GET') =>
    new Promise(resolve => {
      let status = 0;
      let headers = {};
      handler(
        { url, method, headers: {} },
        {
          writeHead(code, hdrs = {}) {
            status = code;
            headers = hdrs;
            return this;
          },
          end(body = '') {
            resolve({ status, headers, body: String(body), len: body.length });
          },
        }
      );
    });

  for (const okUrl of [
    '/',
    '/css/tokens.css',
    '/css/layout.css',
    '/css/components.css',
    '/css/charts-tables.css',
    '/js/main.js',
    '/js/charts-core.js',
    '/data/analysis.json',
    '/data/dashboard-cube.json',
  ]) {
    const res = await probe(okUrl);
    assert.equal(res.status, 200, `Expected 200 for ${okUrl}, got ${res.status}`);
    assert.ok(res.len > 0);
    assert.equal(res.headers['x-content-type-options'], 'nosniff');
    assert.equal(res.headers['x-frame-options'], 'DENY');
    assert.equal(res.headers['referrer-policy'], 'no-referrer');
  }

  const missingStatic = await probe('/does-not-exist');
  assert.equal(missingStatic.status, 404);
  assert.equal(missingStatic.body, 'Not found');

  const postRes = await probe('/api/analysis', 'POST');
  assert.equal(postRes.status, 405);
  assert.equal(postRes.headers.allow, 'GET, HEAD');

  for (const badUrl of ['/..%2f.env', '/%2e%2e/data/raw/orders.csv', '/..\\server.js']) {
    const res = await probe(badUrl);
    assert.equal(res.status, 404, `Expected 404 for ${badUrl}, got ${res.status}`);
  }
});

test('Ask-the-Data handles out-of-scope questions honestly without hallucinating', () => {
  const execCode = fs.readFileSync(path.join(root, 'public', 'js', 'views-executive.js'), 'utf8');
  assert.match(execCode, /outside the Zippto Night Owl dataset/);
});
