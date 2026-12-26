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
