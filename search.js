(function () {
  'use strict';
  const form = document.getElementById('quickSearchForm');
  if (!form) return;
  const input = document.getElementById('quickDestInput'), mood = document.getElementById('quickMoodSelect');
  const suggestions = document.getElementById('directorySearchResults');
  const section = document.getElementById('search-results'), list = document.getElementById('search-result-list'), status = document.getElementById('search-status');
  const more = document.getElementById('search-more');
  let indexPromise, matches = [], shown = 0, sequence = 0;
  const load = () => indexPromise ||= fetch('/search-index.json').then(r => {if(!r.ok) throw new Error('Search index unavailable');return r.json();}).catch(e => {indexPromise = null;throw e;});
  function broaderSearch(query) {
    const link=document.createElement('a');link.href=TiptoeSearch.experienceUrl({name:query,type:'search'},mood.value);link.target='_blank';link.rel='noopener sponsored';link.className='search-cta search-fallback';link.textContent='Search GetYourGuide for “'+query+'”';link.setAttribute('aria-label','Search GetYourGuide for '+query+' (opens in a new tab)');return link;
  }
  function card(entry) {
    const article = document.createElement('article'); article.className = 'search-card';
    const link = document.createElement('a');link.href = TiptoeSearch.experienceUrl(entry,mood.value);link.rel = 'noopener sponsored';link.textContent = entry.name;
    const h = document.createElement('h3');h.append(link);
    const detail = document.createElement('p');detail.textContent = [entry.type,entry.city,entry.country].filter(Boolean).join(' · ');
    article.append(h,detail);
    if (entry.description) {const p=document.createElement('p');p.textContent=entry.description;article.append(p);}
    if (entry.activities.length) {const p=document.createElement('p');p.className='search-styles';p.textContent=entry.activities.map(s=>({culture:'Culture & Heritage',nature:'Slow Nature',wildlife:'Ethical Wildlife',food:'Food & Drink',adventure:'Active Adventure',wellness:'Wellness & Spas',family:'Family Activities',city:'Off-Beat City Trips',scenic:'Scenic Journeys'}[s])).join(' · ');article.append(p);}
    return article;
  }
  function page() {
    matches.slice(shown,shown+24).forEach(e=>list.append(card(e)));shown=Math.min(shown+24,matches.length);
    more.hidden = shown >= matches.length;more.textContent = `Show more (${matches.length-shown} remaining)`;
  }
  async function showResults(updateURL) {
    ++suggestionRun;clearTimeout(timer);
    const run=++sequence, q=input.value.trim().slice(0,200), activity=mood.value;
    suggestions.classList.add('hidden');section.hidden=false;list.replaceChildren();more.hidden=true;status.textContent='Searching destinations and attractions…';
    if(updateURL){const url=new URL(location.href);q?url.searchParams.set('q',q):url.searchParams.delete('q');activity!=='all'?url.searchParams.set('activity',activity):url.searchParams.delete('activity');url.hash='search-results';history.pushState(null,'',url);window.dispatchEvent(new Event('hashchange'));}
    section.scrollIntoView({block:'start',behavior:'smooth'});
    try {const entries=await load();if(run!==sequence)return;matches=TiptoeSearch.search(entries,q,activity);shown=0;
      status.textContent=matches.length?`${matches.length} results${q?' for “'+q+'”':''}${activity!=='all'?' · '+mood.selectedOptions[0].textContent:''}`:q?`No curated matches for “${q}”. You can still search available experiences with our travel partner.`:'No matching destinations or attractions. Try another travel style.';page();
      if(!matches.length&&q)list.append(broaderSearch(q));
    } catch {if(run!==sequence)return;status.textContent='Our directory is temporarily unavailable. Try again or search our travel partner directly.';if(q)list.append(broaderSearch(q));}
  }
  // This replaces both legacy form handlers, which searched only featured cards.
  form.addEventListener('submit',e=>{e.preventDefault();e.stopImmediatePropagation();showResults(true);},true);
  let suggestionRun=0, timer;
  function suggest() {
    clearTimeout(timer);const run=++suggestionRun,q=input.value.trim();suggestions.replaceChildren();suggestions.classList.add('hidden');
    if(!q)return;
    timer=setTimeout(async()=>{
      try{const entries=await load();if(run!==suggestionRun)return;const found=TiptoeSearch.search(entries,q,mood.value);
        const label=document.createElement('p');label.textContent=found.length?`${found.length} matching destinations and attractions`:'No curated matches. Search our travel partner instead:';suggestions.append(label);
        if(!found.length)suggestions.append(broaderSearch(q));
        found.slice(0,6).forEach(e=>{const a=document.createElement('a');a.href=TiptoeSearch.experienceUrl(e,mood.value);a.rel='noopener sponsored';a.className='block rounded-lg px-3 py-2 bg-sand hover:bg-stoneLine text-sm';a.textContent=e.name+' · '+(e.city?e.city+', ':'')+e.country;suggestions.append(a);});suggestions.classList.remove('hidden');
      }catch{if(run===suggestionRun){suggestions.replaceChildren();const label=document.createElement('p');label.textContent='Our directory is temporarily unavailable. Search our travel partner instead:';suggestions.append(label,broaderSearch(q));suggestions.classList.remove('hidden');}}
    },150);
  }
  input.addEventListener('input',suggest);
  mood.addEventListener('change',suggest);
  input.addEventListener('keydown',e=>{if(e.key==='Escape'){++suggestionRun;clearTimeout(timer);suggestions.classList.add('hidden');}});
  more.addEventListener('click',page);
  document.getElementById('clear-search').addEventListener('click',()=>{input.value='';mood.value='all';showResults(true);});
  function restore() {++suggestionRun;clearTimeout(timer);suggestions.replaceChildren();suggestions.classList.add('hidden');const p=new URL(location.href).searchParams;input.value=p.get('q')||'';const a=p.get('activity');mood.value=[...mood.options].some(o=>o.value===a)?a:'all';if(location.hash==='#search-results'||(!location.hash&&(p.has('q')||p.has('activity'))))showResults(false);else{++sequence;section.hidden=true;}}
  window.addEventListener('popstate',restore);
  window.addEventListener('hashchange',()=>{if(location.hash!=='#search-results'){++sequence;section.hidden=true;}});
  restore();
})();
