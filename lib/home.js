"use strict";
/**
 * Homeowners Coverage Estimator — pure core logic.
 * Sample/illustrative model only: not a quote, not insurance advice.
 * All money is integer cents. Premium steps are applied sequentially and
 * recorded, so base + sum(step deltas) === final premium, exactly.
 */

const DEFAULT_PLAN = {
  squareFeet: 1800,
  rebuildCostPerSqftCents: 22000, // $220/sq ft sample rebuild cost
  currentDwellingLimitCents: 30000000, // $300,000 Coverage A limit
  personalPropertyValueCents: 18000000, // $180,000 of belongings
  liabilityLimitCents: 30000000, // $300,000 Coverage E
  assetsToProtectCents: 25000000,
  deductibleCents: 100000, // $1,000
  emergencyFundCents: 600000,
  monthlyRentCents: 220000, // rent while rebuilding (loss of use)
  constructionType: "frame",
  roofAgeYears: 8,
  claimsLast5Years: 0,
  distanceToFireStationMiles: 3,
  windDeductiblePct: 0, // separate hurricane/wind deductible, % of dwelling limit
  hasSecuritySystem: true,
  bundleDiscount: true,
  replacementCostContents: true,
};

const CONSTRUCTION_FACTORS = { frame: 1.0, masonry: 0.9, "fire-resistive": 0.82 };
const DEDUCTIBLE_FACTORS = { 50000: 1.08, 100000: 1.0, 250000: 0.92, 500000: 0.86 };
const LIABILITY_FACTORS = { 10000000: 0.97, 30000000: 1.0, 50000000: 1.03, 100000000: 1.06 };
const WIND_FACTORS = { 0: 1.0, 1: 0.97, 2: 0.94, 5: 0.88 };
const BASE_RATE_PER_1000_CENTS = 360; // $3.60 per $1,000 of dwelling limit (sample)
const COINSURANCE_PCT = 0.8; // insure to at least 80% of replacement cost
const PARTIAL_LOSS_EXAMPLE_CENTS = 5000000; // $50,000 partial-loss example
const ACV_DEPRECIATION_PCT = 0.4; // illustrative actual-cash-value haircut

function roofFactor(years) {
  if (years <= 5) return 0.95;
  if (years <= 10) return 1.0;
  if (years <= 15) return 1.07;
  if (years <= 20) return 1.15;
  return 1.25;
}
function distanceFactor(miles) {
  if (miles <= 5) return 1.0;
  if (miles <= 10) return 1.1;
  return 1.2;
}

function validate(input) {
  const plan = { ...DEFAULT_PLAN, ...(input || {}) };
  const errors = {};
  const num = (field, min, max, integer = true) => {
    const v = plan[field];
    if (typeof v !== "number" || !Number.isFinite(v) || (integer && !Number.isInteger(v)) || v < min || v > max)
      errors[field] = `must be a number between ${min} and ${max}`;
  };
  num("squareFeet", 200, 20000);
  num("rebuildCostPerSqftCents", 5000, 200000);
  num("currentDwellingLimitCents", 0, 1000000000);
  num("personalPropertyValueCents", 0, 1000000000);
  num("assetsToProtectCents", 0, 10000000000);
  num("emergencyFundCents", 0, 1000000000);
  num("monthlyRentCents", 0, 10000000);
  num("roofAgeYears", 0, 60);
  num("claimsLast5Years", 0, 5);
  num("distanceToFireStationMiles", 0, 100, false);
  if (!(plan.constructionType in CONSTRUCTION_FACTORS))
    errors.constructionType = "must be frame, masonry, or fire-resistive";
  if (!(plan.deductibleCents in DEDUCTIBLE_FACTORS))
    errors.deductibleCents = "must be one of 50000, 100000, 250000, 500000 (cents)";
  if (!(plan.liabilityLimitCents in LIABILITY_FACTORS))
    errors.liabilityLimitCents = "must be one of 10000000, 30000000, 50000000, 100000000 (cents)";
  if (!(plan.windDeductiblePct in WIND_FACTORS))
    errors.windDeductiblePct = "must be one of 0, 1, 2, 5";
  for (const f of ["hasSecuritySystem", "bundleDiscount", "replacementCostContents"])
    if (typeof plan[f] !== "boolean") errors[f] = "must be a boolean";
  if (Object.keys(errors).length) {
    const err = new Error("Validation failed");
    err.errors = errors;
    throw err;
  }
  return plan;
}

