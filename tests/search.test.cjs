const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const core=require('../search-core.js');
const root=path.join(__dirname,'..');
const entries=JSON.parse(fs.readFileSync(path.join(root,'search-index.json')));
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
test('popular cards and guides use credited, labelled destination photos',()=>{
  const register=JSON.parse(fs.readFileSync(path.join(root,'popular-images.json'),'utf8'));
  assert.equal(Object.keys(register.destinations).length,10);
  assert.equal(register.licenseUrl,'https://unsplash.com/license');
  const collection=fs.readFileSync(path.join(root,'popular-experiences/index.html'),'utf8');
  assert.equal(collection.split('data-activity-photo').length-1,41);
  for(const a of entries.filter(a=>a.popular)){
    const photo=register.destinations[a.city];assert.ok(photo,a.city);assert.match(photo.asset,/^photo-\d+-[a-f0-9]+$/);
    assert.equal(new URL(photo.source).hostname,'unsplash.com');assert.ok(photo.photographer);assert.ok(photo.caption.startsWith('Destination photo:'));
    const page=fs.readFileSync(path.join(root,a.href,'index.html'),'utf8');
    assert.equal(page.split('data-activity-photo').length-1,1);assert.ok(page.includes(photo.asset));assert.ok(page.includes(photo.source));
    assert.ok(page.includes('loading="eager"'));assert.ok(page.includes('srcset='));assert.ok(page.includes('width="1200" height="750"'));assert.ok(page.includes('/activity-images.js'));
  }
  assert.ok(collection.includes('loading="lazy"'));
});
