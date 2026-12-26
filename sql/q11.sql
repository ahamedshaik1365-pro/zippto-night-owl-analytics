-- Q11: Raw timestamps stamped in UTC
SELECT COUNT(*) AS utc_timestamp_rows FROM raw_orders
WHERE REGEXP_MATCHES(created_at, '(Z|[+-]00:00)$');