/** Sample premium with an exact, recorded step breakdown. */
function premium(plan) {
  const baseCents = Math.round((plan.currentDwellingLimitCents / 100000) * BASE_RATE_PER_1000_CENTS);
  const steps = [];
  let running = baseCents;
  const apply = (label, factor, note) => {
    const next = Math.round(running * factor);
    steps.push({ label, factor, deltaCents: next - running, runningCents: next, note });
    running = next;
  };
  apply(`Construction (${plan.constructionType})`, CONSTRUCTION_FACTORS[plan.constructionType], "Masonry/fire-resistive construction burns less readily in this sample model.");
  apply(`Roof age (${plan.roofAgeYears} yrs)`, roofFactor(plan.roofAgeYears), "Older roofs mean more water-damage claims.");
  apply(`Claims in last 5 years (${plan.claimsLast5Years})`, Math.pow(1.2, plan.claimsLast5Years), "+20% per claim, compounding.");
  apply(`Fire-station distance (${plan.distanceToFireStationMiles} mi)`, distanceFactor(plan.distanceToFireStationMiles), "Farther from a fire station = larger expected fire loss.");
  apply(`Deductible ($${plan.deductibleCents / 100})`, DEDUCTIBLE_FACTORS[plan.deductibleCents], "Higher deductible, lower premium — if you can afford the deductible.");
  apply(`Liability limit ($${plan.liabilityLimitCents / 100})`, LIABILITY_FACTORS[plan.liabilityLimitCents], "More liability cover costs only a few percent more.");
  apply(`Wind deductible (${plan.windDeductiblePct}% of dwelling limit)`, WIND_FACTORS[plan.windDeductiblePct], "A percentage wind deductible trades premium for a much larger storm out-of-pocket.");
  if (plan.hasSecuritySystem) apply("Security system discount", 0.95, "-5% sample discount.");
  if (plan.bundleDiscount) apply("Bundle discount", 0.9, "-10% sample discount for bundling home + auto.");
  return { baseCents, steps, annualCents: running, monthlyCents: Math.round(running / 12) };
}

