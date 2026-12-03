(function(){
'use strict';
const key='tiptoe-privacy-v2', container='GTM-K5XLZ3R5';
let prefs={analytics:false,advertising:false}, saved=false;
try{const p=JSON.parse(localStorage.getItem(key));if(p&&typeof p.analytics==='boolean'&&typeof p.advertising==='boolean'){prefs=p;saved=true;}}catch(e){}
window.dataLayer=window.dataLayer||[];
window.gtag=window.gtag||function(){window.dataLayer.push(arguments);};
if(!document.querySelector('script[src*="gtm.js?id='+container+'"]')){
  window.dataLayer.push({'gtm.start':Date.now(),event:'gtm.js'});
  const s=document.createElement('script');s.async=true;s.src='https://www.googletagmanager.com/gtm.js?id='+container;document.head.append(s);
}
function apply(){
  gtag('consent','update',{analytics_storage:prefs.analytics?'granted':'denied',ad_storage:prefs.advertising?'granted':'denied',ad_user_data:prefs.advertising?'granted':'denied',ad_personalization:prefs.advertising?'granted':'denied'});
  if(prefs.analytics)window.dataLayer.push({event:'analytics_consent_granted'});
  if(prefs.advertising)window.dataLayer.push({event:'advertising_consent_granted'});
}
function save(next){
  const revoked=(prefs.analytics&&!next.analytics)||(prefs.advertising&&!next.advertising);
  prefs=next;
  try{localStorage.setItem(key,JSON.stringify(prefs));}catch(e){}
  if(revoked){
    if(!prefs.analytics)window['ga-disable-G-2TQDNHMZ79']=true;
    if(!prefs.advertising&&typeof window.fbq==='function')window.fbq('consent','revoke');
    for(const name of document.cookie.split(';').map(c=>c.split('=')[0].trim())){
      if((!prefs.analytics&&/^_ga(?:_|$)/.test(name))||(!prefs.advertising&&/^_fb[pc]$/.test(name))){
        for(const domain of ['', ';domain='+location.hostname,';domain=.tiptoetheworld.com'])document.cookie=name+'=;Max-Age=0;path=/'+domain;
      }
    }
  }
  apply();document.getElementById('analytics-choice')?.remove();
  if(revoked)location.reload();
}
function prompt(){
  if(document.getElementById('analytics-choice'))return;
  const b=document.createElement('aside');b.id='analytics-choice';b.setAttribute('aria-label','Privacy preferences');
  b.style.cssText='position:fixed;bottom:16px;left:16px;right:16px;max-width:480px;z-index:9999;background:#1e2421;color:#faf8f5;padding:16px;border-radius:12px;font:14px/1.5 system-ui;box-shadow:0 4px 24px #0003';
  b.innerHTML='<strong>Your privacy preferences</strong><p>Optional analytics help us improve Tiptoe the World. Optional advertising cookies help measure and personalise advertising, including through Meta. <a style="color:inherit;text-decoration:underline" href="/privacy/">Privacy notice</a></p>';
  function check(label,value){const l=document.createElement('label');l.style.cssText='display:block;padding:6px 0';const c=document.createElement('input');c.type='checkbox';c.checked=value;c.style.marginRight='8px';l.append(c,document.createTextNode(label));b.append(l);return c;}
  const a=check('Analytics cookies',prefs.analytics),m=check('Advertising cookies',prefs.advertising);
  for(const [label,fn] of [['Accept all',()=>save({analytics:true,advertising:true})],['Reject optional',()=>save({analytics:false,advertising:false})],['Save preferences',()=>save({analytics:a.checked,advertising:m.checked})]]){
    const x=document.createElement('button');x.type='button';x.textContent=label;x.style.cssText='padding:10px;margin:4px;color:#1e2421;background:#faf8f5;border:0;border-radius:6px;cursor:pointer';x.onclick=fn;b.append(x);
  }
  document.body.append(b);
}
apply();if(!saved)prompt();
if(!document.querySelector('[data-analytics-settings]')){
  const a=document.createElement('a');a.href='#';a.setAttribute('data-analytics-settings','');a.textContent='Privacy preferences';a.style.cssText='display:block;text-align:center;padding:8px;font:14px system-ui;text-decoration:underline';(document.querySelector('footer')||document.body).append(a);
}
document.addEventListener('click',e=>{const a=e.target.closest('a');if(!a)return;if(a.hasAttribute('data-analytics-settings')){e.preventDefault();prompt();return;}if(!prefs.analytics)return;try{const u=new URL(a.href);if(['www.getyourguide.com','getyourguide.com'].includes(u.hostname))gtag('event','affiliate_click',{link_domain:u.hostname,campaign:u.searchParams.get('cmp')||'unspecified'});}catch(e){}});
window.addEventListener('hashchange',()=>{if(prefs.analytics&&location.hash.split('/').length>1)gtag('event',location.hash.split('/').length>2?'destination_view':'country_view',{destination_path:location.hash.slice(1)});});
})();
