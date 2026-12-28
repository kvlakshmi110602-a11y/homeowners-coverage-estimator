# Homeowners Coverage Estimator

A full-stack sample project by **Venkata Lakshmi Kothapalli** (Full Stack Developer, United States) that answers the question most homeowners tools skip: **is your dwelling limit actually enough to rebuild — and what happens on a partial claim if it isn't?**

> Sample data and illustrative factors only. This is not a quote from any insurer and not insurance advice. No real customer or company data is used.

## What it does

Enter living area, rebuild cost per sq ft, current dwelling limit, belongings value, liability limit, deductible, construction, roof age, claims history, and more. The app computes:

- **Rebuild cost and the gap** — default: 1,800 sq ft × $220 = **$396,000** rebuild cost vs a $300,000 limit = a **$96,000 gap** (76% covered).
- **The 80% coinsurance rule** — insure below 80% of rebuild cost ($316,800 here) and even *partial* claims are cut proportionally: a $50,000 partial loss pays **$46,348** instead of $49,000 after the deductible — a $2,652 penalty most people never hear about until they claim.
- **Recommended Coverages A–F** derived from full replacement cost (A dwelling 100%, B other structures 10% of A, C personal property 50% of A or belongings value, D loss of use 20% of A, E liability at least $300k rounded up to assets, F medical payments $5k), compared with what the current limit implies.
- **Claim examples** — total loss payout and out-of-pocket ($97,000 in the default: gap + deductible), contents gap, loss-of-use months of rent, actual-cash-value vs replacement-cost contents (40% illustrative depreciation).
- **Percentage wind deductible in dollars** — 2% sounds small; on a $300,000 limit it is a **$6,000** storm deductible, and 5% is $15,000.
- **Explainable sample premium** — base $3.60 per $1,000 of dwelling limit, then construction, roof age, claims (+20% each, compounding), fire-station distance, deductible, liability, wind deductible, security and bundle discounts applied step by step. Base + every step delta = final premium, exactly, in integer cents. Default: **$923/yr**.
- **Coverage score (0–100)** with weighted, explainable components (dwelling 50, liability 20, belongings 15, loss of use 10, deductible affordability 5). Default: **83, mostly covered**.
- **What-if tables** — raising the limit to full rebuild cost closes the $96,000 gap for about **$295/yr more** and scores 100; $300k → $1M liability costs only **$55/yr more** in the sample model; deductible and wind-deductible options with affordability flags.

## Tech stack

React.js · TypeScript · JavaScript (ES6+) · Node.js REST APIs · HTML5 · CSS3 · WCAG accessibility (labels, `role="alert"`, `aria-live` results, visible focus) · Jest-style testing approach with Node's built-in test runner · Git/GitHub

## Architecture

One pure core, `lib/home.js`, holds validation, coverage math, the coinsurance penalty, the premium step engine, the score, and sensitivity — shared by the REST API and the tests so UI, API, and tests can never disagree. `server/server.js` is a zero-dependency Node.js REST API, `public/index.html` is the accessible demo page, and `src/` mirrors it in React + TypeScript. Saved scenarios live in an in-memory store (reset on restart).

```mermaid
flowchart LR
    UI["Estimator UI<br/>React + TypeScript"] --> API["POST /api/analyze<br/>Node.js REST API"]
    API --> CORE["lib/home.js<br/>rebuild gap · 80% coinsurance · A–F · premium steps"]
    CORE --> SENS["Sensitivity<br/>full replacement · deductible · liability · wind %"]
    SENS --> VAL["Validation<br/>400 + field errors"]
    VAL --> STORE["Saved scenarios<br/>in-memory via REST"]
```

![Architecture diagram](docs/architecture.svg)

## API

| Method | Route | Purpose |
|---|---|---|
| GET | `/` | Accessible demo page |
| GET | `/api/defaults` | Default sample plan |
| POST | `/api/analyze` | `{ analysis, sensitivity }` for a plan (400 + field errors on invalid input) |
| GET | `/api/scenarios` | List saved scenarios |
| POST | `/api/scenarios` | Save a scenario (`{ name, plan }`) |
| DELETE | `/api/scenarios/:id` | Delete a saved scenario |

## Run it

```bash
npm start   # http://localhost:3033 (PORT env var overrides)
npm test    # 16 tests, Node's built-in runner, no install needed
```

Try it: `POST /api/analyze` with `{}` for the default; set `currentDwellingLimitCents` to `39600000` and watch the score hit 100; set `windDeductiblePct` to `5` and read the $15,000 warning; set `replacementCostContents` to `false` to see the actual-cash-value haircut.

## Key ideas

- **Market value ≠ rebuild cost.** Land doesn't burn; the dwelling limit should track construction cost, which is why the estimator starts from sq ft × rebuild cost.
- **Underinsuring taxes partial claims too** (the 80% coinsurance rule), not just total losses.
- **Percentage deductibles** convert to surprisingly large dollar amounts — always show the dollars.
- **Liability cover is cheap relative to assets** — the what-if table makes the $300k → $1M step a $55/yr decision in the sample model.
- **Integer cents everywhere**, each premium step rounded once with the exact delta recorded, so the breakdown always reconciles.

## Contact

Venkata Lakshmi Kothapalli — vlakshmik1106@gmail.com — https://venkata-lakshmi-kothapalli.netlify.app/