function analyze(input) {
  const plan = validate(input);
  const replacementCostCents = plan.squareFeet * plan.rebuildCostPerSqftCents;
  const limit = plan.currentDwellingLimitCents;
  const dwellingRatio = replacementCostCents ? limit / replacementCostCents : 0;
  const coinsuranceThresholdCents = Math.round(replacementCostCents * COINSURANCE_PCT);
  const meetsCoinsurance = limit >= coinsuranceThresholdCents;
  const dwellingGapCents = Math.max(0, replacementCostCents - limit);

  // Recommended coverages derived from full replacement cost (typical % rules).
  const recommended = {
    dwellingCents: replacementCostCents, // Coverage A: 100% of rebuild cost
    otherStructuresCents: Math.round(replacementCostCents * 0.1), // B: 10% of A
    personalPropertyCents: Math.max(Math.round(replacementCostCents * 0.5), plan.personalPropertyValueCents), // C: 50% of A or belongings value
    lossOfUseCents: Math.round(replacementCostCents * 0.2), // D: 20% of A
    liabilityCents: Math.max(30000000, Math.ceil(plan.assetsToProtectCents / 10000000) * 10000000), // E: at least $300k, rounded up to assets
    medicalPaymentsCents: 500000, // F: $5,000 sample
  };
  // What the current limit typically implies for B/C/D (percentages of current A).
  const impliedCurrent = {
    otherStructuresCents: Math.round(limit * 0.1),
    personalPropertyCents: Math.round(limit * 0.5),
    lossOfUseCents: Math.round(limit * 0.2),
  };
  const contentsGapCents = Math.max(0, plan.personalPropertyValueCents - impliedCurrent.personalPropertyCents);
  const lossOfUseMonths = plan.monthlyRentCents ? impliedCurrent.lossOfUseCents / plan.monthlyRentCents : null;
  const recommendedLossOfUseMonths = plan.monthlyRentCents ? recommended.lossOfUseCents / plan.monthlyRentCents : null;
  const liabilityGapCents = Math.max(0, recommended.liabilityCents - plan.liabilityLimitCents);
  const windDeductibleCents = Math.round(limit * (plan.windDeductiblePct / 100));

  // Claim examples: total loss and a $50k partial loss (coinsurance penalty).
  const totalLossPayoutCents = Math.max(0, Math.min(limit, replacementCostCents) - plan.deductibleCents);
  const totalLossOutOfPocketCents = replacementCostCents - totalLossPayoutCents;
  const partialLossPayoutCents = meetsCoinsurance
    ? Math.max(0, Math.min(PARTIAL_LOSS_EXAMPLE_CENTS, limit) - plan.deductibleCents)
    : Math.max(0, Math.min(limit, Math.round(PARTIAL_LOSS_EXAMPLE_CENTS * (limit / coinsuranceThresholdCents))) - plan.deductibleCents);
  const partialLossPenaltyCents = Math.max(0, PARTIAL_LOSS_EXAMPLE_CENTS - plan.deductibleCents - partialLossPayoutCents);
  const acvContentsPayoutCents = plan.replacementCostContents
    ? null
    : Math.round(Math.min(impliedCurrent.personalPropertyCents, plan.personalPropertyValueCents) * (1 - ACV_DEPRECIATION_PCT));

  // Explainable coverage score (weights sum to 100).
  const components = [
    { label: "Dwelling vs rebuild cost", weight: 50, earned: 50 * Math.min(dwellingRatio, 1) },
    { label: "Belongings covered", weight: 15, earned: 15 * (plan.personalPropertyValueCents ? Math.min(impliedCurrent.personalPropertyCents / plan.personalPropertyValueCents, 1) : 1) },
    { label: "Liability vs assets", weight: 20, earned: 20 * Math.min(plan.liabilityLimitCents / recommended.liabilityCents, 1) },
    { label: "Deductible affordable", weight: 5, earned: 5 * (plan.deductibleCents ? Math.min(plan.emergencyFundCents / plan.deductibleCents, 1) : 1) },
    { label: "Loss of use", weight: 10, earned: 10 * (recommended.lossOfUseCents ? Math.min(impliedCurrent.lossOfUseCents / recommended.lossOfUseCents, 1) : 1) },
  ].map((c) => ({ ...c, earned: Math.round(c.earned * 10) / 10 }));
  const score = Math.round(components.reduce((s, c) => s + c.earned, 0));
  const status = score >= 90 ? "well-covered" : score >= 75 ? "mostly-covered" : score >= 50 ? "gaps" : "underinsured";

  const warnings = [];
  if (!meetsCoinsurance)
    warnings.push(`Dwelling limit is below 80% of rebuild cost: partial claims are reduced proportionally (coinsurance penalty) — the $50,000 example pays $${(partialLossPayoutCents / 100).toLocaleString()} instead of $${((PARTIAL_LOSS_EXAMPLE_CENTS - plan.deductibleCents) / 100).toLocaleString()}.`);
  else if (dwellingGapCents > 0)
    warnings.push(`Dwelling limit passes the 80% rule but is still $${(dwellingGapCents / 100).toLocaleString()} short of full rebuild cost — a total loss leaves that gap on you.`);
  if (contentsGapCents > 0)
    warnings.push(`Belongings are worth $${(plan.personalPropertyValueCents / 100).toLocaleString()} but the implied contents limit is $${(impliedCurrent.personalPropertyCents / 100).toLocaleString()} — a $${(contentsGapCents / 100).toLocaleString()} gap.`);
  if (!plan.replacementCostContents)
    warnings.push(`Actual-cash-value contents cover pays depreciated value: on a total contents loss this sample model pays about $${(acvContentsPayoutCents / 100).toLocaleString()} instead of replacement cost.`);
  if (liabilityGapCents > 0)
    warnings.push(`Liability limit is $${(liabilityGapCents / 100).toLocaleString()} below the recommended $${(recommended.liabilityCents / 100).toLocaleString()} for your assets.`);
  if (plan.deductibleCents > plan.emergencyFundCents)
    warnings.push("Deductible is larger than the emergency fund — a claim would mean borrowing the difference.");
  if (windDeductibleCents > plan.emergencyFundCents)
    warnings.push(`The ${plan.windDeductiblePct}% wind deductible is $${(windDeductibleCents / 100).toLocaleString()} on this limit — more than the emergency fund. Percentage deductibles surprise people after storms.`);
  if (plan.roofAgeYears > 15) warnings.push("Roof over 15 years old raises the sample premium and can limit eligibility with some insurers.");
  if (plan.claimsLast5Years > 0) warnings.push("Recent claims raise the sample premium 20% each, compounding.");
  if (plan.distanceToFireStationMiles > 5) warnings.push("More than 5 miles from a fire station raises the sample premium.");

  return {
    plan, replacementCostCents, dwellingRatio: Math.round(dwellingRatio * 1000) / 1000,
    coinsuranceThresholdCents, meetsCoinsurance, dwellingGapCents,
    recommended, impliedCurrent, contentsGapCents,
    lossOfUseMonths: lossOfUseMonths === null ? null : Math.round(lossOfUseMonths * 10) / 10,
    recommendedLossOfUseMonths: recommendedLossOfUseMonths === null ? null : Math.round(recommendedLossOfUseMonths * 10) / 10,
    liabilityGapCents, windDeductibleCents,
    totalLossPayoutCents, totalLossOutOfPocketCents,
    partialLossExampleCents: PARTIAL_LOSS_EXAMPLE_CENTS, partialLossPayoutCents, partialLossPenaltyCents,
    acvContentsPayoutCents, score, status, scoreComponents: components,
    premium: premium(plan), warnings,
    disclaimer: "Sample data and illustrative factors only — not a quote from any insurer and not insurance advice.",
  };
}

