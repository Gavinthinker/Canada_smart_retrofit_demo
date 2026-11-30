// Data loading (cached), CSV parsing and formatting shared by the views.
const cache = new Map();

export function load(path, kind = 'json') {
  if (!cache.has(path)) {
    cache.set(path, fetch(path).then((response) => {
      if (!response.ok) throw new Error(`Could not load ${path} (${response.status})`);
      return kind === 'text' ? response.text() : response.json();
    }));
  }
  return cache.get(path);
}

export const site = () => load('site.json');
export const regions = () => load('data/atlas/regions.json');
export const representatives = () => load('data/atlas/representatives.json');
export const provinces = () => load('data/atlas/provinces.geojson');
export const houses = () => load('data/montreal/houses.geojson');
export const details = () => load('data/montreal/details.json');
export const ensembles = () => load('data/montreal/ensembles.json');
export const donorText = (region) => load(`data/atlas/donors/${region}.csv`, 'text');

export function parseCSV(text) {
  const rows = [];
  let row = [], field = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
    } else field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  const [header, ...body] = rows;
  return { header, rows: body.map((r) => Object.fromEntries(header.map((h, i) => [h, r[i]]))) };
}

export function fmt(value, digits = 1) {
  if (value === null || value === undefined || value === '' || Number.isNaN(Number(value))) return '—';
  return Number(value).toLocaleString('en-CA', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export const year = (value) => (Number.isFinite(Number(value)) && value !== null && value !== '' ? String(Math.round(Number(value))) : '—');

export const esc = (value) => String(value ?? '').replace(/[&<>"']/g,
  (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function download(name, text, type = 'text/csv') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Pale to dark red, as in the platform's energy maps.
export const RAMP = ['#fde7e3', '#f3a493', '#d8513b', '#8c1d18'];
export function rampExpression(value, min, max) {
  const step = (max - min) / (RAMP.length - 1);
  return ['interpolate', ['linear'], value, ...RAMP.flatMap((color, i) => [min + i * step, color])];
}
export function quantile(values, q) {
  const sorted = values.filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  if (!sorted.length) return 0;
  const pos = (sorted.length - 1) * q, lo = Math.floor(pos), hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}
