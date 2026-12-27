# ZIPPTO NIGHT OWL — Public Analytical Report

**Source coverage:** 2026-08-03 to 2026-11-22 (16 weeks).  **Night launch & experiment:** 2026-09-28 to 2026-11-22 (8 weeks).

## Executive Summary & CFO Recommendation (M6)

**Stop the ₹25 night delivery-fee waiver and retain the fee.** Restoring the ₹25 fee lowers break-even from 67 (100% waived) to **39 orders/store-night**. Trial Bengaluru first (simulated +₹86,222), decide on Mumbai (+₹11,932) at Day 14, and consolidate Gurugram & Hyderabad night hubs.

## M1 — Data Quality & Root Causes

| Check / Issue | Rows Affected | Rule & Fix | Before | After |
|---|---:|---|---:|---:|
| Duplicate order rows | 3,579 | Remove repeated non-refund order IDs; prefer app over legacy_pos after timestamp normalization. All 3702 duplicate pairs have identical instants after UTC conversion. | 3,40,249 | 3,36,670 |
| Duplicate refund rows | 123 | Remove repeated refund IDs ending in -R; link the remaining negative refund value to its base order. | 3,36,670 | 3,36,547 |
| Test orders | 900 | Exclude is_test=True before analysis | 3,36,547 | 3,35,647 |
| UTC / IST timestamps | 1,02,224 | Normalize 102224 explicit UTC (Z or +00:00) stamps to IST before assigning the midnight window; interpret naive stamps as IST; exclude 0 invalid timestamps | 3,35,647 | 3,35,647 |
| City aliases / spellings | 1,00,931 | Map known aliases to canonical city names | 3,35,647 | 3,35,647 |
| Refund rows | 10,005 | Keep refund rows out of the delivered count; link their absolute negative GMV by base order ID to the delivered order. | 3,35,647 | 3,25,642 |
| Non-delivered / unmodelled statuses | 8,661 | Exclude cancelled, returned, and other non-delivered rows from delivered-order analysis. | 3,25,642 | 3,16,981 |
| Night records from night-disabled stores | 640 | Verified root cause: 100% (640/640) are REFUNDED rows logged between 00:00–03:59 IST for daytime orders at day-only stores (0 delivered). | 640 | 640 |

- **640 night records from night-disabled stores:** Verified 100% (**640/640**) are `REFUNDED` rows logged between 00:00–03:59 IST for daytime orders at day-only stores (0 delivered).

## M2 — Unit Economics & City Break-Even

- Night CM: **−₹24.36/order** loaded (+₹45.87 variable before ₹20,60,800 store pool) vs Day **+₹94.88/order**.
- Separated break-even: **39 orders/store-night** at ₹25 paid fee (+₹59.13 var CM) vs **67** if 100% waived (+₹34.43 var CM).

## M3 — The 12 Mandatory Business Questions & Reproducible SQL

| # | Question | Verified Answer |
|---|---|---|
| Q1 | Delivered orders after cleaning | 3,16,981 |
| Q2 | City net GMV since launch | Bengaluru: ₹3,21,23,771.74 · Mumbai: ₹2,91,64,027.49 · Gurugram: ₹1,70,17,372.66 · Hyderabad: ₹1,68,15,852.52 |
| Q3 | Night order share since launch | 16.89% |
| Q4 | Night/day GMV AOV | Night ₹475.08 · Day ₹575.30 |
| Q5 | Night/day on-time rate | Night 80.31% (15-min promise; 28.4% at 10-min) · Day 66.58% (10-min) |
| Q6 | Night/day contribution margin per order | Night −₹24.36 · Day ₹94.88 |
| Q7 | Most negative night CM/order city | Hyderabad |
| Q8 | Night repeat rate | 85.72% |
| Q9 | Night/day refund rate | Night 2.72% · Day 1.81% |
| Q10 | Duplicate order rows removed | 3579 order rows; 123 refund rows separately (3702 total) |
| Q11 | Raw UTC timestamp rows | 1,02,224 |
| Q12 | Experiment night orders per assigned user | Free 0.7467 · Control 0.6501 · Lift 14.85% |

