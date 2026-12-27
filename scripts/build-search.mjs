import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import core from '../search-core.js';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const slug = s => core.normalize(s).replace(/ /g, '-');
const escape = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const aliases = {
  'united-states':['USA','US','United States of America','America'], 'united-kingdom':['UK','Britain','Great Britain','England','Scotland','Wales','Northern Ireland'],
  'new-zealand':['NZ','Aotearoa'], 'united-arab-emirates':['UAE','Emirates'], 'turkiye':['Turkey','Turkiye'], 'south-korea':['Korea','Republic of Korea'], 'vietnam':['Viet Nam']
};
const cityAliases = {'ho-chi-minh-city':['Saigon'],'marrakech':['Marrakesh'],'fes':['Fez'],'new-york-city':['NYC','New York'],'new-york':['NYC','New York City'],'beijing':['Peking'],'mumbai':['Bombay'],'kolkata':['Calcutta'],'bangkok':['Krung Thep'],'cusco':['Cuzco'],'kyiv':['Kiev'],'auckland':['Tāmaki Makaurau'],'queenstown':['Tāhuna'],'wellington':['Te Whanganui a Tara']};
// Read the same JSON directory used by all five existing region routers.
const groups = [...html.matchAll(/const data=(\[[\s\S]*?\]);\s*\(window\.tiptoeDirectory \|\|= \[\]\)\.push\(\{region:'([^']+)',countries:data\}\)/g)].map(m => ({region:m[2],countries:JSON.parse(m[1])}));
if (groups.length !== 5) throw new Error('Expected all five worldwide directories; refusing incomplete search index');
// Supplement countries referenced by editorial content and landmark searches.
for (const [region,country,name,cities] of [
  ['americas','peru','Peru',['Cusco','Lima','Sacred Valley']],
  ['asia','japan','Japan',['Tokyo','Kyoto','Osaka','Mount Fuji']],
  ['europe','iceland','Iceland',['Reykjavík','Vik','Akureyri']]
]) groups.find(g=>g.region===region).countries.push({country,name,cities:cities.map(name=>({name,slug:slug(name)}))});
const entries = groups.flatMap(({region,countries}) => countries.flatMap(c => {
  const base = {country:c.name,countryAliases:aliases[c.country] || [],region};
  const supplemental = ['peru','japan','iceland'].includes(c.country);
  const browse = name => '/explore/?q='+encodeURIComponent(name+' '+c.name);
  return [{...base,type:'country',name:c.name,aliases:base.countryAliases,href:supplemental?browse(''):`/#${region}/${c.country}`,description:'',activities:[]}, ...c.cities.map(d => ({...base,type:'destination',name:d.name,aliases:cityAliases[d.slug] || [],href:supplemental?browse(d.name):`/#${region}/${c.country}/${d.slug}`,description:d.desc || '',activities:core.categories(d.desc)}))];
}));
const attractions = JSON.parse(fs.readFileSync(path.join(root,'attractions.json'),'utf8')).map(([name,country,city,styles,alternative]) => {
  const parent = entries.find(e => e.type === 'country' && e.country === country);
  if (!parent) throw new Error('Missing attraction country: '+country);
  return {type:'attraction',name,country,city,region:parent.region,countryAliases:parent.countryAliases,aliases:alternative,activities:styles.split(' '),description:`Explore ${name} in ${city}, ${country}.`,href:`/attractions/${slug(country)}/${slug(name)}/`};
});
const research=JSON.parse(fs.readFileSync(path.join(root,'popular-activities.json'),'utf8'));
const imageRegister=JSON.parse(fs.readFileSync(path.join(root,'popular-images.json'),'utf8'));
const activityImage=a=>{
  const id=a.bookingUrl.match(/-t(\d+)/)?.[1];
  const image=imageRegister.activities[id];
  if(!image||image.source!==a.bookingUrl||!/^[a-f0-9]+\.(jpe?g|png)$/.test(image.asset))throw new Error('Missing exact activity image: '+a.name);
  return image;
};
const photoUrl=(image,width)=>`https://cdn.getyourguide.com/image/format=auto,fit=crop,gravity=auto,quality=75,width=${width},height=${Math.round(width*0.625)}/tour_img/${image.asset}`;
function activityPhoto(a){
  const image=activityImage(a),widths=[400,640,960];
  return `<figure class="activity-photo"><div class="activity-photo-frame"><img data-activity-photo data-product-id="${a.bookingUrl.match(/-t(\d+)/)[1]}" src="${escape(photoUrl(image,640))}" srcset="${widths.map(width=>escape(photoUrl(image,width))+' '+width+'w').join(', ')}" sizes="(max-width: 600px) 100vw, (max-width: 1000px) 50vw, 400px" alt="${escape(image.alt)}" width="1200" height="750" loading="lazy" decoding="async"><span class="photo-fallback" hidden>Activity photo unavailable</span></div><figcaption>Activity photo: <a href="${escape(core.experienceUrl(a))}" rel="noopener sponsored">GetYourGuide</a></figcaption></figure>`;
}
const popular=[];
for(const group of research.destinations){
  for(const [name,styles,alternative,bookingPath,description,planning] of group.activities){
    const parent=entries.find(e=>e.type==='country'&&e.country===group.country);
    if(!parent)throw new Error('Missing researched activity country: '+group.country);
    let attraction=attractions.find(a=>a.country===group.country&&core.normalize(a.name)===core.normalize(name));
    if(!attraction){attraction={type:'attraction',name,country:group.country,city:group.city,region:parent.region,countryAliases:parent.countryAliases,aliases:[],activities:[],href:`/attractions/${slug(group.country)}/${slug(name)}/`};attractions.push(attraction);}
    Object.assign(attraction,{activities:[...new Set([...attraction.activities,...styles.split(' ')])],aliases:[...new Set([...attraction.aliases,...alternative])],description,planning,bookingUrl:'https://www.getyourguide.com/'+bookingPath,sourceUrl:'https://www.getyourguide.com/'+bookingPath,selectionSource:group.source,reviewedOn:research.checkedAt,popular:true});
    core.experienceUrl(attraction); // Validate the direct provider link before publishing.
    popular.push(attraction);
  }
}

// The independently researched catalogue adds individual bookable products, without changing the popular collection.
const catalogueRecords=JSON.parse(fs.readFileSync(path.join(root,'activity-catalogue.json'),'utf8'));
const permittedStyles=new Set(['culture','wildlife','food','nature','city','adventure','wellness','scenic']);
const productIds=new Set(popular.map(a=>a.bookingUrl.match(/-t(\d+)\//)[1]));
for(const r of catalogueRecords){
  const parent=entries.find(e=>e.type==='destination'&&e.country===r.country&&core.normalize(e.name)===core.normalize(r.city));
  if(!parent||!/^\d+$/.test(r.id)||productIds.has(r.id)||!r.name?.trim()||!r.description?.trim()||!Array.isArray(r.activities)||!r.activities.length||r.activities.some(s=>!permittedStyles.has(s))||!/^\d{4}-\d{2}-\d{2}$/.test(r.reviewedOn))throw Error('Invalid or duplicate catalogue record: '+r.id);
  const url=new URL(r.sourceUrl);
  if(url.protocol!=='https:'||url.hostname!=='www.getyourguide.com'||url.pathname.match(/-t(\d+)\/$/)?.[1]!==r.id)throw Error('Unverified catalogue product link: '+r.id);
  productIds.add(r.id);
  attractions.push({type:'attraction',catalogue:true,productId:r.id,name:r.name,country:r.country,city:parent.name,region:parent.region,countryAliases:parent.countryAliases,aliases:r.aliases||[],activities:[...new Set(r.activities)],description:r.description,bookingUrl:url.href,sourceUrl:url.href,reviewedOn:r.reviewedOn,href:'/attractions/'+slug(r.country)+'/'+slug(r.name)+'-'+r.id+'/'});
}

for (const e of entries) {
  const related = attractions.filter(a => a.country === e.country && (e.type === 'country' || core.normalize(a.city) === core.normalize(e.name)));
  e.activities = [...new Set([...e.activities,...related.flatMap(a=>a.activities)])];
}
const catalog = [...entries,...attractions];
fs.writeFileSync(path.join(root,'search-index.json'),JSON.stringify(catalog));
for (const a of attractions) {
  const canonical = 'https://tiptoetheworld.com'+a.href;
  const booking = new URL(core.experienceUrl(a));
  const destination = entries.find(e=>e.type==='destination' && e.country===a.country && core.normalize(e.name)===core.normalize(a.city));
  const dir = path.join(root,a.href);fs.mkdirSync(dir,{recursive:true});
  const title = `${a.name}, ${a.country} | Tiptoe the World`;
  const guide=a.popular?`<section class="activity-planning"><h2>Before you book</h2><p>${escape(a.planning)}</p><p>Use the provider listing to check the latest dates, prices, inclusions, accessibility and cancellation terms for your selected option.</p></section><section><h2>More experiences in ${escape(a.city)}</h2><ul>${popular.filter(x=>x.city===a.city&&x.href!==a.href).slice(0,3).map(x=>`<li><a href="${escape(core.experienceUrl(x))}" rel="noopener sponsored">${escape(x.name)}</a></li>`).join('')}</ul></section><p class="research-note">Original Tiptoe the World guide. <a href="${escape(a.sourceUrl)}" rel="noopener">Activity listing on GetYourGuide</a> · Research reviewed ${escape(a.reviewedOn)}. <a href="/popular-experiences/#how-we-select">How we select experiences</a>.</p>`:'';
  fs.writeFileSync(path.join(dir,'index.html'),`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escape(title)}</title><meta name="description" content="${escape(a.description)}"><link rel="canonical" href="${canonical}"><meta property="og:type" content="website"><meta property="og:site_name" content="Tiptoe the World"><meta property="og:title" content="${escape(title)}"><meta property="og:description" content="${escape(a.description)}"><meta property="og:url" content="${canonical}"><meta property="og:image" content="https://tiptoetheworld.com/world-map-concept%20(1).jpg"><meta name="twitter:card" content="summary_large_image"><link rel="stylesheet" href="/search.css"></head><body class="attraction-page"><header><a href="/">Tiptoe the World</a> · <a href="/popular-experiences/">Popular experiences</a></header><main><nav><a href="/">Home</a> / <a href="${escape(destination?.href || '/#'+a.region)}">${escape(a.city)}, ${escape(a.country)}</a></nav><p class="eyebrow">${escape(a.activities.join(' · '))}</p><h1>${escape(a.name)}</h1><p class="activity-intro">${escape(a.description)}</p><a class="search-cta" href="${escape(booking.href)}" rel="noopener sponsored">${a.bookingUrl?'View experience and availability':'Find '+escape(a.name)+' experiences'}</a><p class="disclosure">We may earn a commission when you book through our GetYourGuide links, at no extra cost to you.</p>${guide}<h2>Explore nearby</h2><a href="/?q=${encodeURIComponent(a.city+' '+a.country)}#search-results">Search ${escape(a.city)} destinations and attractions</a><p><button id="copy-attraction-link" type="button" data-url="${canonical}">Copy attraction link</button> <span id="copy-status" role="status"></span></p></main><footer><a href="/affiliate-disclosure/">Affiliate disclosure</a> · <a href="/privacy/">Privacy</a></footer><script src="/attraction.js" defer></script><script src="/analytics.js" defer></script></body></html>`);
  if(a.popular){
    const file=path.join(dir,'index.html');let page=fs.readFileSync(file,'utf8');
    page=page.replace('<section class="activity-planning">',activityPhoto(a)+'<section class="activity-planning">');
    page=page.replace('content="https://tiptoetheworld.com/world-map-concept%20(1).jpg"','content="'+escape(photoUrl(activityImage(a),1200))+'"');
    page=page.replace('</body>','<script src="/activity-images.js" defer></script></body>');fs.writeFileSync(file,page);
  }
}
const csv = value => '"'+String(value).replace(/"/g,'""')+'"';
fs.writeFileSync(path.join(root,'attraction-links.csv'),['name,country,city,activities,url',...attractions.map(a=>[a.name,a.country,a.city,a.activities.join('|'),'https://tiptoetheworld.com'+a.href].map(csv).join(','))].join('\r\n'));
fs.writeFileSync(path.join(root,'attraction-links.json'),JSON.stringify(attractions.map(a=>({...a,url:'https://tiptoetheworld.com'+a.href})),null,2));
fs.writeFileSync(path.join(root,'popular-experience-links.csv'),['name,country,city,page_url,booking_url,source_url,reviewed_on',...popular.map(a=>[a.name,a.country,a.city,'https://tiptoetheworld.com'+a.href,core.experienceUrl(a),a.sourceUrl,a.reviewedOn].map(csv).join(','))].join('\r\n'));
const collection=path.join(root,'popular-experiences');fs.mkdirSync(collection,{recursive:true});
const labels={culture:'Culture & Heritage',food:'Food & Drink',nature:'Slow Nature',adventure:'Active Adventure',wildlife:'Ethical Wildlife',wellness:'Wellness & Spas',family:'Family Activities'};
fs.writeFileSync(path.join(collection,'index.html'),`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Popular experiences around the world | Tiptoe the World</title><meta name="description" content="Explore researched activities, attraction guides and direct experience links across ten destinations."><link rel="canonical" href="https://tiptoetheworld.com/popular-experiences/"><meta property="og:title" content="Popular experiences around the world | Tiptoe the World"><meta property="og:description" content="From forest adventures to cultural evenings: discover experiences worth making room for."><meta property="og:url" content="https://tiptoetheworld.com/popular-experiences/"><meta property="og:type" content="website"><meta property="og:image" content="https://tiptoetheworld.com/world-map-concept%20(1).jpg"><link rel="stylesheet" href="/search.css"></head><body class="attraction-page popular-page"><header><a href="/">Tiptoe the World</a></header><main><p class="eyebrow">Experiences worth making room for</p><h1>Find your next memorable day.</h1><p class="activity-intro">${popular.length} researched experiences across ${research.destinations.length} destinations. Explore an original guide, or go straight to the experience.</p><p class="disclosure">We may earn a commission from bookings through our GetYourGuide links, at no extra cost to you.</p><div class="popular-filters"><label for="popular-place">Destination<select id="popular-place"><option value="all">Every destination</option>${research.destinations.map(g=>`<option value="${escape(g.city)}">${escape(g.city)}, ${escape(g.country)}</option>`).join('')}</select></label><label for="popular-style">Travel style<select id="popular-style"><option value="all">Every travel style</option>${Object.entries(labels).map(([value,label])=>`<option value="${value}">${label}</option>`).join('')}</select></label></div><p id="popular-count" role="status">${popular.length} experiences</p><div class="popular-grid">${popular.map(a=>`<article class="popular-card" data-city="${escape(a.city)}" data-styles="${a.activities.join(' ')}"><p class="eyebrow">${escape(a.city)} · ${escape(a.country)}</p><h2><a href="${a.href}">${escape(a.name)}</a></h2><p>${escape(a.description)}</p><p class="search-styles">${a.activities.map(s=>labels[s]).join(' · ')}</p><div><a class="search-cta" href="${escape(core.experienceUrl(a))}" rel="noopener sponsored">View experience</a> <a href="${a.href}">Read our guide</a></div></article>`).join('')}</div><section id="how-we-select"><h2>How we select experiences</h2><p>We research GetYourGuide’s destination activity results and featured listings, then select a range of cultural, outdoor and food experiences. GetYourGuide’s order combines popularity, ratings, availability, performance, diversity and revenue. This collection is an editorial selection, not a worldwide sales ranking.</p><p>Reviewed on ${research.checkedAt}. Descriptions and planning notes are written by Tiptoe the World. Prices and availability are checked on GetYourGuide when you open an experience.</p><details><summary>Destination research sources</summary><ul>${research.destinations.map(g=>`<li><a href="${escape(g.source)}">${escape(g.city)} activities on GetYourGuide</a></li>`).join('')}</ul></details><p><a href="/popular-experience-links.csv">Download these page and experience links</a></p></section></main><footer><a href="/">Explore the world</a> · <a href="/affiliate-disclosure/">Affiliate disclosure</a></footer><script src="/popular-experiences.js" defer></script><script src="/analytics.js" defer></script></body></html>`);
const collectionFile=path.join(collection,'index.html');let collectionHtml=fs.readFileSync(collectionFile,'utf8');
let photoIndex=0;
collectionHtml=collectionHtml.replace(/<article class="popular-card" data-city="[^"]+" data-styles="[^"]+">/g,opening=>opening+activityPhoto(popular[photoIndex++]));
collectionHtml=collectionHtml.replace('</body>','<script src="/activity-images.js" defer></script></body>');fs.writeFileSync(collectionFile,collectionHtml);
let home=fs.readFileSync(path.join(root,'index.html'),'utf8');
home=home.replace(/<div id="popular-experiences-promo"[\s\S]*?<\/div>/g,'');
const spotlightCards=popular.map(a=>`<article data-spotlight-country="${escape(a.country)}" hidden style="background:#fff;border:1px solid #e5dfd5;border-radius:16px;overflow:hidden;text-align:left;display:flex;flex-direction:column"><a href="${escape(a.href)}"><img data-spotlight-src="${escape(photoUrl(activityImage(a),640))}" alt="${escape(activityImage(a).alt)}" width="640" height="400" style="width:100%;height:180px;object-fit:cover"></a><section class="spotlight-copy"><p class="spotlight-location">${escape(a.city)}, ${escape(a.country)}</p><h3 class="spotlight-title font-editorial"><a href="${escape(a.href)}" title="${escape(a.name)}">${escape(a.name)}</a></h3><p class="spotlight-guide"><a href="${escape(a.href)}">Read experience guide →</a></p><a class="search-cta spotlight-book" href="${escape(core.experienceUrl(a))}" rel="noopener sponsored">View experience</a></section></article>`).join('');
home=home.replace('<div id="featuredDestinations"','<div id="popular-experiences-promo" class="popular-promo"><p class="eyebrow">Discover more</p><h2>Popular experiences, researched for you.</h2><p>Discover something different every time you visit.</p><section id="popular-spotlight" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:16px;margin:24px 0">'+spotlightCards+'</section><section style="display:flex;justify-content:center;align-items:center;gap:12px;flex-wrap:wrap;margin-top:24px"><button type="button" id="shuffle-spotlight" class="search-cta">Show four more</button> <a class="search-cta" href="/popular-experiences/">Explore all '+popular.length+' popular experiences</a></section><style>#popular-experiences-promo #popular-spotlight{display:grid!important;grid-template-columns:repeat(4,minmax(0,1fr))!important;gap:20px!important;align-items:stretch!important}#popular-spotlight article[hidden]{display:none!important}#popular-experiences-promo #popular-spotlight article:not([hidden]){display:grid!important;grid-template-rows:180px 272px!important;min-width:0!important;margin:0!important;padding:0!important;height:454px!important;box-sizing:border-box!important}#popular-spotlight article>a{display:block!important;height:180px!important;margin:0!important;padding:0!important}#popular-spotlight article>a img{display:block!important;width:100%!important;height:180px!important;object-fit:cover!important}#popular-experiences-promo #popular-spotlight .spotlight-copy{display:grid!important;grid-template-rows:30px 88px 30px 48px!important;gap:12px!important;padding:20px 16px!important;margin:0!important;box-sizing:border-box!important;align-items:start!important;height:272px!important}#popular-spotlight .spotlight-copy .spotlight-location,#popular-spotlight .spotlight-copy .spotlight-title,#popular-spotlight .spotlight-copy .spotlight-guide{margin:0!important;padding:0!important;min-width:0!important;text-align:left!important}#popular-spotlight .spotlight-location{font:17px/1.7 system-ui,sans-serif!important;letter-spacing:normal;color:#52675b;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}#popular-spotlight .spotlight-location span{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#popular-spotlight .spotlight-title{font:400 1.5rem/1.3 Georgia,serif!important;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}#popular-spotlight .spotlight-guide{font-size:17px!important;line-height:24px!important;white-space:nowrap}#popular-spotlight .spotlight-copy .spotlight-book{display:flex!important;align-items:center!important;justify-content:center!important;width:100%!important;height:48px!important;min-height:48px!important;box-sizing:border-box!important;text-align:center!important;margin:0!important;padding:8px!important;white-space:nowrap!important;font-size:17px!important}@media(max-width:1050px){#popular-experiences-promo #popular-spotlight{grid-template-columns:repeat(2,minmax(0,1fr))!important}}@media(max-width:540px){#popular-experiences-promo #popular-spotlight{grid-template-columns:minmax(0,1fr)!important}}</style><script>(function(){const cards=Array.from(document.querySelectorAll("#popular-spotlight article"));let previous=[];function show(){const pool=cards.filter(c=>!previous.includes(c));for(let i=pool.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[pool[i],pool[j]]=[pool[j],pool[i]]}const chosen=[],countries=new Set();for(const c of pool){if(!countries.has(c.dataset.spotlightCountry)){chosen.push(c);countries.add(c.dataset.spotlightCountry)}if(chosen.length===4)break}for(const c of cards){c.hidden=!chosen.includes(c);if(!c.hidden){const img=c.querySelector("img");if(!img.getAttribute("src"))img.src=img.dataset.spotlightSrc}}previous=chosen}show();document.getElementById("shuffle-spotlight").addEventListener("click",show)})();</script></div><div id="featuredDestinations"');
fs.writeFileSync(path.join(root,'index.html'),home);
let sitemap = fs.readFileSync(path.join(root,'sitemap.xml'),'utf8').replace(/<url><loc>https:\/\/tiptoetheworld\.com\/attractions\/[\s\S]*?<\/url>\s*/g,'');
sitemap=sitemap.replace(/<url><loc>https:\/\/tiptoetheworld.com\/popular-experiences\/<\/loc><\/url>\s*/g,'');
sitemap = sitemap.replace('</urlset>',attractions.map(a=>`<url><loc>https://tiptoetheworld.com${a.href}</loc></url>`).join('\n')+'\n<url><loc>https://tiptoetheworld.com/popular-experiences/</loc></url>\n</urlset>');
fs.writeFileSync(path.join(root,'sitemap.xml'),sitemap);
console.log(`Indexed ${entries.length} destinations/countries and ${attractions.length} attractions across ${groups.length} regions.`);
// Apply the same search controls to every visitor page, including older layouts.
function installSearch(directory) {
  for (const item of fs.readdirSync(directory,{withFileTypes:true})) {
    if (['.git','images','photo-review','scripts','tests','node_modules'].includes(item.name)) continue;
    const file=path.join(directory,item.name);
    if(item.isDirectory()){installSearch(file);continue;}
    if(!item.name.endsWith('.html') || item.name==='photo-review.html')continue;
    let page=fs.readFileSync(file,'utf8');
    if(!page.includes('href="/search.css"'))page=page.includes('</head>')?page.replace('</head>','<link rel="stylesheet" href="/search.css"></head>'):page.replace('<style>','<link rel="stylesheet" href="/search.css"><style>');
    // Keep script order deterministic and avoid duplicate listeners on rebuilds.
    page=page.replace(/<script src="\/(?:site-search|search-core|search)\.js" defer><\/script>\s*/g,'');
    const scripts='<script src="/search-core.js" defer></script><script src="/site-search.js" defer></script><script src="/search.js" defer></script>';
    page=page.includes('</body>')?page.replace('</body>',scripts+'</body>'):page+scripts;
    fs.writeFileSync(file,page);
  }
}
const {buildFeaturedDestinations}=await import('./build-featured.mjs');
buildFeaturedDestinations(root);
installSearch(root);
