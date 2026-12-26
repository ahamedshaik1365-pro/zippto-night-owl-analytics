-- Q4: GMV AOV night vs day since launch
SELECT CASE WHEN EXTRACT(HOUR FROM order_ist) < 4 THEN 'night' ELSE 'day' END AS period,
       SUM(gmv) / COUNT(*) AS gmv_aov
FROM clean_orders WHERE order_ist >= TIMESTAMP '2026-09-28 00:00:00'
GROUP BY period ORDER BY period;
