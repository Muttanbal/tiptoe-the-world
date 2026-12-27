const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const core=require('../search-core.js');
const root=path.join(__dirname,'..');
const entries=JSON.parse(fs.readFileSync(path.join(root,'search-index.json')));

test('featured destinations move to a complete dedicated page with homepage panels',()=>{
  const data=JSON.parse(fs.readFileSync(path.join(root,'featured-destinations.json'),'utf8'));
  assert.equal(data.destinations.length,12);assert.equal(new Set(data.destinations.map(d=>d.continent)).size,5);
  const home=fs.readFileSync(path.join(root,'index.html'),'utf8');
  assert.ok(!home.includes('id="destinationsGrid"'));
  assert.equal((home.match(/id="featuredDestinations"/g)||[]).length,1);
  assert.equal((home.match(/id="popular-experiences-promo"/g)||[]).length,1);
  assert.ok(home.includes('href="/featured-destinations/"'));
  const page=fs.readFileSync(path.join(root,'featured-destinations/index.html'),'utf8');
  assert.equal((page.match(/class="popular-card featured-card"/g)||[]).length,12);
  for(const d of data.destinations){assert.ok(page.includes('id="'+d.id+'"'));assert.ok(d.tips.length>=3);const u=new URL(d.gygSearchUrl);assert.equal(u.hostname,'www.getyourguide.com');assert.equal(u.searchParams.get('partner_id'),'MYN4RIJ');}
  for(const id of ['rotorua','maasai-mara','sacred-valley','kyoto','oaxaca','cilento-amalfi'])assert.ok(data.destinations.some(d=>d.id===id));
  assert.ok(page.includes('id="featured-region"'));assert.ok(page.includes('id="featured-style"'));
  assert.equal((page.match(/<details class="featured-guide">/g)||[]).length,12);
  assert.ok(fs.readFileSync(path.join(root,'sitemap.xml'),'utf8').includes('https://tiptoetheworld.com/featured-destinations/'));
});
test('all five regions and existing destinations are indexed',()=>{
  assert.equal(new Set(entries.map(e=>e.region)).size,5);
  for(const q of ['Auckland','Paris','Nairobi','Bangkok','New York','Samoa','Birmingham']) assert.ok(core.search(entries,q).length,q);
  assert.ok(entries.filter(e=>e.type==='destination').length>500);
});
test('attraction aliases, diacritics, alternate names and typos',()=>{
  for(const [q,name] of [['Eifel Tower','Eiffel Tower'],['Coliseum','Colosseum'],['Hobbit Town','Hobbiton Movie Set'],['Halong Bay','Hạ Long Bay'],['Machu Pichu','Machu Picchu'],['Sagrada Familia','Sagrada Família'],['Ayasofya','Hagia Sophia'],['Eiffle Tower','Eiffel Tower']]) assert.equal(core.search(entries,q)[0]?.name,name,q);
  assert.ok(core.search(entries,'Marrakesh').some(e=>e.name==='Marrakech'));
  assert.ok(core.search(entries,'Turkey').some(e=>e.country==='Türkiye'));
  assert.ok(core.search(entries,'Saigon').some(e=>e.name==='Ho Chi Minh City'));
});
test('activity selection is an AND filter, including destination context',()=>{
  assert.equal(core.search(entries,'Paris','wildlife').length,0);
  assert.ok(core.search(entries,'Paris','culture').some(e=>e.name==='Eiffel Tower'));
  assert.ok(core.search(entries,'New Zealand','nature').some(e=>e.name==='Milford Sound'));
  assert.ok(core.search(entries,'','food').length);
  assert.ok(core.search(entries,'Bangkok','food').some(e=>e.type==='attraction'));
  assert.equal(core.search(entries,'Hobbiton','food').length,0);
});
test('Wai-o-Tapu regression: punctuation, spacing and alternative spelling',()=>{
  for(const query of ['Wai-o-Tapu','Waiotapu','Wai o tapu','wai-o-tapu rotorua','Champagne Pool']) {
    const result=core.search(entries,query)[0];
    assert.equal(result?.name,'Wai-O-Tapu',query);
    assert.equal(result.href,'/attractions/new-zealand/wai-o-tapu/');
    assert.ok(core.search(entries,query,'nature').length,query);
  }
});
test('multiple query terms and unknown input',()=>{
  assert.ok(core.search(entries,'Eiffel Paris').some(e=>e.name==='Eiffel Tower'));
  assert.equal(core.search(entries,'zzzzzzzzzzzz').length,0);
  assert.equal(core.search(entries,'<script>alert(1)</script>').length,0);
});
test('all attraction links have static social metadata and relevant booking queries',()=>{
  const attractions=entries.filter(e=>e.type==='attraction');assert.ok(attractions.length>=50);
  assert.equal(new Set(attractions.map(e=>e.href)).size,attractions.length);
  for(const a of attractions){const page=fs.readFileSync(path.join(root,a.href,'index.html'),'utf8');assert.ok(page.includes('property="og:url" content="https://tiptoetheworld.com'+a.href+'"'));assert.ok(page.includes('property="og:title"'));assert.ok(page.includes('partner_id=MYN4RIJ'));const booking=new URL(core.experienceUrl(a));assert.ok(a.bookingUrl?page.includes(booking.pathname):page.includes(encodeURIComponent(a.name).replace(/%20/g,'+')));}
});
test('automation exports contain every permanent attraction URL',()=>{
  const links=JSON.parse(fs.readFileSync(path.join(root,'attraction-links.json')));
  const csv=fs.readFileSync(path.join(root,'attraction-links.csv'),'utf8');
  for(const a of links) assert.ok(csv.includes(a.url));
  assert.equal(links.length,entries.filter(e=>e.type==='attraction').length);
});
test('search selections open relevant experiences directly with attribution',()=>{
  const hobbiton=core.search(entries,'Hobbiton')[0];
  const attractionUrl=new URL(core.experienceUrl(hobbiton,'culture'));
  assert.equal(attractionUrl.origin,'https://www.getyourguide.com');
  assert.equal(attractionUrl.pathname,'/s/');
  assert.equal(attractionUrl.searchParams.get('q'),'Hobbiton Movie Set Matamata New Zealand');
  assert.equal(attractionUrl.searchParams.get('partner_id'),'MYN4RIJ');
  assert.equal(attractionUrl.searchParams.get('cmp'),'tiptoe_search');
  const destination=core.search(entries,'Matamata').find(e=>e.type==='destination');
  const destinationUrl=new URL(core.experienceUrl(destination,'culture'));
  assert.equal(destinationUrl.searchParams.get('q'),'Matamata New Zealand culture heritage tours');
  assert.equal(new URL(core.experienceUrl(core.search(entries,'Waiotapu')[0])).searchParams.get('q'),'Wai-O-Tapu Rotorua New Zealand');
  assert.equal(hobbiton.href,'/attractions/new-zealand/hobbiton-movie-set/');
});
test('all visitor pages load the shared direct experience search exactly once',()=>{
  let count=0;
  function check(dir){for(const item of fs.readdirSync(dir,{withFileTypes:true})){
    if(['.git','images','photo-review','scripts','tests','node_modules'].includes(item.name))continue;
    const file=path.join(dir,item.name);if(item.isDirectory()){check(file);continue;}
    if(!item.name.endsWith('.html')||item.name==='photo-review.html')continue;
    const html=fs.readFileSync(file,'utf8');
    for(const script of ['search-core','site-search','search']) assert.equal(html.split('src="/'+script+'.js"').length-1,1,file+' '+script);
    assert.ok(html.includes('href="/search.css"'),file);count++;
  }}check(root);assert.ok(count>70);
});
test('Polynesian Spa and its alternative names open Rotorua experiences',()=>{
  for(const query of ['polynesian spa','Polynesian Pools','Polynesian Hot Pools','Polynesian Spa Rotorua']){
    const entry=core.search(entries,query)[0];assert.equal(entry?.name,'Polynesian Spa',query);
    const url=new URL(core.experienceUrl(entry));assert.ok(url.pathname.endsWith('-t229372/'));assert.equal(url.searchParams.get('partner_id'),'MYN4RIJ');
  }
  const fallback=new URL(core.experienceUrl({name:'Unlisted thermal experience',type:'search'}));
  assert.equal(fallback.searchParams.get('q'),'Unlisted thermal experience');
});
test('researched activities retain provenance, original guides and direct listing links',()=>{
  const selected=entries.filter(a=>a.popular);assert.equal(selected.length,41);
  assert.equal(new Set(selected.map(a=>a.city)).size,10);
  assert.equal(new Set(selected.map(a=>a.href)).size,selected.length);
  for(const a of selected){
    assert.equal(new URL(a.sourceUrl).hostname,'www.getyourguide.com');
    assert.equal(new URL(a.selectionSource).hostname,'www.getyourguide.com');
    assert.equal(a.reviewedOn,'2026-12-07');assert.ok(a.description.length>80);assert.ok(a.planning.length>35);
    const url=new URL(core.experienceUrl(a));assert.equal(url.pathname,new URL(a.bookingUrl).pathname);assert.equal(url.searchParams.get('partner_id'),'MYN4RIJ');
    const page=fs.readFileSync(path.join(root,a.href,'index.html'),'utf8');assert.ok(page.includes('Before you book'));assert.ok(page.includes(a.sourceUrl));
  }
  const collection=fs.readFileSync(path.join(root,'popular-experiences/index.html'),'utf8');
  assert.equal(collection.split('class="popular-card"').length-1,41);assert.ok(collection.includes('not a worldwide sales ranking'));
  const csv=fs.readFileSync(path.join(root,'popular-experience-links.csv'),'utf8');for(const a of selected)assert.ok(csv.includes(a.sourceUrl));
});
test('new activity aliases and wellness and family filters are searchable',()=>{
  for(const [query,name] of [['canopy tour','Rotorua Canopy Tours'],['Tamaki Maori Village','Te Pā Tū'],['SUMMIT NYC','SUMMIT One Vanderbilt'],['Harry Potter Tokyo','Warner Bros. Studio Tour Tokyo'],['Balinese cooking class','Ubud Cooking Class'],['AJ Hackett bungy','Kawarau Bridge Bungy']])assert.equal(core.search(entries,query)[0]?.name,name,query);
  assert.ok(core.search(entries,'Polynesian Spa','wellness').length);
  assert.ok(core.search(entries,'Disneyland','family').length);
  assert.equal(core.search(entries,'Kaituna River Rafting','wellness').length,0);
  assert.throws(()=>core.experienceUrl({bookingUrl:'https://example.com/tour-t123/'}));
});
test('activity photos match exact product IDs without destination fallbacks',()=>{
  const register=JSON.parse(fs.readFileSync(path.join(root,'popular-images.json'),'utf8'));
  assert.equal(Object.keys(register.activities).length,41);
  assert.equal(register.destinations,undefined);
  const collection=fs.readFileSync(path.join(root,'popular-experiences/index.html'),'utf8');
  assert.equal(collection.split('data-activity-photo').length-1,41);
  assert.ok(!collection.includes('images.unsplash.com'));
  for(const a of entries.filter(a=>a.popular)){
    const id=a.bookingUrl.match(/-t(\d+)/)[1],photo=register.activities[id];
    assert.equal(photo.source,a.bookingUrl);assert.equal(photo.name,a.name);
    const page=fs.readFileSync(path.join(root,a.href,'index.html'),'utf8');
    assert.ok(page.includes(photo.asset));assert.ok(page.includes('data-product-id="'+id+'"'));
    assert.equal(page.split('data-activity-photo').length-1,1);
    assert.ok(page.indexOf('class="disclosure"')<page.indexOf('<figure'));
    assert.ok(page.includes('srcset='));assert.ok(page.includes('/activity-images.js'));
  }
  assert.equal(new Set(['115647','427666','178664'].map(id=>register.activities[id].asset)).size,3);
});

