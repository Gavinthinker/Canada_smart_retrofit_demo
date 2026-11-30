// Building Analysis: find one of the study houses, view its precomputed prediction, calibrate it with annual bills
// and screen retrofits.
import { details, ensembles, esc, fmt, houses, year } from './data.js';
import { calibrateWeights, SIGMA, summarize } from './calibrate.js';
import { MEASURES, project } from './retrofit.js';

const FUEL_LABELS = { electricity_kwh: 'Electricity', natural_gas_kwh: 'Natural gas', fuel_oil_kwh: 'Fuel oil',
  propane_kwh: 'Propane', site_energy_kwh: 'Total site energy' };
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const OSM = { version: 8, sources: { osm: { type: 'raster', tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], tileSize: 256,
  attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' } },
  layers: [{ id: 'osm', type: 'raster', source: 'osm' }] };

export async function renderHouse(root, id) {
  const data = await houses();
  return id ? renderOne(root, data, id) : renderSearch(root, data);
}

function renderSearch(root, data) {
  const list = data.features.map((f) => f.properties).sort((a, b) => a.address.localeCompare(b.address));
  root.innerHTML = `
    <section class="hero"><div class="eyebrow">Building analysis</div><h1>Find a house</h1>
      <p>Precomputed predictions are available for the ${list.length} houses of the Montréal study.</p></section>
    <div class="card"><label class="field">Address<input type="search" id="search" placeholder="Street number or name, e.g. Avondale" autofocus></label>
      <ul class="house-list" id="results"></ul>
      <p class="caption">You can also click a house on the <a href="#/montreal">Montréal study map</a>.
        Running predictions for other addresses is part of the full research platform.</p></div>`;
  const results = root.querySelector('#results');
  const show = (query) => {
    const q = query.trim().toLowerCase();
    const hits = list.filter((p) => !q || p.address.toLowerCase().includes(q)).slice(0, 200);
    results.innerHTML = hits.map((p) => `<li data-id="${esc(p.building_id)}"><span>${esc(p.address)}</span>
      <span class="muted">${fmt(p.site_eui_p50)} kWh/m²/yr</span></li>`).join('') || '<li class="muted">No matching study house.</li>';
    results.querySelectorAll('li[data-id]').forEach((li) => li.onclick = () => { location.hash = `#/house/${encodeURIComponent(li.dataset.id)}`; });
  };
  root.querySelector('#search').oninput = (e) => show(e.target.value);
  show('');
}

async function renderOne(root, data, id) {
  const feature = data.features.find((f) => f.properties.building_id === id);
  if (!feature) {
    root.innerHTML = `<div class="card"><h2>House not found</h2><p><a href="#/house">Search the study houses</a></p></div>`;
    return;
  }
  const p = feature.properties;
  const d = (await details())[id];
  const area = p.footprint_m2 * p.storeys;
  const annual = d.annual;
  const site = annual.site_eui_kwh_m2;
  root.innerHTML = `
    <section class="hero"><div class="eyebrow">Building analysis · precomputed prediction</div>
      <h1>${esc(p.address)}</h1><p>${esc(p.building_id)} · Montréal study house</p></section>
    <div class="grid-2">
      <div>
        <div class="metrics">
          <div class="metric"><div class="label">Total site EUI (median)</div><div class="value">${fmt(site.p50)}</div><div class="sub">P10–P90: ${fmt(site.p10)}–${fmt(site.p90)} kWh/m²/year</div></div>
          <div class="metric"><div class="label">Electricity (median)</div><div class="value">${fmt(annual.electricity_kwh.p50 / 1000)}</div><div class="sub">MWh/year</div></div>
          <div class="metric"><div class="label">Above-grade floor area</div><div class="value">${fmt(area, 0)}</div><div class="sub">m² · ${fmt(p.storeys, 0)} storeys · built ${year(p.year_built)}</div></div>
        </div>
        <div class="card"><h3>Monthly site energy intensity</h3><div class="chart-box"><canvas id="monthly"></canvas></div>
          <p class="caption">Median prediction with the P10–P90 range of the model ensemble (${d.ensemble_size} models, ${esc(String(d.weather || 'typical_year').replace('_', '-'))} weather).</p></div>
        <div class="card"><h3>Energy by fuel (kWh/year)</h3><div class="scroll-x"><table><thead><tr><th>Fuel</th><th class="num">Mean</th><th class="num">P10</th><th class="num">Median</th><th class="num">P90</th></tr></thead>
          <tbody>${Object.entries(FUEL_LABELS).filter(([k]) => annual[k] && (annual[k].mean > 0 || k === 'site_energy_kwh')).map(([k, label]) =>
            `<tr><td>${label}</td>${['mean', 'p10', 'p50', 'p90'].map((s) => `<td class="num">${fmt(annual[k][s], 0)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
          <p class="caption">Fuels vary across the ensemble because the heating system is inferred, not known.</p></div>
      </div>
      <div>
        <div class="card"><div id="house-map" class="map small"></div>
          <p class="caption">Simplified 3D massing from the municipal footprint and wall height (${fmt(p.height_m, 1)} m).</p>
          <a class="secondary" href="#/montreal/${encodeURIComponent(id)}">Show on the study map</a></div>
        <div class="card"><h3>Inferred envelope</h3><div class="scroll-x"><table><thead><tr><th></th><th class="num">P10</th><th class="num">Median</th><th class="num">P90</th></tr></thead><tbody>
          ${[['Wall insulation (RSI)', 'wall_rsi', 2], ['Roof insulation (RSI)', 'roof_rsi', 2], ['Foundation insulation (RSI)', 'foundation_rsi', 2], ['Airtightness (ACH50)', 'ach50', 1]]
            .map(([l, k, n]) => `<tr><td>${l}</td><td class="num">${fmt(p[k + '_p10'], n)}</td><td class="num"><strong>${fmt(p[k + '_p50'], n)}</strong></td><td class="num">${fmt(p[k + '_p90'], n)}</td></tr>`).join('')}</tbody></table></div></div>
        <div class="card"><h3>Heating system probabilities</h3>
          ${Object.entries(d.hvac || {}).sort((a, b) => b[1] - a[1]).map(([name, share]) =>
            `<div class="bar"><span class="name">${esc(name)}</span><span class="track"><span class="fill" style="width:${share * 100}%"></span></span><span class="pct">${fmt(share * 100, 0)}%</span></div>`).join('') || '<p class="muted">Not available.</p>'}
          <p class="caption">Shares of ${fmt(d.hvac_samples, 0)} sampled models. Heating is inferred from the archetype donors.</p></div>
      </div>
    </div>
    <div class="card" id="calibration"></div>
    <div class="card accent" id="retrofit"></div>`;

  const charts = [];
  const monthly = d.monthly.site_eui_kwh_m2;
  const monthlyChart = new Chart(root.querySelector('#monthly'), {
    type: 'line',
    data: { labels: MONTH_SHORT, datasets: [
      { label: 'P90', data: monthly.map((m) => m.p90), borderColor: 'transparent', backgroundColor: 'rgba(15,118,110,.16)', fill: '+1', pointRadius: 0 },
      { label: 'P10', data: monthly.map((m) => m.p10), borderColor: 'transparent', pointRadius: 0, fill: false },
      { label: 'Median', data: monthly.map((m) => m.p50), borderColor: '#0f766e', backgroundColor: '#0f766e', tension: .25, fill: false },
    ] },
    options: { maintainAspectRatio: false, plugins: { legend: { labels: { filter: (item) => item.text !== 'P10' } } },
      scales: { y: { title: { display: true, text: 'kWh/m² in the month' }, beginAtZero: true } } },
  });
  charts.push(monthlyChart);

  const bounds = new maplibregl.LngLatBounds();
  const walk = (c) => (typeof c[0] === 'number' ? bounds.extend(c) : c.forEach(walk));
  walk(feature.geometry.coordinates);
  const map = new maplibregl.Map({ container: root.querySelector('#house-map'), style: OSM, center: bounds.getCenter(),
    zoom: 18.3, pitch: 55, bearing: 20 });
  map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');
  map.addControl(new maplibregl.FullscreenControl(), 'top-right');
  map.on('load', () => {
    map.addSource('house', { type: 'geojson', data: feature });
    map.addLayer({ id: 'house', type: 'fill-extrusion', source: 'house',
      paint: { 'fill-extrusion-color': '#cc4036', 'fill-extrusion-height': p.height_m || 6, 'fill-extrusion-opacity': .85 } });
  });

  const retrofit = renderRetrofit(root.querySelector('#retrofit'), p, site.mean, area, charts);
  renderCalibration(root.querySelector('#calibration'), id, annual, area, charts, (calibrated) => {
    monthlyChart.data.datasets = monthlyChart.data.datasets.filter((s) => s.label !== 'Calibrated median');
    if (calibrated) {
      monthlyChart.data.datasets.push({ label: 'Calibrated median', data: calibrated.monthly, borderColor: '#c2410c',
        backgroundColor: '#c2410c', borderDash: [6, 4], tension: .25, fill: false });
    }
    monthlyChart.update();
    retrofit(calibrated ? calibrated.eui : null);
  });
  return () => { map.remove(); charts.forEach((c) => c.destroy()); };
}

function renderRetrofit(box, p, initialEui, area, charts) {
  let calibratedEui = null;
  box.innerHTML = `<h2>Retrofit screening</h2>
    <label class="field" id="source-field" hidden style="max-width:22rem">Prediction used
      <select id="source"><option value="initial">Initial prediction</option><option value="calibrated">Calibrated prediction</option></select></label>
    <p class="caption">Fixed savings assumptions applied to the mean site-energy prediction (<span id="baseline-eui">${fmt(initialEui)}</span> kWh/m²/year × ${fmt(area, 0)} m²);
      retrofit equipment and fuel switching are not simulated. Standalone savings: insulation 15%, windows 8%, heat pump 35%, lighting 5%;
      the complete package assumes 58% to account for overlap.</p>
    <div class="grid-halves">
      <div>
        ${Object.entries(MEASURES).map(([k, m]) => `<div class="row" style="margin:.35rem 0">
          <label style="flex:1"><input type="checkbox" data-measure="${k}"> ${m.label}</label>
          <input type="number" data-cost="${k}" value="${m.cost}" min="0" step="100" style="width:8rem" aria-label="${m.short} cost (CAD)"> CAD</div>`).join('')}
        <div class="row" style="margin-top:.6rem">
          <label class="field">Energy price (CAD/kWh)<input type="number" id="price" value="0.09" min="0" step="0.01"></label>
          <label class="field">Carbon (kg CO₂e/kWh)<input type="number" id="carbon" value="0.0012" min="0" step="0.0001"></label>
          <label class="field">Discount rate (%)<input type="number" id="rate" value="3" min="0" max="10" step="0.5"></label>
          <label class="field">Years<input type="number" id="years" value="25" min="1" max="100" step="1"></label>
        </div>
      </div>
      <div><div class="metrics" id="retrofit-metrics"></div><div class="chart-box"><canvas id="cashflow"></canvas></div></div>
    </div>`;
  const chart = new Chart(box.querySelector('#cashflow'), { type: 'line',
    data: { labels: [], datasets: [{ label: 'Cumulative discounted cash flow (CAD)', data: [], borderColor: '#0f766e', fill: false, tension: .2 }] },
    options: { maintainAspectRatio: false, scales: { x: { title: { display: true, text: 'Year' } } } } });
  charts.push(chart);
  const update = () => {
    const selected = [...box.querySelectorAll('[data-measure]:checked')].map((el) => el.dataset.measure);
    const costs = Object.fromEntries([...box.querySelectorAll('[data-cost]')].map((el) => [el.dataset.cost, Number(el.value) || 0]));
    const baselineEui = calibratedEui !== null && box.querySelector('#source').value === 'calibrated' ? calibratedEui : initialEui;
    box.querySelector('#baseline-eui').textContent = fmt(baselineEui);
    const years = Math.max(1, Math.min(100, Math.round(Number(box.querySelector('#years').value) || 25)));
    const r = project(baselineEui, area, selected, { costs, years, energyPrice: Number(box.querySelector('#price').value) || 0,
      carbonFactor: Number(box.querySelector('#carbon').value) || 0, discountRate: Math.min(10, Number(box.querySelector('#rate').value) || 0) / 100 });
    box.querySelector('#retrofit-metrics').innerHTML = `
      <div class="metric"><div class="label">Retrofit EUI</div><div class="value">${fmt(r.retrofitEui)}</div><div class="sub">kWh/m²/year (−${fmt(r.fraction * 100, 0)}%)</div></div>
      <div class="metric"><div class="label">Annual savings</div><div class="value">${fmt(r.annualSavings, 0)}</div><div class="sub">CAD/year · ${fmt(r.savedCo2Kg, 0)} kg CO₂e</div></div>
      <div class="metric"><div class="label">Investment</div><div class="value">${fmt(r.investment, 0)}</div><div class="sub">CAD</div></div>
      <div class="metric"><div class="label">Net present value</div><div class="value">${fmt(r.npv, 0)}</div><div class="sub">CAD · payback ${r.payback ?? 'beyond period'}${r.payback ? ' years' : ''}</div></div>`;
    chart.data.labels = r.cashFlow.map((_, i) => i);
    chart.data.datasets[0].data = r.cashFlow;
    chart.update();
  };
  box.querySelectorAll('input, select').forEach((el) => { el.oninput = update; el.onchange = update; });
  update();
  return (eui) => {
    calibratedEui = eui;
    box.querySelector('#source-field').hidden = eui === null;
    box.querySelector('#source').value = eui === null ? 'initial' : 'calibrated';
    update();
  };
}

const BILLS = [['electricity_kwh', 'Annual electricity (kWh)'], ['natural_gas_kwh', 'Annual natural gas (kWh-equivalent; 0 if unused)'],
  ['fuel_oil_kwh', 'Annual fuel oil (kWh-equivalent; 0 if unused)'], ['propane_kwh', 'Annual propane (kWh-equivalent; 0 if unused)']];

function renderCalibration(box, id, annual, area, charts, onChange) {
  box.innerHTML = `<h2>Calibrate with your annual bills</h2>
    <p class="caption">Enter one full calendar year of consumption. Other fuels need the kWh-equivalent from your provider.
      The bills stay in your browser; nothing is sent or stored.</p>
    <div class="grid-halves">
      <form id="bills">
        <div class="row" style="flex-wrap:wrap;gap:.6rem">
          ${BILLS.map(([k, label]) => `<label class="field" style="flex:1 1 14rem">${label}<input type="number" min="0" step="any" value="0" data-bill="${k}"></label>`).join('')}
        </div>
        <div class="row" style="margin-top:.8rem;gap:.6rem">
          <button type="submit" class="primary">Calibrate</button>
          <button type="button" class="secondary" id="example">Fill example bills</button>
          <button type="button" class="secondary" id="clear-calibration" hidden>Clear calibration</button>
        </div>
        <p class="caption" id="calibration-message" role="status"></p>
      </form>
      <div class="chart-box" id="calibration-chart-box" hidden><canvas id="calibration-chart"></canvas></div>
    </div>
    <div id="calibration-result"></div>
    <p class="caption">Demonstration: the precomputed typical-year ensemble is reweighted by how well each model matches the bills.
      In the full platform, the ensemble is first re-simulated with your confirmed heating system and the actual weather of the bill year.</p>`;
  const form = box.querySelector('#bills');
  const message = box.querySelector('#calibration-message');
  const result = box.querySelector('#calibration-result');
  let chart = null;

  const clear = () => {
    result.innerHTML = '';
    box.querySelector('#calibration-chart-box').hidden = true;
    box.querySelector('#clear-calibration').hidden = true;
    onChange(null);
  };
  box.querySelector('#clear-calibration').onclick = () => { form.reset(); message.textContent = ''; clear(); };
  box.querySelector('#example').onclick = async () => {
    const { columns, houses: all } = await ensembles();
    const bills = exampleBills(columns, all[id].annual);
    form.querySelectorAll('[data-bill]').forEach((el) => { el.value = bills[el.dataset.bill] || 0; });
    message.textContent = 'Example bills filled in. Press Calibrate.';
  };
  form.onsubmit = async (event) => {
    event.preventDefault();
    message.textContent = '';
    try {
      const bills = Object.fromEntries([...form.querySelectorAll('[data-bill]')]
        .map((el) => [el.dataset.bill, Number(el.value)]).filter(([, v]) => Number.isFinite(v) && v > 0));
      if (!bills.electricity_kwh) throw new Error('Annual electricity consumption must be positive.');
      const { columns, houses: all } = await ensembles();
      const members = all[id].annual;
      const { weights, ess } = calibrateWeights(columns, members, bills, Object.fromEntries(BILLS.map(([k, l]) => [k, l.split(' (')[0].replace('Annual ', '')])));
      const after = Object.fromEntries(columns.map((c, i) => [c, summarize(members.map((m) => m[i]), weights)]));
      const monthly = Array.from({ length: 12 }, (_, month) => summarize(all[id].month_eui.map((m) => m[month]), weights).p50);
      showResult(bills, after, ess, members.length);
      onChange({ eui: after.site_eui_kwh_m2.mean, monthly });
    } catch (error) {
      message.textContent = error.message;
      clear();
    }
  };

  function showResult(bills, after, ess, size) {
    const rows = Object.entries(FUEL_LABELS).filter(([k]) => annual[k] && (annual[k].mean > 0 || k in bills || k === 'site_energy_kwh'));
    const bias = (value, bill) => `${value >= bill ? '+' : ''}${fmt(100 * (value / bill - 1), 1)}%`;
    result.innerHTML = `
      <div class="metrics" style="margin-top:1rem">
        <div class="metric"><div class="label">Calibrated site EUI (mean)</div><div class="value">${fmt(after.site_eui_kwh_m2.mean)}</div>
          <div class="sub">initial ${fmt(annual.site_eui_kwh_m2.mean)} kWh/m²/year</div></div>
        <div class="metric"><div class="label">Effective sample size</div><div class="value">${fmt(ess, 1)}</div>
          <div class="sub">of ${size} models · bill uncertainty σ = ${SIGMA}</div></div>
      </div>
      <div class="table-wrap"><table><thead><tr><th>Energy (kWh/year)</th><th class="num">Before: mean</th><th class="num">Before: P10–P90</th>
        <th class="num">After: mean</th><th class="num">After: P10–P90</th><th class="num">Bill</th><th class="num">Before bias</th><th class="num">After bias</th></tr></thead>
        <tbody>${rows.map(([k, label]) => {
          const b = annual[k], a = after[k], bill = bills[k];
          return `<tr><td>${label}</td><td class="num">${fmt(b.mean, 0)}</td><td class="num">${fmt(b.p10, 0)}–${fmt(b.p90, 0)}</td>
            <td class="num"><strong>${fmt(a.mean, 0)}</strong></td><td class="num">${fmt(a.p10, 0)}–${fmt(a.p90, 0)}</td>
            <td class="num">${bill ? fmt(bill, 0) : '—'}</td><td class="num">${bill ? bias(b.mean, bill) : '—'}</td><td class="num">${bill ? bias(a.mean, bill) : '—'}</td></tr>`;
        }).join('')}</tbody></table></div>
      <p class="caption">Calibration fit to the submitted bills; independent validation has not been performed.</p>`;
    box.querySelector('#clear-calibration').hidden = false;
    box.querySelector('#calibration-chart-box').hidden = false;
    const e = [annual.electricity_kwh, after.electricity_kwh];
    const data = {
      labels: STAGES,
      datasets: [
        { type: 'bar', label: 'P10–P90', data: e.map((s) => [s.p10, s.p90]), backgroundColor: ['rgba(100,116,139,.35)', 'rgba(194,65,12,.35)'], barThickness: 18 },
        { type: 'scatter', label: 'Median', data: e.map((s, i) => ({ x: s.p50, y: STAGES[i] })), backgroundColor: '#0f172a', pointRadius: 6 },
        { type: 'line', label: 'Electricity bill', data: STAGES.map((y) => ({ x: bills.electricity_kwh, y })), borderColor: '#c2410c', borderDash: [6, 4], pointRadius: 0 },
      ],
    };
    if (chart) chart.destroy();
    chart = new Chart(box.querySelector('#calibration-chart'), { data, options: { indexAxis: 'y', maintainAspectRatio: false,
      scales: { x: { title: { display: true, text: 'Annual electricity (kWh): median and P10–P90' } } } } });
    charts.push(chart);
  }
}
// Example bills for the demonstration: those of a typical model of this house, 3% higher and rounded as on a
// utility statement; models are tried from the most typical outward until the bills are supported.
export function exampleBills(columns, members) {
  const site = columns.indexOf('site_energy_kwh');
  const middle = summarize(members.map((m) => m[site])).p50;
  const order = [...members].sort((a, b) => Math.abs(a[site] - middle) - Math.abs(b[site] - middle));
  let first = null;
  for (const member of order) {
    const bills = Object.fromEntries(BILLS.map(([k]) => [k, Math.round(member[columns.indexOf(k)] * 1.03 / 100) * 100]).filter(([, v]) => v > 0));
    first = first || bills;
    try { calibrateWeights(columns, members, bills); return bills; } catch { /* try the next model */ }
  }
  return first;
}

const STAGES = ['Before calibration', 'After calibration'];
