document.querySelectorAll('img[data-activity-photo]').forEach(img=>{
  const unavailable=()=>{img.closest('.activity-photo').classList.add('photo-unavailable');const fallback=img.parentElement.querySelector('.photo-fallback');fallback.hidden=false;};
  img.addEventListener('error',unavailable);
  if(img.complete&&!img.naturalWidth)unavailable();
});
