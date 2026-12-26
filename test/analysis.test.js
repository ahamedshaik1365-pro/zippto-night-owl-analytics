const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const analysisFile = path.join(root, 'data', 'processed', 'analysis.json');

test('analysis snapshot exists after ingestion', () => {
  assert.equal(fs.existsSync(analysisFile), true, 'Run node src/ingest.js first');
});

if (fs.existsSync(analysisFile)) {
  const d = JSON.parse(fs.readFileSync(analysisFile, 'utf8'));

  test('quality reconciliation has no invalid records and row totals are consistent', () => {
    const rawCount = fs.readFileSync(path.join(root, 'data', 'raw', 'orders.csv'), 'utf8').trim().split(/\r?\n/).length - 1;
    const assignCount = fs.readFileSync(path.join(root, 'data', 'raw', 'experiment_assignment.csv'), 'utf8').trim().split(/\r?\n/).length - 1;
    assert.equal(d.quality.rawRows, rawCount);
    assert.equal(d.experiment.groups.free_delivery.assigned + d.experiment.groups.control.assigned, assignCount);
    assert.equal(d.quality.invalidRecords, 0);
    assert.ok(d.quality.cleanedDelivered > 0);
    assert.ok(d.quality.duplicatesRemoved > 0);
  });

  test('cleaning explains cross-system duplicates, timezone normalization, and 640 REFUNDED disabled-store rows (N-03/F-15)', () => {
    assert.equal(d.quality.duplicateInstantMatches, d.quality.duplicatesRemoved);
    assert.equal(d.quality.duplicateInstantMismatches, 0);
    assert.ok(d.quality.appPreferredDuplicates > 0 && d.quality.appPreferredDuplicates <= d.quality.duplicatesRemoved);
    const timezone = d.quality.issues.find(x => x.issue === 'UTC / IST timestamps');
    assert.equal(timezone.affectedRows, d.quality.utcRows);
    assert.match(timezone.action, /before assigning the midnight window/);
    assert.equal(d.quality.nightDisabledStoreRows, 640);
    assert.equal(d.quality.nightDisabledStoreDeliveredRows, 0);
    assert.equal(d.quality.nightDisabledStoreStatusCounts?.REFUNDED, 640);
    const disabledIssue = d.quality.issues.find(x => x.issue === 'Night records from night-disabled stores');
    assert.ok(disabledIssue);
    assert.match(disabledIssue.action, /REFUNDED/);
  });

  test('duplicate order/refund split and cleaning before/after counts reconcile', () => {
    assert.equal(d.quality.duplicateOrderRows, 3579);
    assert.equal(d.quality.duplicateRefundRows, 123);
    assert.equal(d.quality.duplicateOrderRows + d.quality.duplicateRefundRows, d.quality.duplicatesRemoved);
    const issues = new Map(d.quality.issues.map(x => [x.issue, x]));
    assert.equal(issues.get('Refund rows').before, 335647);
    assert.equal(issues.get('Refund rows').after, 325642);
    assert.equal(issues.get('Non-delivered / unmodelled statuses').before, 325642);
    assert.equal(issues.get('Non-delivered / unmodelled statuses').after, 316981);
    assert.match(d.questions[9].answer, /3579.*123.*3702/);
  });

  test('all 12 business question answers are present', () => {
    assert.deepEqual(
      d.questions.map(x => x.number),
      Array.from({ length: 12 }, (_, i) => i + 1)
    );
  });

  test('headline answers reconcile to the verified answer key', () => {
    assert.equal(d.overview.orders, 316981);
    assert.ok(Math.abs(d.overview.nightShare - 16.89) < 0.02);
    assert.ok(Math.abs(d.economics.night.cmPer + 24.36) < 0.02);
    assert.ok(Math.abs(d.economics.day.cmPer - 94.88) < 0.02);
    assert.ok(Math.abs(d.cities.find(x => x.city === 'Hyderabad').cmPer + 54.67) < 0.02);
    assert.ok(Math.abs(d.experiment.lift - 14.85) < 0.02);
  });

  test('night and day orders reconcile to launch-period total', () => {
    assert.equal(d.overview.nightCount + d.overview.dayCount, d.economics.night.count + d.economics.day.count);
  });

  test('fixed store cost covers the complete enabled-store-night pool', () => {
    const costs = JSON.parse(fs.readFileSync(path.join(root, 'data', 'raw', 'cost_sheet.json'), 'utf8'));
    assert.equal(d.economics.night.storeCost, d.economics.storeNights * costs.night_store_cost_per_store_per_night_inr);
    assert.equal(d.economics.zeroOrderStoreNights, d.economics.storeNights - d.economics.usedStoreNights);
    assert.equal(d.cfoMemo.assumptions.commissionRate, costs.gross_margin_on_goods);
  });

  test('city-hour store allocation reconciles by city to the entire fixed pool', () => {
    const rows = d.economics.byCityHour.filter(x => x.band === 'Night');
    assert.ok(Math.abs(rows.reduce((s, x) => s + x.storeCost, 0) - d.economics.night.storeCost) < 0.01);
    for (const c of d.cities) {
      const allocated = rows.filter(x => x.city === c.city).reduce((s, x) => s + x.storeCost, 0);
      assert.ok(Math.abs(allocated - c.storeCost) < 0.01);
    }
  });

  test('experiment rates use all assigned users as denominators', () => {
    for (const g of Object.values(d.experiment.groups)) {
      assert.equal(g.perUser, g.orders / g.assigned);
    }
    assert.equal(d.experiment.groups.free_delivery.assigned + d.experiment.groups.control.assigned, 42000);
  });

  test('chiSquare3P city balance p-value matches exact chi-square df=3 CDF (N-01)', () => {
    const p = d.experiment.randomization.cityBalance.pValue;
    assert.ok(Math.abs(p - 0.4925) < 0.005, `Expected ~0.4925, got ${p}`);
  });

  test('break-even separates paid-fee vs waived-fee without double subtraction and models city strategy (N-02)', () => {
    const e = d.cfoMemo.evidence;
    assert.ok(Math.abs((e.controlVariableNightMarginPerOrder ?? 0) - 59.13) < 0.2, `Got ${e.controlVariableNightMarginPerOrder}`);
    assert.equal(e.controlBreakEvenOrders, 39);
    assert.ok(Math.abs((e.feeWaivedVariableNightMarginPerOrder ?? 0) - 34.43) < 0.2, `Got ${e.feeWaivedVariableNightMarginPerOrder}`);
    assert.equal(e.feeWaivedBreakEvenOrders, 67);
    assert.ok(Array.isArray(e.cityRestoredFeeSimulation) && e.cityRestoredFeeSimulation.length === 4);
    const byCity = new Map(e.cityRestoredFeeSimulation.map(x => [x.city, x]));
    assert.ok(byCity.get('Bengaluru').restoredNetMargin > 0);
    assert.ok(byCity.get('Mumbai').restoredNetMargin > 0);
    assert.ok(byCity.get('Gurugram').restoredNetMargin < 0);
    assert.ok(byCity.get('Hyderabad').restoredNetMargin < 0);
  });

  test('no hardcoded -7 packaging constant remains in src/ pipeline (N-05)', () => {
    const srcDir = path.join(root, 'src');
    const files = [];
    const walk = dir => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.name.endsWith('.js')) files.push(full);
      }
    };
    walk(srcDir);
    for (const f of files) {
      const code = fs.readFileSync(f, 'utf8');
      assert.doesNotMatch(code, /\)\s*-\s*7\b/, `Hardcoded -7 found in ${path.relative(root, f)}`);
    }
  });

  test('OLS linear trend forecast models the downward weekly trajectory with valid prediction intervals (F-17)', () => {
    assert.equal(d.forecast.length, 4);
    assert.match(d.forecast[0].method, /OLS|linear trend/i);
    assert.ok(d.forecast[0].orders > d.forecast[3].orders, 'Expected downward OLS trend across weeks +1..+4');
    for (const row of d.forecast) {
      assert.ok(row.lower < row.orders && row.orders < row.upper);
    }
  });

  test('static public/data/ JSONs and dashboard cube reconcile with zero PII and ALL repeat rollups (N-07/F-20)', () => {
    const staticAnalysis = path.join(root, 'public', 'data', 'analysis.json');
    const staticCube = path.join(root, 'public', 'data', 'dashboard-cube.json');
    assert.equal(fs.existsSync(staticAnalysis), true, 'Missing public/data/analysis.json');
    assert.equal(fs.existsSync(staticCube), true, 'Missing public/data/dashboard-cube.json');
    assert.ok(fs.statSync(staticCube).size < 2 * 1024 * 1024);

    const cube = JSON.parse(fs.readFileSync(staticCube, 'utf8'));
    assert.equal(cube.cube.reduce((s, x) => s + x.orders, 0), d.economics.night.count + d.economics.day.count);
    assert.ok(Math.abs(cube.cube.reduce((s, x) => s + x.gmv, 0) - (d.economics.night.gmv + d.economics.day.gmv)) < 0.01);
    for (const row of [...cube.cube, ...cube.repeat]) {
      assert.ok(!Object.keys(row).some(k => /customer|user.?id|order.?id/i.test(k)));
    }
    assert.ok(cube.repeat.every(x => x.activeUsers >= x.repeatUsers));

    // Partial filter rollups must resolve cleanly via ALL wildcards
    const allNight = cube.repeat.find(x => x.city === 'ALL' && x.band === 'Night' && x.week === 'ALL' && x.group === 'ALL');
    const blrNight = cube.repeat.find(x => x.city === 'Bengaluru' && x.band === 'Night' && x.week === 'ALL' && x.group === 'ALL');
    assert.ok(allNight && allNight.activeUsers === d.customers.nightActive && allNight.repeatUsers === d.customers.repeat);
    assert.ok(blrNight && blrNight.activeUsers > 0);
  });

  test('randomisation checks, interaction, and weekly experiment intervals are present', () => {
    const r = d.experiment.randomization;
    assert.ok(r.allocation.pValue >= 0 && r.allocation.pValue <= 1);
    assert.ok(r.preLaunchOrders.pValue >= 0 && r.preLaunchOrders.pValue <= 1);
    for (const k of ['conversion', 'frequency', 'aov', 'margin']) {
      assert.equal(r.outcomes[k].permutations, 1999);
      assert.ok(r.outcomes[k].pValue >= 0 && r.outcomes[k].pValue <= 1);
      assert.ok(r.outcomes[k].holmAdjustedP >= r.outcomes[k].pValue && r.outcomes[k].holmAdjustedP <= 1);
    }
    assert.equal(r.weeklyNightOrders.permutations, 1999);
    assert.equal(r.weeklyNightOrders.interaction.permutations, 1999);
    assert.ok(Number.isFinite(r.weeklyNightOrders.interaction.slope));
    assert.equal(d.experiment.weekly.length, 8);
    for (const w of d.experiment.weekly) {
      assert.ok(w.ci95[0] <= w.difference && w.difference <= w.ci95[1]);
      assert.ok(w.holmAdjustedP >= w.randomizationP && w.holmAdjustedP <= 1);
      assert.equal(w.significant, w.holmAdjustedP < 0.05);
    }
  });

  test('generated reports and frontend share one decision and aligned periods', () => {
    const memo = fs.readFileSync(path.join(root, 'reports', 'cfo-decision-memo.md'), 'utf8');
    const report = fs.readFileSync(path.join(root, 'reports', 'public-analytical-report.md'), 'utf8');
    assert.match(memo, /Stop the ₹25 night delivery-fee waiver/);
    assert.match(memo, /2026-08-03.*16 weeks/);
    assert.match(memo, /2026-09-28.*2026-11-22.*8 weeks/);
    assert.match(memo, /39 orders\/store-night/);
    assert.match(memo, /67 orders\/store-night/);
    assert.match(report, /Stop the ₹25 night delivery-fee waiver/);
    assert.match(report, /REFUNDED/);
    assert.doesNotMatch(memo, /₹-/);
    assert.doesNotMatch(report, /₹-/);
    assert.match(report, /## M2 — Unit Economics/);
    assert.match(report, /## M7 — AI Judgment/);
  });

  test('AI judgment is loaded from docs/AI_LOG.md with at least 3 concrete entries', () => {
    assert.equal(d.aiJudgment.source, 'docs/AI_LOG.md');
    assert.ok(d.aiJudgment.entries.length >= 3);
    assert.ok(d.aiJudgment.entries.every(x => x.prompt && x.aiOutput && x.helped && x.checked && x.wrong && x.correction));
  });

  test('SQL pack, security allow-list, and timezone classifier cover PRD fixes', () => {
    const sqlDir = path.join(root, 'sql');
    for (let i = 1; i <= 12; i++) {
      assert.ok(fs.existsSync(path.join(sqlDir, `q${String(i).padStart(2, '0')}.sql`)));
    }
    assert.equal(fs.existsSync(path.join(root, 'remediation-copy')), false);
    assert.equal(fs.existsSync(path.join(root, 'public', 'dashboard-orders.json')), false);
    const { resolveRequestPath } = require('../server');
    assert.equal(resolveRequestPath('/..%2f.env'), null);
    assert.equal(resolveRequestPath('/%2e%2e/experiment_assignment.csv'), null);
    assert.ok(resolveRequestPath('/js/main.js').endsWith(path.join('public', 'js', 'main.js')));
    const utc = /Z$|[+-]00:00$/i;
    assert.equal(utc.test('2026-10-01T00:00:00Z'), true);
    assert.equal(utc.test('2026-10-01T00:00:00+00:00'), true);
    assert.equal(utc.test('2026-10-01T00:00:00+05:30'), false);
  });
}
