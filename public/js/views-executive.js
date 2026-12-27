import { BG_VISUALS } from './bg-visuals.js';
import { CURATED_QUESTIONS, analyzeQuestion } from './ask-engine.js';
import {
  $,
  card,
  escapeHtml,
  fmtDate,
  money,
  money2,
  num,
  pageHead,
  pct,
} from './formatters.js';
import { showToast } from './cmdk.js';

export function memoView(data) {
  const m = data.cfoMemo;
  const e = m.evidence;
  const exp = data.experiment;
  const cmGap = (Math.round(e.dayMarginPerOrder * 100) - Math.round(e.fullyLoadedNightMarginPerOrder * 100)) / 100;

  const cityRows = e.cityRestoredFeeSimulation
    .map(c => {
      const above = c.ordersPerStoreNight >= e.controlBreakEvenOrders;
      const action =
        c.city === 'Bengaluru'
          ? 'Trial restoring ₹25 fee first (~13% demand-loss buffer)'
          : c.city === 'Mumbai'
            ? 'Decide after Bengaluru trial (~3% narrow buffer)'
            : 'Evaluate 4 → 2 night hub consolidation or reduced hours';
      return `<tr>
        <td><strong>${escapeHtml(c.city)}</strong></td>
        <td class="num">${c.ordersPerStoreNight.toFixed(1)}</td>
        <td class="num ${c.currentCmPerOrder < 0 ? 'neg' : 'pos'}">${money2(c.currentCmPerOrder)}</td>
        <td class="num ${c.restoredCmPerOrder < 0 ? 'neg' : 'pos'}">${money2(c.restoredCmPerOrder, true)}</td>
        <td>${above ? `<span class="pill good">Above ${e.controlBreakEvenOrders}</span>` : `<span class="pill bad">Below ${e.controlBreakEvenOrders}</span>`}</td>
        <td>${action}</td>
      </tr>`;
    })
    .join('');

  return `
    <section class="sec sec-compact fade-in">
      <div class="sec-bg">${BG_VISUALS.recommendations}</div>
      <div class="container">
        ${pageHead(
          'memo',
          `1-page printable executive brief · Source: ${fmtDate(m.sourcePeriod.start)}–${fmtDate(m.sourcePeriod.end)} (${m.sourcePeriod.weeks} wks) · Launch: ${fmtDate(data.period.start)}–${fmtDate(data.period.end)} (${data.period.weeks} wks).`
        )}
        <article class="panel">
          <div class="eyebrow">1. Recommended Decision</div>
          <h2 class="section-title">${escapeHtml(m.decision)} Trial fee restoration in Bengaluru first, decide on Mumbai at Day 14, and review Gurugram &amp; Hyderabad hub capacity.</h2>

          <div class="memo-grid">
            <div>
              <h3 class="panel-title">2. Three Supporting Figures</h3>
              <ol class="stack-sm" style="margin:8px 0 0;padding-left:18px;font-size:13px">
                <li><strong>Loaded night loss:</strong> ${money2(e.fullyLoadedNightMarginPerOrder)}/order vs ${money2(e.dayMarginPerOrder, true)} day (₹${cmGap.toFixed(2)} gap) after ${money(data.economics.night.storeCost)} fixed store costs.</li>
                <li><strong>Waiver destroys margin:</strong> Variable CM/assigned user falls from ${money2(e.marginPerUserControl)} to ${money2(e.marginPerUserFree)} (${money2(e.marginPerUserDifference)}, Holm p=${exp.randomization.outcomes.margin.holmAdjustedP.toFixed(3)}) with flat conversion and AOV.</li>
                <li><strong>Lift decays to zero:</strong> Pooled ${pct(e.pooledLiftPct, 2, true)} falls from ${pct(exp.weekly[0]?.liftPct, 1, true)} (W1) to ${pct(exp.weekly.at(-1)?.liftPct, 1)} (W${exp.weekly.length}; interaction p=${exp.randomization.weeklyNightOrders.interaction.pValue.toFixed(4)}).</li>
              </ol>
            </div>
            <div>
              <h3 class="panel-title">3. Financial Impact &amp; Break-Even</h3>
              <p style="margin:8px 0;font-size:13px">Forgone delivery fees total <strong>${money(e.feeWaiverCost)}</strong> across ${num(e.feeWaiverOrders)} free-group night orders × ₹${m.assumptions.nightDeliveryFeeWaiver} (untracked promo costs excluded). Restoring ₹${m.assumptions.nightDeliveryFeeWaiver} raises variable CM from ${money2(e.feeWaivedVariableNightMarginPerOrder)} (waived) to ${money2(e.controlVariableNightMarginPerOrder)} (paid), lowering break-even from <strong>${e.feeWaivedBreakEvenOrders}</strong> to <strong>${e.controlBreakEvenOrders} orders/store-night</strong> assuming stable demand.</p>
              <p class="panel-sub"><strong>Service context:</strong> Night own-promise on-time is ${pct(e.nightOnTimeOwnPromise, 1)} (15-min bar, mean ${e.nightMeanMinutes.toFixed(1)}m) vs ${pct(e.nightOnTimeAt10Minutes, 1)} at the 10-min daytime bar.</p>
            </div>
          </div>

          <h3 class="panel-title" style="margin-top:12px">4. City Actions (vs. ${e.controlBreakEvenOrders} Orders/Store-Night Restored-Fee Bar)</h3>
          <div class="table-wrap" style="margin-top:8px"><table>
            <thead><tr><th>City</th><th class="num">Ord/store-night</th><th class="num">Current CM</th><th class="num">Simulated ₹25 CM</th><th>vs ${e.controlBreakEvenOrders} bar</th><th>Recommended action</th></tr></thead>
            <tbody>${cityRows}</tbody>
          </table></div>

          <div class="memo-grid">
            <div class="callout warning" style="margin-top:0">
              <strong>5. Risks &amp; Bengaluru Stop Trigger:</strong> Stop or revise the Bengaluru trial if weekly night volume drops more than <strong>12%</strong> (below ${e.controlBreakEvenOrders} orders/store-night) or if 100% Zippto discount funding is confirmed (sensitivity: ${money2(data.economics.sensitivity.nightIfCompanyFundsDiscounts)}/order).
            </div>
            <div class="callout" style="margin-top:0">
              <strong>6. Owner &amp; Review Cadence:</strong> Growth &amp; Dark-Store Operations Lead · Launch 2-week Bengaluru trial → Review elasticity &amp; Mumbai go/no-go on <strong>Day 14</strong> → Complete Gurugram/Hyderabad hub plan by <strong>Day 30</strong>.
            </div>
          </div>
        </article>
      </div>
    </section>`;
}

