"""Refresh public official media, retaining previous verified matches on failure."""
import concurrent.futures, datetime, hashlib, io, json, os, re, subprocess, time
from pathlib import Path
from urllib.parse import urljoin, urlparse
from urllib.robotparser import RobotFileParser
from lxml import html
from PIL import Image
ROOT=Path('offbeat-media'); ROOT.mkdir(exist_ok=True)
FILE=ROOT/'manifest.json'
D=json.loads(Path('offbeat-data.js').read_text().split('=',1)[1].strip().rstrip(';'))
M=json.loads(FILE.read_text()) if FILE.exists() else {'ships':{},'voyages':{}}
NOW=datetime.datetime.now(datetime.timezone.utc).isoformat()
UA='PlanetOffbeatCatalog'
PAGES={
 'sea-spirit':'https://poseidonexpeditions.com/ships/sea-spirit/',
 'sylvia-earle':'https://www.aurora-expeditions.com/ship/sylvia-earle',
 'greg-mortimer':'https://www.aurora-expeditions.com/ship/greg-mortimer',
 'douglas-mawson':'https://www.aurora-expeditions.com/ship/douglas-mawson',
 'ultramarine':'https://www.quarkexpeditions.com/our-ships/ultramarine',
 'world-voyager':'https://www.quarkexpeditions.com/expedition-ships/world-voyager',
 'ocean-explorer':'https://www.quarkexpeditions.com/expedition-ships/ocean-explorer',
 'silver-wind':'https://www.silversea.com/ships/silver-wind.html',
 'silver-cloud':'https://www.silversea.com/ships/silver-cloud.html',
 **{k:'https://en.ponant.com/'+k for k in ['le-commandant-charcot','le-lyrial','l-austral','le-boreal','le-soleal']},
 **{k:'https://www.swanhellenic.com/ship/'+k for k in ['sh-diana','sh-vega','sh-minerva']},
 **{k:'https://www.seabourn.com/en/us/cruise-ships/'+k+'/1' for k in ['seabourn-venture','seabourn-pursuit']},
 **{k:'https://atlasoceanvoyages.com/'+k for k in ['world-navigator','world-traveller']},
 **{k:'https://www.antarctica21.com/'+k+'/' for k in ['magellan-explorer','magellan-discoverer']},
}
for s in D['ships']:
 if 'oceanwide-expeditions.com/our-fleet/' in s['source']: PAGES[s['id']]=s['source']
from functools import lru_cache
@lru_cache(maxsize=100)
def robots(origin):
 r=RobotFileParser();r.set_url(origin+'/robots.txt')
 p=subprocess.run(['curl','-LsS','--max-time','10','-A',UA,'-w','\n%{http_code}',r.url],capture_output=True)
 body,_,status=p.stdout.rpartition(b'\n')
 if status==b'200':r.parse(body.decode(errors='replace').splitlines())
 elif status in (b'404',b'410'):r.parse([])
 else: raise ValueError('robots unavailable')
 return r
def fetch(url):
 u=urlparse(url); origin=u.scheme+'://'+u.netloc
 if u.scheme!='https' or not robots(origin).can_fetch(UA,url):raise ValueError('not permitted')
 if (robots(origin).crawl_delay(UA) or 0)>2:raise ValueError('crawl delay')
 return subprocess.check_output(['curl','-fLsS','--max-time','18','--max-filesize','12000000','-A',UA,url],stderr=subprocess.DEVNULL)
def dom(url):return html.fromstring(fetch(url))
def norm(x):return re.sub(r'[^a-z0-9]','',x.lower())
def imgurl(i,page):
 return urljoin(page,(i.get('data-src') or i.get('src') or '').replace('{width}','1200'))
