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
for (const e of entries) {
  const related = attractions.filter(a => a.country === e.country && (e.type === 'country' || core.normalize(a.city) === core.normalize(e.name)));
  e.activities = [...new Set([...e.activities,...related.flatMap(a=>a.activities)])];
}
const catalog = [...entries,...attractions];
fs.writeFileSync(path.join(root,'search-index.json'),JSON.stringify(catalog));
for (const a of attractions) {
  const canonical = 'https://tiptoetheworld.com'+a.href;
  const booking = new URL('https://www.getyourguide.com/s/');
  booking.search = new URLSearchParams({q:`${a.name} ${a.city} ${a.country}`,partner_id:'MYN4RIJ',cmp:'tiptoe_attraction',utm_medium:'travel_agent',travel_agent:'1'});
  const destination = entries.find(e=>e.type==='destination' && e.country===a.country && core.normalize(e.name)===core.normalize(a.city));
  const dir = path.join(root,a.href);fs.mkdirSync(dir,{recursive:true});
  const title = `${a.name}, ${a.country} | Tiptoe the World`;
  fs.writeFileSync(path.join(dir,'index.html'),`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escape(title)}</title><meta name="description" content="${escape(a.description)}"><link rel="canonical" href="${canonical}"><meta property="og:type" content="website"><meta property="og:site_name" content="Tiptoe the World"><meta property="og:title" content="${escape(title)}"><meta property="og:description" content="${escape(a.description)}"><meta property="og:url" content="${canonical}"><meta property="og:image" content="https://tiptoetheworld.com/world-map-concept%20(1).jpg"><meta name="twitter:card" content="summary_large_image"><link rel="stylesheet" href="/search.css"></head><body class="attraction-page"><header><a href="/">Tiptoe the World</a></header><main><nav><a href="/">Home</a> / <a href="${escape(destination?.href || '/#'+a.region)}">${escape(a.city)}, ${escape(a.country)}</a></nav><p class="eyebrow">${escape(a.activities.join(' · '))}</p><h1>${escape(a.name)}</h1><p>${escape(a.description)}</p><h2>Plan your experience</h2><p>Browse available tours and experiences. Check the provider’s itinerary, entry inclusions, accessibility and cancellation terms before booking.</p><a class="search-cta" href="${escape(booking.href)}" target="_blank" rel="noopener sponsored">Find ${escape(a.name)} experiences</a><p class="disclosure">We may earn a commission when you book through our GetYourGuide links, at no extra cost to you.</p><h2>Explore nearby</h2><a href="/?q=${encodeURIComponent(a.city+' '+a.country)}#search-results">Search ${escape(a.city)} destinations and attractions</a><p><button id="copy-attraction-link" type="button" data-url="${canonical}">Copy attraction link</button> <span id="copy-status" role="status"></span></p><p>This permanent page can be shared directly on Facebook.</p></main><footer><a href="/affiliate-disclosure/">Affiliate disclosure</a> · <a href="/privacy/">Privacy</a></footer><script src="/attraction.js" defer></script><script src="/analytics.js" defer></script></body></html>`);
}
const csv = value => '"'+String(value).replace(/"/g,'""')+'"';
fs.writeFileSync(path.join(root,'attraction-links.csv'),['name,country,city,activities,url',...attractions.map(a=>[a.name,a.country,a.city,a.activities.join('|'),'https://tiptoetheworld.com'+a.href].map(csv).join(','))].join('\r\n'));
fs.writeFileSync(path.join(root,'attraction-links.json'),JSON.stringify(attractions.map(a=>({...a,url:'https://tiptoetheworld.com'+a.href})),null,2));
let sitemap = fs.readFileSync(path.join(root,'sitemap.xml'),'utf8').replace(/<url><loc>https:\/\/tiptoetheworld\.com\/attractions\/[\s\S]*?<\/url>\s*/g,'');
sitemap = sitemap.replace('</urlset>',attractions.map(a=>`<url><loc>https://tiptoetheworld.com${a.href}</loc></url>`).join('\n')+'\n</urlset>');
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
installSearch(root);