> **Q5 Service Note:** Night uses a 15-minute promise (80.3% own-promise; mean 12.5 min) vs Day 10-minute promise (66.6%; mean 9.1 min). At a common 10-minute threshold, night on-time is **28.4%**.

### Q1: Delivered orders after cleaning
**Answer:** 3,16,981

```sql
-- Q1: All cleaned delivered orders across all weeks
SELECT COUNT(*) AS delivered_orders FROM clean_orders;
```

### Q2: City net GMV since launch
**Answer:** Bengaluru: ₹3,21,23,771.74 · Mumbai: ₹2,91,64,027.49 · Gurugram: ₹1,70,17,372.66 · Hyderabad: ₹1,68,15,852.52

```sql
-- Q2: Net GMV by canonical city since night launch
SELECT city, SUM(gmv - refund_gmv) AS net_gmv
FROM clean_orders WHERE order_ist >= TIMESTAMP '2026-09-28 00:00:00'
GROUP BY city ORDER BY net_gmv DESC;
```

### Q3: Night order share since launch
**Answer:** 16.89%

```sql
-- Q3: Night share among delivered orders since launch
SELECT 100.0 * COUNT(*) FILTER (WHERE EXTRACT(HOUR FROM order_ist) < 4) / COUNT(*) AS night_share_pct
FROM clean_orders WHERE order_ist >= TIMESTAMP '2026-09-28 00:00:00';
```

### Q4: Night/day GMV AOV
**Answer:** Night ₹475.08 · Day ₹575.30

```sql
-- Q4: GMV AOV night vs day since launch
SELECT CASE WHEN EXTRACT(HOUR FROM order_ist) < 4 THEN 'night' ELSE 'day' END AS period,
       SUM(gmv) / COUNT(*) AS gmv_aov
FROM clean_orders WHERE order_ist >= TIMESTAMP '2026-09-28 00:00:00'
GROUP BY period ORDER BY period;
```

### Q5: Night/day on-time rate
**Answer:** Night 80.31% (15-min promise; 28.4% at 10-min) · Day 66.58% (10-min)

```sql
-- Q5: On-time delivery rate night vs day since launch
-- Note: Night promise is 15 min vs Day 10 min; replacing `<= promised_minutes` with `<= 10` gives 28.35% night on-time.
SELECT CASE WHEN EXTRACT(HOUR FROM order_ist) < 4 THEN 'night' ELSE 'day' END AS period,
       100.0 * COUNT(*) FILTER (WHERE delivered_minutes <= promised_minutes)
       / NULLIF(COUNT(*) FILTER (WHERE delivered_minutes IS NOT NULL AND promised_minutes IS NOT NULL), 0) AS on_time_pct
FROM clean_orders WHERE order_ist >= TIMESTAMP '2026-09-28 00:00:00'
GROUP BY period ORDER BY period;
```

### Q6: Night/day contribution margin per order
**Answer:** Night −₹24.36 · Day ₹94.88

```sql
-- Q6: contribution margin per order, including every enabled store-night.
-- clean_orders is the de-duplicated delivered layer; the rider table is joined by IST hour.
WITH assumptions AS (SELECT * FROM read_json_auto('data/raw/cost_sheet.json')),
fixed AS (
 SELECT COUNT(*) * (DATE_DIFF('day', DATE '2026-09-28', (SELECT MAX(CAST(order_ist AS DATE)) FROM clean_orders WHERE order_ist >= TIMESTAMP '2026-09-28 00:00:00')) + 1)
        * MAX(night_store_cost_per_store_per_night_inr) AS fixed_cost
 FROM stores CROSS JOIN assumptions WHERE night_enabled = TRUE
), costs AS (
 SELECT CASE WHEN EXTRACT(HOUR FROM o.order_ist) < 4 THEN 'night' ELSE 'day' END AS period,
        SUM(a.gross_margin_on_goods * (o.gmv - o.discount - o.refund_gmv) + o.delivery_fee
            - COALESCE(r.rider_cost_per_order, 0) - a.packaging_cost_per_order) AS variable_margin,
        COUNT(*) AS orders
 FROM clean_orders o
 LEFT JOIN cost_rider_by_hour r ON r.hour = CAST(EXTRACT(HOUR FROM o.order_ist) AS INTEGER)
 CROSS JOIN assumptions a
 WHERE o.order_ist >= TIMESTAMP '2026-09-28 00:00:00'
 GROUP BY period
)
SELECT period, (variable_margin - CASE WHEN period='night' THEN fixed_cost ELSE 0 END) / orders AS cm_per_order
FROM costs CROSS JOIN fixed ORDER BY period;
```

