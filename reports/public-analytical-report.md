# ZIPTTO NIGHT OWL — Public Analytical Report

**Source coverage:** 2026-08-03 to 2026-11-22 (16 weeks).  **Night launch & experiment:** 2026-09-28 to 2026-11-22 (8 weeks).

## Executive Summary & CFO Recommendation

**Stop the ₹25 night delivery-fee waiver and retain the fee.** Restoring the ₹25 fee lowers break-even from 67 (100% waived) to **39 orders/store-night**, turning Bengaluru (+₹86,222) and Mumbai (+₹11,932) profitable immediately while isolating structural capacity losses to Gurugram and Hyderabad.

## M1 — Data Quality & Root Causes

- Raw rows: **3,40,249** → Cleaned delivered orders: **3,16,981**.
- Cross-system duplicates removed: **3579** order rows + **123** refund rows (**3702** total; 100% instant match after UTC→IST normalization; `app` preferred).
- Explicit UTC timestamps normalized to IST: **1,02,224** rows.
- **640 night records from night-disabled stores:** Verified 100% (**640/640**) are `REFUNDED` rows whose refund timestamps were logged between 00:00–03:59 IST for daytime orders at day-only stores (0 delivered).

## M3 — The 12 Mandatory Business Questions

| # | Question | Verified Answer |
|---|---|---|
| Q1 | Delivered orders after cleaning | 316981 |
| Q2 | City net GMV since launch | Bengaluru: ₹3,21,23,771.74 · Mumbai: ₹2,91,64,027.49 · Gurugram: ₹1,70,17,372.66 · Hyderabad: ₹1,68,15,852.52 |
| Q3 | Night order share since launch | 16.89% |
| Q4 | Night/day GMV AOV | Night ₹475.08 · Day ₹575.3 |
| Q5 | Night/day on-time rate | Night 80.31% (15-min promise; 28.4% at 10-min) · Day 66.58% (10-min) |
| Q6 | Night/day contribution margin per order | Night ₹-24.36 · Day ₹94.88 |
| Q7 | Most negative night CM/order city | Hyderabad |
| Q8 | Night repeat rate | 85.72% |
| Q9 | Night/day refund rate | Night 2.72% · Day 1.81% |
| Q10 | Duplicate order rows removed | 3579 order rows; 123 refund rows separately (3702 total) |
| Q11 | Raw UTC timestamp rows | 102224 |
| Q12 | Experiment night orders per assigned user | Free 0.7467 · Control 0.6501 · Lift 14.85% |

> **Q5 Service Note:** Night uses a 15-minute promise (80.3% own-promise; mean 12.5 min) vs Day 10-minute promise (66.6%; mean 9.1 min). At a common 10-minute threshold, night on-time is **28.4%**.

## M4 — Experiment Balance & Novelty Analysis

- **Randomization passed:** Allocation z=0.96 (p=0.339), city balance χ²(3)=2.41 (p=0.4925), pre-launch orders t=-0.22 (p=0.826).
- **Novelty decay confirmed:** Weekly lift drops from +36.6% (Week 1) to ~0% (Week 8); week×treatment interaction slope = -0.0034 orders/user/week (permutation p=0.0005).

## Bonus — OLS Night Demand Forecast & Day Crossover

- **Forecast:** OLS linear trend over 8 observed launch weeks (slope -51.6 orders/week) with 95% prediction interval (df=6). Weeks +1 to +4 project 3,436 → 3,384 → 3,332 → 3,281 night orders.
- **Day Crossover:** 86.3% of night users (7,740/8,968) also place daytime orders.
