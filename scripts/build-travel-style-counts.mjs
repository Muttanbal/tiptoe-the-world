import fs from 'node:fs';
const ids=["culture","wildlife","food","nature","city","adventure"];
const counts=Object.fromEntries(ids.map(id=>{const html=fs.readFileSync('travel-styles/'+id+'/index.html','utf8');const a=[...html.matchAll(/<article data-region="([^"]+)" data-country="([^"]+)"/g)];return [id,{ideas:a.length,countries:new Set(a.map(x=>x[2])).size}]}));
const p='index.html';const h=fs.readFileSync(p,'utf8');if(!/const moodCounts=\{[^\n]+\};/.test(h))throw Error('Missing mood counts');fs.writeFileSync(p,h.replace(/const moodCounts=\{[^\n]+\};/,'const moodCounts='+JSON.stringify(counts)+';'));