### Q7: Most negative night CM/order city
**Answer:** Hyderabad

```sql
-- Q7: city with the lowest fully-loaded night contribution per order.
WITH assumptions AS (SELECT * FROM read_json_auto('data/raw/cost_sheet.json')),
night_orders AS (
 SELECT o.city, COUNT(*) AS orders,
        SUM(a.gross_margin_on_goods * (o.gmv-o.discount-o.refund_gmv) + o.delivery_fee
            - COALESCE(r.rider_cost_per_order,0) - a.packaging_cost_per_order) AS variable_margin
 FROM clean_orders o
 LEFT JOIN cost_rider_by_hour r ON r.hour = CAST(EXTRACT(HOUR FROM o.order_ist) AS INTEGER)
 CROSS JOIN assumptions a
 WHERE o.order_ist >= TIMESTAMP '2026-09-28 00:00:00' AND EXTRACT(HOUR FROM o.order_ist)<4
 GROUP BY o.city
), city_stores AS (
 SELECT city, COUNT(*) AS enabled_stores FROM stores WHERE night_enabled=TRUE GROUP BY city
), launch_nights AS (
 SELECT DATE_DIFF('day', DATE '2026-09-28', MAX(CAST(order_ist AS DATE))) + 1 AS nights
 FROM clean_orders WHERE order_ist >= TIMESTAMP '2026-09-28 00:00:00'
)
SELECT n.city,
       (n.variable_margin - COALESCE(s.enabled_stores,0) * l.nights * a.night_store_cost_per_store_per_night_inr) / n.orders AS cm_per_night_order
FROM night_orders n
LEFT JOIN city_stores s USING(city)
CROSS JOIN launch_nights l
CROSS JOIN assumptions a
ORDER BY cm_per_night_order ASC LIMIT 1;
```

### Q8: Night repeat rate
**Answer:** 85.72%

```sql
-- Q8: Night repeat rate among customers with at least one night order
WITH frequency AS (
 SELECT customer_id, COUNT(*) AS night_orders FROM clean_orders
 WHERE order_ist >= TIMESTAMP '2026-09-28 00:00:00' AND EXTRACT(HOUR FROM order_ist)<4 GROUP BY customer_id
)
SELECT 100.0 * COUNT(*) FILTER (WHERE night_orders>=2) / COUNT(*) AS night_repeat_rate_pct FROM frequency;
```

### Q9: Night/day refund rate
**Answer:** Night 2.72% · Day 1.81%

```sql
-- Q9: Linked refunded GMV as a share of delivered GMV
SELECT CASE WHEN EXTRACT(HOUR FROM order_ist)<4 THEN 'night' ELSE 'day' END AS period,
       100.0 * SUM(refund_gmv)/SUM(gmv) AS refund_rate_pct
FROM clean_orders WHERE order_ist >= TIMESTAMP '2026-09-28 00:00:00' GROUP BY period;
```

### Q10: Duplicate order rows removed
**Answer:** 3579 order rows; 123 refund rows separately (3702 total)

```sql
-- Q10: Split repeated source rows into duplicate orders and duplicate refunds.
WITH numbered AS (
 SELECT order_id, ROW_NUMBER() OVER (PARTITION BY order_id ORDER BY source_row_number) AS rn
 FROM raw_orders
), duplicates AS (
 SELECT order_id FROM numbered WHERE rn > 1
)
SELECT
 SUM(CASE WHEN order_id NOT LIKE '%-R' THEN 1 ELSE 0 END) AS duplicate_order_rows_removed,
 SUM(CASE WHEN order_id LIKE '%-R' THEN 1 ELSE 0 END) AS duplicate_refund_rows_removed,
 COUNT(*) AS all_duplicate_rows_removed
FROM duplicates;
```

