import {test} from 'node:test';
import assert from 'node:assert/strict';
import {select,remainingDaily,DAILY_TARGET,BATCH_LIMIT} from './catalogue-expand.mjs';
const base={id:'1234',name:'A guided walk in the city',city:'Paris',country:'France',activities:['culture'],description:'Spend time exploring the historic streets with a local guide.',sourceUrl:'https://www.getyourguide.com/paris-l16/city-walk-t1234/',reviewedOn:'2026-12-28',verification:'reviewed-public-listing'};
const index=[{type:'destination',name:'Paris',country:'France'}],popular={destinations:[]};
const pick=(rows,current=[],p=popular)=>select(current,p,index,rows,25,'2026-12-28');
test('accept exact reviewed records and strip staging metadata',()=>{const r=pick([base]);assert.equal(r.selected.length,1);assert.equal(r.selected[0].verification,undefined);});
test('suppress identical provider IDs across inbox, catalogue and popular collection',()=>{assert.equal(pick([base,base]).selected.length,1);assert.equal(pick([base],[base]).selected.length,0);assert.equal(pick([base],[],{destinations:[{country:'France',city:'Paris',activities:[['walk','culture',[],'paris-l16/city-walk-t1234/']]}]}).selected.length,0);});
test('reject wrong id, host, query and wrong destination',()=>{for(const change of [{id:'1235'},{sourceUrl:'https://untrusted.example/t1234/'},{sourceUrl:base.sourceUrl+'?partner_id=wrong'},{city:'Not present'}])assert.equal(pick([{...base,...change}]).selected.length,0);});
test('reject stale, malformed, unreviewed and invalid styles',()=>{for(const change of [{reviewedOn:'2026-10-01'},{reviewedOn:'2026-12-32'},{verification:'unreviewed'},{activities:['family']},{description:'short'},{name:'<script>'}])assert.equal(pick([{...base,...change}]).selected.length,0);});
test('same title different ID is held',()=>{const b={...base,id:'5678',sourceUrl:'https://www.getyourguide.com/paris-l16/city-walk-t5678/'};assert.equal(pick([base,b]).selected.length,1);});


test('Stage 15 quota counts actual publication dates including carried backlog',()=>{
 const old={...base,reviewedOn:'2026-12-27',publishedOn:'2026-12-28'};
 assert.equal(remainingDaily([old],'2026-12-28'),399);
 assert.equal(remainingDaily(Array.from({length:401},()=>old),'2026-12-28'),0);
 assert.ok(BATCH_LIMIT*96>=DAILY_TARGET);
});
test('Stage 15 selects 85 percent international when both queues have supply',()=>{
 const idx=[...index,{type:'destination',name:'Auckland',country:'New Zealand'}];
 const rows=Array.from({length:50},(_,i)=>({...base,id:String(5000+i),name:'Unique walk '+i,city:i<25?'Paris':'Auckland',country:i<25?'France':'New Zealand',sourceUrl:'https://www.getyourguide.com/city-l16/walk-t'+(5000+i)+'/'}));
 const result=select([],popular,idx,rows,25,'2026-12-28');
 assert.equal(result.selected.length,25);assert.equal(result.selected.filter(r=>r.country==='France').length,21);
 assert.equal(select([],popular,idx,rows,0,'2026-12-28').selected.length,0);
});
