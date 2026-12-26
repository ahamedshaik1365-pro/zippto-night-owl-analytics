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
