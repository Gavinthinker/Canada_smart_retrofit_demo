// Building Analysis: find one of the study houses and view its precomputed prediction and retrofit screening.
import { details, esc, fmt, houses, year } from './data.js';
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
        <div class="card"><h3>Energy by fuel (kWh/year)</h3><table><thead><tr><th>Fuel</th><th class="num">Mean</th><th class="num">P10</th><th class="num">Median</th><th class="num">P90</th></tr></thead>
          <tbody>${Object.entries(FUEL_LABELS).filter(([k]) => annual[k] && (annual[k].mean > 0 || k === 'site_energy_kwh')).map(([k, label]) =>
            `<tr><td>${label}</td>${['mean', 'p10', 'p50', 'p90'].map((s) => `<td class="num">${fmt(annual[k][s], 0)}</td>`).join('')}</tr>`).join('')}</tbody></table>
          <p class="caption">Fuels vary across the ensemble because the heating system is inferred, not known.</p></div>
      </div>
      <div>
        <div class="card"><div id="house-map" class="map small"></div>
          <p class="caption">Simplified 3D massing from the municipal footprint and wall height (${fmt(p.height_m, 1)} m).</p>
          <a class="secondary" href="#/montreal/${encodeURIComponent(id)}">Show on the study map</a></div>
        <div class="card"><h3>Inferred envelope</h3><table><thead><tr><th></th><th class="num">P10</th><th class="num">Median</th><th class="num">P90</th></tr></thead><tbody>
          ${[['Wall insulation (RSI)', 'wall_rsi', 2], ['Roof insulation (RSI)', 'roof_rsi', 2], ['Foundation insulation (RSI)', 'foundation_rsi', 2], ['Airtightness (ACH50)', 'ach50', 1]]
            .map(([l, k, n]) => `<tr><td>${l}</td><td class="num">${fmt(p[k + '_p10'], n)}</td><td class="num"><strong>${fmt(p[k + '_p50'], n)}</strong></td><td class="num">${fmt(p[k + '_p90'], n)}</td></tr>`).join('')}</tbody></table></div>
        <div class="card"><h3>Heating system probabilities</h3>
          ${Object.entries(d.hvac || {}).sort((a, b) => b[1] - a[1]).map(([name, share]) =>
            `<div class="bar"><span class="name">${esc(name)}</span><span class="track"><span class="fill" style="width:${share * 100}%"></span></span><span class="pct">${fmt(share * 100, 0)}%</span></div>`).join('') || '<p class="muted">Not available.</p>'}
          <p class="caption">Shares of ${fmt(d.hvac_samples, 0)} sampled models. Heating is inferred from the archetype donors.</p></div>
      </div>
    </div>
    <div class="card accent" id="retrofit"></div>`;

  const charts = [];
  const monthly = d.monthly.site_eui_kwh_m2;
  charts.push(new Chart(root.querySelector('#monthly'), {
    type: 'line',
    data: { labels: MONTH_SHORT, datasets: [
      { label: 'P90', data: monthly.map((m) => m.p90), borderColor: 'transparent', backgroundColor: 'rgba(15,118,110,.16)', fill: '+1', pointRadius: 0 },
      { label: 'P10', data: monthly.map((m) => m.p10), borderColor: 'transparent', pointRadius: 0, fill: false },
      { label: 'Median', data: monthly.map((m) => m.p50), borderColor: '#0f766e', backgroundColor: '#0f766e', tension: .25, fill: false },
    ] },
    options: { maintainAspectRatio: false, plugins: { legend: { labels: { filter: (item) => item.text !== 'P10' } } },
      scales: { y: { title: { display: true, text: 'kWh/m² in the month' }, beginAtZero: true } } },
  }));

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

  renderRetrofit(root.querySelector('#retrofit'), p, site.mean, area, charts);
  return () => { map.remove(); charts.forEach((c) => c.destroy()); };
}

function renderRetrofit(box, p, baselineEui, area, charts) {
  box.innerHTML = `<h2>Retrofit screening</h2>
    <p class="caption">Fixed savings assumptions applied to the mean site-energy prediction (${fmt(baselineEui)} kWh/m²/year × ${fmt(area, 0)} m²);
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
  box.querySelectorAll('input').forEach((el) => { el.oninput = update; el.onchange = update; });
  update();
}
