import {
  card,
  kpiCard,
  money2,
  num,
  pageHead,
  pct,
  pp,
} from './formatters.js';
import { BG_VISUALS } from './bg-visuals.js';
import { forecastChart, weeklyLiftChart } from './charts-trends.js';
import { horizontalRankChart } from './charts-ops.js';

export function experimentView(data) {
  const e = data.experiment;
  const g = e.groups;
  const r = e.randomization;
  const m = e.metricStats;
  const totalAssigned = g.free_delivery.assigned + g.control.assigned;
  const zeroOrderPct = Math.round(100 - ((g.free_delivery.conversion + g.control.conversion) / 2) * 100);

  const outcomeLabels = {
    conversion: 'Night conversion',
    frequency: 'Night orders / assigned user',
    aov: 'Purchaser AOV (conditional)',
    margin: 'Variable CM / assigned user',
  };

  const fmtOutcome = (k, v, signed = false) =>
    k === 'conversion'
      ? signed
        ? pp(v * 100, 2)
        : pct(v * 100, 2)
      : k === 'frequency'
        ? `${signed && v > 0 ? '+' : ''}${v.toFixed(4)}`
        : money2(v, signed);

  const outcomeRows = ['conversion', 'frequency', 'aov', 'margin']
    .map(k => {
      const x = m[k];
      const out = r.outcomes[k];
      return `<tr>
        <td><strong>${outcomeLabels[k]}</strong></td>
        <td class="num">${fmtOutcome(k, x.free)}</td>
        <td class="num">${fmtOutcome(k, x.control)}</td>
        <td class="num">${fmtOutcome(k, x.difference, true)}</td>
        <td class="num">${fmtOutcome(k, x.ci95[0], true)} to ${fmtOutcome(k, x.ci95[1], true)}</td>
        <td class="num">${out.pValue.toFixed(3)}</td>
        <td class="num">${out.holmAdjustedP.toFixed(3)}</td>
        <td>${out.holmAdjustedP < 0.05 ? `<span class="pill ${x.difference >= 0 ? 'good' : 'bad'}">Significant</span>` : '<span class="pill">Not sig.</span>'}</td>
      </tr>`;
    })
    .join('');

  return `
    <section class="sec sec-compact fade-in">
      <div class="sec-bg">${BG_VISUALS.predictive}</div>
      <div class="container">
        ${pageHead(
          'experiment',
          `Intention-to-treat (ITT) readout across all ${num(totalAssigned)} randomized users. Pooled lift (${pct(e.lift, 2, true)}) decays to ${pct(e.weekly.at(-1)?.liftPct, 1)} by Week ${e.weekly.length}.`,
          `<button type="button" class="btn primary" data-route="economics-cities">City Break-Even Strategy →</button>`
        )}
        <div class="tldr-bar"><strong>In plain English</strong><span>Free delivery boosted orders in Week 1 (${pct(e.weekly[0]?.liftPct, 1, true)}), faded to ${pct(e.weekly.at(-1)?.liftPct, 1)} by Week ${e.weekly.length}, brought no new buyers, and cut profit per user by one-third.</span></div>
        <div class="ledger-strip">
          ${kpiCard({ label: `Free-delivery (n=${num(g.free_delivery.assigned)})`, value: g.free_delivery.perUser.toFixed(4), comparison: 'Night orders / user', proofQuery: 'Q12' })}
          ${kpiCard({ label: `Control (n=${num(g.control.assigned)})`, value: g.control.perUser.toFixed(4), comparison: 'Night orders / user', proofQuery: 'Q12' })}
          ${kpiCard({ label: 'Variable CM / user gap', value: money2(m.margin.difference), comparison: `Holm p=${r.outcomes.margin.holmAdjustedP.toFixed(3)} (−33%)`, tone: 'neg' })}
          ${kpiCard({ label: 'City balance check', value: `p=${r.cityBalance.pValue.toFixed(4)}`, comparison: `χ²(3)=${r.cityBalance.chiSquare.toFixed(2)} · Balanced`, tone: 'pos' })}
        </div>
      </div>
    </section>

    <section class="sec sec-dark reveal">
      <div class="container">
        ${weeklyLiftChart(e.weekly, r.weeklyNightOrders.interaction, false)}
      </div>
    </section>

    <section class="sec reveal">
      <div class="sec-bg">${BG_VISUALS.risk}</div>
      <div class="container stack">
        ${card(
          'User-level ITT outcomes, 95% confidence intervals & Holm permutation tests',
          `Free n=${num(g.free_delivery.assigned)} · Control n=${num(g.control.assigned)} · 1,999 fixed-seed permutations`,
          `<div class="table-wrap"><table>
            <thead><tr><th>Outcome</th><th class="num">Free</th><th class="num">Control</th><th class="num">Difference</th><th class="num">95% CI</th><th class="num">Perm p</th><th class="num">Holm p</th><th>Sig. 5%</th></tr></thead>
            <tbody>${outcomeRows}</tbody>
          </table></div>`
        )}
        ${card(
          'Method & randomization integrity',
          'Assignment checks, metric definitions, and multiple-testing control',
          `<ul style="margin:0;padding-left:20px;display:grid;gap:8px;font-size:13px">
            <li><strong>Assignment balance:</strong> Split ${((g.free_delivery.assigned / totalAssigned) * 100).toFixed(2)}% vs ${((g.control.assigned / totalAssigned) * 100).toFixed(2)}% (z=${r.allocation.z.toFixed(2)}, p=${r.allocation.pValue.toFixed(3)}); city mix χ²(3)=${r.cityBalance.chiSquare.toFixed(2)} (p=${r.cityBalance.pValue.toFixed(4)}); pre-launch orders difference ${e.balance.preLaunchOrdersPerUserDifference.toFixed(4)} (p=${r.preLaunchOrders.pValue.toFixed(3)}).</li>
            <li><strong>Denominator (ITT):</strong> Every assigned user—including the ~${zeroOrderPct}% with zero night orders—is retained in frequency, conversion, and margin denominators. Purchaser AOV is conditional on buyers.</li>
            <li><strong>Multiple-testing control:</strong> 1,999-iteration Monte Carlo permutation tests with Holm-Bonferroni adjustment across 4 outcomes and 8 weekly looks.</li>
          </ul>`
        )}
      </div>
    </section>`;
}