/** What-if tables: every row reruns analyze() with one input changed. */
function sensitivity(input) {
  const plan = validate(input);
  const current = analyze(plan);
  const full = analyze({ ...plan, currentDwellingLimitCents: current.replacementCostCents });
  const deductibleOptions = Object.keys(DEDUCTIBLE_FACTORS).map(Number).sort((a, b) => a - b).map((d) => {
    const a = analyze({ ...plan, deductibleCents: d });
    return { deductibleCents: d, annualPremiumCents: a.premium.annualCents, deltaVsCurrentCents: a.premium.annualCents - current.premium.annualCents, affordable: plan.emergencyFundCents >= d };
  });
  const liabilityOptions = Object.keys(LIABILITY_FACTORS).map(Number).sort((a, b) => a - b).map((l) => {
    const a = analyze({ ...plan, liabilityLimitCents: l });
    return { liabilityLimitCents: l, annualPremiumCents: a.premium.annualCents, deltaVsCurrentCents: a.premium.annualCents - current.premium.annualCents };
  });
  const windOptions = Object.keys(WIND_FACTORS).map(Number).sort((a, b) => a - b).map((w) => {
    const a = analyze({ ...plan, windDeductiblePct: w });
    return { windDeductiblePct: w, windDeductibleCents: a.windDeductibleCents, annualPremiumCents: a.premium.annualCents, deltaVsCurrentCents: a.premium.annualCents - current.premium.annualCents };
  });
  return {
    fullReplacement: {
      limitCents: current.replacementCostCents,
      annualPremiumCents: full.premium.annualCents,
      extraPremiumCents: full.premium.annualCents - current.premium.annualCents,
      gapClosedCents: current.dwellingGapCents,
      score: full.score,
    },
    deductibleOptions, liabilityOptions, windOptions,
    bundleSavingCents: plan.bundleDiscount ? analyze({ ...plan, bundleDiscount: false }).premium.annualCents - current.premium.annualCents : 0,
    securitySavingCents: plan.hasSecuritySystem ? analyze({ ...plan, hasSecuritySystem: false }).premium.annualCents - current.premium.annualCents : 0,
  };
}

function createStore() {
  let nextId = 1;
  const scenarios = [];
  return {
    list: () => scenarios.map((s) => ({ ...s })),
    add(name, planInput) {
      const analysis = analyze(planInput); // validates
      const scenario = { id: nextId++, name: String(name || `Scenario ${nextId - 1}`).slice(0, 80), plan: analysis.plan, score: analysis.score, annualPremiumCents: analysis.premium.annualCents };
      scenarios.push(scenario);
      return { ...scenario };
    },
    remove(id) {
      const i = scenarios.findIndex((s) => s.id === Number(id));
      if (i < 0) return false;
      scenarios.splice(i, 1);
      return true;
    },
  };
}

module.exports = { DEFAULT_PLAN, analyze, sensitivity, validate, createStore, roofFactor, distanceFactor };
