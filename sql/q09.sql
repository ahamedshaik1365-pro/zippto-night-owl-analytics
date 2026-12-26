-- Q9: Linked refunded GMV as a share of delivered GMV
SELECT CASE WHEN EXTRACT(HOUR FROM order_ist)<4 THEN 'night' ELSE 'day' END AS period,
       100.0 * SUM(refund_gmv)/SUM(gmv) AS refund_rate_pct
FROM clean_orders WHERE order_ist >= TIMESTAMP '2026-09-28 00:00:00' GROUP BY period;
