-- Q8: Night repeat rate among customers with at least one night order
WITH frequency AS (
 SELECT customer_id, COUNT(*) AS night_orders FROM clean_orders
 WHERE order_ist >= TIMESTAMP '2026-09-28 00:00:00' AND EXTRACT(HOUR FROM order_ist)<4 GROUP BY customer_id
)
SELECT 100.0 * COUNT(*) FILTER (WHERE night_orders>=2) / COUNT(*) AS night_repeat_rate_pct FROM frequency;
