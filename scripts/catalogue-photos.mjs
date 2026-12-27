import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
const licenses={'Public domain':null,'CC0':'https://creativecommons.org/publicdomain/zero/1.0/','CC BY 4.0':'https://creativecommons.org/licenses/by/4.0/','CC BY 3.0':'https://creativecommons.org/licenses/by/3.0/'};
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function loadPhotos(root,records){
 const photos=JSON.parse(fs.readFileSync(path.join(root,'activity-photo-manifest.json'),'utf8'));
 if(!photos||Array.isArray(photos)||typeof photos!=='object')throw Error('Invalid photo manifest');
 const ids=new Map(records.map(a=>[a.productId??a.id,a]));
 const hashes=new Set(),sources=new Set();
 for(const [id,p] of Object.entries(photos)){
  const row=ids.get(id);
  const src=new URL(p.sourceUrl);
  if(!row||!/^\d+$/.test(id)||row.sourceUrl!==p.activityUrl||p.kind!=='landmark'||!Object.hasOwn(licenses,p.license)||p.licenseUrl!==licenses[p.license]||!p.subject?.trim()||!p.credit?.trim()||p.changes!=='Resized and converted to WebP'||src.protocol!=='https:'||src.host!=='commons.wikimedia.org'||!src.pathname.startsWith('/wiki/File:')||src.username||src.password||!new RegExp('^/images/catalogue/'+id+'-[0-9a-f]{12}\\.webp$').test(p.path)||!Number.isInteger(p.width)||!Number.isInteger(p.height)||Math.min(p.width,p.height)<1||Math.max(p.width,p.height)>960)throw Error('Invalid reviewed image '+id);
  const data=fs.readFileSync(path.join(root,p.path.slice(1)));
  if(data.length>350000||data.toString('ascii',0,4)!=='RIFF'||data.toString('ascii',8,12)!=='WEBP'||createHash('sha256').update(data).digest('hex')!==p.sha256||!p.path.endsWith(p.sha256.slice(0,12)+'.webp')||hashes.has(p.sha256)||sources.has(p.sourceUrl))throw Error('Invalid or duplicated image bytes '+id);
  hashes.add(p.sha256);sources.add(p.sourceUrl);
 }
 return photos;
}
export function renderPhoto(p,id){
 if(!p)return '';
 return '<figure class="catalogue-photo" data-image-product="'+esc(id)+'"><img src="'+esc(p.path)+'" alt="'+esc(p.subject)+'" width="'+p.width+'" height="'+p.height+'" loading="lazy" decoding="async"><figcaption>Attraction photo: '+esc(p.subject)+' · <a href="'+esc(p.sourceUrl)+'">'+esc(p.credit)+'</a> · '+(p.licenseUrl?'<a href="'+esc(p.licenseUrl)+'">'+esc(p.license)+'</a>':esc(p.license))+' · Resized / WebP</figcaption></figure>';
}
