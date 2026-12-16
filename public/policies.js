import {esc, fmt, href} from './util.js';
import {dateLabel, safeUrl} from './core.js';
import {policySummary, policyInsights} from './policy-summary.js';
import {criteria, distinct, subjects, subjectLabel, comparisonRows, countrySelection, documentDate, indexPolicies, searchPolicies} from './policy-data.js';

const icon = path => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
const compareIcon = icon('M3 4h7v16H3zM14 4h7v16h-7zM6 8h1m10 0h1');
const overviewIcon = icon('M4 20V10M10 20V4M16 20v-7M22 20H2');
const insightsIcon = icon('M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z');
const libraryIcon = icon('M3 4h4v16H3zM10 4h3v16h-3zM16 5l3-1 3 15-3 1z');
const linkIcon = icon('M10 14l4-4m-5 1-2 2a3.5 3.5 0 0 0 5 5l2-2m-4-8 2-2a3.5 3.5 0 0 1 5 5l-2 2');
// The country comparison is hidden for now (owner, 14 December 2026); set to true to bring it back.
const SHOW_COMPARE = false;
const to = (view,params) => href('/policies/'+view, params);
const options = (items,value) => items.map(([id,label])=>`<option value="${esc(id)}"${id===value?' selected':''}>${esc(label)}</option>`).join('');
const keyOf = (items,key) => items.some(([id])=>id===key) ? key : items[0][0];
const source = d => safeUrl(d.url) ? `<a class="po-source" href="${esc(safeUrl(d.url))}" target="_blank" rel="noopener noreferrer">${esc(d.title)} <span aria-hidden="true">↗</span><span class="sr"> (opens in a new tab)</span></a>` : esc(d.title);
const original = d => d.originalTitle && d.originalTitle!==d.title ? `<p class="po-original" dir="auto">${esc(d.originalTitle)}</p>` : '';
const fact = (label,value) => `<dt>${label}</dt><dd>${esc(value||'—')}</dd>`;
const status = d => d.status || 'Unknown';
function metadata(d, state, compare=false) {
  const record = state.byGid.get(d.recordId);
  const facts = fact('Issuer',d.issuer) + fact('Jurisdiction',d.jurisdiction) +
    fact('Date',documentDate(d)) + fact('Date refers to',d.dateKind) +
    fact('Status',status(d)) + fact('Language',d.language) + fact('Number',d.number) +
    fact('Subjects',(d.subjects||[]).map(k=>subjectLabel[k]).join(', '));
  return `<dl class="po-facts">${facts}</dl>
    ${compare && d.host?`<p class="po-host">${esc(d.host)}</p>`:''}
    ${record?`<button type="button" class="link" data-gid="${esc(record.gid)}">View archive record ↗</button>`:''}`;
}