export function customersView(data) {
  const c = data.customers;
  const repeatRows = (data.repeatCube || [])
    .filter(x => x.band === 'Night' && x.week === 'ALL' && x.group === 'ALL' && x.city !== 'ALL')
    .sort((a, b) => b.activeUsers - a.activeUsers);

  const cityRepeatHtml = repeatRows
    .map(
      r => `<tr>
        <td><strong>${r.city}</strong></td>
        <td class="num">${num(r.activeUsers)}</td>
        <td class="num">${num(r.repeatUsers)}</td>
        <td class="num">${pct((r.repeatUsers / (r.activeUsers || 1)) * 100, 1)}</td>
      </tr>`
    )
    .join('');

  return `
    <section class="sec sec-compact fade-in">
      <div class="sec-bg">${BG_VISUALS.overview}</div>
      <div class="container">
        ${pageHead('customers', 'Aggregated night customer retention and daytime crossover since 28 Sep 2026. Zero customer identifiers exposed.')}
        <div class="ledger-strip">
          ${kpiCard({ label: 'Active night customers', value: num(c.nightActive), comparison: '≥1 delivered night order', proofQuery: 'Q8' })}
          ${kpiCard({ label: 'Night repeat rate', value: pct(c.repeatRate, 2), comparison: `${num(c.repeat)} with ≥2 orders`, tone: 'pos', proofQuery: 'Q8' })}
          ${kpiCard({ label: 'Orders / active night user', value: (c.nightOrders / (c.nightActive || 1)).toFixed(2), comparison: `${num(c.nightOrders)} night orders` })}
          ${kpiCard({ label: 'Daytime crossover rate', value: pct(c.nightUserDay.dayActiveRate, 1), comparison: `${num(c.nightUserDay.dayActiveUsers)} also order by day` })}
        </div>
      </div>
    </section>

    <section class="sec sec-subtle reveal">
      <div class="sec-bg">${BG_VISUALS.results}</div>
      <div class="container stack">
        <div class="split-2">
          ${horizontalRankChart({
            title: 'Bengaluru & Mumbai lead active night customer base',
            subtitle: 'Active night customers by city (launch period · aggregates only)',
            items: repeatRows.map(r => ({
              label: r.city,
              sub: `${num(r.repeatUsers)} repeat`,
              value: r.activeUsers,
              display: `${num(r.activeUsers)} users`,
              color: 'var(--sage)',
            })),
          })}
          ${horizontalRankChart({
            title: 'Repeat-order retention exceeds 84% across all four cities',
            subtitle: 'Share of night customers placing ≥2 night orders (00:00–03:59 IST)',
            items: repeatRows.map(r => {
              const rate = (r.repeatUsers / (r.activeUsers || 1)) * 100;
              return {
                label: r.city,
                sub: `n=${num(r.activeUsers)}`,
                value: rate,
                display: pct(rate, 1),
                color: 'var(--positive)',
              };
            }),
          })}
        </div>
        ${card(
          'Night repeat rate by city (launch period)',
          'Customers with ≥2 delivered night orders / customers with ≥1 delivered night order',
          `<div class="table-wrap"><table>
            <thead><tr><th>City</th><th class="num">Active night customers (n)</th><th class="num">Repeat customers (≥2)</th><th class="num">Repeat rate</th></tr></thead>
            <tbody>${cityRepeatHtml}</tbody>
          </table></div>
          <div class="callout"><strong>Daytime crossover (Bonus):</strong> ${pct(c.nightUserDay.dayActiveRate, 1)} of night buyers also order during daytime, averaging <strong>${c.nightUserDay.dayOrdersPerNightUser.toFixed(2)} day orders/user</strong> vs <strong>${(c.nightUserDay.dayOrdersPerNonNightActive ?? 0).toFixed(2)}</strong> for non-night daytime buyers (${pct(c.nightUserDay.liftVsNonNightActivePct ?? 0, 1, true)}).</div>`
        )}
      </div>
    </section>`;
}