### Q11: Raw UTC timestamp rows
**Answer:** 1,02,224

```sql
-- Q11: Raw timestamps stamped in UTC
SELECT COUNT(*) AS utc_timestamp_rows FROM raw_orders
WHERE REGEXP_MATCHES(created_at, '(Z|[+-]00:00)$');
```

### Q12: Experiment night orders per assigned user
**Answer:** Free 0.7467 · Control 0.6501 · Lift 14.85%

```sql
-- Q12: Intention-to-treat night orders per assigned user and relative lift
WITH user_orders AS (
 SELECT a.customer_id, a.experiment_group, COUNT(o.order_id) AS night_orders
 FROM experiment_assignment a LEFT JOIN clean_orders o
   ON o.customer_id=a.customer_id AND o.order_ist>=TIMESTAMP '2026-09-28 00:00:00'
  AND EXTRACT(HOUR FROM o.order_ist)<4
 GROUP BY a.customer_id,a.experiment_group
), group_rates AS (
 SELECT experiment_group, AVG(night_orders) AS orders_per_assigned_user,
        COUNT(*) AS assigned_users FROM user_orders GROUP BY experiment_group
)
SELECT experiment_group, orders_per_assigned_user, assigned_users,
       100.0 * (MAX(orders_per_assigned_user) FILTER (WHERE experiment_group='free_delivery') OVER () /
                NULLIF(MAX(orders_per_assigned_user) FILTER (WHERE experiment_group='control') OVER (),0)-1) AS lift_pct
FROM group_rates;
```

## M4 — Experiment Balance & Novelty Analysis

- **Randomization passed:** Allocation z=0.96 (p=0.339), city balance χ²(3)=2.41 (p=0.4925), pre-launch orders t=-0.22 (p=0.826).
- **Novelty decay confirmed:** Weekly lift drops from +36.6% (Week 1) to ~0% (Week 8); week×treatment interaction slope = -0.0034 orders/user/week (permutation p=0.0005).

## M7 — AI Judgment & Human Verification Log

| Defect Caught | What Was Wrong | How It Was Checked | Correction |
|---|---|---|---|
| City×Hour Night Store Cost Under-Allocated to 25% (F-01) | Allocating 25% of the pool understated fixed store costs by 75%, inflating hourly night contribution margins. | Added a pool reconciliation invariant checking that summed city×hour store costs equal ₹20,60,800 overall and per city. | Allocated each city's full enabled-store pool proportionally by hourly night order share in src/lib/economics.js. |
| Hand-Rolled chiSquare3P Omitted /2 and Tautological Test Missed It (N-01) | Reported p=0.186 instead of p=0.4925 for chi-square=2.4062, while the tautological range check passed silently. | Verified the exact chi-square df=3 CDF independently and wrote a Red-First golden assertion (|p - 0.4925| < 0.005). | Fixed chiSquare3P in src/lib/stats.js to evaluate sqrt(x/2) and exp(-x/2), matching exact p=0.4925. |
| Double-Subtracted ₹25 Break-Even Formula Hid City Profitability Strategy (N-02) | Subtracting ₹25 from the blended average double-subtracted ₹25 on 53.7% of orders that already paid ₹0. | Separated control (paid ₹25) vs free_delivery (paid ₹0) orders directly from cleaned orders and simulated restoring ₹25 by city. | Computed exact paid-fee (+₹59.13 -> 39 BE) and waived-fee (+₹34.43 -> 67 BE) scenarios in src/lib/economics.js, proving Bengaluru (+₹86,222) and Mumbai (+₹11,932) turn profitable immediately. |

## Bonus — OLS Night Demand Forecast & Day Crossover

- **Forecast:** OLS linear trend over 8 observed launch weeks (slope -51.6 orders/week) with 95% prediction interval (df=6). Weeks +1 to +4 project 3,436 → 3,384 → 3,332 → 3,281 night orders.
- **Daytime Crossover:** 86.3% of night users (7,740/8,968) also place daytime orders, averaging **3.44 day orders/user** vs **3.97** for non-night daytime buyers (-13.3%).