const guide = {
  custom:'Choose one source per country. Any document type can be compared.',
  type:'Bars count documents in this collection. A larger collection does not establish stricter regulation.',
  area:'National includes entries marked national with a geographic qualification. Named areas use the jurisdictions listed in the sources.',
  status:'Status is recorded at collection. Unknown means the status could not be established. Check the source for later changes.',
  topic:'Keywords in English titles only. A document may match several rows. A blank result tells us nothing about provisions in the full text.'
};
function comparison(root,state,params) {
  const countries = state.policy.countries;
  const lookup = id => countries.find(c=>c.id===id);
  let ids = countrySelection(countries,params.countries);
  let by = keyOf(criteria,params.by), row = params.row;
  const picks = (params.docs||'').split(',');
  const chosen = new Map();
  for (const id of ids) {
    const docs = lookup(id).documents;
    const doc = picks.map(sid=>docs.find(d=>d.sid===sid)).find(Boolean);
    if (doc) chosen.set(id,doc.sid);
  }
  const columns = () => ids.map(lookup);
  const address = () => to('compare',{countries:ids.join(','),by,row,docs:ids.map(id=>chosen.get(id)).filter(Boolean).join(',')});
  function draw(focus) {
    const list = columns(), rows = comparisonRows(list,by);
    const counts = r=>r.cells.map(cell=>cell.length);
    const selected = rows.find(r=>r.id===row) || rows.find(r=>r.cells.every(ds=>ds.length)) || rows.find(r=>r.cells.some(ds=>ds.length)) || rows[0];
    row = selected.id;
    const maximum = Math.max(1,...rows.flatMap(counts));
    const heading = list.map((c,i)=>{
      const countriesLeft = countries.filter(other=>!ids.includes(other.id)||other.id===c.id);
      const remove = list.length===3?`<button class="po-remove" data-remove="${i}" aria-label="Remove ${esc(c.country)}" title="Remove ${esc(c.country)}">×</button>`:'';
      return `<div class="po-col">
        <label class="po-country"><span aria-hidden="true">${esc(c.country)} ${icon('M5 9l7 7 7-7')}</span><select aria-label="Country ${i+1}" data-slot="${i}">${options(countriesLeft.map(x=>[x.id,x.country]),c.id)}</select></label>
        <div><a href="${esc(to('library',{country:c.id}))}" aria-label="Browse all documents for ${esc(c.country)}">${c.documents.length} <span>documents</span> ↗</a>${remove}</div>
      </div>`;
    }).join('');
    const matrix = rows.map(r=>`<button type="button" class="po-row" data-row="${r.id}" aria-pressed="${r.id===row}">
      <span class="po-label">${esc(r.label)}</span>
      ${counts(r).map((n,i)=>`<span class="po-cell"><span class="sr">${esc(list[i].country)} </span><i aria-hidden="true"><i style="width:${100*n/maximum}%"></i></i><b>${n}</b></span>`).join('')}
    </button>`).join('');
    const documents = selected.cells.map((ds,i)=>{
      const c=list[i];
      const at = Math.max(0,ds.findIndex(d=>chosen.get(c.id)===d.sid));
      const d = ds[at];
      if (d) chosen.set(c.id,d.sid);
      else chosen.delete(c.id);
      const turn = (step,label) => `<button class="po-step" data-turn="${i}" data-id="${esc(ds[(at+step+ds.length)%ds.length].sid)}" data-step="${step}" aria-label="${label} document for ${esc(c.country)}">${icon(step===1?'M9 5l7 7-7 7':'M15 5l-7 7 7 7')}</button>`;
      const picker = by==='custom' ? `<select data-doc="${i}" aria-label="Document for ${esc(c.country)}">${options(ds.map(x=>[x.sid,x.sid+' · '+x.title]), d?.sid)}</select>` : '';
      const pager = ds.length>1 ? `<div class="po-pages">${turn(-1,'Previous')}<span>${at+1} of ${ds.length}</span>${turn(1,'Next')}</div>` : '';
      return `<article class="po-document"><header><h3>${esc(c.country)}</h3>${pager}</header>
        ${d ? `<div class="po-title">${picker}<p class="po-code">${esc(d.docType)} · ${esc(d.sid)}</p>${source(d)}${original(d)}</div>
          <div class="po-fields">${metadata(d,state,true)}</div>`
        : `<p class="po-empty">${by==='topic'?'No matching title.':'No matching document in the collection.'} <a href="${esc(to('library',{country:c.id}))}">Browse ${esc(c.country)} →</a></p>`}
        </article>`;
    }).join('');
    root.innerHTML = `<section class="po-board" style="--cols:${ids.length}" aria-label="Country comparison">
      <div class="po-head">
        <div class="po-by"><label for="po-criterion">Compare by</label><select id="po-criterion">${options(criteria,by)}</select>
          ${list.length===2?'<button data-add class="po-add">+ Add country</button>':''}
        </div>${heading}
      </div>
      ${by==='custom'?'':`<div class="po-matrix">${matrix}</div>`}
      <div class="po-note"><span>${guide[by]}</span>${by==='custom'?'':'<span>Select a row to compare documents ↓</span>'}</div>
      <section aria-live="polite" aria-atomic="false" class="po-reading">
        <div class="po-caption"><h2>${esc(selected.label)}</h2>${by==='custom'?'':'<button class="link" data-custom>Choose specific documents →</button>'}</div><div class="po-sources">${documents}</div>
      </section>
    </section>
    <p class="po-end">Dates can refer to publication, amendment or another event recorded by the source. Status reflects the collection date. Check the original text for subsequent changes.</p>`;
    state.policyComparison = address();
    if(focus) {
      history.replaceState(null,'',address());
      root.querySelector(focus)?.focus({preventScroll:true});
    }
    function changeMode(value) {
      by=value; row='';
      if(by!=='custom') chosen.clear();
      draw('#po-criterion');
    }
    root.querySelector('#po-criterion').onchange=e=>changeMode(e.target.value);
    const custom=root.querySelector('[data-custom]');
    if(custom) custom.onclick=()=>{
      changeMode('custom');
      root.querySelector('[data-doc]')?.focus();
    };
    root.querySelectorAll('[data-doc]').forEach(el=>el.onchange=()=>{
      const slot=Number(el.dataset.doc);
      chosen.set(ids[slot],el.value);
      draw(`[data-doc="${slot}"]`);
    });
    root.querySelectorAll('[data-slot]').forEach(el=>el.onchange=()=>{
      const slot=Number(el.dataset.slot);
      chosen.delete(ids[slot]); ids[slot]=el.value;
      draw(`[data-slot="${slot}"]`);
    });
    root.querySelectorAll('[data-row]').forEach(el=>el.onclick=()=>{
      if(row!==el.dataset.row) chosen.clear();
      row=el.dataset.row;
      draw(`[data-row="${row}"]`);
    });
    root.querySelectorAll('[data-remove]').forEach(el=>el.onclick=()=>{
      const slot=Number(el.dataset.remove);
      chosen.delete(ids[slot]); ids.splice(slot,1); draw('[data-add]');
    });
    const add=root.querySelector('[data-add]');
    if(add) add.onclick=()=>{
      const id=countrySelection(countries,'').find(id=>!ids.includes(id)) || countries.find(c=>!ids.includes(c.id))?.id;
      if(id) {ids.push(id); draw('[data-slot="2"]');}
    };
    root.querySelectorAll('[data-turn]').forEach(el=>el.onclick=()=>{
      const i=Number(el.dataset.turn);
      chosen.set(ids[i],el.dataset.id);
      draw(`[data-turn="${i}"][data-step="${el.dataset.step}"]`);
    });
  }
  draw();
}

