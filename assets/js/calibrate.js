// Bill-based calibration of a house ensemble: importance reweighting of the precomputed models against annual bills.
// Same rules as the full platform: log-normal bill likelihood (sigma 0.15), bills inside the ensemble range,
// effective sample size of at least 3.
export const SIGMA = 0.15;
export const MINIMUM_ESS = 3;

export function calibrateWeights(columns, members, bills, labels = {}) {
  const logWeights = members.map(() => 0);
  for (const [column, observed] of Object.entries(bills)) {
    const i = columns.indexOf(column);
    const predictions = members.map((m) => m[i]);
    const low = Math.min(...predictions), high = Math.max(...predictions);
    if (!(low <= observed && observed <= high)) {
      throw new Error(`The ${(labels[column] || column).toLowerCase()} bill (${Math.round(observed).toLocaleString('en-CA')} kWh) lies outside `
        + `the simulated range of this house (${Math.round(low).toLocaleString('en-CA')}–${Math.round(high).toLocaleString('en-CA')} kWh). Review the bill.`);
    }
    predictions.forEach((p, k) => { logWeights[k] -= 0.5 * (Math.log(Math.max(p, 1e-12) / observed) / SIGMA) ** 2; });
  }
  const top = Math.max(...logWeights);
  const raw = logWeights.map((w) => Math.exp(w - top));
  const total = raw.reduce((a, b) => a + b, 0);
  const weights = raw.map((w) => w / total);
  const ess = 1 / weights.reduce((a, w) => a + w * w, 0);
  if (ess < MINIMUM_ESS) {
    throw new Error(`Too few models agree with these bills (effective sample size ${ess.toFixed(1)}; at least ${MINIMUM_ESS} needed). `
      + 'The full platform would re-simulate with your confirmed heating system and the bill-year weather.');
  }
  return { weights, ess };
}

export function weightedQuantiles(values, weights, qs = [0.1, 0.5, 0.9]) {
  const pairs = values.map((v, i) => [v, weights[i]]).sort((a, b) => a[0] - b[0]).filter(([, w]) => w > 0);
  const total = pairs.reduce((a, [, w]) => a + w, 0);
  let cumulative = 0;
  const positions = pairs.map(([, w]) => { cumulative += w; return (cumulative - 0.5 * w) / total; });
  return qs.map((q) => {
    if (q <= positions[0]) return pairs[0][0];
    if (q >= positions[positions.length - 1]) return pairs[pairs.length - 1][0];
    const j = positions.findIndex((p) => p >= q);
    const t = (q - positions[j - 1]) / (positions[j] - positions[j - 1]);
    return pairs[j - 1][0] + t * (pairs[j][0] - pairs[j - 1][0]);
  });
}

export function summarize(values, weights) {
  const w = weights || values.map(() => 1 / values.length);
  const [p10, p50, p90] = weightedQuantiles(values, w);
  return { mean: values.reduce((a, v, i) => a + v * w[i], 0), p10, p50, p90 };
}