export function forecastView(data) {
  const f = data.forecast;
  const w1 = data.weekly[0]?.night || 0;
  const w8 = data.weekly.at(-1)?.night || 0;
  const dropPct = w1 ? ((w8 - w1) / w1) * 100 : 0;

  return `
    <section class="sec sec-compact fade-in">
      <div class="sec-bg">${BG_VISUALS.predictive}</div>
      <div class="container">
        ${pageHead('forecast', 'Indicative 4-week linear trend projection fitted on Weeks 1–8 observed night demand.')}
        <div class="tldr-bar"><strong>In plain English</strong><span>Night orders dropped ~${Math.abs(Math.round(dropPct))}% from Week 1 (${num(w1)}) to Week ${data.weekly.length} (${num(w8)}); if that pace continues, weekly volume trends toward ~${num(f.at(-1)?.orders)} by Week 12.</span></div>
        <div class="ledger-strip" style="margin-bottom:24px">
          ${kpiCard({ label: 'Week 1 observed night orders', value: num(w1), comparison: 'Launch peak week' })}
          ${kpiCard({ label: 'Week 8 observed night orders', value: num(w8), comparison: `${pct(dropPct, 1)} vs Week 1`, tone: 'neg' })}
          ${kpiCard({ label: 'OLS weekly slope', value: `${f[0]?.slope} / wk`, comparison: '8-week linear trend', tone: 'warn' })}
          ${kpiCard({ label: 'Week 12 projected (indicative)', value: num(f.at(-1)?.orders), comparison: `95% PI: ${num(f.at(-1)?.lower)}–${num(f.at(-1)?.upper)}` })}
        </div>
        ${forecastChart(data.weekly, f)}
      </div>
    </section>`;
}
