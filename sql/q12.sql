-- Q12: Intention-to-treat night orders per assigned user and relative lift
WITH user_orders AS (
 SELECT a.customer_id, a.experiment_group, COUNT(o.order_id) AS night_orders
 FROM experiment_assignment a LEFT JOIN clean_orders o
   ON o.customer_id=a.customer_id AND o.order_ist>=TIMESTAMP '2026-09-28 00:00:00'
  AND EXTRACT(HOUR FROM o.order_ist)<4
 GROUP BY a.customer_id,a.experiment_group
), group_rates AS (
 SELECT experiment_group, AVG(night_orders) AS orders_per_assigned_user,
        COUNT(*) AS assigned_users FROM user_orders GROUP BY experiment_group
)
SELECT experiment_group, orders_per_assigned_user, assigned_users,
       100.0 * (MAX(orders_per_assigned_user) FILTER (WHERE experiment_group='free_delivery') OVER () /
                NULLIF(MAX(orders_per_assigned_user) FILTER (WHERE experiment_group='control') OVER (),0)-1) AS lift_pct
FROM group_rates;
