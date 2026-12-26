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
