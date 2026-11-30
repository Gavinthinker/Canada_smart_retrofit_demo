// Retrofit screening: the platform's percentage-based scenarios (homeowner/retrofit.py), no simulation.
export const MEASURES = {
  insulation: { label: 'Wall insulation upgrade (R-40)', short: 'Insulation', saving: 0.15, cost: 9500 },
  windows: { label: 'Triple glazing windows', short: 'Windows', saving: 0.08, cost: 14000 },
  hvac: { label: 'Cold-climate air-source heat pump', short: 'ASHP', saving: 0.35, cost: 16500 },
  lighting: { label: 'LED lighting and smart controls', short: 'Lighting', saving: 0.05, cost: 1500 },
};

// The complete package uses 58% rather than summing the standalone 63%.
export function project(baselineEui, floorArea, selected, { energyPrice = 0.09, carbonFactor = 0.0012,
  discountRate = 0.03, years = 25, costs = {} } = {}) {
  const keys = Object.keys(MEASURES);
  const chosen = keys.filter((k) => selected.includes(k));
  const investment = chosen.reduce((s, k) => s + Number(costs[k] ?? MEASURES[k].cost), 0);
  const fraction = chosen.length === keys.length ? 0.58 : chosen.reduce((s, k) => s + MEASURES[k].saving, 0);
  const annualKwh = baselineEui * floorArea;
  const savedKwh = annualKwh * fraction;
  const annualSavings = savedKwh * energyPrice;
  const cashFlow = [-investment];
  for (let year = 1; year <= years; year++) cashFlow.push(cashFlow[year - 1] + annualSavings / (1 + discountRate) ** year);
  const payback = chosen.length ? cashFlow.findIndex((v) => v >= 0) : -1;
  return { baselineKwh: annualKwh, retrofitEui: baselineEui * (1 - fraction), retrofitKwh: annualKwh - savedKwh,
    fraction, savedKwh, savedCo2Kg: savedKwh * carbonFactor, investment, annualSavings,
    npv: cashFlow[cashFlow.length - 1], cashFlow, payback: payback >= 0 ? payback : null };
}