test('Christchurch Gondola and Taieri Gorge are indexed with relevant affiliate links',()=>{
  for(const [query,name,city] of [
    ['Christchurch Gondola','Christchurch Gondola','Christchurch'],
    ['Christchurch cable car','Christchurch Gondola','Christchurch'],
    ['Taieri Gorge','Taieri Gorge Railway','Dunedin'],
    ['Dunedin railway','Taieri Gorge Railway','Dunedin']
  ]){
    const entry=core.search(entries,query)[0];assert.equal(entry?.name,name,query);assert.equal(entry.city,city);
    const url=new URL(core.experienceUrl(entry));assert.equal(url.hostname,'www.getyourguide.com');
    assert.equal(url.searchParams.get('partner_id'),'MYN4RIJ');assert.equal(url.searchParams.get('q'),name+' '+city+' New Zealand',query);
  }
});
test('shared search presents usable links for both indexed and unlisted attractions',async()=>{
  const vm=require('node:vm');
  function element(tag='div'){return {tag,children:[],handlers:{},value:'',hidden:false,options:[],selectedOptions:[],classList:{hidden:true,add(){this.hidden=true},remove(){this.hidden=false}},append(...children){this.children.push(...children)},replaceChildren(){this.children=[]},setAttribute(k,v){this[k]=v},scrollIntoView(){},addEventListener(n,f){this.handlers[n]=f}}}
  const ids=Object.fromEntries(['quickSearchForm','quickDestInput','quickMoodSelect','directorySearchResults','search-results','search-result-list','search-status','search-more','clear-search'].map(x=>[x,element()]));
  const mood=ids.quickMoodSelect;mood.options=[{value:'all',textContent:'All Travel Styles'}];mood.selectedOptions=mood.options;
  const location={href:'https://tiptoetheworld.com/',hash:'',search:''};let pending;
  const sandbox={document:{getElementById:id=>ids[id],createElement:element},location,history:{pushState(_a,_b,url){location.href=url.href;location.hash=url.hash}},window:{addEventListener(){},dispatchEvent(){}},Event:class{},URL,TiptoeSearch:core,fetch:async()=>({ok:true,json:async()=>entries}),setTimeout:f=>{pending=f;return 1},clearTimeout(){pending=null}};
  vm.runInNewContext(fs.readFileSync(path.join(root,'search.js'),'utf8'),sandbox);
  async function type(q){ids.quickDestInput.value=q;ids.quickDestInput.handlers.input();await pending();}
  async function submit(){ids.quickSearchForm.handlers.submit({preventDefault(){},stopImmediatePropagation(){}});await new Promise(resolve=>setImmediate(resolve));}
  for(const query of ['Christchurch Gondola','Hobbiton','Polynesian Spa','Eiffel Tower','Table Mountain','Tokyo Skytree']){
    await type(query);
    const a=ids.directorySearchResults.children[1];assert.equal(a.tag,'a',query);assert.ok(!a.className.includes('search-fallback'),query);
    const url=new URL(a.href);assert.equal(url.searchParams.get('partner_id'),'MYN4RIJ',query);
    await submit();const b=ids['search-result-list'].children[0].children[0].children[0];assert.equal(b.href,a.href,query);
  }
  const unlisted='zzzz unlisted excursion';
  await type(unlisted);const a=ids.directorySearchResults.children[1];assert.equal(a.tag,'a');assert.ok(a.className.includes('search-fallback'));assert.equal(a.target,'_blank');assert.equal(new URL(a.href).searchParams.get('q'),unlisted);assert.equal(new URL(a.href).searchParams.get('partner_id'),'MYN4RIJ');
  await submit();const b=ids['search-result-list'].children[0];assert.equal(b.href,a.href);assert.equal(b.target,'_blank');
});