function library(root,state,params) {
  const {countries} = state.policy, index = indexPolicies(countries);
  const facet = (label,values)=>[[ '',label],...distinct(values).map(v=>[v,v])];
  const menus = {
    country:[['','All countries'],...countries.map(c=>[c.id,c.country])],
    type:facet('All types',index.map(r=>r.doc.docType)),
    subject:[['','All subjects'],...subjects],
    status:facet('All statuses',index.map(r=>status(r.doc))),
    language:facet('All languages',index.map(r=>r.doc.language))
  };
  const filters = Object.fromEntries(Object.entries(menus).map(([key,items])=>[key,keyOf(items,params[key])]));
  filters.q = params.q || '';
  const fields = Object.entries(menus).map(([key,items])=>`<select name="${key}" aria-label="Filter by ${key}">${options(items,filters[key])}</select>`).join('');
  root.innerHTML=`<section class="po-library"><form role="search">
      <label class="po-search">${icon('M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6')}<input type="search" name="q" aria-label="Search policy documents" placeholder="Title, issuer, country or number" value="${esc(filters.q)}"></label>
      ${fields}</form>
      <div class="po-summary"><span role="status"></span><button class="link" type="button" data-clear>Clear filters</button></div>
      <div class="po-results"></div>
      <button type="button" class="po-more">Show more documents ↓</button></section>
      <p class="po-end">Status reflects the collection date. Unknown means the status could not be established. Check the original text for subsequent changes.</p>`;
  const form=root.querySelector('form'), results=root.querySelector('.po-results'), more=root.querySelector('.po-more');
  const page=24;
  let limit=page;
  const compare = (c,d) => {
    const previous=new URLSearchParams(state.policyComparison?.split('?')[1]);
    const others=countrySelection(countries,previous.get('countries')).filter(id=>id!==c.id);
    const pinned=(previous.get('docs')||'').split(',').filter(s=>s&&!c.documents.some(x=>x.sid===s));
    const docs=[d.sid,...pinned].join(',');
    return to('compare',{countries:[c.id,...others].slice(0,3).join(','),by:'custom',docs});
  };
  function draw(write=false,append=false) {
    const rows=searchPolicies(index,filters);
    const num=new Set(rows.map(r=>r.country.id)).size;
    root.querySelector('[role=status]').textContent=`${rows.length} of ${index.length} documents · ${num} ${num===1?'country':'countries'}`;
    const items=rows.slice(append?limit-page:0,limit).map(({country:c,doc:d})=>`<article class="po-entry">
      <div class="po-place"><strong>${esc(c.country)}</strong><span>${esc(d.sid)}</span></div>
      <div class="po-entry-main"><p class="po-code">${esc(d.docType)} · ${esc(documentDate(d))} · ${esc(status(d))} · ${esc(d.language)}</p>
        ${source(d)}${original(d)}
        <details><summary>Document details</summary>${metadata(d,state)}</details>
        ${d.host?`<p class="po-host">${esc(d.host)}</p>`:''}
      </div>${SHOW_COMPARE?`<a class="po-to" href="${esc(compare(c,d))}" aria-label="Compare ${esc(d.sid)} with other countries">${compareIcon} Compare</a>`:''}
    </article>`).join('');
    if(append) results.insertAdjacentHTML('beforeend',items);
    else results.innerHTML=items || '<p class="po-empty">No documents match these filters. Choose a different country or clear the filters.</p>';
    more.hidden=limit>=rows.length;
    state.policyLibrary=to('library',filters);
    if(write) history.replaceState(null,'',state.policyLibrary);
  }
  form.onsubmit=e=>e.preventDefault();
  form.oninput=e=>{filters[e.target.name]=e.target.value; limit=page; draw(true);};
  root.querySelector('[data-clear]').onclick=()=>{
    for(const key of Object.keys(filters)) form.elements[key].value=filters[key]='';
    limit=page; draw(true); form.elements.q.focus();
  };
  more.onclick=()=>{
    const first=results.childElementCount;
    limit+=page; draw(true,true);
    results.children[first]?.querySelector('a')?.focus({preventScroll:true});
  };
  draw();
}

