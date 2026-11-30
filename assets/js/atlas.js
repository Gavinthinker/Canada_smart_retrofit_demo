// Canadian Archetypes: national map, regions, 138 representatives and their linked EnerGuide donors.
import { donorText, download, esc, fmt, parseCSV, provinces, regions, representatives, year } from './data.js';

const SHADES = ['#d7efe9', '#7ccfbf', '#2f9e8f', '#0f5f57'];
const state = { region: 'All', fuel: 'All', shading: 'archetypes', selected: null };

export async function renderAtlas(root) {
  const [regionList, reps, shapes] = await Promise.all([regions(), representatives(), provinces()]);
  const byCode = Object.fromEntries(regionList.map((r) => [r.region, r]));
  const fuels = [...new Set(reps.map((r) => r.fuel).filter(Boolean))].sort();
  const totalTraining = regionList.reduce((sum, r) => sum + (r.source_houses || 0), 0);

  root.innerHTML = `
    <section class="hero"><div class="eyebrow">Canadian residential archetypes</div>
      <h1>Canadian archetype library</h1>
      <p>Explore single-detached representatives, observed technical profiles and regional evidence.</p></section>
    <div class="metrics">
      <div class="metric"><div class="label">Regions</div><div class="value">${regionList.length}</div></div>
      <div class="metric"><div class="label">Representative entries</div><div class="value">${reps.length}</div></div>
      <div class="metric"><div class="label">Eligible training records (EnerGuide)</div><div class="value">${totalTraining.toLocaleString('en-CA')}</div></div>
      <div class="metric"><div class="label">Visible representatives</div><div class="value" id="visible-count">${reps.length}</div></div>
    </div>
    <div class="grid-2">
      <div class="card">
        <div class="row" style="margin-bottom:.6rem">
          <label class="field">Province or territory<select id="region-select"><option value="All">All regions</option>
            ${regionList.map((r) => `<option value="${r.region}">${esc(r.name)} (${r.region})</option>`).join('')}</select></label>
          <label class="field">Heating fuel<select id="fuel-select"><option value="All">All fuels</option>
            ${fuels.map((f) => `<option>${esc(f)}</option>`).join('')}</select></label>
          <label class="field">Province shading<select id="shade-select">
            <option value="archetypes">Archetype count</option><option value="source_houses">Training sample size</option></select></label>
        </div>
        <div id="atlas-map" class="map"></div>
        <p class="caption">Click a province to inspect its archetypes. Dark markers are the target cities.
          Teal = fitted results; deeper colour = larger value. Grey = outside the current catalogue.</p>
      </div>
      <div class="card accent" id="region-panel"></div>
    </div>
    <div class="card"><div class="row"><h2 style="margin:0">Representative catalogue</h2><span class="spacer"></span>
      <button class="secondary" id="download-reps">Download representatives (CSV)</button></div>
      <p class="caption">Select a row to see the representative house and its linked EnerGuide donor records.</p>
      <div class="table-wrap" id="reps-table"></div></div>
    <div id="rep-detail"></div>`;

  const map = new maplibregl.Map({
    container: 'atlas-map', attributionControl: false, dragRotate: false,
    style: { version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#eef3f6' } }] },
    bounds: [[-141, 41.5], [-52, 72]], fitBoundsOptions: { padding: 10 },
  });
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
  map.addControl(new maplibregl.FullscreenControl(), 'top-right');
  map.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: 'Boundaries: Natural Earth' }));

  const colorFor = (row) => {
    if (!row) return '#d9dee3';
    if (row.status === 'structural_only') return '#e9b949';
    const max = Math.max(...regionList.map((r) => r[state.shading] || 0));
    const t = (row[state.shading] || 0) / (max || 1);
    return SHADES[Math.min(SHADES.length - 1, Math.floor(t * SHADES.length))];
  };
  const paintShapes = () => {
    shapes.features.forEach((f) => {
      const row = byCode[f.properties.region_code];
      f.properties.fill = colorFor(row);
      f.properties.label = row
        ? `${row.name} (${row.region})\n${row.archetypes} representatives · ${(row.source_houses || 0).toLocaleString('en-CA')} training records`
        : `${f.properties.name}\nOutside the current archetype catalogue`;
    });
    if (map.getSource('provinces')) map.getSource('provinces').setData(shapes);
  };
  paintShapes();
  const anchors = { type: 'FeatureCollection', features: regionList.map((r) => ({ type: 'Feature',
    geometry: { type: 'Point', coordinates: r.position }, properties: { code: r.region, label: `${r.target_city} · ${r.region}\nTarget city` } })) };

  map.on('load', () => {
    map.addSource('provinces', { type: 'geojson', data: shapes });
    map.addSource('anchors', { type: 'geojson', data: anchors });
    map.addLayer({ id: 'fill', type: 'fill', source: 'provinces', paint: { 'fill-color': ['get', 'fill'], 'fill-opacity': .95 } });
    map.addLayer({ id: 'line', type: 'line', source: 'provinces', paint: { 'line-color': '#ffffff', 'line-width': 1 } });
    map.addLayer({ id: 'selected', type: 'line', source: 'provinces', filter: ['==', 'region_code', ''],
      paint: { 'line-color': '#102a43', 'line-width': 3 } });
    map.addLayer({ id: 'anchors', type: 'circle', source: 'anchors',
      paint: { 'circle-radius': 7, 'circle-color': '#102a43', 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 } });
    const popup = new maplibregl.Popup({ closeButton: false, closeOnClick: false });
    for (const layer of ['fill', 'anchors']) {
      map.on('mousemove', layer, (e) => { map.getCanvas().style.cursor = 'pointer';
        popup.setLngLat(e.lngLat).setText(e.features[0].properties.label).addTo(map); });
      map.on('mouseleave', layer, () => { map.getCanvas().style.cursor = ''; popup.remove(); });
    }
    map.on('click', (e) => {
      const hit = map.queryRenderedFeatures(e.point, { layers: ['anchors', 'fill'] })[0];
      const code = hit && (hit.properties.code || hit.properties.region_code);
      if (code && byCode[code]) setRegion(code);
    });
    update();
  });

  function setRegion(code) {
    state.region = code; state.selected = null;
    root.querySelector('#region-select').value = code;
    update();
  }

  function visible() {
    return reps.filter((r) => (state.region === 'All' || r.region === state.region) && (state.fuel === 'All' || r.fuel === state.fuel));
  }

  function update() {
    if (map.getLayer('selected')) map.setFilter('selected', ['==', 'region_code', state.region === 'All' ? '' : state.region]);
    renderRegionPanel();
    const rows = visible();
    root.querySelector('#visible-count').textContent = rows.length;
    const cols = [['archetype_id', 'Archetype'], ['region', 'Region'], ['fuel', 'Fuel'], ['heating_system', 'Heating system'],
      ['storeys', 'Storeys'], ['YEARBUILT', 'Year built', 'year'], ['HEATEDFLOORAREA', 'Heated area (m²)', 1], ['Wall_RSI', 'Wall RSI', 2],
      ['Roof_RSI', 'Roof RSI', 2], ['Foundation_RSI', 'Foundation RSI', 2], ['AIR50P', 'ACH50', 2], ['donor_count', 'Donors', 0]];
    root.querySelector('#reps-table').innerHTML = `<table><thead><tr>${cols.map(([, h, d]) => `<th class="${d !== undefined ? 'num' : ''}">${h}</th>`).join('')}</tr></thead>
      <tbody>${rows.map((r) => `<tr class="clickable ${state.selected === r.archetype_id ? 'selected' : ''}" data-id="${esc(r.archetype_id)}">
        ${cols.map(([k, , d]) => `<td class="${d !== undefined ? 'num' : ''}">${d === 'year' ? year(r[k]) : d !== undefined ? fmt(r[k], d) : esc(r[k])}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    root.querySelectorAll('#reps-table tr.clickable').forEach((tr) => tr.onclick = () => showRepresentative(tr.dataset.id));
    if (!state.selected && rows.length && state.region !== 'All') showRepresentative(rows[0].archetype_id);
    if (state.region === 'All' && !state.selected) root.querySelector('#rep-detail').innerHTML = '';
  }

  function renderRegionPanel() {
    const panel = root.querySelector('#region-panel');
    if (state.region === 'All') {
      panel.innerHTML = `<h2>Regional context</h2><p>${regionList.length} mapped regions. Select a province or territory on the map.</p>
        <div class="table-wrap" style="max-height:none"><table><thead><tr><th>Region</th><th>Target city</th><th class="num">Entries</th></tr></thead>
        <tbody>${regionList.map((r) => `<tr class="clickable" data-code="${r.region}"><td>${r.region}</td><td>${esc(r.target_city)}</td><td class="num">${r.archetypes}</td></tr>`).join('')}</tbody></table></div>`;
      panel.querySelectorAll('tr.clickable').forEach((tr) => tr.onclick = () => setRegion(tr.dataset.code));
      return;
    }
    const r = byCode[state.region];
    const note = r.status === 'structural_only'
      ? 'Structural representatives only: envelope bands could not be fitted with the available training records.'
      : 'Structural groups use construction year, floor area and storeys; each has three relative envelope-performance bands fitted on provincial training donors.';
    panel.innerHTML = `<h2>${esc(r.name)}</h2>
      <p class="muted">Target city: <strong>${esc(r.target_city)}</strong><br>${esc(r.method)}</p>
      <div class="metrics" style="grid-template-columns:1fr 1fr">
        <div class="metric"><div class="label">Representative entries</div><div class="value">${r.archetypes}</div></div>
        <div class="metric"><div class="label">Training records</div><div class="value">${(r.source_houses || 0).toLocaleString('en-CA')}</div></div></div>
      <p class="caption">${note} Training samples have no population stock weights.</p>
      ${r.region === 'QC' ? '<a class="primary" href="#/montreal">Open the Montréal 851-house study</a>' : ''}
      <p><button class="secondary" id="all-regions">Show all regions</button></p>`;
    panel.querySelector('#all-regions').onclick = () => setRegion('All');
  }

  async function showRepresentative(id) {
    state.selected = id;
    root.querySelectorAll('#reps-table tr').forEach((tr) => tr.classList.toggle('selected', tr.dataset.id === id));
    const r = reps.find((x) => x.archetype_id === id);
    const box = root.querySelector('#rep-detail');
    const props = [['Region', `${r.region_name} (${r.region})`], ['Target city', r.target_city], ['Source city', r.source_city],
      ['Construction year', year(r.YEARBUILT)], ['Heated floor area', `${fmt(r.HEATEDFLOORAREA)} m²`], ['Storeys', r.storeys],
      ['Wall insulation', `RSI ${fmt(r.Wall_RSI, 2)}`], ['Roof insulation', `RSI ${fmt(r.Roof_RSI, 2)}`],
      ['Foundation insulation', `RSI ${fmt(r.Foundation_RSI, 2)}`], ['Airtightness', `${fmt(r.AIR50P, 2)} ACH50`],
      ['Heating fuel', r.fuel], ['Heating system', r.heating_system], ['Linked donors', fmt(r.donor_count, 0)],
      ['Source record', r.evaluation_id]];
    box.innerHTML = `<div class="card accent"><h2>${esc(r.archetype_id)}</h2>
      <p class="caption">${esc(r.method)} · ${esc(r.evidence)}</p>
      <div class="props">${props.map(([k, v]) => `<div class="prop"><div class="k">${k}</div><div class="v">${esc(v)}</div></div>`).join('')}</div>
      <h3 style="margin-top:1rem">Linked EnerGuide donor records</h3><div id="donors" class="loading">Loading donors…</div></div>`;
    const { header, rows } = parseCSV(await donorText(r.region));
    const linked = rows.filter((d) => Number(d.Cluster) === Number(r.group_id));
    const shown = linked.slice(0, 200);
    const target = box.querySelector('#donors');
    target.className = '';
    target.innerHTML = `<p class="caption">${linked.length.toLocaleString('en-CA')} donor records share this representative's group
        (training records after quality checks)${linked.length > shown.length ? `; the first ${shown.length} are listed` : ''}.
        <button class="secondary" id="dl-donors">Download all ${linked.length.toLocaleString('en-CA')} (CSV)</button></p>
      <div class="table-wrap"><table><thead><tr>${header.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead>
      <tbody>${shown.map((d) => `<tr>${header.map((h) => `<td>${esc(d[h])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    target.querySelector('#dl-donors').onclick = () => download(`${r.archetype_id}_donors.csv`,
      [header.join(','), ...linked.map((d) => header.map((h) => /[",\n]/.test(d[h]) ? `"${d[h].replace(/"/g, '""')}"` : d[h]).join(','))].join('\n'));
  }

  root.querySelector('#region-select').onchange = (e) => setRegion(e.target.value);
  root.querySelector('#fuel-select').onchange = (e) => { state.fuel = e.target.value; state.selected = null; update(); };
  root.querySelector('#shade-select').onchange = (e) => { state.shading = e.target.value; paintShapes(); };
  root.querySelector('#download-reps').onclick = () => {
    const keys = Object.keys(reps[0]);
    download('canadian_archetype_representatives.csv', [keys.join(','),
      ...reps.map((r) => keys.map((k) => { const v = r[k] ?? ''; return /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v; }).join(','))].join('\n'));
  };
  return () => map.remove();
}
