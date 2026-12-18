// Influential papers (J. Best, 17 December 2026): the most-cited research papers in the archive, newest first, then
// key overviews chosen by hand. Citation counts are OpenAlex's cited_by_count (lenses/citations.json, tools/literature/citations.py),
// since Google Scholar has no open interface.
import {esc, fmt, href, RESEARCH} from './util.js';
import {UNEP_REPORT} from './core.js';

// Key overviews, newest first (owner, 18 December 2026): broad papers and reports not tied to one site, from recent to
// classic. Edit this list to change the selection: `gid` opens the archive record, `url` links out.
const KEY = [
  {who: 'UNEP', year: UNEP_REPORT.year, title: UNEP_REPORT.title, url: UNEP_REPORT.url, kind: 'Report',
    note: 'The six fronts for action that the Insights page and the archive filters use.'},
  {who: 'Park et al.', year: 2026, title: 'River Sand and Gravel Mining: Global Drivers, Impacts, and Pathways for Sustainable Management', url: 'https://doi.org/10.1029/2024RG000868', kind: 'Review', venue: 'Reviews of Geophysics',
    note: 'Global review whose literature table seeded this archive’s research layer, and whose drivers-to-management stages frame the Insights page.'},
  {gid: 'literature:LIT-0023', kind: 'Overview'},
  {gid: 'literature:LIT-0503', kind: 'Overview'},
  {gid: 'literature:LIT-0424', kind: 'Overview'},
  {gid: 'literature:LIT-0254', kind: 'Overview'}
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
  // The most-cited papers, then listed newest first (owner, 18 December 2026).
  const ranked = counted.filter(r => !since || +year(r) >= since).sort((a, b) => b.citedBy - a.citedBy || a.gid.localeCompare(b.gid)).slice(0, TOP)
    .sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.citedBy - a.citedBy);
  const most = Math.max(1, ...ranked.map(r => r.citedBy));
  const info = state.archive.citations || {};
  const key = KEY.map(k => {
    const r = k.gid && state.byGid.get(k.gid);
    if (k.gid && !r) return '';
    const title = r ? (r.titleEn || r.title) : k.title, who = r ? byline(r.authors) || r.publisher : k.who, when = r ? year(r) : k.year;
    const venue = r ? r.publisher : k.venue;
    const head = r ? `<button type="button" class="link" data-gid="${esc(r.gid)}">${esc(title)}</button>` : `<a href="${esc(k.url)}" target="_blank" rel="noopener">${esc(title)} <span aria-hidden="true">↗</span></a>`;
    return `<li><span class="kp-kind">${esc(k.kind)}</span><div><h3>${head}</h3><p class="kp-by">${esc([who, when, venue && venue !== who ? venue : ''].filter(Boolean).join(' · '))}</p>${k.note ? `<p>${esc(k.note)}</p>` : ''}${r && Number.isFinite(r.citedBy) ? `<p class="kp-cites">${fmt(r.citedBy)} citations</p>` : ''}</div></li>`;
  }).join('');
  const rows = ranked.map(r => `<li>
      <span class="cp-rank">${esc(year(r))}</span>
      <div class="cp-main">
        <button type="button" class="link" data-gid="${esc(r.gid)}">${esc(r.titleEn || r.title)}</button>
        <p class="cp-by">${esc([byline(r.authors), r.publisher].filter(Boolean).join(' · '))}${r.doi ? ` · <a href="https://doi.org/${esc(encodeURI(r.doi))}" target="_blank" rel="noopener">DOI</a>` : ''}</p>
      </div>
      <span class="cp-count"><i style="--w:${(100 * r.citedBy / most).toFixed(1)}%" aria-hidden="true"></i><b>${fmt(r.citedBy)}</b><span class="sr"> citations</span></span>
    </li>`).join('');
  view.innerHTML = `<section class="papers wrap">
    <header class="page-head"><div><p class="eyebrow">Influential papers</p><h1>Where to start reading</h1></div>
      <p class="lede">The most-cited research papers among the ${fmt(papers.length)} in this archive, then a short list of key overviews.</p></header>
    <section class="cp" aria-labelledby="cp-title">
      <div class="cp-head"><h2 id="cp-title" class="h-sub">The ${TOP} most-cited papers in the archive, newest first</h2>
        <div class="seg" role="group" aria-label="Publication years"><button type="button" data-since="" aria-pressed="${!since}">All years</button><button type="button" data-since="${RECENT}" aria-pressed="${Boolean(since)}">Since ${RECENT}</button></div></div>
      <ol class="cp-list">${rows}</ol>
      <p class="note">Citations: OpenAlex’s count of works citing each paper (<a href="https://openalex.org" target="_blank" rel="noopener">openalex.org</a>), retrieved ${esc(info.retrieved || '')}, for the ${fmt(counted.length)} papers with a DOI that OpenAlex holds. Google Scholar, which has no open interface, usually counts more, so its top 15 can differ. Reports without a DOI are not ranked. A citation shows a paper is widely referred to, not that its findings are accepted. Select a title to open its record, or <a href="${href('/archive', {layer: RESEARCH})}">browse all research papers</a>.</p>
    </section>
    <section class="kp" aria-labelledby="kp-title">
      <h2 id="kp-title" class="h-sub">Key overviews</h2>
      <p class="kp-intro">Broad papers and reports on sand and gravel extraction that are not tied to one site, from the latest to the classics.</p>
      <ol class="kp-list">${key}</ol>
    </section>
  </section>`;
  view.querySelector('.cp .seg').addEventListener('click', e => {
    const b = e.target.closest('[data-since]');
    if (!b) return;
    setParam('since', b.dataset.since);
    showPapers(view, state, {...params, since: b.dataset.since}, setParam);
  });
}