export function showPolicies(area,state,params,anchor,toast) {
  const {countries,updated}=state.policy;
  const total=countries.reduce((n,c)=>n+c.documents.length,0);
  // Old links to individual country, type or keyword searches still open the library; a bare address opens the overview.
  const searched=['country','q','type','subject','language','status'].some(k=>k in params);
  const hasInsights=!!state.policy.insights;
  const mode=anchor==='insights'&&hasInsights?'insights':anchor==='overview'||anchor==='insights'||(!anchor&&!searched)?'overview':(!SHOW_COMPARE||anchor==='library'||searched)?'library':'compare';
  const compareHref=state.policyComparison || to('compare');
  const libraryHref=state.policyLibrary || to('library');
  const current=m=>mode===m?' aria-current="page"':'';
  area.innerHTML=`<header class="page-head"><div><p class="eyebrow">Policies</p><h1>Sand extraction policies</h1></div>
    <div class="in-stamp"><strong>${fmt(total)} documents · ${countries.length} countries</strong><span>Updated ${dateLabel({date:updated})}</span></div></header>
    <nav class="po-nav" aria-label="Policies sections">
      <a href="${esc(to('overview'))}"${current('overview')}>${overviewIcon} Overview</a>
      ${hasInsights?`<a href="${esc(to('insights'))}"${current('insights')}>${insightsIcon} Key insights</a>`:''}
      ${SHOW_COMPARE?`<a href="${esc(compareHref)}"${current('compare')}>${compareIcon} Compare countries</a>`:''}
      <a href="${esc(libraryHref)}"${current('library')}>${libraryIcon} Document library</a>
      <button type="button" data-copy>${linkIcon} Copy link</button>
    </nav>
    <div class="po-content"></div>`;
  const root=area.querySelector('.po-content');
  if(mode==='overview')policySummary(root,countries); else if(mode==='insights')policyInsights(root,countries,state.policy.insights); else if(mode==='library')library(root,state,params); else comparison(root,state,params);
  area.querySelector('[data-copy]').onclick=async()=>{
    const url=location.origin+location.pathname+location.search+({overview:to('overview'),insights:to('insights'),library:state.policyLibrary,compare:state.policyComparison}[mode]);
    try {await navigator.clipboard.writeText(url);toast('Link copied');} catch {toast(url);}
  };
}
