# Zippto Night Owl — Analytical Methodology

This document defines the exact cleaning, unit economics, experimentation, and forecasting methodology implemented by `node src/ingest.js` (`src/lib/*.js`). Night is defined as **00:00–03:59 IST** and the launch & experiment window begins **28 September 2026** (8 weeks; 56 calendar nights).

## 1. Data Cleaning & Quality Reconciliation (M1)

- **UTC → IST normalization:** `102,224` raw rows carry explicit UTC stamps (`Z` or `±00:00`) and are converted to IST (`+05:30`) before night-window classification; naive timestamps (`238,025` rows, all `app`) are interpreted as IST.
- **Cross-system deduplication:** `3,579` repeated non-refund order rows and `123` repeated `-R` refund rows (`3,702` total) are cross-system exports across `legacy_pos` and `app`. All `3,702 / 3,702` duplicate pairs have identical timestamps after UTC→IST normalization; we retain one row per `order_id`, preferring `app`.
- **Exclusions & refund linking:** `900` test orders (`is_test=True`) are excluded. `10,005` `-R` refund rows are excluded from delivered counts and their absolute GMV is linked to their base `order_id`. Non-delivered statuses are excluded, leaving **316,981** cleaned delivered orders across 16 weeks (`2026-08-03` to `2026-11-22`).
- **640 night records from night-disabled stores (F-15):** Verified 100% (`640 / 640`) are `REFUNDED` rows logged between `00:00–03:59 IST` for daytime orders placed at day-only stores (`0` delivered).

## 2. Unit Economics & Break-Even (M2)

- **Contribution Margin (CM):** `0.22 × (GMV − discount − linked refund GMV) + delivery_fee − hourly_rider_cost − ₹7 packaging`, minus fixed night store cost (`16 night-enabled stores × 56 nights × ₹2,300 = ₹20,60,800`, including zero-order store-nights) allocated proportionally across night orders by city.
- **Break-even without double-subtraction:** Variable CM before store cost is computed separately for paid-fee (`control`: `+₹59.13` → **39 orders/store-night**) and waived-fee (`free_delivery`: `+₹34.43` → **67 orders/store-night**), vs blended `+₹45.87` (`51` orders/store-night).
- **Sensitivity:** If Zippto funds discounts 100% (rather than sharing at 22%), night CM drops from `−₹24.36` to `−₹32.82/order`; if refunds are not netted against gross margin, it rises to `−₹21.52/order`.

## 3. Experiment & Novelty Analysis (M4)

- **Intention-to-Treat (ITT):** All `42,000` assigned users (`21,098` `free_delivery`, `20,902` `control`) are kept in the denominator.
- **Randomization integrity:** Verified via allocation z-test (`p = 0.339`), exact chi-square df=3 city balance (`χ² = 2.41`, `p = 0.4925`), and pre-launch order t-test (`p = 0.826`).
- **Inference & novelty:** Outcome contrasts, 8 weekly slices, and the week×treatment interaction slope (`−0.00337` orders/user/week, `p = 0.0005`) use fixed-seed 1,999-iteration Monte Carlo permutation tests with Holm multiple-testing correction, paired with normal-approximation 95% confidence intervals.

## 4. Forecasting & Dashboard Cube

- **Forecast:** 4-week projection uses Ordinary Least Squares (OLS) linear regression over Weeks 1–8 (`3,946` → `3,538` night orders/week) with 95% prediction intervals (`df = 6`).
- **Privacy-safe static cube:** `public/data/dashboard-cube.json` strips all `customer_id`, `order_id`, and `rider_id` fields and precomputes `ALL`-wildcard marginal rollups for `repeatCube` so partial filters always resolve exact repeat rates.
