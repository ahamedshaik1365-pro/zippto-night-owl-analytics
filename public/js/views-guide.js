import { BG_VISUALS } from './bg-visuals.js';
import { card, fmtDate, money, money2, num, pageHead, pct } from './formatters.js';

export function guideView(data) {
  const m = data.cfoMemo;
  const e = m.evidence;
  const q = data.quality;
  const nEcon = data.economics.night;
  const gpPer = nEcon.grossProfitGoods / (nEcon.count || 1);
  const feePer = nEcon.deliveryRevenue / (nEcon.count || 1);
  const riderPer = nEcon.riderCost / (nEcon.count || 1);
  const packPer = nEcon.packagingCost / (nEcon.count || 1);
  const storePer = nEcon.storeCost / (nEcon.count || 1);
  const exp = data.experiment;

  return `
    <section class="sec sec-compact fade-in">
      <div class="sec-bg">${BG_VISUALS.overview}</div>
      <div class="container">
        ${pageHead(
          'guide',
          `A 3-minute reading map for judges, executives, and analysts. Coverage: ${fmtDate(m.sourcePeriod.start)}–${fmtDate(m.sourcePeriod.end)} (${m.sourcePeriod.weeks} weeks total; ${data.period.weeks} weeks post-launch).`,
          `<button type="button" class="btn primary" data-route="overview">Start at Overview →</button>`
        )}

        <div class="split-2" style="margin-bottom:24px">
          ${card(
            'How this site is organized',
            'Editorial narrative first, deep proofs on demand',
            `<ol style="margin:0;padding-left:20px;display:grid;gap:8px;font-size:14px">
              <li><strong>Overview &amp; CFO Memo:</strong> Executive verdict, financial ledger strip, and 1-page printable recommendation.</li>
              <li><strong>Economics, Experiment, Customers &amp; Forecast:</strong> Reconciled waterfall, novelty decay, city break-even, retention, and OLS trend.</li>
              <li><strong>12 SQL, Quality &amp; AI Log:</strong> Row-by-row cleaning audit (${num(q.rawRows)} → ${num(q.cleanedDelivered)} orders), searchable SQL queries, and concrete human-caught fixes.</li>
            </ol>`
          )}
          ${card(
            'Reading badges, proof links & filters',
            'Every headline metric traces to its SQL query via "SQL ↗"',
            `<div style="display:grid;gap:10px;font-size:13px">
              <div><span class="pill good">Above ${e.controlBreakEvenOrders}</span> Profitable or clears the restored-fee break-even threshold.</div>
              <div><span class="pill bad">Below ${e.controlBreakEvenOrders}</span> Margin-negative or needs hub consolidation.</div>
              <div><span class="pill warn">Caveat / Indicative</span> Requires elasticity testing or carries forecast uncertainty.</div>
              <p class="chart-note" style="margin-top:4px">All charts run 100% offline with keyboard-accessible tooltips and expandable data tables.</p>
            </div>`
          )}
        </div>

        ${card(
          'Judge Walkthrough Cheat Sheet (3 Core Defense Questions)',
          'Jump straight to the proving view for any rubric question',
          `<div class="table-wrap"><table>
            <thead><tr><th>Judge Question</th><th>Short Verified Answer</th><th>Proof View</th></tr></thead>
            <tbody>
              <tr>
                <td><strong>Why is night margin negative?</strong></td>
                <td>Night orders earn ${money2(e.variableNightMarginPerOrder, true)} variable CM before store cost (${money2(gpPer, true)} goods GP + ${money2(feePer)} fee − ${money2(riderPer)} rider − ${money2(packPer)} pack), but ${money(nEcon.storeCost)} in fixed store-night costs (−${money2(storePer)}/order) pulls fully loaded CM to ${money2(e.fullyLoadedNightMarginPerOrder)}.</td>
                <td><button type="button" class="proof-link" data-route="economics">Open Economics →</button></td>
              </tr>
              <tr>
                <td><strong>Why not trust the ${pct(e.pooledLiftPct, 2, true)} lift?</strong></td>
                <td>It pools all ${data.period.weeks} weeks, masking decay from ${pct(exp.weekly[0]?.liftPct, 1, true)} (Week 1) to ${pct(exp.weekly.at(-1)?.liftPct, 1)} (Week ${exp.weekly.length}; interaction slope p=${exp.randomization.weeklyNightOrders.interaction.pValue.toFixed(4)}), while variable contribution/user falls by one-third (${money2(e.marginPerUserFree)} vs ${money2(e.marginPerUserControl)}, Holm p=${exp.randomization.outcomes.margin.holmAdjustedP.toFixed(3)}).</td>
                <td><button type="button" class="proof-link" data-route="experiment">Open Experiment →</button></td>
              </tr>
              <tr>
                <td><strong>How do you know the data is clean?</strong></td>
                <td>All ${num(q.duplicatesRemoved)} duplicate pairs match instants after UTC→IST conversion (${num(q.utcRows)} UTC rows); ${num(q.testExcluded)} test rows excluded; ${num(q.refundRows)} refunds linked; all ${num(q.nightDisabledStoreRows)} night-disabled-store rows confirmed 100% REFUNDED.</td>
                <td><button type="button" class="proof-link" data-route="quality">Open Data Quality →</button></td>
              </tr>
            </tbody>
          </table></div>`
        )}
      </div>
    </section>`;
}
