"""Refresh public official media, retaining previous verified matches on failure."""
import concurrent.futures, datetime, hashlib, io, json, os, re, subprocess, time, unicodedata
from pathlib import Path
from urllib.parse import urljoin, urlparse, parse_qs, unquote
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
 **{k:'https://www.antarctica21.com/ship/'+k for k in ['magellan-explorer','magellan-discoverer']},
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
def norm(x):return re.sub(r'[^a-z0-9]','',unicodedata.normalize('NFKD',x.lower()))
def imgurl(i,page):
 url=urljoin(page,(i.get('data-src') or i.get('src') or '').replace('{width}','1200'))
 if '/_next/image?' in url:
  url=parse_qs(urlparse(url).query).get('url',[url])[0]
 return url
def asset(url,page):
 if not url or not url.startswith('https://'):return None
 try:
  raw=fetch(url); im=Image.open(io.BytesIO(raw)); im.load()
  if im.width<280 or im.height<180:return None
  im.thumbnail((1400,1400)); im=im.convert('RGB'); name=hashlib.sha256(raw).hexdigest()[:20]+'.jpg'
  if not (ROOT/name).exists():im.save(ROOT/name,quality=87,optimize=True)
  return {'file':str(ROOT/name),'source':url,'page':page}
 except Exception:return None
def enrich_ship(h,s,page,result):
 k=s['id']; imgs=h.xpath('//img'); catalog={x['en']:x for x in result.get('catalog',[])}
 def room(name,i,area='',deck='',capacity='',features=[]):
  name=name.strip()
  if not name or i is None:return
  url=imgurl(i,page)
  if any(x in url.lower() for x in ['cabin-icons','cabin-layout','placeholder','render']):
   catalog[name]={'en':name,'area':area,'deck':deck,'capacity':capacity,'features':features};return
  previous=catalog.get(name,{})
  pic=previous.get('photo') if previous.get('photo',{}).get('source')==url and Path(previous['photo']['file']).exists() else asset(url,page)
  if not pic:return
  catalog[name]={'en':name,'area':area,'deck':deck,'capacity':capacity,'features':features,'photo':pic}
 if 'aurora-expeditions.com' in page:
  for p in h.xpath('//*[contains(concat(" ",normalize-space(@class)," ")," cabin-overlay-item ")]'):
   hs=p.xpath('.//h2|.//h3|.//h4'); ims=p.xpath('.//img')
   if not hs or not ims:continue
   title=hs[0].text_content().strip(); t=' '.join(p.text_content().split())
   a=re.search(r'Room size ([\d.]+m²(?:\s*-\s*[\d.]+m²)?)',t)
   d=re.search(r'Location Decks? ([\d &–,-]+) Sleeps',t)
   c=re.search(r'Sleeps (\d+)',t)
   features=[cn for en,cn in [('Private Balcony','独立阳台'),('French Balcony','法式阳台'),('Porthole Window','舷窗'),('Full Size Window','观景窗'),('Separate Lounge Area','独立起居区')] if en in t]
   room(title,ims[0],a.group(1).replace('m²','㎡') if a else '',d.group(1).strip() if d else '',c.group(1) if c else '',features)
  for i in imgs:
   if 'Deck Plan' in i.get('alt',''):
    new=asset(imgurl(i,page),page)
    if new:result['deckPlan']=new
    break
  if k=='sylvia-earle':
   for i in imgs:
    if 'Dining-Room%2C-Sylvia-Earle' in imgurl(i,page):
     pic=asset(imgurl(i,page),page)
     if pic:result['gallery']=[{'label':'餐厅','photo':pic}]
     break
 elif 'ponant.com' in page:
  for i in imgs:
   a=i.get('alt','')
   if a.startswith('Carousel cabins: '):
    name=a.split(': ',1)[1]; area=''; count=''
    for hs in h.xpath('//h2|//h3|//h4|//h5'):
     if hs.text_content().strip()==name:
      t=' '.join(hs.getparent().text_content().split());size=re.search(r'Size\s*([\d.]+)\s*m²',t); guests=re.search(r'Guests\s*(\d+)',t)
      area=size.group(1)+'㎡' if size else '';count=guests.group(1) if guests else '';break
    room(name,i,area,'',count)
  if k in ('le-boreal','le-soleal'):
   # Match named vessel only; skip navigation cards for other ships.
   exact=[i for i in imgs if norm(i.get('alt',''))==norm(s['name'])]
   for i in exact:
    pic=asset(imgurl(i,page),page)
    if pic:result['photo']=pic;break
 elif 'quarkexpeditions.com' in page:
  for i in imgs:
   a=i.get('alt','')
   if a.startswith(s['name']+' - ') and re.search('Suite|Cabin|Stateroom',a,re.I):
    room(a.split(' - ',1)[1],i)
  for i in imgs:
   u=imgurl(i,page)
   if k=='ultramarine' and 'Ultramarine_Above_' in u and 'w_1200' in u:
    pic=asset(u,page)
    if pic:result['photo']=pic;break
 if 'antarctica21.com' in page and k=='magellan-explorer':
  categories=[('Penthouse Suite','Penthouse Suite','33㎡'),('Deluxe Veranda Cabin','Deluxe Veranda Cabin','22㎡'),('Veranda Cabin with twin','Veranda Cabin','19㎡'),('Porthole cabin','Porthole Cabin','18㎡')]
  for prefix,name,area in categories:
   for i in imgs:
    a=i.get('alt','')
    if a.lower().startswith(prefix.lower()) and 'Magellan Explorer' in a:
     room(name,i,area,'','2');break
  for i in imgs:
   a=i.get('alt','')
   if a.startswith('The expedition ship Magellan Explorer navigating'):
    pic=asset(imgurl(i,page),page)
    if pic:result['photo']=pic;break
  gallery=[]
  for prefix,label in [('Dining room with a view','餐厅'),('A view of the Antarctica Lounge','观景休息室'),('Library onboard','图书室')]:
   for i in imgs:
    if i.get('alt','').startswith(prefix):
     pic=asset(imgurl(i,page),page)
     if pic:gallery.append({'label':label,'photo':pic});break
  if gallery:result['gallery']=gallery
 if catalog:result['catalog']=list(catalog.values())
 return result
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
  result['cabins']={**old.get('cabins',{}),**cs};result=enrich_ship(h,s,page,result);result['checked']=NOW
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
def main():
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

if __name__=='__main__':main()
