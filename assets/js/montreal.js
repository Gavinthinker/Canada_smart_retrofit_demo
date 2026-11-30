// Montréal study: 851 houses coloured by predicted energy use (annual or monthly); click a house for its results.
import { esc, fmt, houses, quantile, rampExpression, year } from './data.js';

const METRICS = {
  site: { label: 'Total site EUI', annual: 'site_eui_p50', month: 'site_eui_month', p10: 'site_eui_p10', p90: 'site_eui_p90' },
  electricity: { label: 'Electricity EUI', annual: 'electricity_eui_p50', month: 'electricity_eui_month', p10: 'electricity_eui_p10', p90: 'electricity_eui_p90' },
};
const MONTHS = ['Annual', 'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const OSM = { version: 8, sources: { osm: { type: 'raster', tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], tileSize: 256,
  attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' } },
  layers: [{ id: 'osm', type: 'raster', source: 'osm', paint: { 'raster-saturation': -0.6, 'raster-opacity': .85 } }] };

export async function renderMontreal(root, selectedId) {
  const data = await houses();
  const feats = data.features;
  const state = { metric: 'site', month: 0, mode: '3D', selected: selectedId || null };
  const totalElectricity = feats.reduce((s, f) => s + (f.properties.electricity_p50_kwh || 0), 0);
  const median = quantile(feats.map((f) => f.properties.site_eui_p50), .5);

  root.innerHTML = `
    <section class="hero"><div class="eyebrow">Precomputed community study</div>
      <h1>Montréal: ${feats.length} houses</h1>
      <p>Physical ensemble simulations of single-detached houses (OpenStudio-HPXML / EnergyPlus), uncalibrated predictions with uncertainty.</p></section>
    <div class="metrics">
      <div class="metric"><div class="label">Study houses</div><div class="value">${feats.length}</div></div>
      <div class="metric"><div class="label">Median total site EUI</div><div class="value">${fmt(median)}</div><div class="sub">kWh/m²/year (above-grade area)</div></div>
      <div class="metric"><div class="label">Annual electricity, all houses</div><div class="value">${fmt(totalElectricity / 1000, 0)}</div><div class="sub">MWh/year (median predictions)</div></div>
    </div>
    <div class="grid-2">
      <div class="card">
        <div class="row" style="margin-bottom:.6rem">
          <label class="field">Colour by<select id="metric">${Object.entries(METRICS).map(([k, m]) => `<option value="${k}">${m.label}</option>`).join('')}</select></label>
          <label class="field">View<select id="mode"><option>3D</option><option>2D</option></select></label>
          <label class="field" style="flex:1;min-width:220px">Period: <strong id="month-label">Annual</strong>
            <input type="range" id="month" min="0" max="12" step="1" value="0"></label>
        </div>
        <div id="study-map" class="map tall"></div>
        <div class="legend"><span id="legend-title"></span><div class="legend-bar"></div>
          <div class="legend-labels"><span id="legend-min"></span><span id="legend-mid"></span><span id="legend-max"></span></div>
          Drag to pan · Ctrl-drag to rotate and tilt · Scroll to zoom · Click a house to inspect. Colour limits stay fixed across months.</div>
      </div>
      <div class="card accent" id="house-panel"><h2>Property inspector</h2><p class="muted">Click a house on the map.</p></div>
    </div>`;

  const map = new maplibregl.Map({ container: 'study-map', style: OSM, pitch: 50, bearing: -15, maxZoom: 19 });
  map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');
  map.addControl(new maplibregl.FullscreenControl(), 'top-right');
  const bounds = new maplibregl.LngLatBounds();
  const walk = (c) => (typeof c[0] === 'number' ? bounds.extend(c) : c.forEach(walk));
  feats.forEach((f) => walk(f.geometry.coordinates));
  map.fitBounds(bounds, { padding: 40, duration: 0 });

  const limits = (metric, month) => {
    const m = METRICS[metric];
    const values = month === 0 ? feats.map((f) => f.properties[m.annual]) : feats.flatMap((f) => f.properties[m.month] || []);
    return [quantile(values, .05), quantile(values, .95)];
  };
  const valueExpr = () => {
    const m = METRICS[state.metric];
    return state.month === 0 ? ['get', m.annual] : ['at', state.month - 1, ['get', m.month]];
  };
  function paint() {
    const [lo, hi] = limits(state.metric, state.month);
    const value = valueExpr();
    map.setPaintProperty('houses', 'fill-extrusion-color',
      ['case', ['==', ['typeof', value], 'number'], rampExpression(value, lo, hi), '#c8cdd2']);
    map.setPaintProperty('houses', 'fill-extrusion-height', state.mode === '3D' ? ['coalesce', ['get', 'height_m'], 6] : 0.5);
    map.easeTo({ pitch: state.mode === '3D' ? 50 : 0, duration: 400 });
    const unit = state.month === 0 ? 'kWh/m²/year' : 'kWh/m² in the month';
    root.querySelector('#legend-title').textContent = `${METRICS[state.metric].label} (median prediction), ${unit}`;
    root.querySelector('#legend-min').textContent = fmt(lo);
    root.querySelector('#legend-mid').textContent = fmt((lo + hi) / 2);
    root.querySelector('#legend-max').textContent = fmt(hi);
    root.querySelector('#month-label').textContent = MONTHS[state.month];
    if (state.selected) showHouse(state.selected);
  }

  map.on('load', () => {
    map.addSource('houses', { type: 'geojson', data });
    map.addLayer({ id: 'houses', type: 'fill-extrusion', source: 'houses',
      paint: { 'fill-extrusion-opacity': .92, 'fill-extrusion-base': 0 } });
    map.addLayer({ id: 'selected', type: 'line', source: 'houses', filter: ['==', ['get', 'building_id'], ''],
      paint: { 'line-color': '#0f766e', 'line-width': 4 } });
    map.on('click', 'houses', (e) => showHouse(e.features[0].properties.building_id));
    // Hover tooltip, as on the platform's study map.
    const tip = Object.assign(document.createElement('div'), { className: 'map-tooltip', hidden: true });
    map.getContainer().append(tip);
    map.on('mousemove', 'houses', (e) => {
      map.getCanvas().style.cursor = 'pointer';
      tip.textContent = e.features[0].properties.tooltip || e.features[0].properties.address;
      tip.hidden = false;
      const box = map.getContainer().getBoundingClientRect();
      const left = e.point.x + 14 + tip.offsetWidth > box.width ? e.point.x - 14 - tip.offsetWidth : e.point.x + 14;
      const top = Math.min(e.point.y + 14, box.height - tip.offsetHeight - 6);
      tip.style.left = `${Math.max(6, left)}px`;
      tip.style.top = `${Math.max(6, top)}px`;
    });
    map.on('mouseleave', 'houses', () => { map.getCanvas().style.cursor = ''; tip.hidden = true; });
    paint();
  });

  function showHouse(id) {
    state.selected = id;
    if (map.getLayer('selected')) map.setFilter('selected', ['==', ['get', 'building_id'], id]);
    const p = feats.find((f) => f.properties.building_id === id)?.properties;
    if (!p) return;
    history.replaceState(null, '', `#/montreal/${encodeURIComponent(id)}`);
    const m = METRICS[state.metric];
    const value = state.month === 0 ? p[m.annual] : (p[m.month] || [])[state.month - 1];
    const row = (label, key, digits = 2) => `<tr><td>${label}</td><td class="num">${fmt(p[key + '_p10'], digits)}</td>
      <td class="num"><strong>${fmt(p[key + '_p50'], digits)}</strong></td><td class="num">${fmt(p[key + '_p90'], digits)}</td></tr>`;
    root.querySelector('#house-panel').innerHTML = `
      <h2>${esc(p.address)}</h2>
      <p class="caption">${esc(p.building_id)} · built ${year(p.year_built)} · ${fmt(p.storeys, 0)} storeys · ${fmt(p.reference_area_m2, 0)} m² above grade</p>
      <div class="metrics" style="grid-template-columns:1fr 1fr">
        <div class="metric"><div class="label">${m.label} · ${MONTHS[state.month]}</div><div class="value">${fmt(value)}</div>
          <div class="sub">${state.month === 0 ? `P10–P90: ${fmt(p[m.p10])}–${fmt(p[m.p90])} kWh/m²/year` : 'kWh/m² in the month (median)'}</div></div>
        <div class="metric"><div class="label">Annual electricity</div><div class="value">${fmt(p.electricity_p50_kwh / 1000)}</div><div class="sub">MWh/year (median)</div></div>
      </div>
      <h3>Inferred envelope (model ensemble)</h3>
      <table><thead><tr><th></th><th class="num">P10</th><th class="num">Median</th><th class="num">P90</th></tr></thead><tbody>
        ${row('Wall insulation (RSI)', 'wall_rsi')}${row('Roof insulation (RSI)', 'roof_rsi')}
        ${row('Foundation insulation (RSI)', 'foundation_rsi')}${row('Airtightness (ACH50)', 'ach50', 1)}</tbody></table>
      <p class="caption">Most likely archetype group: ${esc(p.top_archetype ?? '—')} (${fmt((p.top_archetype_probability || 0) * 100, 0)}% of models).
        Uncalibrated predictions; ranges describe model uncertainty.</p>
      <a class="primary" href="#/house/${encodeURIComponent(id)}">Open house analysis</a>`;
  }

  root.querySelector('#metric').onchange = (e) => { state.metric = e.target.value; paint(); };
  root.querySelector('#mode').onchange = (e) => { state.mode = e.target.value; paint(); };
  root.querySelector('#month').oninput = (e) => { state.month = Number(e.target.value); paint(); };
  if (selectedId) map.once('load', () => showHouse(selectedId));
  return () => map.remove();
}
