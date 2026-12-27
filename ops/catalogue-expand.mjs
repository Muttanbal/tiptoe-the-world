// KiwiMedia catalogue pipeline: reviewed input only, no automated supplier access.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const styles=new Set(['culture','wildlife','food','nature','city','adventure','wellness','scenic']);
const read=p=>JSON.parse(fs.readFileSync(p,'utf8').replace(/^\uFEFF/,''));
const day=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Pacific/Auckland',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const normalize=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const clean=s=>typeof s==='string'&&s.trim()===s&&s.length>0&&!/[\u0000-\u001f<>]/.test(s);
const local=r=>['Australia','New Zealand'].includes(r.country);
const run=(exe,args,cwd,quiet=false)=>{
 const r=spawnSync(exe,args,{cwd,encoding:'utf8',timeout:240000,maxBuffer:16*1024*1024,env:{...process.env,GIT_TERMINAL_PROMPT:'0',GCM_INTERACTIVE:'Never',GIT_OPTIONAL_LOCKS:'0'}});
 if(r.error||r.status!==0)throw Error(exe+' '+args[0]+' failed: '+String(r.error?.message||r.stderr||r.stdout).slice(-1800));
 if(!quiet&&r.stdout.trim())console.log(r.stdout.trim());
 return r.stdout.trim();
};
export const DAILY_TARGET=400, INTERNATIONAL_TARGET=.85, BATCH_LIMIT=25;
export const remainingDaily=(current,today=day())=>Math.max(0,DAILY_TARGET-current.filter(r=>(r.publishedOn||r.reviewedOn)===today).length);
export function select(current,popular,index,inbox,limit=25,today=day()){
 if(!Array.isArray(inbox)||!Array.isArray(current))throw Error('Catalogue and inbox must be arrays');
 const ids=new Set(current.map(x=>x.id));
 for(const g of popular.destinations)for(const a of g.activities){const m=a[3].match(/-t(\d+)\//);if(m)ids.add(m[1]);}
 const titles=new Set(current.map(x=>[x.country,x.city,normalize(x.name)].join('|')));
 for(const g of popular.destinations)for(const a of g.activities)titles.add([g.country,g.city,normalize(a[0])].join('|'));
 const eligible=[],rejected=[];
 const destinations=new Map(index.filter(x=>x.type==='destination').map(x=>[x.country+'|'+normalize(x.name),x.name]));
 for(const r of inbox){
  try{
   if(!r||typeof r.id!=='string'||!/^\d+$/.test(r.id))throw Error('invalid ID');
   if(ids.has(r.id))continue;
   if(r.verification!=='reviewed-public-listing'&&r.verification!=='approved-partner-export')throw Error('no accepted review provenance');
   if(!clean(r.name)||r.name.length>150||!clean(r.description)||r.description.length<30||r.description.length>350||!clean(r.city)||!clean(r.country))throw Error('invalid editorial text');
   const date=Date.parse(r.reviewedOn+'T00:00:00Z'), now=Date.parse(today+'T00:00:00Z');
   if(!/^\d{4}-\d{2}-\d{2}$/.test(r.reviewedOn)||!Number.isFinite(date)||new Date(date).toISOString().slice(0,10)!==r.reviewedOn||date>now||now-date>30*86400000)throw Error('review date invalid or stale');
   const u=new URL(r.sourceUrl);
   if(u.protocol!=='https:'||u.host!=='www.getyourguide.com'||u.username||u.password||u.search||u.hash||u.pathname.match(/-t(\d+)\/$/)?.[1]!==r.id)throw Error('noncanonical provider URL');
   const city=destinations.get(r.country+'|'+normalize(r.city));if(!city)throw Error('destination not in directory');
   if(!Array.isArray(r.activities)||!r.activities.length||r.activities.some(s=>!styles.has(s)))throw Error('invalid categories');
   const key=[r.country,city,normalize(r.name)].join('|');if(titles.has(key))throw Error('duplicate activity title');
   titles.add(key);ids.add(r.id);
   eligible.push({id:r.id,name:r.name,city,country:r.country,activities:[...new Set(r.activities)],description:r.description,sourceUrl:u.href,reviewedOn:r.reviewedOn});
  }catch(e){rejected.push({id:typeof r?.id==='string'?r.id:'?',reason:e.message});}
 }
 const intl=eligible.filter(r=>!local(r)),dom=eligible.filter(local);
 const count=Math.max(0,Math.min(limit,BATCH_LIMIT,eligible.length));
 const published=current.filter(r=>(r.publishedOn||r.reviewedOn)===today);
 const target=Math.max(0,Math.min(count,Math.round((published.length+count)*INTERNATIONAL_TARGET)-published.filter(r=>!local(r)).length));
 const selected=[...intl.splice(0,target),...dom.splice(0,count-target)];
 selected.push(...intl.splice(0,count-selected.length));selected.push(...dom.splice(0,count-selected.length));
 return {selected,rejected,remaining:eligible.length-selected.length};
}
export function build(root,records,selected,full=true){
 const node=process.execPath;
 // Rebuild destination pages only in actual checked-out repo; fixture tests skip unavailable content.
 if(full)run(node,['scripts/build-destinations.mjs'],root);
 fs.writeFileSync(path.join(root,'activity-catalogue.json'),JSON.stringify([...records,...selected],null,2)+'\n');
 run(node,['scripts/build-search.mjs'],root);
 run(node,['scripts/build-activity-catalogue.mjs'],root);
 run(node,['--test','tests/search.test.cjs',...(fs.existsSync(path.join(root,'tests/catalogue-photos.test.mjs'))?['tests/catalogue-photos.test.mjs']:[])],root);
 const feed=read(path.join(root,'catalogue-media-feed.json'));
 const idx=read(path.join(root,'search-index.json'));
 assert.equal(feed.length,records.length+selected.length);
 assert.equal(new Set(feed.map(r=>r.id)).size,feed.length);
 const core=createRequire(path.join(root,'search-core.js'))('./search-core.js');
 for(const row of selected){
  const e=feed.find(r=>r.id===row.id);
  assert.ok(e);assert.equal(new URL(e.bookingUrl).searchParams.get('partner_id'),'MYN4RIJ');
  assert.ok(core.search(idx,row.name).some(x=>x.productId===row.id));
  for(const category of styles){
   const slug=s=>core.normalize(s).replace(/ /g,'-');
   const page=fs.readFileSync(path.join(root,'activities',slug(row.country),slug(row.city),category,'index.html'),'utf8');
   assert.ok(page.includes('partner_id=MYN4RIJ'));assert.ok(page.includes('aria-current="page"'));
   if(row.activities.includes(category))assert.ok(page.includes('t'+row.id+'/'));
  }
 }
 return feed.length;
}
async function verifyLive(ids,images=[]){
 const deadline=Date.now()+180000;
 const get=url=>{const ms=deadline-Date.now();if(ms<=0)throw Error("Verification budget exhausted");return fetch(url,{signal:AbortSignal.timeout(Math.min(20000,ms))});};
 for(let i=0;i<12&&Date.now()<deadline;i++){
  try{const res=await get('https://tiptoetheworld.com/catalogue-media-feed.json?check='+Date.now());if(!res.ok)throw Error('HTTP '+res.status);
   const feed=await res.json();const relevant=feed.filter(r=>ids.includes(r.id));
   for(const id of images){const row=feed.find(r=>r.id===id);if(!row||new URL(row.bookingUrl).searchParams.get('partner_id')!=='MYN4RIJ'||!row.image?.path?.startsWith('/images/catalogue/'+id+'-'))throw Error('Photo feed pending');const photo=await get('https://tiptoetheworld.com'+row.image.path);if(!photo.ok||!photo.headers.get('content-type')?.includes('image/webp'))throw Error('Photo pending');for(const style of row.activities){const slug=x=>normalize(x).replace(/ /g,'-');const page=await get('https://tiptoetheworld.com/activities/'+slug(row.country)+'/'+slug(row.city)+'/'+style+'/');if(!page.ok||!(await page.text()).includes(row.image.path))throw Error('Photo card pending');}}
   if(relevant.length!==ids.length||!relevant.every(r=>new URL(r.bookingUrl).searchParams.get('partner_id')==='MYN4RIJ'))throw Error('Feed pending');
   const idxResp=await get('https://tiptoetheworld.com/search-index.json?check='+Date.now());
   if(!idxResp.ok)throw Error('Index pending');
   const idx=await idxResp.json();if(!ids.every(id=>idx.some(r=>r.productId===id)))throw Error('Index pending');
   const pages=new Map();
   for(const row of relevant)for(const style of row.activities){const slug=x=>normalize(x).replace(/ /g,'-');const url='https://tiptoetheworld.com/activities/'+slug(row.country)+'/'+slug(row.city)+'/'+style+'/';if(!pages.has(url))pages.set(url,[]);pages.get(url).push(row.id);}
   for(const [url,products] of pages){const page=await get(url);if(!page.ok)throw Error('Category pending');const html=await page.text();if(!html.includes('partner_id=MYN4RIJ')||!products.every(id=>html.includes('t'+id+'/')))throw Error('Category pending');}
   return true;
  }catch{}
  if(i<11&&Date.now()<deadline)await new Promise(r=>setTimeout(r,Math.min(10000,deadline-Date.now())));
 }
 return false;
}
async function main(){
 if(process.platform!=='win32'||os.hostname().toLowerCase()!=='kiwimedia')throw Error('KiwiMedia Windows only');
 const root='C:/KiwiMedia/TTW-Catalogue',repo='C:/KiwiMedia/website/tiptoe-the-world';
 const git=(args,cwd=repo,quiet=false)=>run('git',args,cwd,quiet);
 const origin=git(['remote','get-url','origin'],repo,true);if(origin!=='https://github.com/Muttanbal/tiptoe-the-world.git')throw Error('Unexpected remote');
 git(['fetch','--no-tags','origin','main','catalogue-inbox']);
 const head=git(['rev-parse','origin/main'],repo,true);
 // Dry run from scheduled account, prompts disabled. Never creates remote branch.
 git(['push','--dry-run','origin',head+':refs/heads/kiwimedia-permission-check']);
 console.log('UNATTENDED_AUTH_OK');
 const inbox=JSON.parse(git(['show','origin/catalogue-inbox:ops/catalogue-inbox.json'],repo,true));
 const config=JSON.parse(git(['show','origin/main:ops/catalogue-publisher.json'],repo,true));
 const pending=path.join(root,'pending-deploy.json');
 if(config.publisher==='kiwimedia'&&fs.existsSync(pending)){
  const previous=read(pending),ids=Array.isArray(previous)?previous:previous.ids,images=Array.isArray(previous)?[]:previous.images;
  if(await verifyLive(ids,images)){fs.unlinkSync(pending);console.log('LIVE_OK previous batch '+ids.length);}
  else{console.log('DEPLOY_PENDING previous batch; holding further publishes');return;}
 }
 const work=fs.mkdtempSync(path.join(root,'build-'));let added=false;
 try{
  git(['worktree','add','--detach',work,head]);added=true;
  const current=read(path.join(work,'activity-catalogue.json')),popular=read(path.join(work,'popular-activities.json'));
  // Build a fresh destination index from the exact target main before accepting candidates.
  run(process.execPath,['scripts/build-search.mjs'],work);
  const index=read(path.join(work,'search-index.json'));
  const today=day();
  const max=remainingDaily(current,today);
  const {selected,rejected,remaining}=select(current,popular,index,inbox,max,today);
  for(const r of selected)r.publishedOn=today;
  console.log('DAILY_CAPACITY remaining='+max+' target='+DAILY_TARGET);
  for(const r of rejected)console.log('REJECT',JSON.stringify(r));
  console.log('New candidates:',selected.length,'international:',selected.filter(r=>!local(r)).length,'remaining:',remaining);
  let images=[];
  if(fs.existsSync(path.join(root,'enable-images.flag'))&&fs.existsSync(path.join(work,'ops','activity-image-import.py'))){
   try{
    const seed=read(path.join(work,'ops','activity-image-seed.json'));
    const exists=git(['ls-tree','origin/catalogue-inbox','--','ops/activity-image-inbox.json'],repo,true);
    const queue=exists?JSON.parse(git(['show','origin/catalogue-inbox:ops/activity-image-inbox.json'],repo,true)):[];
    if(!Array.isArray(queue))throw Error('Invalid photo inbox');
    fs.writeFileSync(path.join(work,'activity-catalogue.json'),JSON.stringify([...current,...selected],null,2)+'\n');
    const input=path.join(work,'photo-queue.tmp.json');fs.writeFileSync(input,JSON.stringify([...seed,...queue]));
    const python='C:/KiwiMedia/.venv/Scripts/python.exe';
    const imported=spawnSync(python,[path.join(work,'ops','activity-image-import.py'),work,input],{cwd:work,encoding:'utf8',timeout:240000,maxBuffer:1024*1024});
    if(imported.stderr?.trim())console.log(imported.stderr.trim());
    if(imported.error||imported.status!==0)throw Error('Image importer failed');
    images=JSON.parse(imported.stdout);
    fs.rmSync(input,{force:true});
    console.log('IMAGE_IMPORT_OK '+images.length);
   }catch(e){console.log('IMAGE_IMPORT_HOLD '+e.message);images=[];git(['restore','--','activity-photo-manifest.json'],work);for(const f of (fs.existsSync(path.join(work,'images','catalogue'))?fs.readdirSync(path.join(work,'images','catalogue'),{withFileTypes:true}):[]).filter(x=>x.isFile())){const relative='images/catalogue/'+f.name;if(!git(['ls-files','--',relative],work,true))fs.rmSync(path.join(work,relative),{force:true});}}
  }
  const total=build(work,current,selected);
  console.log('BUILD_OK total='+total);
  if(config.publisher!=='kiwimedia'||!fs.existsSync(path.join(root,'enable-publishing.flag'))){console.log('DRY_RUN_ONLY cloud remains current publisher');return;}
  if(!selected.length&&!images.length){console.log('NO_NEW_RECORDS');return;}
  // Only the source catalogue is committed, not generated output.
  git(['add','--','activity-catalogue.json'],work);
  if(images.length){const photos=read(path.join(work,'activity-photo-manifest.json'));git(['add','--','activity-photo-manifest.json',...images.map(id=>photos[id].path.slice(1))],work);}
  git(['-c','user.name=KiwiMedia Catalogue','-c','user.email=Muttanbal@users.noreply.github.com','commit','-m','Catalogue: add '+selected.length+' reviewed activities and '+images.length+' photos'],work);
  // Recheck cloud/local coordination and exact main head immediately before pushing.
  git(['fetch','--no-tags','origin','main']);
  if(git(['rev-parse','origin/main'],repo,true)!==head)throw Error('Main changed; retry next scheduled run without forcing');
  git(['push','origin','HEAD:refs/heads/main'],work);
  console.log('PUSH_OK '+selected.length);
  fs.writeFileSync(pending,JSON.stringify({ids:selected.map(r=>r.id),images}));
  if(await verifyLive(selected.map(r=>r.id),images)){fs.unlinkSync(pending);console.log('LIVE_OK '+selected.length+' activities, '+images.length+' photos');}
  else{console.log('DEPLOY_PENDING: commit accepted; check live feed on next run; do not republish');}
 }finally{if(added)git(['worktree','remove','--force',work]);else fs.rmSync(work,{recursive:true,force:true});}
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(e=>{console.error(e.message);process.exitCode=1;});

