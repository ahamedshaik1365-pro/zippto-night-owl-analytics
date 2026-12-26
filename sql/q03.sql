-- Q3: Night share among delivered orders since launch
SELECT 100.0 * COUNT(*) FILTER (WHERE EXTRACT(HOUR FROM order_ist) < 4) / COUNT(*) AS night_share_pct
FROM clean_orders WHERE order_ist >= TIMESTAMP '2026-09-28 00:00:00';
