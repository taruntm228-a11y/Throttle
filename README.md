# Throttle

Paid media pacing for Latin American markets. Load the media plan and the daily delivery export, and Throttle tells you which lines are off pace, why, and what to change today.

Built as a working concept by Tarun Mishra. The sample month uses made-up numbers.

## What it does

- **Paces every market and platform against the media plan**, in USD or local currency (MXN, BRL, COP, CLP), rolled up to USD. The sample month uses USD budgets of $10K–$50K per line, with CPMs set inside 2026 public benchmark ranges for each country.
- **Weights the plan around moments.** A race weekend gets more budget, a retail sale where auctions get expensive gets less. Pacing is judged against that curve, not a straight line.
- **Flags what needs action today, ranked by dollars at stake:**
  - Underspend and overspend vs. the plan (projected month-end)
  - Delivery stalls (rejected ads, billing holds, paused campaigns)
  - Creative fatigue at ad level
  - CPM spikes, with expected spikes during clutter moments explained instead of alarmed
  - Missing data, so a late export isn't mistaken for zero spend
- **Recommends tomorrow's budget** that lands the month on plan.
- **Writes the daily team update** in English, Spanish or Portuguese from the same numbers.

## How the math works

| Piece | Rule |
|---|---|
| Daily plan | Monthly budget spread across days by weight. Weight is 1, multiplied by every moment active that day (ramp start through event end). Always sums back to the budget. |
| Projection | Spend to date + remaining plan × recent run rate (last 5 days actual ÷ last 5 days plan, capped at 3×). |
| Status | Projected month-end within ±10% of budget = on pace, ±10–20% = watch, beyond 20% = act now. |
| Stall | Yesterday's spend under 35% of the prior 7-day average. |
| Fatigue | Last 3 days vs. the 7 before: CTR down ≥20% **and** frequency up ≥15%, at least 30K impressions in each window, and the CTR drop significant at p < 0.01 (one-sided two-proportion z-test). |
| CPM spike | Last 3 days vs. the 14 normal days before (clutter-moment days excluded from the baseline), up ≥30% on at least 50K impressions. |
| Tomorrow's budget | (Budget − spent) × tomorrow's weight ÷ remaining weights. |

Every threshold is editable in the app under Rules.

## Why rules, not AI

Pacing is a daily routine. The same inputs should give the same answer every morning, and every alert should be explainable. No AI is used to compute anything or write the update.

## Proof it works

`npm test` runs the engine on the sample month, which has six problems planted in it:

1. Brazil Meta under-delivering from Nov 10
2. Mexico TikTok running 45% hot after Buen Fin
3. Colombia YouTube ads disapproved on Nov 18
4. Brazil TikTok hook wearing out
5. Chile Meta CPMs up 50% from Nov 17
6. Mexico Snapchat export missing for Nov 19

The tests check that Throttle catches all six and raises **no other actionable alert**, that the Buen Fin CPM rise is explained rather than flagged, that Brazil YouTube stays green even though straight-line pacing would call it 13% hot, and that clean data produces zero alerts.

## Limits

- Platform budget caps (e.g. Google's 2× daily / 30.4× monthly, Meta's 75% daily flex) protect each platform's own setting. Throttle protects the plan across platforms. It does not change budgets in the platforms.
- Data comes from CSV exports. Live API connectors are the next step.
- Exchange rates are fetched live when possible, otherwise approximate fallback rates are used and labelled.
- Moment weights are a planning choice, not a forecast.

## Data format

**Media plan:** `market, platform, month (YYYY-MM), currency, budget`

**Daily delivery export (ad level):** `date, market, platform, campaign, ad, currency, spend, impressions, clicks, reach`

Sample files are in `public/sample/`.

## Run it

```
npm install
npm test
npm run dev
```

Stack: Next.js, TypeScript, Tailwind, Recharts, Papa Parse, Zod, Vitest. Data stays in the browser.
