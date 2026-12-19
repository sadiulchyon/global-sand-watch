import {esc,fmt,RESEARCH} from './util.js';
import {sortRecords,dateLabel} from './core.js';
import {project} from './projection.js';

const coords = r => r.place ? r.sites || [r.place] : [];
const key = p => p[0]+','+p[1];
const pin = '<svg width="12" height="14" viewBox="0 0 16 20" aria-hidden="true"><path d="M8 19S1 11 1 8A7 7 0 1 1 15 8C15 11 8 19 8 19Z" fill="currentColor"/><circle cx="8" cy="8" r="2.5" fill="white"/></svg>';

export function createFeed(root,state,read) {
  const $ = (s,p=root) => p.querySelector(s);
  const pane=$('.coverage'), host=$('.the-map');
  pane.classList.add('feed');
  pane.setAttribute('aria-label','Evidence feed');
  let tab='Latest',locked=false,frozen=null,area=null,scope='',rows=[],points=new Map(),limit=30;
  let pending,delay,hover='',previousScroll=0,dead=false,changed=false;
  const abort=new AbortController();
  const listen=(el,type,fn)=>el.addEventListener(type,fn,{signal:abort.signal});
  const revision = document.documentElement.dataset.feedVersion;
  const collected = state.records.reduce((last, r) => {
    const date = r.collectedAt?.slice(0, 10);
    return date && /^\d{4}-\d{2}-\d{2}$/.test(date) && date > last ? date : last;
  }, '');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const pauseKey = 'gsw-feed-paused';
  let paused = reduced.matches;
  try { paused ||= localStorage.getItem(pauseKey) === 'yes'; } catch {}
  let timer, animation, onScreen = false, atEnd = false;
  const labels=['Latest','Most studied','Coverage'];
  const nodes=()=>Array.from(host.querySelectorAll('.site'));
  const button=(action,text,extra='')=>`<button type="button" data-feed="${action}" ${extra}>${text}</button>`;
  function viewport(){
    const {mbox}=read();
    if(!mbox || host.dataset.detail==='false') return null;
    const svg=$('svg.cmap',host), b=svg.viewBox.baseVal;
    const scale=Math.max(b.width/svg.clientWidth,b.height/svg.clientHeight);
    const dx=svg.clientWidth*scale/2,dy=svg.clientHeight*scale/2;
    return [b.x+b.width/2,b.y+b.height/2,dx,dy];
  }
  function inside(p,box){
    if(!box)return true;
    const [x,y]=project(p[1],p[0]);
    return Math.abs(x-box[0])<=box[2] && Math.abs(y-box[1])<=box[3];
  }
  function visible(r){
    return !area || coords(r).some(p=>inside(p,area)&&points.has(key(p)));
  }
  function prepare(){
    points=new Map(nodes().map(el=>[el.dataset.id,el]));
    area=locked?frozen:viewport();
    rows=sortRecords(read().current.filter(visible));
    limit=30;
  }
  function reset(){
    clearTimeout(pending);clearTimeout(delay);hover='';clearMarks();
    const {f,mview}=read();
    const next=[f.country,f.site,f.basin,f.river,f.q,mview].join('|');
    if(next!==scope){locked=false;frozen=null;scope=next;}
    prepare();
    const head=$('.coverage-head',pane);
    const info=$('.coverage-breakdown,.coverage-empty',pane);
    const name=$('h2',head);
    if(name.textContent==='Global coverage')name.textContent='Worldwide';
    const count=$('.coverage-total',head);
    const scopeText=$('.coverage-scope',head)?.textContent;
    if(scopeText) name.title=scopeText;
    if(read().f.site && read().f.site!=='none')head.classList.add('selected-place');
    count.title='All records matching archive filters';
    $('.coverage-name',head).append(count);
    pane.replaceChildren(head);
    pane.insertAdjacentHTML('beforeend',`
      <div class="feed-tabs" role="group" aria-label="Feed views">${labels.map(x=>button(x,x)).join('')}</div>
      <div class="feed-status"></div>
      <div class="feed-scroll" tabindex="0"><div class="feed-items"></div></div>
      <div class="feed-foot"><button type="button" class="see-results">All results ↓</button>
      <span class="feed-date" title="Most recent collection date across the whole archive">${collected ? 'Last collected ' + esc(dateLabel({date:collected})) : ''}</span>
      ${button('refresh','Archive changed · Refresh','hidden')}</div>`);
    $('.feed-scroll',pane).append(info);
    draw();
  }
  function item(r,site=''){
    const study=r.layer===RESEARCH;
    const kind=study?'Research':r.category==='News'?'Press':r.category;
    const ps=coords(r),p=ps.find(p=>site?key(p)===site:inside(p,area))||ps[0];
    const country=r.countries[0]||'';
    const location=p?[p[3],read().f.country?'':country].filter(Boolean).join(', '):country;
    return `<button type="button" class="entry ${study?'study-entry':''}" data-gid="${esc(r.gid)}" data-mapped="${!!p}">
      <span class="byline"><time>${esc(dateLabel(r))}</time><span>${esc(kind)}</span></span>
      <span class="headline">${esc(r.titleEn||r.title)}</span>
      <span class="origin"><span>${esc(r.publisher||r.layer)}</span>${location?`<span>${p?pin:''}${esc(location)}</span>`:''}</span>
    </button>`;
  }
  function rankings(){
    const country=read().f.country,counts=new Map();
    for(const r of rows) if(r.layer===RESEARCH) {
      for(const id of new Set(country?r.basins:r.countries))counts.set(id,(counts.get(id)||0)+1);
    }
    const top=[...counts].sort((a,b)=>b[1]-a[1]).slice(0,15);
    if(!top.length)return '<p class="empty-feed">No research papers with a named country or basin in this selection.</p>';
    return `<p class="rank-note">Research papers by ${country?'basin or region':'country'}. A paper can name several.</p>`+top.map(([id,n])=>
      `<button class="feed-rank" data-rank="${country?'basin':'country'}" data-id="${esc(id)}" style="--share:${100*n/top[0][1]}%">
      <span>${esc(country?state.basinById[id]?.short||id:id)}</span><b>${fmt(n)}</b></button>`).join('');
  }
  function draw(keep=false){
    const list=$('.feed-items',pane),scroll=$('.feed-scroll',pane);
    pane.dataset.view=tab;
    const coverage=tab==='Coverage',latest=tab==='Latest';
    const old=scroll.scrollTop;
    for(const b of pane.querySelectorAll('.feed-tabs button')) b.setAttribute('aria-pressed',String(tab===b.dataset.feed));
    list.hidden=coverage;
    $('.coverage-breakdown,.coverage-empty',pane).hidden=!coverage;
    const line=$('.feed-status',pane);
    const n=latest?rows.length:rows.filter(r=>r.layer===RESEARCH).length;
    const text=coverage?'Full filter selection':area?fmt(n)+(latest?'':' papers')+(locked?' in locked area':' in map view'):latest?'Latest evidence':fmt(n)+' research papers';
    line.innerHTML=`<span>${text}</span>`+(coverage?'':button('lock',locked?'Unlock':'Lock feed',`aria-pressed="${locked}" title="Keep this geographic selection while panning or zooming"`));
    if (latest) list.innerHTML = rows.length ? rows.slice(0,limit).map(r=>item(r)).join('')+(rows.length>limit?button('more','Show more ↓'):''):'<p class="empty-feed">No records here. Try zooming out or clearing a filter.</p>';
    else if (!coverage) list.innerHTML = rankings();
    scroll.scrollTop=keep?old:0;
    if (latest) line.insertAdjacentHTML('beforeend', button('motion',''));
    atEnd = false;
    motionLabel();
    restart();
    if(!keep && latest && !matchMedia('(prefers-reduced-motion: reduce)').matches){
      list.animate([{opacity:.35,transform:'translateY(5px)'},{opacity:1,transform:'none'}],{duration:210,easing:'ease-out'});
    }
    $('[data-feed=refresh]',pane).hidden=!changed;
    $('.feed-date',pane).hidden=changed;
  }
  function clearMarks(){
    root.querySelectorAll('.feed-hot').forEach(el=>el.classList.remove('feed-hot'));
    root.querySelectorAll('.feed-spot').forEach(el=>el.remove());
  }
  function mark(r){
    clearMarks();
    const svg=$('svg.cmap',host);
    const frame=host.getBoundingClientRect();
    const box=svg.getBoundingClientRect();
    const matrix=svg.getScreenCTM();
    for(const p of coords(r)){
      const dot=points.get(key(p));
      if(!dot)continue;
      const pt=new DOMPoint(+dot.getAttribute('cx'),+dot.getAttribute('cy')).matrixTransform(matrix);
      if(pt.x<box.left||pt.x>box.right||pt.y<box.top||pt.y>box.bottom)continue;
      dot.classList.add('feed-hot');
      const spot=document.createElement('div');
      spot.className='feed-spot'+(pt.x>box.right-170?' flip':'')+(pt.y<box.top+85?' below':'');
      spot.style.left=pt.x-frame.left+'px';spot.style.top=pt.y-frame.top+'px';
      spot.innerHTML=`<span>${esc(p[3])}</span>`;host.append(spot);
    }
    if(!$('.feed-spot',host) && !r.place){
      for(const name of r.countries) $('.lands [data-id="'+CSS.escape(name)+'"]',host)?.classList.add('feed-hot');
    }
  }
  function endPreview(){
    clearTimeout(delay);
    if(!hover)return;
    hover='';clearMarks();
    const shadow=$('.preview-place',pane);
    if(shadow)shadow.remove();
    $('.feed-items',pane).hidden=tab==='Coverage';
    $('.feed-scroll',pane).scrollTop=previousScroll;
    $('.feed-status',pane).hidden=false;
    restart();
  }
  function preview(dot){
    if(tab!=='Latest'||!dot.isConnected||read().f.site===dot.dataset.id)return;
    const site=dot.dataset.id;
    const local=rows.filter(r=>coords(r).some(p=>key(p)===site));
    if(!local.length)return;
    endPreview();hover=site;stop();
    const scroll=$('.feed-scroll',pane);
    previousScroll=scroll.scrollTop;
    $('.feed-items',pane).hidden=true;
    $('.feed-status',pane).hidden=true;
    dot.classList.add('feed-hot');
    scroll.insertAdjacentHTML('afterbegin',`<div class="preview-place"><div class="place-strip">${pin}<b>${esc(dot.dataset.name)}</b> · ${fmt(local.length)} ${local.length===1?'record':'records'}</div>
      ${local.slice(0,6).map(r=>item(r,site)).join('')}<p class="empty-feed">Select this dot to keep these records open.</p></div>`);
    scroll.scrollTop=0;
  }
  for(const type of ['pointerover','focusin'])listen(root,type,e=>{
    const dot=e.target.closest('.the-map .site'),entry=e.target.closest('.entry');
    if(entry&&!entry.contains(e.relatedTarget))mark(state.byGid.get(entry.dataset.gid));
    if(dot&&e.pointerType!=='touch'){clearTimeout(delay);delay=setTimeout(()=>preview(dot),90);}
  });
  for(const type of ['pointerout','focusout'])listen(root,type,e=>{
    const entry=e.target.closest('.entry');
    if(entry&&!entry.contains(e.relatedTarget))clearMarks();
    if(e.target.closest('.the-map .site'))endPreview();
  });
  listen(pane,'click',e=>{
    if(e.target.closest('[data-rank]'))tab='Latest';
    const b=e.target.closest('[data-feed]');
    if(!b)return;
    const action=b.dataset.feed;
    if(labels.includes(action)){endPreview();tab=action;draw();}
    if(action==='more'){limit+=30;draw(true);}
    if(action==='refresh')location.reload();
    if(action==='motion'){
      if(atEnd){
        $('.feed-scroll',pane).scrollTop=0;
        atEnd=false;
        paused=false;
      } else paused=!paused;
      try { localStorage.setItem(pauseKey, paused?'yes':'no'); } catch {}
      motionLabel();
      restart();
    }
    if(action==='lock'){
      locked=!locked;frozen=locked?viewport():null;prepare();draw();
      $('[data-feed=lock]',pane).focus({preventScroll:true});
    }
  });
  function schedule(){
    clearTimeout(pending);
    pending=setTimeout(()=>{
      if(dead)return;
      endPreview();clearMarks();
      if(locked){points=new Map(nodes().map(el=>[el.dataset.id,el]));return;}
      prepare();draw();
    },90);
  }
  // Move just the list at a fixed reading speed, regardless of headline height.
  const pixelsPerSecond = 12;
  const idleDelay = 1600;
  function motionLabel() {
    const control = $('[data-feed=motion]', pane);
    if (!control) return;
    const scroller = $('.feed-scroll',pane);
    control.hidden = !rows.length || scroller.scrollHeight <= scroller.clientHeight + 1;
    const text = atEnd ? 'Restart' : paused ? 'Play' : 'Pause';
    control.textContent = text;
    control.setAttribute('aria-label', text + ' automatic scrolling');
    control.dataset.running = String(!paused && !atEnd);
  }
  function stop() {
    clearTimeout(timer);
    cancelAnimationFrame(animation);
  }
  function canMove() {
    return !dead && !paused && !atEnd && tab === 'Latest' && !hover && onScreen &&
      !document.hidden && !document.querySelector('dialog[open]') &&
      !(matchMedia('(hover:hover)').matches && pane.matches(':hover')) && !$('.feed-scroll',pane)?.matches(':focus-within');
  }
  function restart() {
    stop();
    if (canMove()) timer = setTimeout(advance, idleDelay);
  }
  function advance() {
    if (!canMove()) return;
    const scroller = $('.feed-scroll', pane);
    if (scroller.scrollHeight <= scroller.clientHeight + 1) return;
    // Keep fractional progress between frames, even on displays that round
    // scrollTop to whole pixels. Never catch up with a jump after a stall.
    let position = scroller.scrollTop;
    let previous = performance.now();
    function glide(now) {
      if (dead || document.hidden || dialog.open || !scroller.isConnected) return;
      const elapsed = Math.min(80, Math.max(0, now - previous));
      previous = now;
      const max = scroller.scrollHeight - scroller.clientHeight;
      position = Math.min(max, position + elapsed * pixelsPerSecond / 1000);
      scroller.scrollTop = position;
      if (position >= max) {
        atEnd = true;
        motionLabel();
        return;
      }
      animation = requestAnimationFrame(glide);
    }
    animation = requestAnimationFrame(glide);
  }
  const visibility = new IntersectionObserver(([entry])=>{
    onScreen=entry.intersectionRatio>=.45;
    restart();
  },{threshold:[0,.45]});
  visibility.observe(pane);
  listen(pane,'pointerenter',stop);
  listen(pane,'pointerleave',restart);
  listen(pane,'focusin',stop);
  listen(pane,'focusout',()=>queueMicrotask(restart));
  listen(pane,'wheel',restart);
  listen(pane,'touchstart',stop);
  listen(pane,'touchend',restart);
  listen(document,'visibilitychange',restart);
  listen(window,'resize',()=>{motionLabel();restart();});
  const dialog=document.querySelector('#detail');
  listen(dialog,'close',restart);
  listen(reduced,'change',()=>{if(reduced.matches){paused=true;motionLabel();stop();}});

  // The Pages build emits a small content revision. Avoid downloading the
  // entire archive in the background or replacing a reader's active results.
  async function check() {
    if (!revision || dead || document.hidden || changed) return;
    try {
      const response=await fetch('data/feed-version.json',{cache:'no-cache',signal:abort.signal});
      if (!response.ok) return;
      const next=(await response.json()).revision;
      if (next && next!==revision && !dead) {
        changed=true;
        $('[data-feed=refresh]',pane).hidden=false;
        $('.feed-date',pane).hidden=true;
      }
    } catch { /* The loaded archive remains usable offline. */ }
  }
  const interval=revision ? setInterval(check,300000) : null;
  listen(document,'visibilitychange',check);
  return {reset,schedule,dispose(){
    dead=true;
    stop();
    visibility.disconnect();
    clearTimeout(delay);
    clearTimeout(pending);
    clearInterval(interval);
    abort.abort();
    clearMarks();
  }};
}
