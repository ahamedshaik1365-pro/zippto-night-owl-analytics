# Zippto Night Owl — Workspace Agent Contract (`AGENTS.md`)

## 1. Stack & Verification Commands
- **Runtime:** Zero-dependency Node.js (`v24+` with built-in `node:test` and `node:sqlite`).
- **Frontend:** Vanilla HTML/CSS + native ES modules (`public/js/`), static-deployable via `public/data/`.
- **Important (Windows PowerShell):** `npm.ps1` may be blocked by execution policy; invoke `node` directly:
  - Build data & reports: `node src/ingest.js`
  - Run unit & regression tests: `node --test`
  - Verify 12 SQL queries in SQLite: `node scripts/verify-sqlite.js`
  - Export PDF reports: `node scripts/export-pdfs.js`
  - Start local dashboard: `node server.js`
  - Audit file sizes: `node "$env:USERPROFILE\.gemini\config\skills\modular-file-guard\scripts\check_file_sizes.mjs" .`

## 2. Non-Negotiable System Invariants
1. **Zero PII in `public/` or Git:** Never expose `customer_id`, `order_id`, `rider_id`, raw CSVs, `cost_sheet.json`, `.env`, or internal audit notes (`PRD.md`, `ZIPPTO_PROJECT_AUDIT.md`, `clean_ai_engineering_playbook.md`) in `public/` or tracked Git files.
2. **Single Source of Truth:** All UI views, Markdown reports, and HTML/PDF reports must render from the same computed `analysis.json` (`cfoMemo`, `economics`, `experiment`, `quality`, `forecast`). No hardcoded contradicting recommendations.
3. **Parameterization:** Read all financial assumptions (`gross_margin_on_goods`, `packaging_cost_per_order`, `night_store_cost_per_store_per_night_inr`) from `cost_sheet.json` — zero hardcoded `-7`, `0.22`, or `2300` magic numbers in margin formulas.
4. **Reconciled Math & Golden Checks:**
   - 12/12 challenge answers must match `scripts/verify-sqlite.js`.
   - City×hour fixed store costs must reconcile exactly to `₹20,60,800`.
   - `chiSquare3P` must evaluate $\chi^2_3$ with `x / 2` (`p ≈ 0.4925` for city balance).
   - Break-even must separate paid-fee (`control`: `+₹59.13` → `39` orders/store-night) from waived-fee (`free_delivery`: `+₹34.43` → `67` orders/store-night) without double-subtracting ₹25.
5. **Security:** `server.js` must bind `127.0.0.1` and reject traversal (`..`, `\`, `\0`). Never inject user input via `innerHTML` or `insertAdjacentHTML`.

## 3. Engineering Discipline
- **Red-First TDD:** Write a failing regression test before patching any bug or invariant.
- **2-Strike Stop:** If a fix fails twice consecutively on the same defect, stop, inspect `git diff`, and escalate.
- **Modular File Guard:** Keep logic and UI modules bounded (target `150–200` lines; split cleanly before `300`).
- **No Silent Test Weakening:** Never skip, delete, or loosen assertions to force green.

## 4. Mandatory End-of-Slice Audit Block
End every coding slice with:
1. **Files Changed:** Clickable links + 1-line purpose.
2. **Verbatim Verification Proof:** Exact command(s) executed + verbatim pass/fail output.
3. **Invariant Check & Where to Inspect:** 2–3 critical lines to review + any remaining risks/TODOs.
