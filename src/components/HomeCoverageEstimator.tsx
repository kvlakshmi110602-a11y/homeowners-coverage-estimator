import React, { useEffect, useState } from "react";
import type { HomeAnalysis, HomePlan } from "../types";

const money = (cents: number) =>
  "$" + (cents / 100).toLocaleString(undefined, { maximumFractionDigits: cents % 100 ? 2 : 0 });

/**
 * Accessible homeowners coverage estimator. The Node.js REST API owns all
 * math (lib/home.js) so the UI, API, and tests can never disagree.
 * Sample data only — not a quote or insurance advice.
 */
export function HomeCoverageEstimator() {
  const [plan, setPlan] = useState<HomePlan | null>(null);
  const [analysis, setAnalysis] = useState<HomeAnalysis | null>(null);
  const [error, setError] = useState<string>("");

  useEffect(() => {
    fetch("/api/defaults")
      .then((r) => r.json())
      .then((d) => setPlan(d.defaultPlan))
      .catch(() => setError("Could not load defaults."));
  }, []);

  useEffect(() => {
    if (!plan) return;
    fetch("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(plan),
    })
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) {
          setError(
            "Please fix: " +
              Object.entries(data.fields || {})
                .map(([k, v]) => `${k} ${v}`)
                .join("; ")
          );
          return;
        }
        setError("");
        setAnalysis(data.analysis);
      })
      .catch(() => setError("Could not reach the API."));
  }, [plan]);

  if (!plan) return <p>Loading…</p>;
  const set = (patch: Partial<HomePlan>) => setPlan({ ...plan, ...patch });
  const dollars = (label: string, field: keyof HomePlan) => (
    <label>
      {label}
      <input
        type="number"
        min={0}
        value={Number(plan[field]) / 100}
        onChange={(e) => set({ [field]: Math.round(Number(e.target.value) * 100) } as Partial<HomePlan>)}
      />
    </label>
  );

  return (
    <main>
      <h1>Homeowners Coverage Estimator</h1>
      <p>
        Is your dwelling limit enough to rebuild? Sample model only — not a quote and not
        insurance advice.
      </p>
      <form aria-label="Home and coverage inputs" onSubmit={(e) => e.preventDefault()}>
        <label>
          Living area (sq ft)
          <input type="number" min={200} value={plan.squareFeet}
            onChange={(e) => set({ squareFeet: Number(e.target.value) })} />
        </label>
        {dollars("Rebuild cost per sq ft ($)", "rebuildCostPerSqftCents")}
        {dollars("Current dwelling limit ($)", "currentDwellingLimitCents")}
        {dollars("Belongings value ($)", "personalPropertyValueCents")}
        {dollars("Assets to protect ($)", "assetsToProtectCents")}
        {dollars("Emergency fund ($)", "emergencyFundCents")}
        <label>
          Construction
          <select value={plan.constructionType}
            onChange={(e) => set({ constructionType: e.target.value as HomePlan["constructionType"] })}>
            <option value="frame">Frame</option>
            <option value="masonry">Masonry</option>
            <option value="fire-resistive">Fire-resistive</option>
          </select>
        </label>
        <label>
          Deductible
          <select value={plan.deductibleCents}
            onChange={(e) => set({ deductibleCents: Number(e.target.value) })}>
            {[50000, 100000, 250000, 500000].map((d) => (
              <option key={d} value={d}>{money(d)}</option>
            ))}
          </select>
        </label>
        <label>
          Wind deductible (% of dwelling limit)
          <select value={plan.windDeductiblePct}
            onChange={(e) => set({ windDeductiblePct: Number(e.target.value) as HomePlan["windDeductiblePct"] })}>
            <option value={0}>None (flat deductible)</option>
            <option value={1}>1%</option>
            <option value={2}>2%</option>
            <option value={5}>5%</option>
          </select>
        </label>
        <label>
          <input type="checkbox" checked={plan.bundleDiscount}
            onChange={(e) => set({ bundleDiscount: e.target.checked })} /> Bundle home + auto
        </label>
        <label>
          <input type="checkbox" checked={plan.hasSecuritySystem}
            onChange={(e) => set({ hasSecuritySystem: e.target.checked })} /> Security system
        </label>
      </form>
      {error && <p role="alert">{error}</p>}
      {analysis && (
        <section aria-live="polite" aria-label="Coverage estimate results">
          <h2>Coverage score: {analysis.score}/100 ({analysis.status.replace(/-/g, " ")})</h2>
          <p>
            Rebuild cost {money(analysis.replacementCostCents)}; current limit covers{" "}
            {Math.round(analysis.dwellingRatio * 100)}% — gap {money(analysis.dwellingGapCents)}.{" "}
            {analysis.meetsCoinsurance
              ? "Passes the 80% coinsurance rule."
              : `Below the 80% coinsurance threshold (${money(analysis.coinsuranceThresholdCents)}) — partial claims are cut proportionally.`}
          </p>
          <p>
            A {money(analysis.partialLossExampleCents)} partial loss pays{" "}
            {money(analysis.partialLossPayoutCents)}
            {analysis.partialLossPenaltyCents
              ? ` (coinsurance penalty ${money(analysis.partialLossPenaltyCents)})`
              : ""}
            . Sample premium {money(analysis.premium.annualCents)}/yr.
          </p>
          <table>
            <thead><tr><th>Coverage</th><th>Recommended</th><th>Current / implied</th></tr></thead>
            <tbody>
              <tr><td>A — Dwelling</td><td>{money(analysis.recommended.dwellingCents)}</td><td>{money(plan.currentDwellingLimitCents)}</td></tr>
              <tr><td>B — Other structures</td><td>{money(analysis.recommended.otherStructuresCents)}</td><td>{money(analysis.impliedCurrent.otherStructuresCents)}</td></tr>
              <tr><td>C — Personal property</td><td>{money(analysis.recommended.personalPropertyCents)}</td><td>{money(analysis.impliedCurrent.personalPropertyCents)}</td></tr>
              <tr><td>D — Loss of use</td><td>{money(analysis.recommended.lossOfUseCents)}</td><td>{money(analysis.impliedCurrent.lossOfUseCents)}</td></tr>
              <tr><td>E — Liability</td><td>{money(analysis.recommended.liabilityCents)}</td><td>{money(plan.liabilityLimitCents)}</td></tr>
              <tr><td>F — Medical payments</td><td>{money(analysis.recommended.medicalPaymentsCents)}</td><td>—</td></tr>
            </tbody>
          </table>
          {analysis.warnings.map((w) => <p key={w}>{w}</p>)}
          <p>{analysis.disclaimer}</p>
        </section>
      )}
    </main>
  );
}
