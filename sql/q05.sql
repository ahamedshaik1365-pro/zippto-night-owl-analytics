-- Q5: On-time delivery rate night vs day since launch
SELECT CASE WHEN EXTRACT(HOUR FROM order_ist) < 4 THEN 'night' ELSE 'day' END AS period,
       100.0 * COUNT(*) FILTER (WHERE delivered_minutes <= promised_minutes)
       / NULLIF(COUNT(*) FILTER (WHERE delivered_minutes IS NOT NULL AND promised_minutes IS NOT NULL), 0) AS on_time_pct
FROM clean_orders WHERE order_ist >= TIMESTAMP '2026-09-28 00:00:00'
GROUP BY period ORDER BY period;
