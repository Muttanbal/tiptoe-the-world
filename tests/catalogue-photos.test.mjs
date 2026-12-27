import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {renderPhoto,loadPhotos} from '../scripts/catalogue-photos.mjs';
import {createHash} from 'node:crypto';
test('no unverified fallback or unescaped attribution',()=>{
 assert.equal(renderPhoto(undefined,'22'),'');
 const html=renderPhoto({path:'/images/catalogue/22-abc.webp',subject:'A & B',credit:'<script>',license:'Public domain',sourceUrl:'https://commons.wikimedia.org/wiki/File:A.jpg',width:640,height:400},'22');
 assert.ok(html.includes('data-image-product="22"'));assert.ok(html.includes('A &amp; B'));assert.ok(html.includes('&lt;script&gt;'));assert.ok(html.includes('loading="lazy"'));assert.ok(html.includes('Attraction photo'));
});
test('manifest validates exact ID, asset hash and fails closed',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'ttw-image-test-'));
 try{
  const sourceUrl='https://www.getyourguide.com/example-t22/';
  const data=Buffer.from('RIFF1234WEBPsynthetic-test-header');
  const sha256=createHash('sha256').update(data).digest('hex');
  const asset='/images/catalogue/22-'+sha256.slice(0,12)+'.webp';
  const photo={activityUrl:sourceUrl,sourceUrl:'https://commons.wikimedia.org/wiki/File:A.jpg',credit:'Author',license:'Public domain',licenseUrl:null,subject:'A landmark',path:asset,width:640,height:400,sha256,kind:'landmark',changes:'Resized and converted to WebP'};
  fs.mkdirSync(path.join(root,'images/catalogue'),{recursive:true});fs.writeFileSync(path.join(root,asset.slice(1)),data);
  const manifest=path.join(root,'activity-photo-manifest.json');
  fs.writeFileSync(manifest,JSON.stringify({'22':photo}));
  assert.deepEqual(loadPhotos(root,[{id:'22',sourceUrl}])['22'],photo);
  assert.throws(()=>loadPhotos(root,[{id:'23',sourceUrl}]));
  assert.throws(()=>loadPhotos(root,[{id:'22',sourceUrl:'other'}]));
  fs.writeFileSync(path.join(root,asset.slice(1)),'bad');assert.throws(()=>loadPhotos(root,[{id:'22',sourceUrl}]));
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});
