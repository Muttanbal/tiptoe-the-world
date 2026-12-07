document.getElementById('copy-attraction-link')?.addEventListener('click',async e=>{
  const url=e.currentTarget.dataset.url, status=document.getElementById('copy-status');
  try{await navigator.clipboard.writeText(url);status.textContent='Link copied.';}catch{status.textContent='Copy this link: '+url;}
});
