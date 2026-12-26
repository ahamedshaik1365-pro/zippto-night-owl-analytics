# AI Assistance & Human Verification Log (M7)

This file records three concrete AI mistakes caught during human verification of the Zippto Night Owl pipeline, along with the exact check and correction applied. `src/ingest.js` reads the JSON block below so the dashboard's AI Judgment view is backed directly by this log.

## Entry 1 — City×Hour Night Store Cost Under-Allocated to 25% (F-01)

- **Prompt:** "Allocate the fixed night store cost (₹2,300 per enabled store-night) across city and hour bands so we can inspect hourly unit economics."
- **AI output:** The initial pipeline multiplied each city×hour slice by `0.25` of the city's night pool without scaling by that hour's share of city night orders.
- **What was wrong:** Summing allocated fixed store cost across all night city×hour rows reconciled to only 25% of the ₹20,60,800 pool, artificially inflating hourly night contribution margins.
- **How it was checked:** Added a reconciliation invariant in `test/analysis.test.js` asserting that `sum(byCityHour[band='Night'].storeCost)` equals `₹20,60,800` overall and matches each city's `enabledStores × 56 × ₹2,300` pool.
- **Correction:** Rewrote the allocation in `src/lib/economics.js` to allocate each city's pool proportionally by `rows.length / cityNightOrders`, reconciling to the exact rupee.

## Entry 2 — Hand-Rolled `chiSquare3P` Omitted `/ 2` and Tautological Test Missed It (N-01)

- **Prompt:** "Add randomization balance checks (allocation z-test, city chi-square df=3, and pre-launch order t-test) with unit tests."
- **AI output:** Implemented `chiSquare3P(x)` using `erf(Math.sqrt(x))` and `Math.exp(-x)` (omitting `/ 2`), and wrote a unit test that only asserted `pValue >= 0 && pValue <= 1`.
- **What was wrong:** Omitting `/ 2` evaluated the χ²(3) tail at `2x` instead of `x`, reporting a wrong city-balance p-value of `0.186` for `χ² = 2.4062` instead of the true `0.4925`. Because the test only checked `[0, 1]`, it passed silently.
- **How it was checked:** Independently verified the exact χ²(3) CDF (`erf(sqrt(x/2)) - sqrt(2x/pi)*exp(-x/2)`) and wrote a Red-First regression test asserting `|pValue - 0.4925| < 0.005`, confirming failure on the buggy code before patching.
- **Correction:** Fixed `chiSquare3P` in `src/lib/stats.js` to use `z = Math.sqrt(x / 2)` and `Math.exp(-x / 2)`, bringing the output to `0.4925`.

## Entry 3 — Double-Subtracted ₹25 Break-Even Formula Hid City Profitability Strategy (N-02)

- **Prompt:** "Compute break-even orders per store-night if the ₹25 delivery fee is waived on all night orders."
- **AI output:** Computed `feeWaivedVariableCm = variableNightCm - 25` (`₹45.87 - ₹25 = ₹20.87`), reporting `111 orders/store-night` and repeating the same broken formula inside the unit test.
- **What was wrong:** `variableNightCm` (`+₹45.87`) was already a blended average across 15,754 `free_delivery` orders (which already paid ₹0) and 13,589 `control` orders (which paid ₹25). Subtracting ₹25 double-penalized 53.7% of orders.
- **How it was checked:** Recomputed variable CM separately on `control` (`+₹59.13` → `39` orders/store-night) vs `free_delivery` (`+₹34.43` → `67` orders/store-night) and simulated restoring ₹25 by city.
- **Correction:** Separated paid-fee vs waived-fee variable CM in `src/lib/economics.js`, revealing that ending the waiver makes Bengaluru (`+₹86,222`) and Mumbai (`+₹11,932`) profitable immediately while isolating structural capacity losses to Gurugram and Hyderabad.

```json
[
  {
    "title": "City×Hour Night Store Cost Under-Allocated to 25% (F-01)",
    "prompt": "Allocate the fixed night store cost (₹2,300 per enabled store-night) across city and hour bands so we can inspect hourly unit economics.",
    "aiOutput": "Initial pipeline allocated only 25% of each city's night store cost pool across city×hour rows.",
    "helped": "Structured the city×hour unit economics aggregation table quickly.",
    "checked": "Added a pool reconciliation invariant checking that summed city×hour store costs equal ₹20,60,800 overall and per city.",
    "wrong": "Allocating 25% of the pool understated fixed store costs by 75%, inflating hourly night contribution margins.",
    "correction": "Allocated each city's full enabled-store pool proportionally by hourly night order share in src/lib/economics.js."
  },
  {
    "title": "Hand-Rolled chiSquare3P Omitted /2 and Tautological Test Missed It (N-01)",
    "prompt": "Add randomization balance checks (allocation z-test, city chi-square df=3, and pre-launch order t-test) with unit tests.",
    "aiOutput": "Implemented chiSquare3P(x) without /2 inside sqrt and exp, paired with a weak test checking only 0 <= p <= 1.",
    "helped": "Built the allocation, city-mix, and pre-launch balance check pipeline.",
    "checked": "Verified the exact chi-square df=3 CDF independently and wrote a Red-First golden assertion (|p - 0.4925| < 0.005).",
    "wrong": "Reported p=0.186 instead of p=0.4925 for chi-square=2.4062, while the tautological range check passed silently.",
    "correction": "Fixed chiSquare3P in src/lib/stats.js to evaluate sqrt(x/2) and exp(-x/2), matching exact p=0.4925."
  },
  {
    "title": "Double-Subtracted ₹25 Break-Even Formula Hid City Profitability Strategy (N-02)",
    "prompt": "Compute break-even orders per store-night if the ₹25 delivery fee is waived on all night orders.",
    "aiOutput": "Computed variableNightCm - 25 (₹45.87 - ₹25 = ₹20.87 -> 111 orders/store-night) and repeated the formula in tests.",
    "helped": "Added scenario fields to the CFO memo and test suite.",
    "checked": "Separated control (paid ₹25) vs free_delivery (paid ₹0) orders directly from cleaned orders and simulated restoring ₹25 by city.",
    "wrong": "Subtracting ₹25 from the blended average double-subtracted ₹25 on 53.7% of orders that already paid ₹0.",
    "correction": "Computed exact paid-fee (+₹59.13 -> 39 BE) and waived-fee (+₹34.43 -> 67 BE) scenarios in src/lib/economics.js, proving Bengaluru (+₹86,222) and Mumbai (+₹11,932) turn profitable immediately."
  }
]
```
