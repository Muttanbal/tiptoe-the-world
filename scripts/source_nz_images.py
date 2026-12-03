import requests, time, json, io, re, html
from pathlib import Path
from PIL import Image
root=Path('images/oceania/new-zealand')
root.mkdir(parents=True,exist_ok=True)
cities=[["auckland","Auckland"],["wellington","Wellington"],["rotorua","Rotorua"],["queenstown","Queenstown"],["christchurch","Christchurch"],["taupo","Taupō"],["wanaka","Wānaka"],["te-anau","Te Anau"],["milford-sound","Milford Sound"],["doubtful-sound","Doubtful Sound"],["dunedin","Dunedin"],["nelson","Nelson"],["abel-tasman","Abel Tasman"],["kaikoura","Kaikōura"],["picton","Picton"],["blenheim","Blenheim"],["napier","Napier"],["hastings","Hastings"],["tauranga","Tauranga"],["mount-maunganui","Mount Maunganui"],["hamilton","Hamilton"],["waitomo","Waitomo"],["matamata","Matamata"],["coromandel","Coromandel"],["whitianga","Whitianga"],["paihia","Paihia"],["russell","Russell"],["kerikeri","Kerikeri"],["whangarei","Whangārei"],["new-plymouth","New Plymouth"],["whanganui","Whanganui"],["palmerston-north","Palmerston North"],["gisborne","Gisborne"],["greymouth","Greymouth"],["hokitika","Hokitika"],["franz-josef","Franz Josef"],["fox-glacier","Fox Glacier"],["arrowtown","Arrowtown"],["invercargill","Invercargill"],["stewart-island","Stewart Island"]]
s=requests.Session()
s.headers['User-Agent']='TiptoeTheWorldImagePilot/1.0 (https://tiptoetheworld.com/)'
register=root/'candidates.json'
records=json.loads(register.read_text()) if register.exists() else {}
def clean(v):
    return html.unescape(re.sub('<[^>]+>','',v)).strip()
for slug,name in cities:
    if slug in records and (root/(slug+'.candidate.webp')).exists(): continue
    try:
        q=s.get('https://commons.wikimedia.org/w/api.php',params={'action':'query','format':'json','generator':'search','gsrnamespace':6,'gsrsearch':name+' New Zealand landscape photograph','gsrlimit':8,'prop':'imageinfo','iiprop':'url|size|extmetadata','iiurlwidth':1280},timeout=45)
        q.raise_for_status()
        for page in sorted(q.json().get('query',{}).get('pages',{}).values(),key=lambda p:p.get('index',999)):
            info=page.get('imageinfo',[{}])[0]
            m=info.get('extmetadata',{})
            val=lambda k:clean(m.get(k,{}).get('value',''))
            license=val('LicenseShortName')
            if license not in ['CC BY 4.0','CC BY 3.0','CC BY-SA 4.0','CC BY-SA 3.0','CC0','Public domain']: continue
            if not val('Artist') or not info.get('thumburl') or info.get('width',0)<800: continue
            response=s.get(info['thumburl'],timeout=60)
            response.raise_for_status()
            im=Image.open(io.BytesIO(response.content)).convert('RGB')
            if im.width<600 or im.width<im.height: continue
            im.thumbnail((1280,900))
            im.save(root/(slug+'.candidate.webp'),'WEBP',quality=82)
            records[slug]={'destination':name,'source':info.get('descriptionurl'),'title':page['title'],'artist':val('Artist'),'license':license,'license_url':val('LicenseUrl'),'modifications':'Resized and converted to WebP','status':'Needs geographic and rights review'}
            break
        else: print('No suitable candidate:',name)
    except Exception as e: print(name,str(e))
    register.write_text(json.dumps(records,ensure_ascii=False,indent=2))
    time.sleep(2)
