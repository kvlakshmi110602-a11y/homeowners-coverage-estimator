"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { DEFAULT_PLAN, analyze, sensitivity, validate, createStore, roofFactor, distanceFactor } = require("../lib/home");

test("default: replacement cost, ratio, and gap", () => {
  const a = analyze({});
  assert.equal(a.replacementCostCents, 39600000); // 1,800 sq ft x $220
  assert.equal(a.dwellingRatio, 0.758);
  assert.equal(a.dwellingGapCents, 9600000);
  assert.equal(a.meetsCoinsurance, false);
  assert.equal(a.coinsuranceThresholdCents, 31680000);
});

test("recommended Coverages A-F derive from replacement cost", () => {
  const a = analyze({});
  assert.equal(a.recommended.dwellingCents, 39600000);
  assert.equal(a.recommended.otherStructuresCents, 3960000); // 10% of A
  assert.equal(a.recommended.personalPropertyCents, 19800000); // 50% of A
  assert.equal(a.recommended.lossOfUseCents, 7920000); // 20% of A
  assert.equal(a.recommended.liabilityCents, 30000000);
  assert.equal(a.recommended.medicalPaymentsCents, 500000);
});

test("contents recommendation rises to belongings value when higher", () => {
  const a = analyze({ personalPropertyValueCents: 25000000 });
  assert.equal(a.recommended.personalPropertyCents, 25000000);
  assert.equal(a.contentsGapCents, 10000000); // implied current is $150k
});

test("coinsurance penalty reduces the $50k partial-loss example", () => {
  const a = analyze({});
  assert.equal(a.partialLossPayoutCents, 4634848); // 50k x 300/316.8 - 1k
  assert.equal(a.partialLossPenaltyCents, 265152);
});

test("at or above 80% there is no partial-loss penalty", () => {
  const a = analyze({ currentDwellingLimitCents: 31680000 });
  assert.equal(a.meetsCoinsurance, true);
  assert.equal(a.partialLossPayoutCents, 4900000);
  assert.equal(a.partialLossPenaltyCents, 0);
});

test("total loss leaves gap plus deductible out of pocket", () => {
  const a = analyze({});
  assert.equal(a.totalLossPayoutCents, 29900000);
  assert.equal(a.totalLossOutOfPocketCents, 9700000); // $96k gap + $1k deductible
});

test("full replacement limit scores 100 with no gap", () => {
  const a = analyze({ currentDwellingLimitCents: 39600000 });
  assert.equal(a.score, 100);
  assert.equal(a.status, "well-covered");
  assert.equal(a.dwellingGapCents, 0);
});

test("default score components sum to the score", () => {
  const a = analyze({});
  assert.equal(a.score, 83);
  assert.equal(a.status, "mostly-covered");
  assert.equal(Math.round(a.scoreComponents.reduce((s, c) => s + c.earned, 0)), 83);
  assert.equal(a.scoreComponents.reduce((s, c) => s + c.weight, 0), 100);
});

test("premium steps are exact: base + deltas = annual", () => {
  const a = analyze({});
  assert.equal(a.premium.baseCents, 108000);
  assert.equal(a.premium.annualCents, 92340);
  const sum = a.premium.baseCents + a.premium.steps.reduce((s, x) => s + x.deltaCents, 0);
  assert.equal(sum, a.premium.annualCents);
});

test("claims compound +20% each; old roof and distance load premium", () => {
  const base = analyze({}).premium.annualCents;
  assert.ok(analyze({ claimsLast5Years: 2 }).premium.annualCents > base * 1.4);
  assert.equal(roofFactor(5), 0.95); assert.equal(roofFactor(20), 1.15); assert.equal(roofFactor(21), 1.25);
  assert.equal(distanceFactor(5), 1.0); assert.equal(distanceFactor(6), 1.1); assert.equal(distanceFactor(11), 1.2);
});

test("percentage wind deductible converts to dollars and warns past the fund", () => {
  const a = analyze({ windDeductiblePct: 5 });
  assert.equal(a.windDeductibleCents, 1500000); // 5% of $300k
  assert.ok(a.warnings.some((w) => w.includes("wind deductible")));
  assert.ok(a.premium.annualCents < analyze({}).premium.annualCents);
});

test("ACV contents pays depreciated value; replacement-cost does not", () => {
  assert.equal(analyze({}).acvContentsPayoutCents, null);
  assert.equal(analyze({ replacementCostContents: false }).acvContentsPayoutCents, 9000000); // $150k x 60%
});

test("liability recommendation rounds assets up, minimum $300k", () => {
  assert.equal(analyze({ assetsToProtectCents: 0 }).recommended.liabilityCents, 30000000);
  const a = analyze({ assetsToProtectCents: 72000000 });
  assert.equal(a.recommended.liabilityCents, 80000000);
  assert.equal(a.liabilityGapCents, 50000000);
});

test("sensitivity: full replacement closes the gap for ~$295/yr more", () => {
  const s = sensitivity({});
  assert.equal(s.fullReplacement.gapClosedCents, 9600000);
  assert.equal(s.fullReplacement.extraPremiumCents, 29549);
  assert.equal(s.fullReplacement.score, 100);
  assert.equal(s.deductibleOptions.length, 4);
  assert.equal(s.liabilityOptions.length, 4);
  assert.equal(s.windOptions.length, 4);
  // $300k -> $1M liability costs only $55.40/yr more in the sample model
  assert.equal(s.liabilityOptions[3].deltaVsCurrentCents, 5540);
});

test("validation rejects bad enums and out-of-range values with field errors", () => {
  assert.throws(() => validate({ constructionType: "straw" }), (e) => !!e.errors.constructionType);
  assert.throws(() => validate({ deductibleCents: 123 }), (e) => !!e.errors.deductibleCents);
  assert.throws(() => validate({ windDeductiblePct: 3 }), (e) => !!e.errors.windDeductiblePct);
  assert.throws(() => validate({ squareFeet: 10 }), (e) => !!e.errors.squareFeet);
  assert.equal(validate({}).squareFeet, DEFAULT_PLAN.squareFeet);
});

test("scenario store adds, lists, and removes; invalid plans rejected", () => {
  const store = createStore();
  const s = store.add("Default home", {});
  assert.equal(s.score, 83);
  assert.equal(store.list().length, 1);
  assert.equal(store.remove(s.id), true);
  assert.equal(store.remove(999), false);
  assert.throws(() => store.add("bad", { roofAgeYears: 99 }));
});
