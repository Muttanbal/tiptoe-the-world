const region=document.getElementById('featured-region');
const style=document.getElementById('featured-style');
function filterFeatured(){
  let count=0;
  document.querySelectorAll('.featured-card').forEach(card=>{
    const visible=(region.value==='all'||card.dataset.region===region.value)&&(style.value==='all'||card.dataset.styles.split(' ').includes(style.value));
    card.hidden=!visible;if(visible)count++;
  });
  document.getElementById('featured-count').textContent=count+' '+(count===1?'destination':'destinations');
  document.querySelector('.featured-empty').hidden=count>0;
}
region.addEventListener('change',filterFeatured);
style.addEventListener('change',filterFeatured);