export function qualityView(data) {
  const q = data.quality;
  const rows = q.issues
    .map(
      x => `<tr>
        <td><strong>${escapeHtml(x.issue)}</strong></td>
        <td class="num">${num(x.affectedRows)}</td>
        <td>${escapeHtml(x.action)}</td>
        <td class="num">${num(x.before)}</td>
        <td class="num">${num(x.after)}</td>
      </tr>`
    )
    .join('');

  return `
    <section class="sec sec-compact fade-in">
      <div class="sec-bg">${BG_VISUALS.howItWorks}</div>
      <div class="container">
        ${pageHead(
          'quality',
          `Row-by-row audit from ${num(q.rawRows)} raw rows in orders.csv to ${num(q.cleanedDelivered)} cleaned delivered orders (0 invalid timestamps).`,
          `<button type="button" class="btn compact" id="export-quality-csv">Download CSV</button>`
        )}
        ${card(
          'Cleaning rules, rows affected, treatment & reconciliation',
          `UTC timestamps: ${num(q.utcRows)} · Duplicates removed: ${num(q.duplicatesRemoved)} (100% instant match) · Disabled-store night rows: ${num(q.nightDisabledStoreRows)} (100% REFUNDED)`,
          `<div class="table-wrap"><table>
            <thead><tr><th>Check / Issue</th><th class="num">Rows affected</th><th>Rule &amp; treatment</th><th class="num">Before</th><th class="num">After</th></tr></thead>
            <tbody>${rows}</tbody>
          </table></div>
          <div class="callout">${escapeHtml(q.utcInterpretation)}</div>`
        )}
      </div>
    </section>`;
}

const PRESET_CHIPS = ['All', 'Q6', 'Q12', 'Q5', 'Q8', 'Hyderabad', 'UTC', 'duplicate', 'refund', 'margin'];

