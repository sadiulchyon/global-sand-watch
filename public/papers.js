// Influential papers (J. Best, 17 December 2026): key reports chosen by hand, then the most-cited research papers
// in the archive. Citation counts are OpenAlex's cited_by_count (lenses/citations.json, tools/literature/citations.py),
// since Google Scholar has no open interface.
import {esc, fmt, href, RESEARCH} from './util.js';
import {UNEP_REPORT} from './core.js';

// Key reports and reviews. Edit this list to change the selection: `gid` opens the archive record, `url` links out.
const KEY = [
  {who: 'UNEP', year: UNEP_REPORT.year, title: UNEP_REPORT.title, url: UNEP_REPORT.url, kind: 'Report',
    note: 'The six fronts for action that the Insights page and the archive filters use.'},
  {who: 'Park et al.', year: 2026, title: 'River Sand and Gravel Mining: Global Drivers, Impacts, and Pathways for Sustainable Management', url: 'https://doi.org/10.1029/2024RG000868', kind: 'Review', venue: 'Reviews of Geophysics',
    note: 'Global review whose literature table seeded this archive’s research layer, and whose drivers-to-management stages frame the Insights page.'},
  {who: 'UNEP', year: 2022, title: 'Sand and Sustainability: 10 Strategic Recommendations to Avert a Crisis', url: 'https://unepgrid.ch/en/resource/2022SAND', kind: 'Report', venue: 'UNEP/GRID-Geneva',
    note: 'Its reference list is one of the sources of this archive’s research layer.'},
  {who: 'UNEP', year: 2019, title: 'Sand and Sustainability: Finding New Solutions for Environmental Governance of Global Sand Resources', url: 'https://unepgrid.ch/en/resource/2AD54533', kind: 'Report', venue: 'UNEP/GRID-Geneva',
    note: 'Its reference list is one of the sources of this archive’s research layer.'},
  {gid: 'literature:LIT-0438', kind: 'Alert', note: 'UNEP’s 2014 Global Environmental Alert on sand.'},
  {gid: 'literature:LIT-0534', kind: 'Report', note: 'WWF review of what sand mining does to river ecosystems.'}
];
const TOP = 15, RECENT = 2015;

const year = r => (r.date || '').slice(0, 4);
function byline(authors = '') {
  const names = authors.split(/\s*[;,]\s*|\s+and\s+|\s*&\s*/).map(s => s.trim()).filter(Boolean);
  if (!names.length) return '';
  const last = n => n.match(/(?:\b(?:van|von|de|der|den|da|dos|del|du|le)\s+)*\S+$/)[0];   // keeps "van Maren"
  return names.length > 2 ? `${last(names[0])} et al.` : names.map(last).join(' & ');
}

export function showPapers(view, state, params, setParam) {
  const papers = state.records.filter(r => r.layer === RESEARCH);
  const counted = papers.filter(r => Number.isFinite(r.citedBy));
  const since = params.since === String(RECENT) ? RECENT : 0;
  const ranked = counted.filter(r => !since || +year(r) >= since).sort((a, b) => b.citedBy - a.citedBy || a.gid.localeCompare(b.gid)).slice(0, TOP);
  const most = ranked[0]?.citedBy || 1;
  const info = state.archive.citations || {};
  const key = KEY.map(k => {
    const r = k.gid && state.byGid.get(k.gid);
    if (k.gid && !r) return '';
    const title = r ? (r.titleEn || r.title) : k.title, who = r ? byline(r.authors) || r.publisher : k.who, when = r ? year(r) : k.year;
    const venue = r ? r.publisher : k.venue;
    const head = r ? `<button type="button" class="link" data-gid="${esc(r.gid)}">${esc(title)}</button>` : `<a href="${esc(k.url)}" target="_blank" rel="noopener">${esc(title)} <span aria-hidden="true">↗</span></a>`;
    return `<li><span class="kp-kind">${esc(k.kind)}</span><div><h3>${head}</h3><p class="kp-by">${esc([who, when, venue && venue !== who ? venue : ''].filter(Boolean).join(' · '))}</p><p>${esc(k.note)}</p></div></li>`;
  }).join('');
  const rows = ranked.map((r, i) => `<li>
      <span class="cp-rank">${i + 1}</span>
      <div class="cp-main">
        <button type="button" class="link" data-gid="${esc(r.gid)}">${esc(r.titleEn || r.title)}</button>
        <p class="cp-by">${esc([byline(r.authors), year(r), r.publisher].filter(Boolean).join(' · '))}${r.doi ? ` · <a href="https://doi.org/${esc(encodeURI(r.doi))}" target="_blank" rel="noopener">DOI</a>` : ''}</p>
      </div>
      <span class="cp-count"><i style="--w:${(100 * r.citedBy / most).toFixed(1)}%" aria-hidden="true"></i><b>${fmt(r.citedBy)}</b><span class="sr"> citations</span></span>
    </li>`).join('');
  view.innerHTML = `<section class="papers wrap">
    <header class="page-head"><div><p class="eyebrow">Influential papers</p><h1>Where to start reading</h1></div>
      <p class="lede">Key reports on sand and gravel extraction, then the most-cited research papers among the ${fmt(papers.length)} in this archive.</p></header>
    <section class="kp" aria-labelledby="kp-title">
      <h2 id="kp-title" class="h-sub">Key reports and reviews</h2>
      <ol class="kp-list">${key}</ol>
    </section>
    <section class="cp" aria-labelledby="cp-title">
      <div class="cp-head"><h2 id="cp-title" class="h-sub">The ${TOP} most-cited papers in the archive</h2>
        <div class="seg" role="group" aria-label="Publication years"><button type="button" data-since="" aria-pressed="${!since}">All years</button><button type="button" data-since="${RECENT}" aria-pressed="${Boolean(since)}">Since ${RECENT}</button></div></div>
      <ol class="cp-list">${rows}</ol>
      <p class="note">Citations: OpenAlex’s count of works citing each paper (<a href="https://openalex.org" target="_blank" rel="noopener">openalex.org</a>), retrieved ${esc(info.retrieved || '')}, for the ${fmt(counted.length)} papers with a DOI that OpenAlex holds. Google Scholar, which has no open interface, usually counts more, so the order can differ there. Reports without a DOI are not ranked. A citation shows a paper is widely referred to, not that its findings are accepted. Select a title to open its record, or <a href="${href('/archive', {layer: RESEARCH})}">browse all research papers</a>.</p>
    </section>
  </section>`;
  view.querySelector('.cp .seg').addEventListener('click', e => {
    const b = e.target.closest('[data-since]');
    if (!b) return;
    setParam('since', b.dataset.since);
    showPapers(view, state, {...params, since: b.dataset.since}, setParam);
  });
}
