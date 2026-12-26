# ZIPTTO NIGHT OWL — Walkthrough Notes

## Cleaning decision

- The raw source has 340,249 rows. It contains 3,579 duplicate non-refund order rows and 123 duplicate refund rows: 3,702 repeated rows total.
- The duplicate exports represent the same order/refund. All 3,702 repeated IDs have identical instants after timezone normalization. Prefer the `app` record when available; otherwise keep one canonical record.
- The 102,224 `legacy_pos` timestamps marked with `Z` are UTC. Convert these to IST before assigning the 00:00–03:59 night window. Naive `app` timestamps are already IST.
- Exclude 900 test rows. Then remove the 10,005 remaining refund rows from the delivered count while linking their absolute negative GMV to the base order. This takes 335,647 rows to 325,642; excluding 8,661 non-delivered/unmodelled rows leaves 316,981 delivered orders.
- All 640 night-window records from night-disabled stores were verified to be 100% (`640/640`) `REFUNDED` rows logged between 00:00–03:59 IST for daytime orders at day-only stores (`0` delivered).

## Margin build-up

`Gross profit on goods = 22% × (GMV − discount − linked refund GMV)`; add delivery fee; subtract hourly rider cost (₹34–58), ₹7 packaging, and ₹2,300 per night-enabled store-night. The full fixed pool includes all 16 enabled stores and every calendar night, including zero-order store-nights. City × hour allocations sum to the same full pool.

The supplied 22% is gross margin on goods, not net revenue. Under that base assumption, night CM is −₹24.36 per order after fixed store cost. If Zippto funds discounts fully instead of applying the 22% rate to them, night CM falls to −₹32.82. The funding split is not provided by the dataset and needs finance confirmation.

Separating paid-fee vs waived-fee orders avoids double-subtracting the ₹25 delivery fee: break-even is **39 orders/store-night** when customers pay ₹25 (`+₹59.13` var CM) versus **67 orders/store-night** if 100% waived (`+₹34.43` var CM), against the blended average of 51 (`+₹45.87`). Actual volume averages 32.8 orders/store-night overall—Bengaluru (`45.0`) and Mumbai (`40.1`) clear the 39-order restored-fee bar, while Gurugram (`23.4`) and Hyderabad (`22.6`) require hub consolidation.

## Experiment: how it could be wrong

- Assignment is balanced on group size, city mix, and pre-launch order activity. Outcomes use intention-to-treat denominators, including users with zero night orders.
- The waiver group has ₹25.71 variable contribution per assigned user vs ₹38.44 in control. Conversion and purchaser AOV are statistically flat; the estimated fee-waiver cost is ₹25 × 15,754 free-group night orders = ₹393,850. This cost is inferred from the fee field and is not a separately recorded subsidy.
- Weekly order-frequency lift declines from about +37% in week 1 to approximately 0% in week 8. Weekly permutation tests use Holm correction. The late-week result suggests novelty, but the confidence intervals use normal approximations and may understate uncertainty for overdispersed outcomes.
- On-time comparisons also use different promise thresholds (15 minutes at night, 10 minutes during day); at a common 10-minute threshold, night on-time is 28.35%.

## Rebuild and verification

Run `npm run build:data`, `npm test`, and `npm run verify:sql`. The Q10 query separately checks duplicate order and refund rows. The CFO memo distinguishes the full 16-week source period from the eight-week launch/experiment window.