def asset(url,page):
 if not url or not url.startswith('https://'):return None
 try:
  raw=fetch(url); im=Image.open(io.BytesIO(raw)); im.load()
  if im.width<280 or im.height<180:return None
  im.thumbnail((1400,1400)); im=im.convert('RGB'); name=hashlib.sha256(raw).hexdigest()[:20]+'.jpg'
  if not (ROOT/name).exists():im.save(ROOT/name,quality=87,optimize=True)
  return {'file':str(ROOT/name),'source':url,'page':page}
 except Exception:return None
def ship(s):
 k=s['id']; page=PAGES.get(k); old=M['ships'].get(k,{})
 if not page:return k,old
 try:
  h=dom(page); title=h.xpath('string(//title)')
  if norm(s['name']) not in norm(title) or re.search('not found|security checkpoint',title,re.I):return k,old
  imgs=h.xpath('//img')
  photo=None
  if 'oceanwide' in page:
   img=h.xpath('//*[contains(@class,"gallery-view-ship")]//img')
   if img:photo=imgurl(img[0],page)
  else:
   for i in imgs:
    a=norm(i.get('alt',''))
    if a==norm(s['name']) or (norm(s['name']) in a and re.search('ship|sea trials|sailing|ice',i.get('alt',''),re.I)):
     photo=imgurl(i,page);break
   if 'quarkexpeditions.com' in page or 'seabourn.com' in page:photo=None
   if not photo and 'quarkexpeditions.com' not in page and 'seabourn.com' not in page:
    og=h.xpath('//meta[@property="og:image"]/@content')
    if og:photo=urljoin(page,og[0])
  result=dict(old); pic=asset(photo,page)
  if pic:result['photo']=pic
  cs={}
  if 'oceanwide' in page:
   time.sleep(2); cp=page.rstrip('/')+'/cabin'; ch=dom(cp)
   for i in ch.xpath('//img[@alt]'):
    name=i.get('alt','')
    if norm(name) in {norm(c.get('en','')) for v in D['voyages'] if v['ship']==k for c in v['cabins']}:
     if norm(name) not in cs:
      p=asset(imgurl(i,cp),cp)
      if p:cs[norm(name)]=p
  else:
   for i in imgs:
    a=i.get('alt',''); n=norm(a)
    for c in {c.get('en','') for v in D['voyages'] if v['ship']==k for c in v['cabins']}:
     if c and n==norm(c):
      p=asset(imgurl(i,page),page)
      if p:cs[n]=p
  result['cabins']={**old.get('cabins',{}),**cs};result['checked']=NOW
  print('SHIP',k,bool(result.get('photo')),len(result['cabins']),flush=True)
  return k,result
 except Exception as e:print(k,str(e)[:70],flush=True);return k,old
def voyage(v):
 k=v['id']; page=v['source']; old=M['voyages'].get(k,{})
 try:
  h=dom(page); title=h.xpath('string(//title)')
  if k not in title:return k,old
  ims=h.xpath('//*[@id="modal-itinerary-map"]//img')
  if ims:
   pic=asset(imgurl(ims[0],page),page)
   if pic:return k,{'map':pic,'checked':NOW}
 except Exception:pass
 return k,{**old,'checked':NOW}
with concurrent.futures.ThreadPoolExecutor(max_workers=5) as ex:
 for k,r in ex.map(ship,D['ships']):
  if r:M['ships'][k]=r
# Oldest or uncollected routes first; conservative batch each run.
vs=[v for v in D['voyages'] if v['provider']=='oceanwide' and v.get('listed')!=False]
vs.sort(key=lambda v:M['voyages'].get(v['id'],{}).get('checked',''))
with concurrent.futures.ThreadPoolExecutor(max_workers=3) as ex:
 for k,r in ex.map(voyage,vs[:24]):
  if r:M['voyages'][k]=r
FILE.write_text(json.dumps(M,ensure_ascii=False,indent=2)+'\n')
Path('offbeat-media.js').write_text('window.OFFBEAT_MEDIA = '+json.dumps(M,ensure_ascii=False)+';\n')
