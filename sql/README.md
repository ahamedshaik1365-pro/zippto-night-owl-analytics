# Metric query layer

The queries assume an analytical `clean_orders` relation with one row per delivered, non-test order, timestamps in IST, canonical city names, and a `refund_gmv` column containing the absolute linked refund amount. `experiment_assignment` contains every assigned user. These are the central challenge definitions in `questions.md`; the Node ingestion currently materialises them into `data/processed/analysis.json`.

Run `npm run verify:sql` to execute all twelve queries against the source-backed cleaned and raw relations and compare their results with `data/processed/analysis.json`. The verification runner uses Node's built-in SQLite engine and adapts DuckDB-specific `read_json_auto`, `DATE_DIFF`, timestamp, and regex expressions for SQLite. It requires Node.js 22.5 or newer; the dashboard and data build still use the project runtime requirement documented in the root README. No external database or package install is needed.

Q10 returns three counts: duplicate non-refund order rows (the answer to question 10), duplicate refund rows, and their total. The supplied data has 3,579 duplicate order rows and 123 duplicate refund rows (3,702 total).
