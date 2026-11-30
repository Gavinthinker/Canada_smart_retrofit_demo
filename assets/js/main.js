// Router (#/atlas, #/montreal[/id], #/house[/id]), About dialog and footer.
import { esc, site } from './data.js';
import { renderAtlas } from './atlas.js';
import { renderMontreal } from './montreal.js';
import { renderHouse } from './house.js';

const view = document.getElementById('view');
const routes = { atlas: renderAtlas, montreal: renderMontreal, house: renderHouse };
let cleanup = null;

async function route() {
  const [name = 'atlas', ...rest] = location.hash.replace(/^#\/?/, '').split('/');
  const render = routes[name] || renderAtlas;
  document.querySelectorAll('.topbar nav a').forEach((a) => a.classList.toggle('active', a.dataset.view === (routes[name] ? name : 'atlas')));
  if (cleanup) { cleanup(); cleanup = null; }
  view.innerHTML = '<div class="loading">Loading…</div>';
  window.scrollTo(0, 0);
  try {
    cleanup = (await render(view, decodeURIComponent(rest.join('/')))) || null;
  } catch (error) {
    view.innerHTML = `<div class="card"><h2>Something went wrong</h2><p class="muted">${esc(error.message)}</p></div>`;
    console.error(error);
  }
}

async function setupSite() {
  const info = await site();
  document.getElementById('site-title').textContent = info.title;
  document.title = info.title;
  const pubs = info.publications.map((p) => `<li>${esc(p.citation)}${p.doi ? ` <a href="https://doi.org/${esc(p.doi)}">${esc(p.doi)}</a>` : ''}</li>`).join('');
  document.getElementById('about-body').innerHTML = `
    <h2>${esc(info.title)}</h2>
    <p>${esc(info.tagline)}. This demonstration shows the national archetype atlas and precomputed results;
       running new simulations is part of the full research platform.</p>
    <div class="metrics" style="grid-template-columns:repeat(2,1fr)">
      <div class="metric"><div class="label">Building archetypes</div><div class="value">138</div></div>
      <div class="metric"><div class="label">Canadian regions</div><div class="value">9</div></div>
    </div>
    <h3>Developer</h3>
    <p>${esc(info.developer)}<br><span class="muted">${esc(info.affiliation)}</span></p>
    <h3>Associated publications</h3><ul>${pubs}</ul>
    <p class="caption">Please cite the publications above when using this platform, its archetypes or results.</p>
    <p class="caption">${esc(info.full_platform_note)} Contact: ${esc(info.contact)}</p>`;
  document.getElementById('footer').innerHTML =
    `${esc(info.title)} · ${esc(info.developer)}, ${esc(info.affiliation)} · ` +
    `Data: Natural Resources Canada (EnerGuide), ECCC (CWEC 2020), municipal open data · ` +
    `<a href="#" id="footer-about">About and citation</a>`;
  const about = document.getElementById('about');
  document.getElementById('about-button').onclick = () => about.showModal();
  document.getElementById('footer-about').onclick = (event) => { event.preventDefault(); about.showModal(); };
}

window.addEventListener('hashchange', route);
setupSite();
route();
