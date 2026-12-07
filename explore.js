const place=new URL(location.href).searchParams.get('q')?.trim().slice(0,200);
if(place){document.getElementById('explore-name').textContent=place;const url=new URL('https://www.getyourguide.com/s/');url.search=new URLSearchParams({q:place,partner_id:'MYN4RIJ',cmp:'tiptoe_destinations'});document.getElementById('explore-booking').href=url.href;}