test('activity catalogue has unique product IDs, search records and eight Auckland pages',()=>{
 const records=JSON.parse(fs.readFileSync(path.join(root,'activity-catalogue.json'),'utf8'));
 const feed=JSON.parse(fs.readFileSync(path.join(root,'catalogue-media-feed.json'),'utf8'));
 assert.equal(new Set(records.map(r=>r.id)).size,records.length);
 assert.equal(feed.length,records.length);
 for(const r of records){const entry=entries.find(e=>e.productId===r.id);assert.ok(entry,r.name);assert.equal(entry.catalogue,true);assert.equal(new URL(core.experienceUrl(entry)).searchParams.get('partner_id'),'MYN4RIJ');assert.ok(core.search(entries,r.name).some(e=>e.productId===r.id));}
 for(const style of ['culture','wildlife','food','nature','city','adventure','wellness','scenic']){
  const page=fs.readFileSync(path.join(root,'activities/new-zealand/auckland',style,'index.html'),'utf8');
  assert.ok(page.includes('aria-current="page"'));assert.ok(page.includes('View booking options'));
  assert.ok(page.includes('partner_id=MYN4RIJ'));assert.ok(page.includes('Browse all Auckland'));
 }
 const home=fs.readFileSync(path.join(root,'index.html'),'utf8');
 assert.ok(home.includes('src="/catalogue-cities.js"'));assert.ok(home.includes('window.tiptoeCatalogueCities'));
 assert.ok(fs.readFileSync(path.join(root,'catalogue-cities.js'),'utf8').includes('oceania/new-zealand/auckland'));
});
