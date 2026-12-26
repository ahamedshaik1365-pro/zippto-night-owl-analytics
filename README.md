# Zippto Night Owl — Analytics Pipeline & Executive Dashboard

Zero-dependency Node.js analytics pipeline, SQL verification pack, static-deployable executive dashboard, and automated PDF report generator for the Zippto Night Owl launch & free-delivery experiment.

## Key Findings

- **Decision:** **Stop the ₹25 night delivery-fee waiver and retain the fee.**
- **Unit Economics:** Fully loaded night CM is **−₹24.36/order** vs **+₹94.88/order** daytime (fixed store cost pool: `₹20,60,800` across 16 night-enabled stores × 56 nights).
- **Break-Even & City Strategy:** Separating paid-fee (`+₹59.13` var CM → **39 orders/store-night**) from waived-fee (`+₹34.43` → **67 orders/store-night**) shows that restoring the ₹25 fee (trial Bengaluru first, then Mumbai) puts **Bengaluru (+₹86,222 simulated)** and **Mumbai (+₹11,932 simulated)** above break-even assuming stable demand, while **Gurugram (−₹2,08,872)** and **Hyderabad (−₹2,10,325)** require consolidating 4 → 2 night hubs.
- **Experiment & Novelty:** Pooled ITT frequency lift (`+14.85%`) decays from `+36.6%` in Week 1 to `~0%` in Week 8 (interaction slope `p = 0.0005`), while variable contribution/assigned user drops by one-third (`₹25.71` vs `₹38.44`, Holm `p = 0.002`).

## Architecture

- `src/ingest.js` + `src/lib/{cleaning,csv,economics,experiment,permutations,cube,stats,reports}.js` — Modular data pipeline generating `data/processed/*`, privacy-safe `public/data/*.json`, and unified Markdown/HTML reports.
- `public/` — Static-ready dashboard (`index.html`, `css/{tokens,layout,components,charts-tables}.css`, `js/{main,formatters,table-utils,charts-core,charts-ops,charts-trends,views-core,views-analysis,views-executive,views-guide}.js`, `data/{analysis,dashboard-cube}.json`). Zero PII (`customer_id`/`order_id` stripped).
- `sql/q01.sql`–`sql/q12.sql` + `scripts/verify-sqlite.js` — Reproducible SQL pack verified 12/12 in built-in `node:sqlite`.
- `scripts/export-pdfs.js` — Headless Edge/Chrome PDF generator producing `reports/cfo-decision-memo.pdf` and `reports/public-analytical-report.pdf`.
- `server.js` — Hardened loopback-only (`127.0.0.1`) local server with path-traversal protection.

## Financial Assumptions (`data/raw/cost_sheet.json`, git-ignored)

Raw CSV datasets and `cost_sheet.json` live in `data/raw/` and are excluded from Git via `.gitignore`. The pipeline reads:
- `gross_margin_on_goods`: `0.22` (22% of `GMV − discount − linked refund GMV`)
- `packaging_cost_per_order`: `₹7.00`
- `night_store_cost_per_store_per_night_inr`: `₹2,300.00` (16 night-enabled stores × 56 calendar nights)

## Quick Start (Node.js v24+)

```bash
# 1. Build cleaned data, static public/data/*.json, and Markdown/HTML reports
node src/ingest.js

# 2. Run unit & regression test suite
node --test

# 3. Verify all 12 SQL queries independently in SQLite
node scripts/verify-sqlite.js

# 4. Export 1-page CFO Memo PDF and Public Analytical Report PDF
node scripts/export-pdfs.js

# 5. Run local dashboard (http://127.0.0.1:4176 or PORT in .env)
node server.js
```

## Public Static Deployment (GitHub Pages / Vercel / Netlify)

The `public/` folder is 100% static and self-contained (zero backend required, zero PII):
- **GitHub Pages:** Publish the `public/` directory (or copy `public/*` to `docs/` / `gh-pages` branch).
- **Vercel / Netlify:** Set **Publish / Output Directory** to `public` with no build step required.