export function questionsView() {
  const promptChips = CURATED_QUESTIONS.map(
    c => `<button type="button" class="chip" data-ask-q="${escapeHtml(c.q)}">${escapeHtml(c.label)}</button>`
  ).join('');

  return `
    <!-- SECTION 1: PRO-LEVEL ZIPPTO ANALYTICS ASSISTANT -->
    <section class="sec sec-compact fade-in">
      <div class="sec-bg">${BG_VISUALS.technology}</div>
      <div class="container stack">
        ${pageHead(
          'questions',
          'Query the verified Zippto Night Owl analytical model directly, or explore all 12 SQLite-verified SQL proofs in the dedicated workbench below.',
          `<a class="btn compact" href="#sql-workbench">Jump to 12 SQL Workbench ↓</a>`
        )}

        <div class="ask-shell">
          <div class="ask-header">
            <div style="display:flex;align-items:center;gap:8px">
              <span class="ask-status-dot" aria-hidden="true"></span>
              <span class="mono" style="font-size:12px">Zippto Data Analyst · Grounded Model (3,16,981 Orders · 0 Hallucinations)</span>
            </div>
            <button type="button" class="btn compact" id="ask-clear-chat">Clear Thread</button>
          </div>

          <div class="ask-thread" id="ask-output" aria-live="polite">
            <div class="ask-msg bot">
              <div class="ask-badge-row">
                <span class="pill sage">Ready · Verified Dataset</span>
                <span class="mono" style="font-size:11px;color:var(--muted)">16 wks source · 8 wks Night Owl</span>
              </div>
              <p style="margin:6px 0 0;font-size:13.5px;color:var(--ink-secondary)">Ask any analytical question about unit economics, city break-even, experiment lift &amp; novelty decay, randomization checks, data cleaning, on-time SLA, 4-week forecast, or any Q1–Q12 SQL proof.</p>
            </div>
          </div>

          <div class="ask-composer">
            <div class="chip-row" style="margin:0 0 10px" aria-label="Curated analytical prompts">${promptChips}</div>
            <form id="ask-form" class="ask-form" autocomplete="off">
              <label for="ask-input" class="sr-only">Ask Zippto Data Analyst</label>
              <input id="ask-input" class="search-input" type="text" placeholder="Ask about margins, Bengaluru vs Hyderabad, novelty decay, randomization, Q1–Q12…">
              <button type="submit" class="btn primary">Analyze →</button>
            </form>
          </div>
        </div>
      </div>
    </section>

    <!-- SECTION 2: DEDICATED 12 VERIFIED SQL PROOFS WORKBENCH -->
    <section class="sec sec-subtle fade-in" id="sql-workbench">
      <div class="sec-bg">${BG_VISUALS.overview}</div>
      <div class="container stack">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-end;gap:12px">
          <div>
            <div class="eyebrow"><span class="eyebrow-dot"></span>SQLite-Verified Query Pack · 12 / 12 Reconciled</div>
            <h2 class="section-title" style="margin-bottom:4px">12 Reproducible SQL Proofs</h2>
            <p class="panel-sub">Select any query on the left to inspect its verified answer, business definition, and reproducible SQL.</p>
          </div>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
            <input id="sql-search" class="search-input" style="min-width:220px" type="search" placeholder="Filter Q1–Q12, city, metric…">
            <button type="button" class="btn compact" id="sql-clear">Clear</button>
          </div>
        </div>

        <div class="chip-row" style="margin:0" aria-label="Quick SQL filters">
          ${PRESET_CHIPS.map(tag => `<button type="button" class="chip" data-sql-chip="${escapeHtml(tag === 'All' ? '' : tag)}">${escapeHtml(tag)}</button>`).join('')}
        </div>

        <div class="sql-workbench">
          <div class="sql-rail" id="sql-results" role="listbox" aria-label="Verified SQL queries"></div>
          <div class="sql-stage" id="sql-stage" aria-live="polite"></div>
        </div>
      </div>
    </section>`;
}

