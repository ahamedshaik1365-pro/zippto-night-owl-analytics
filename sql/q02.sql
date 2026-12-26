-- Q2: Net GMV by canonical city since night launch
SELECT city, SUM(gmv - refund_gmv) AS net_gmv
FROM clean_orders WHERE order_ist >= TIMESTAMP '2026-09-28 00:00:00'
GROUP BY city ORDER BY net_gmv DESC;
