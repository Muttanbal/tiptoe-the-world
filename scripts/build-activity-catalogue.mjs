import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import core from '../search-core.js';
import {loadPhotos,renderPhoto} from './catalogue-photos.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const slug=s=>core.normalize(s).replace(/ /g,'-');
const categories={culture:['Culture & Heritage','culture heritage tours'],wildlife:['Ethical Wildlife','wildlife experiences'],food:['Food & Drink','food and drink tours'],nature:['Slow Nature','nature tours'],city:['Off-Beat City Trips','city walking tours'],adventure:['Active Adventure','outdoor adventure activities'],wellness:['Wellness & Relaxation','spa wellness hot springs'],scenic:['Scenic Journeys','scenic train cruises sightseeing journeys']};
const index=JSON.parse(fs.readFileSync(path.join(root,'search-index.json'),'utf8'));
const records=index.filter(e=>e.catalogue);
const photos=loadPhotos(root,records);
const cities=new Map();
for(const item of records){
 const dest=index.find(e=>e.type==='destination'&&e.name===item.city&&e.country===item.country);
 if(!dest)throw Error('Missing destination: '+item.city);
 const key=dest.href.startsWith('/#')?dest.href.slice(2):dest.region+'/'+slug(dest.country)+'/'+slug(dest.name);
 const base='/activities/'+slug(dest.country)+'/'+slug(dest.name)+'/';
 if(!cities.has(key))cities.set(key,{dest,base,items:[]});
 cities.get(key).items.push(item);
}
const sitemap=[];const routing={};
for(const [key,{dest,base,items}] of cities){
 routing[key]=base;
 for(const [style,[label,term]] of Object.entries(categories)){
  const page=base+style+'/';const title=dest.name+' – '+label;
  const matching=items.filter(a=>a.activities.includes(style));
  const url=new URL('https://www.getyourguide.com/s/');
  url.search=new URLSearchParams({q:term+' '+dest.name+' '+dest.country,partner_id:'MYN4RIJ',cmp:'tiptoe_city_'+style,utm_medium:'travel_agent',travel_agent:'1'});
  const nav=Object.entries(categories).map(([id,[name]])=>'<a href="'+esc(base+id+'/')+'"'+(id===style?' aria-current="page"':'')+'>'+esc(name)+'</a>').join('');
  const photo=dest.name==='Auckland'&&dest.country==='New Zealand'?'<img class="catalogue-hero" src="/images/oceania/new-zealand/auckland.candidate.webp" alt="Auckland destination photograph" width="1200" height="500">':'';
  const cards=matching.map(a=>'<article class="catalogue-card">'+renderPhoto(photos[a.productId],a.productId)+'<h2>'+esc(a.name)+'</h2><p>'+esc(a.description)+'</p><div><a class="search-cta" href="'+esc(core.experienceUrl(a))+'" target="_blank" rel="noopener sponsored">View booking options</a><a class="catalogue-guide" href="'+esc(a.href)+'">Read experience guide</a></div></article>').join('');
  const html='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(title)+' | Tiptoe the World</title><meta name="description" content="'+esc('Discover '+label.toLowerCase()+' in '+dest.name+' and find activities with our travel partner.')+'"><link rel="canonical" href="https://tiptoetheworld.com'+esc(page)+'"><link rel="stylesheet" href="/search.css"><link rel="stylesheet" href="/activity-catalogue.css"></head><body class="attraction-page catalogue-page"><header><a href="/">Tiptoe the World</a> · <a href="'+esc(dest.href)+'">Back to '+esc(dest.name)+'</a></header><main><nav class="catalogue-breadcrumb"><a href="/">Destinations</a> / <a href="'+esc(dest.href)+'">'+esc(dest.name)+'</a> / '+esc(label)+'</nav>'+photo+'<h1>'+esc(title)+'</h1><nav aria-label="Travel styles" class="catalogue-nav">'+nav+'</nav><p class="disclosure">We may earn a commission on bookings made through our links. Check current prices and availability with GetYourGuide.</p><div class="catalogue-grid">'+cards+'</div>'+(matching.length?'':'<p>We have not added individual experiences in this category yet.</p>')+'<a class="search-cta" href="'+esc(url.href)+'" target="_blank" rel="noopener sponsored">Browse all '+esc(dest.name)+' '+esc(label.toLowerCase())+' experiences on GetYourGuide</a></main><footer><a href="/affiliate-disclosure/">Affiliate disclosure</a> · <a href="/">Explore the world</a></footer><script src="/analytics.js" defer></script><script src="/search-core.js" defer></script><script src="/site-search.js" defer></script><script src="/search.js" defer></script></body></html>';
  const out=path.join(root,page);fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,'index.html'),html);
  sitemap.push(page);
 }
}
fs.writeFileSync(path.join(root,'catalogue-cities.js'),'window.tiptoeCatalogueCities='+JSON.stringify(routing)+';\n');
// Stable public feed for the existing media queue: exact provider IDs, affiliate URL and guide.
fs.writeFileSync(path.join(root,'catalogue-media-feed.json'),JSON.stringify(records.map(a=>({id:a.productId,name:a.name,country:a.country,city:a.city,activities:a.activities,description:a.description,guideUrl:'https://tiptoetheworld.com'+a.href,bookingUrl:core.experienceUrl(a),sourceUrl:a.sourceUrl,reviewedOn:a.reviewedOn,...(photos[a.productId]?{image:photos[a.productId]}:{})})),null,2));
const homeFile=path.join(root,'index.html');let home=fs.readFileSync(homeFile,'utf8');
const marker="const regions=['oceania','africa','americas','asia','europe'];\nconst terms=";
if(!home.includes('src="/catalogue-cities.js"')){
 const start=home.lastIndexOf('<script>',home.indexOf(marker));
 if(start<0||!home.includes(marker))throw Error('City travel styles router missing');
 home=home.slice(0,start)+'<script src="/catalogue-cities.js"></script>'+home.slice(start);
 const old="a.href=u.href;a.rel='sponsored noopener';const label=a.querySelector('span.block');";
 const replacement="const catalogue=window.tiptoeCatalogueCities?.[region+'/'+country+'/'+city];if(catalogue){a.href=catalogue+style+'/';a.removeAttribute('target');a.removeAttribute('rel');}else{a.href=u.href;a.rel='sponsored noopener';}const label=a.querySelector('span.block');";
 if(!home.includes(old))throw Error('City travel style link hook missing');
 home=home.replace(old,replacement);fs.writeFileSync(homeFile,home);
}
const map=path.join(root,'sitemap.xml');let xml=fs.readFileSync(map,'utf8').replace(/<url><loc>https:\/\/tiptoetheworld\.com\/activities\/[^<]*<\/loc><\/url>\s*/g,'');
xml=xml.replace('</urlset>',sitemap.map(p=>'<url><loc>https://tiptoetheworld.com'+p+'</loc></url>').join('\n')+'\n</urlset>');fs.writeFileSync(map,xml);
console.log('Catalogue: '+records.length+' verified product records, '+cities.size+' cities, '+sitemap.length+' category pages.');