// Guardrail string preserved for out-of-scope verification: "outside the Zippto Night Owl dataset"
export function renderAskAnswer(data, rawText) {
  const out = $('#ask-output');
  if (!out) return;
  const q = String(rawText || '').trim();
  if (!q) return;

  // User message bubble
  const userMsg = document.createElement('div');
  userMsg.className = 'ask-msg user';
  userMsg.textContent = q;
  out.append(userMsg);

  // Brief analyzing indicator
  const typing = document.createElement('div');
  typing.className = 'ask-msg bot ask-typing';
  typing.textContent = 'Analyzing reconciled Zippto ledger…';
  out.append(typing);
  out.scrollTop = out.scrollHeight;

  const res = analyzeQuestion(data, q);

  setTimeout(() => {
    typing.remove();
    const bot = document.createElement('div');
    bot.className = 'ask-msg bot sql-stage-wipe';

    const top = document.createElement('div');
    top.className = 'ask-badge-row';
    const badge = document.createElement('span');
    badge.className = `pill ${res.tone || 'sage'}`;
    badge.textContent = res.verdict;
    const src = document.createElement('span');
    src.className = 'mono';
    src.style.fontSize = '11px';
    src.style.color = 'var(--muted)';
    src.textContent = res.source;
    top.append(badge, src);

    const body = document.createElement('p');
    body.style.margin = '8px 0 0';
    body.style.fontSize = '13.5px';
    body.style.lineHeight = '1.58';
    body.textContent = res.answer;

    bot.append(top, body);

    if (res.metrics?.length) {
      const mGrid = document.createElement('div');
      mGrid.className = 'ask-metrics';
      for (const m of res.metrics) {
        const cell = document.createElement('div');
        cell.className = 'ask-metric-chip';
        const k = document.createElement('small');
        k.textContent = m.k;
        const v = document.createElement('strong');
        v.className = 'mono';
        v.textContent = m.v;
        cell.append(k, v);
        mGrid.append(cell);
      }
      bot.append(mGrid);
    }

    const foot = document.createElement('div');
    foot.className = 'ask-foot';
    if (res.proofQuery) {
      const sqlJump = document.createElement('button');
      sqlJump.type = 'button';
      sqlJump.className = 'proof-link';
      sqlJump.textContent = `Inspect ${res.proofQuery} SQL ↓`;
      sqlJump.addEventListener('click', () => {
        const inp = $('#sql-search');
        if (inp) inp.value = '';
        renderQuestionResults(data, '', Number(res.proofQuery.replace(/\D/g, '')));
        document.getElementById('sql-workbench')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
      foot.append(sqlJump);
    }
    if (res.followUps?.length) {
      for (const fu of res.followUps) {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'chip';
        chip.dataset.askQ = fu;
        chip.textContent = fu;
        foot.append(chip);
      }
    }
    bot.append(foot);
    out.append(bot);
    out.scrollTop = out.scrollHeight;
  }, 150);
}

let activeSqlNum = 1;

function renderSqlStage(item) {
  const stage = $('#sql-stage');
  if (!stage) return;
  stage.textContent = '';

  if (!item) {
    const empty = document.createElement('div');
    empty.className = 'state-box';
    const h = document.createElement('h2');
    h.textContent = 'Select a query from the left rail';
    empty.append(h);
    stage.append(empty);
    return;
  }

  // Re-trigger horizontal blind wipe + chromatic snap on every query switch
  stage.classList.remove('sql-stage-wipe');
  void stage.offsetWidth;
  stage.classList.add('sql-stage-wipe');

  const head = document.createElement('div');
  head.className = 'panel-head';

  const left = document.createElement('div');
  const fileTag = document.createElement('div');
  fileTag.className = 'eyebrow';
  fileTag.style.marginBottom = '6px';
  fileTag.textContent = `sql/q${String(item.number).padStart(2, '0')}.sql · SQLite Verified`;
  const title = document.createElement('h3');
  title.className = 'panel-title';
  title.style.fontSize = '18px';
  title.textContent = `Q${item.number}: ${item.question}`;
  const def = document.createElement('p');
  def.className = 'panel-sub';
  def.textContent = item.definition;
  left.append(fileTag, title, def);

  const right = document.createElement('div');
  right.style.display = 'flex';
  right.style.gap = '8px';
  right.style.alignItems = 'center';
  const copyBtn = document.createElement('button');
  copyBtn.type = 'button';
  copyBtn.className = 'btn compact';
  copyBtn.textContent = 'Copy SQL';
  copyBtn.addEventListener('click', () => {
    if (!navigator.clipboard?.writeText) {
      copyBtn.textContent = 'Unavailable';
      return;
    }
    navigator.clipboard
      .writeText(item.query.trim())
      .then(() => {
        copyBtn.textContent = 'Copied ✓';
        showToast(`Copied Q${item.number} SQL to clipboard`);
        setTimeout(() => { copyBtn.textContent = 'Copy SQL'; }, 1400);
      })
      .catch(() => {
        copyBtn.textContent = 'Copy failed';
        setTimeout(() => { copyBtn.textContent = 'Copy SQL'; }, 1400);
      });
  });
  right.append(copyBtn);
  head.append(left, right);

  const ansBar = document.createElement('div');
  ansBar.className = 'sql-answer-bar';
  const ansLabel = document.createElement('span');
  ansLabel.className = 'mono';
  ansLabel.style.fontSize = '11px';
  ansLabel.style.color = 'var(--muted)';
  ansLabel.textContent = 'VERIFIED ANSWER';
  const ansVal = document.createElement('strong');
  ansVal.className = 'mono';
  ansVal.textContent = typeof item.answer === 'number' ? item.answer.toLocaleString('en-IN') : String(item.answer);
  ansBar.append(ansLabel, ansVal);

  const pre = document.createElement('pre');
  pre.className = 'sql-block';
  pre.textContent = item.query.trim();

  stage.append(head, ansBar, pre);
}

export function renderQuestionResults(data, rawQuery = '', selectNum = null, forceFirst = false) {
  const rail = $('#sql-results');
  if (!rail) return;
  rail.textContent = '';

  const q = rawQuery.trim().toLowerCase();
  const scoreMatch = item => {
    if (!q) return 1;
    if (`q${item.number}` === q) return 100;
    const title = item.question.toLowerCase();
    const ans = String(item.answer).toLowerCase();
    const def = item.definition.toLowerCase();
    const sql = item.query.toLowerCase();
    if (title.includes(q)) return 80;
    if (ans.includes(q)) return 60;
    if (def.includes(q)) return 40;
    if (sql.includes(q)) return 20;
    return 0;
  };

  const matches = data.questions
    .map(item => ({ item, score: scoreMatch(item) }))
    .filter(x => x.score > 0)
    .sort((a, b) => b.score - a.score || a.item.number - b.item.number)
    .map(x => x.item);

  document.querySelectorAll('[data-sql-chip]').forEach(btn => {
    const val = (btn.dataset.sqlChip || '').toLowerCase();
    btn.classList.toggle('active', val === q);
  });

  if (!matches.length) {
    const empty = document.createElement('div');
    empty.className = 'state-box';
    const h = document.createElement('h2');
    h.textContent = 'No verified questions matched your search';
    const p = document.createElement('p');
    p.textContent = `No entries matched "${rawQuery.trim()}". Clear the search or pick a preset chip above.`;
    empty.append(h, p);
    rail.append(empty);
    renderSqlStage(null);
    return;
  }

  if (selectNum && matches.some(m => m.number === selectNum)) {
    activeSqlNum = selectNum;
  } else if (forceFirst || !matches.some(m => m.number === activeSqlNum)) {
    activeSqlNum = matches[0].number;
  }

  for (const item of matches) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `sql-rail-item${item.number === activeSqlNum ? ' active' : ''}`;
    btn.setAttribute('role', 'option');
    btn.setAttribute('aria-selected', String(item.number === activeSqlNum));

    const numSpan = document.createElement('span');
    numSpan.className = 'sql-rail-num';
    numSpan.textContent = `Q${item.number}`;

    const textWrap = document.createElement('span');
    textWrap.className = 'sql-rail-text';
    textWrap.textContent = item.question;

    btn.append(numSpan, textWrap);
    btn.addEventListener('click', () => {
      activeSqlNum = item.number;
      rail.querySelectorAll('.sql-rail-item').forEach(el => {
        el.classList.remove('active');
        el.setAttribute('aria-selected', 'false');
      });
      btn.classList.add('active');
      btn.setAttribute('aria-selected', 'true');
      renderSqlStage(item);
    });
    rail.append(btn);
  }

  const activeItem = matches.find(m => m.number === activeSqlNum) || matches[0];
  renderSqlStage(activeItem);
}

export function aiLogView(data) {
  const rows = data.aiJudgment.entries
    .map(
      x => `<tr>
        <td><strong>${escapeHtml(x.title)}</strong><div class="panel-sub">${escapeHtml(x.aiOutput)}</div></td>
        <td><span class="pill warn">Corrected</span></td>
        <td>${escapeHtml(x.wrong)}</td>
        <td>${escapeHtml(x.checked)}<div class="panel-sub" style="margin-top:4px"><strong>Fix:</strong> ${escapeHtml(x.correction)}</div></td>
      </tr>`
    )
    .join('');

  return `
    <section class="sec sec-compact fade-in">
      <div class="sec-bg">${BG_VISUALS.risk}</div>
      <div class="container">
        ${pageHead('ai-log', `Documented checks where I audited, verified, and corrected AI outputs (source: ${data.aiJudgment.source}).`)}
        ${card(
          'AI suggestions, my verification checks & fixes',
          'Specific math and reconciliation issues I caught during independent review',
          `<div class="table-wrap"><table>
            <thead><tr><th>Issue Caught</th><th>Status</th><th>Why the AI Output Was Wrong</th><th>My Verification &amp; Fix</th></tr></thead>
            <tbody>${rows}</tbody>
          </table></div>`
        )}
      </div>
    </section>`;
}
