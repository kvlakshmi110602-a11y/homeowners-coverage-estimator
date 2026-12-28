export interface HomePlan {
  squareFeet: number;
  rebuildCostPerSqftCents: number;
  currentDwellingLimitCents: number;
  personalPropertyValueCents: number;
  liabilityLimitCents: number;
  assetsToProtectCents: number;
  deductibleCents: number;
  emergencyFundCents: number;
  monthlyRentCents: number;
  constructionType: "frame" | "masonry" | "fire-resistive";
  roofAgeYears: number;
  claimsLast5Years: number;
  distanceToFireStationMiles: number;
  windDeductiblePct: 0 | 1 | 2 | 5;
  hasSecuritySystem: boolean;
  bundleDiscount: boolean;
  replacementCostContents: boolean;
}

export interface PremiumStep {
  label: string;
  factor: number;
  deltaCents: number;
  runningCents: number;
  note: string;
}

export interface HomeAnalysis {
  plan: HomePlan;
  replacementCostCents: number;
  dwellingRatio: number;
  coinsuranceThresholdCents: number;
  meetsCoinsurance: boolean;
  dwellingGapCents: number;
  recommended: {
    dwellingCents: number;
    otherStructuresCents: number;
    personalPropertyCents: number;
    lossOfUseCents: number;
    liabilityCents: number;
    medicalPaymentsCents: number;
  };
  impliedCurrent: {
    otherStructuresCents: number;
    personalPropertyCents: number;
    lossOfUseCents: number;
  };
  contentsGapCents: number;
  lossOfUseMonths: number | null;
  liabilityGapCents: number;
  windDeductibleCents: number;
  totalLossPayoutCents: number;
  totalLossOutOfPocketCents: number;
  partialLossExampleCents: number;
  partialLossPayoutCents: number;
  partialLossPenaltyCents: number;
  score: number;
  status: "well-covered" | "mostly-covered" | "gaps" | "underinsured";
  premium: { baseCents: number; steps: PremiumStep[]; annualCents: number; monthlyCents: number };
  warnings: string[];
  disclaimer: string;
}
