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
 'seaventure':'https://66expeditions.com/cruiseInfo?fleetId=1&pageId=4',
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
 candidates=[]
 for name in ('data-srcset','srcset'):
  for part in (i.get(name) or '').split(','):
   bits=part.strip().split()
   if len(bits)==2 and re.fullmatch(r'\d+w',bits[1]):candidates.append((int(bits[1][:-1]),bits[0]))
   elif len(bits)==2 and re.fullmatch(r'[\d.]+x',bits[1]):candidates.append((int(float(bits[1][:-1])*800),bits[0]))
 url=max(candidates)[1] if candidates else (i.get('data-original') or i.get('data-src') or i.get('src') or '')
 url=urljoin(page,url.replace('{width}','2400'))
 if '/_next/image?' in url:
  url=urljoin(page,parse_qs(urlparse(url).query).get('url',[url])[0])
 return url
def hd_url(url):
 # Oceanwide's published CDN has dedicated original-size variants for the same asset.
 if urlparse(url).hostname=='cdn.oceanwide-expeditions.com':
  return re.sub(r'/cache/(?:widen_(?:300|570|1100|1600)(?:_progressive)?|list_photo(?:_progressive)?)/','/cache/widen_1600/',url)
 return url
@lru_cache(maxsize=400)
def fetch_photo(url):
 raw=fetch(url);im=Image.open(io.BytesIO(raw));im.load()
 if im.width<280 or im.height<180:raise ValueError('too small')
 # No synthetic enlargement: only preserve detail actually present in source.
 im.thumbnail((2400,2400));im=im.convert('RGB')
 name=hashlib.sha256(raw).hexdigest()[:20]+'.jpg'
 if not (ROOT/name).exists():im.save(ROOT/name,quality=94,optimize=True,subsampling=0)
 return {'file':str(ROOT/name),'source':url,'width':im.width,'height':im.height}
def asset(url,page):
 if not url or not url.startswith('https://'):return None
 for candidate in dict.fromkeys([hd_url(url),url]):
  try:return {**fetch_photo(candidate),'page':page}
  except Exception:continue
 return None
def upgrade_existing_images():
 # Upgrade existing thumbnails even if their voyage is outside the current collection batch.
 groups={}
 def visit(x):
  if isinstance(x,dict):
   if all(k in x for k in ('file','source','page')):
    if hd_url(x['source'])!=x['source']:groups.setdefault(x['source'],[]).append(x)
   else:
    for value in x.values():visit(value)
  elif isinstance(x,list):
   for value in x:visit(value)
 visit(M.get('ships',{}));visit(M.get('voyages',{}))
 def upgrade(item):
  source,refs=item
  try:
   new=fetch_photo(hd_url(source))
   if new['width']<900:return 0
   for ref in refs:
    ref.update(new)
   return len(refs)
  except Exception:return 0
 with concurrent.futures.ThreadPoolExecutor(max_workers=4) as ex:
  count=sum(ex.map(upgrade,groups.items()))
 print('HD_UPGRADE',count,'references across',len(groups),'unique low-resolution sources',flush=True)
def enrich_ship(h,s,page,result):
 k=s['id']; imgs=h.xpath('//img')
 if 'oceanwide-expeditions.com' in page:
  facts=[]
  for tr in h.xpath('//table//tr'):
   cells=tr.xpath('./td|./th')
   if len(cells)!=2:continue
   label=' '.join(cells[0].text_content().split()).rstrip(':').lower();value=' '.join(cells[1].text_content().split())
   if label=='length' and re.fullmatch(r'[\d.]+ meters?',value):facts.append(['船长',value.replace(' meters','m').replace(' meter','m')])
   if label=='ice class' and len(value)<80 and re.search(r'PC|Polar Class|\b1A|UL1',value,re.I):facts.append(['抗冰等级',value.replace('Polar Class','PC').replace('equivalent','相当于')])
   if label=='passengers' and re.search(r'\d+ in \d+ cabins',value):
    number=re.search(r'in (\d+) cabins',value);facts.append(['客舱',number.group(1)+'间'])
   if label=='staff & crew':
    for pat,cn in [(r'Crew (\d+)','船员'),(r'Guides (\d+)','探险向导')]:
     m=re.search(pat,value)
     if m:facts.append([cn,m.group(1)+'人'])
  if facts:result['specs']=facts
 catalog={x['en']:x for x in result.get('catalog',[])}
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
 elif 'atlasoceanvoyages.com' in page:
  prefix='WNA' if k=='world-navigator' else 'WTR'
  valid_names={'Adventure Ocean Suite','Veranda Suite','Horizon Suite','Deluxe Horizon Suite','Deluxe Veranda Suite','Journey Suite','Discovery Suite','Navigator Suite'}
  for i in imgs:
   name=i.get('alt','');u=imgurl(i,page)
   if name in valid_names and 'DECK_PLAN' not in u and not (prefix=='WTR' and 'WNA' in u):
    room(name,i)
  og=h.xpath('//meta[@property="og:image"]/@content')
  if og and prefix.lower() in og[0].lower():
   pic=asset(og[0],page)
   if pic:result['photo']=pic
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
 if 'silversea.com' in page:
  og=h.xpath('//meta[@property="og:image"]/@content')
  if og:
   pic=asset(og[0],page)
   if pic:result['photo']=pic
 if 'seabourn.com' in page and k=='seabourn-pursuit':
  for i in imgs:
   u=imgurl(i,page)
   if 'video-pursuit-740x555' in u:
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
 if 'antarctica21.com' in page and k=='magellan-discoverer':
  for i in imgs:
   u=unquote(imgurl(i,page))
   if 'Magellan Discoverer' in u and 'Arrival in Punta Arenas' in u:
    pic=asset(imgurl(i,page),page)
    if pic:result['photo']=pic;break
  for i in imgs:
   u=unquote(imgurl(i,page))
   if '2026' in u and 'Tom Arban' in u and 'grand veranda suite' in u.lower():
    room('Grand Veranda Suite',i);break
 if catalog:result['catalog']=list(catalog.values())
 return result
SHIP_FALLBACK={
 'sea-spirit':['https://poseidonexpeditions.com/uk/ships/','https://poseidonexpeditions.com/ships/sea-spirit/'],
 'seaventure':['https://www.66expeditions.com/','https://66expeditions.com/'],
 'ocean-explorer':['https://www.quarkexpeditions.com/expedition-ships','https://www.quarkexpeditions.com/expeditions/antarctic-explorer-discovering-the-7th-continent'],
 'world-voyager':['https://www.quarkexpeditions.com/expedition-ships','https://www.quarkexpeditions.com/expeditions/antarctic-explorer-discovering-the-7th-continent'],
 **{k:['https://www.swanhellenic.com/ship','https://www.swanhellenic.com/travel-partners'] for k in ['sh-diana','sh-minerva','sh-vega']},
 **{k:['https://atlasoceanvoyages.com/yachts'] for k in ['world-navigator','world-traveller']}
}
def vessel_photo(h,page,s):
 # Require the actual vessel name, not another ship, a cabin, deck plan, rendering or a logo.
 names=[norm(s['name']),norm(s.get('cn',''))]
 candidates=[]
 for i in h.xpath('//img'):
  url=imgurl(i,page)
  alt=i.get('alt','')+' '+i.get('title','')
  context=alt+' '+url
  if not any(n and n in norm(alt) for n in names):continue
  if re.search(r'cabin|suite|stateroom|restaurant|lounge|interior|deck.?plan|render|logo|icon|map|客舱|套房|餐厅|酒吧|示意图|甲板图',context,re.I):continue
  rank=0 if re.search(r'aerial|exterior|sailing|ship|vessel|sea trials|航行|外观|邮轮',alt,re.I) else 1
  candidates.append((rank,url))
 for _,url in sorted(candidates)[:8]:
  pic=asset(url,page)
  if pic:return pic
 return None
def ship(s):
 k=s['id']; page=PAGES.get(k); old=M['ships'].get(k,{})
 if not page:return k,old
 try:
  h=dom(page); title=h.xpath('string(//title)')
  if (norm(s['name']) not in norm(title) and not (k=='seaventure' and '海神号' in h.text_content())) or re.search('not found|security checkpoint',title,re.I):return k,old
  imgs=h.xpath('//img')
  photo=None
  if 'oceanwide' in page:
   img=h.xpath('//*[contains(@class,"gallery-view-ship")]//img')
   if img:photo=imgurl(img[0],page)
  else:
   for i in imgs:
    a=norm(i.get('alt',''))
    if a==norm(s['name']) or (norm(s['name']) in a and re.search('ship|sea trials|sailing|ice',i.get('alt',''),re.I)) or (k=='seaventure' and '海神号' in i.get('alt','')):
     photo=imgurl(i,page);break
   if 'quarkexpeditions.com' in page or 'seabourn.com' in page:photo=None
   if not photo and 'quarkexpeditions.com' not in page and 'seabourn.com' not in page:
    og=h.xpath('//meta[@property="og:image"]/@content')
    if og:photo=urljoin(page,og[0])
  result=dict(old); pic=vessel_photo(h,page,s) or asset(photo,page)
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

def ship_with_fallback(s):
 k,result=ship(s)
 if result.get('photo'):return k,result
 for page in SHIP_FALLBACK.get(k,[]):
  try:
   pic=vessel_photo(dom(page),page,s)
   if pic:
    result['photo']=pic;result['checked']=NOW;print('SHIP COVER',k,page,flush=True);break
  except Exception as e:print('SHIP COVER RETAINED',k,str(e)[:80],flush=True)
 return k,result
# Only summarize explicit itinerary facts and operator-specific inclusions.
PLACES=[(r'Ushuaia','乌斯怀亚'),(r'Drake Passage','德雷克海峡'),(r'Antarctic Peninsula|Enter the Antarctic','南极半岛'),(r'South Shetland','南设得兰群岛'),(r'Falkland','福克兰群岛'),(r'South Georgia','南乔治亚岛'),(r'Elephant Island','象岛'),(r'Antarctic Circle|Polar Circle','南极圈'),(r'Danco Island','丹科岛'),(r'Neko Harbour','尼科港'),(r'Paradise Bay','天堂湾'),(r'Port Lockroy','洛克罗伊港'),(r'Deception Island','欺骗岛'),(r'Half Moon Island','半月岛'),(r'Longyearbyen','朗伊尔城'),(r'Spitsbergen|Svalbard','斯瓦尔巴群岛'),(r'Greenland','格陵兰'),(r'Iceland','冰岛'),(r'Reykjav[ií]k','雷克雅未克'),(r'Jan Mayen','扬马延岛'),(r'Faroes|Faroe','法罗群岛'),(r'Orkney','奥克尼群岛'),(r'Aberdeen','阿伯丁'),(r'Akureyri','阿克雷里'),(r'Scoresby Sund','斯科斯比峡湾'),(r'Cape Verde','佛得角'),(r'St Helena|Saint Helena','圣赫勒拿岛')]
FEES_IN=[(r'Voyage aboard the indicated vessel','航程期间船上住宿及航行服务'),(r'All meals throughout the voyage','船上全餐、点心及茶咖啡'),(r'All shore excursions and activities.*Zodiac','冲锋舟巡游及船司安排的登陆活动'),(r'Program of lectures.*naturalists','自然教育讲座及专业探险队服务'),(r'waterproof neoprene expedition muck boots and snowshoes','免费借用防水探险靴及雪鞋'),(r'Luggage transfer.*Ushuaia','乌斯怀亚登船日指定集合点至邮轮的行李运送'),(r'group transfer.*airport in Ushuaia','乌斯怀亚下船后指定团体机场接送'),(r'miscellaneous service taxes and port charges','航程服务税及港口费用'),(r'pre-departure material','出发前旅行资料'),(r'Wi-Fi.*1.5 GB','船上免费 Wi-Fi，每人每日 1.5 GB'),(r'Complimentary Dopper water bottle','赠送可重复使用水瓶')]
FEES_OUT=[(r'Any airfare','定期或包机机票'),(r'Pre- and post- land arrangements','航程前后的陆上安排'),(r'Passport and visa expenses','护照及签证费用'),(r'Government arrival and departure taxes','政府出入境税费'),(r'Meals ashore','岸上餐食'),(r'Baggage, cancellation and personal insurance','行李、取消及个人旅行保险'),(r'Excess baggage charges.*laundry','超额行李及洗衣、酒水、通讯等个人消费'),(r'customary gratuity','船上服务人员小费')]
def details(h,v):
 days=[]
 total=(datetime.date.fromisoformat(v['end'])-datetime.date.fromisoformat(v['start'])).days+1
 for node in h.xpath('//*[contains(concat(" ",normalize-space(@class)," ")," itinerary-item ")]'):
  spans=node.xpath('./div[1]//span'); heading=' '.join(spans[0].text_content().split()) if spans else ''
  day=next((re.fullmatch(r'Day\s+(\d+)(?:\s*[-–—]\s*(?:Day\s+)?(\d+))?',i.text_content().strip(),re.I) for i in spans if re.fullmatch(r'Day\s+(\d+)(?:\s*[-–—]\s*(?:Day\s+)?(\d+))?',i.text_content().strip(),re.I)),None)
  if not day:continue
  a=int(day.group(1));b=int(day.group(2) or a)
  t=heading+' '+' '.join(node.xpath('.//*[contains(@class,"itinerary-text")]//text()'))
  names=[cn for pat,cn in PLACES if re.search(pat,t,re.I)]
  facts=[]
  if re.search(r'disembark|journey ends',t,re.I):facts.append('下船或航程结束')
  elif re.search(r'embark|welcome aboard',t,re.I):facts.append('登船')
  if re.search(r'Drake Passage|at sea|sea day|return voyage|ocean crossing|at the sea',t,re.I):facts.append('海上航行')
  if re.search(r'Zodiac',t,re.I):facts.append('计划冲锋舟活动')
  if re.search(r'hiking|hike',t,re.I):facts.append('计划徒步')
  if re.search(r'penguin',t,re.I):facts.append('企鹅观察机会')
  if not names and not facts:facts=['船司安排探险活动']
  days.append({'startDay':a,'endDay':b,'summary':' · '.join(dict.fromkeys(names+facts))})
 valid=bool(days) and days[0]['startDay']==1 and days[-1]['endDay']==total and all(x['endDay']>=x['startDay'] and (idx==0 or days[idx-1]['endDay']+1==x['startDay']) for idx,x in enumerate(days))
 def fees(selector,rules):
  items=h.xpath('//*[@id="'+selector+'"]//li'); out=[]
  for it in items:
   t=' '.join(it.text_content().split())
   for pat,cn in rules:
    if re.search(pat,t,re.I):out.append(cn);break
  return list(dict.fromkeys(out))
 r={'source':v['source']}
 if valid:r['itinerary']=days
 for name,rules in [('includes',FEES_IN),('excludes',FEES_OUT)]:
  result=fees('voyage-'+name,rules)
  if result:r[name]=result
 activities=[]
 for el in h.xpath('//*[contains(@class,"activity-item__header")]'):
  spans=el.xpath('.//span[contains(@class,"font-weight-semibold")]')
  if not spans:continue
  original=' '.join(spans[0].text_content().split()); fee=' '.join(spans[1].text_content().split()) if len(spans)>1 else ''
  labels=[('Kayaking Try-out','入门皮划艇'),('Kayaking','皮划艇'),('Camping','露营'),('Snowshoe','雪鞋徒步'),('Mountaineering','登山'),('Photography','摄影'),('Diving','潜水'),('Snorkel','浮潜'),('Hiking','徒步'),('Bird','观鸟')]
  cn=next((cn for en,cn in labels if en.lower() in original.lower()),None)
  if not cn:continue
  money=re.fullmatch(r'(€|US\$|\$)\s*([\d,]+(?:\.\d+)?)',fee)
  if money:activities.append({'name':cn,'amount':float(money.group(2).replace(',','')),'currency':'EUR' if money.group(1)=='€' else 'USD'})
  elif re.search('included|free',fee,re.I):activities.append({'name':cn,'fee':'航次费用包含'})
  else:activities.append({'name':cn})
 if activities:r['activities']=activities
 return r
# Only accept photos from the exact matched operator voyage page; never use maps, cabin renders or logos as scenery.
SCENES=[(r'penguin|企鹅','企鹅观察'),(r'whale|鲸','鲸类观察'),(r'seal|海豹','海豹观察'),(r'iceberg|glacier|冰山|冰川','冰川与冰山'),(r'zodiac|冲锋舟|冲锋艇','冲锋舟探险'),(r'landscape|scenery|fjord|风景|峡湾','航线风光'),(r'South Georgia|南乔治亚','南乔治亚岛'),(r'Antarctic|南极','南极风光'),(r'Svalbard|Spitsbergen|北极|斯瓦尔巴','北极风光'),(r'Greenland|格陵兰','格陵兰风光'),(r'Iceland|冰岛','冰岛风光'),(r'Hebrides|Orkney|Shetland|British Isles|Faroe|Scilly|puffin|coast|castle|海岸|海鸟','海岛风光')]
BAD=r'logo|icon|avatar|cabin|stateroom|suite|deck.?plan|itinerary.?map|route.?map|render|placeholder|qrcode|客舱|套房|甲板图|示意图|地图|航线图'
def clean(s):return ' '.join(s.split())
def valid_days(rows,v):
 total=(datetime.date.fromisoformat(v['end'])-datetime.date.fromisoformat(v['start'])).days+1
 rows=sorted(rows,key=lambda x:x['startDay'])
 return bool(rows) and rows[0]['startDay']==1 and rows[-1]['endDay']==total and all(x['startDay']<=x['endDay'] and (i==0 or rows[i-1]['endDay']+1==x['startDay']) and x['summary'] for i,x in enumerate(rows))
def date_forms(s):
 d=datetime.date.fromisoformat(s)
 return [s,s.replace('-','/'),s.replace('-','.'),f'{d.year}.{d.month}.{d.day}',f'{d.year}/{d.month}/{d.day}',f'{d.year}年{d.month}月{d.day}日',f'{d.year}年{d.month:02d}月{d.day:02d}日',f'{d.day} {d.strftime("%B")}',f'{d.day} {d.strftime("%b")}',f'{d.strftime("%B")} {d.day}',f'{d.strftime("%b")} {d.day}']
def exact_dates(h,v):
 text=clean(h.text_content()).lower()
 return all(any(x.lower() in text for x in date_forms(s)) for s in [v['start'],v['end']])
def photo_candidates(h,page,agency=False):
 slug=urlparse(page).path.rstrip('/').split('/')[-1]
 out=[];seen=set()
 for i in h.xpath('//img'):
  alt=clean(' '.join([i.get('alt',''),i.get('title',''),i.get('aria-label','')]))
  url=imgurl(i,page)
  if not url or url==page:continue
  context=' '.join([alt,url,i.get('class','')]+[a.get('class','') for a in list(i.iterancestors())[:3]])
  if re.search(BAD,context,re.I):continue
  if agency:
   # The company publishes trip-specific photographic references, not necessarily operator-owned.
   if '/optimized/trips/'+slug+'/' not in url:continue
   if not re.search(r'/gallery-\d+|/hero-detail|/highlight-',url,re.I):continue
   label='船客官网 · 航线参考'
   rank=0 if '/hero-detail' in url else 1 if '/gallery-' in url else 2
  else:
   for parent in list(i.iterancestors())[:3]:
    labels=parent.xpath('./figcaption//text()|./h2//text()|./h3//text()|./h4//text()')
    if labels:alt+=' '+' '.join(labels);break
   label=next((cn for pat,cn in SCENES if re.search(pat,alt,re.I)),None)
   # Images in the actual numbered itinerary sections, never the ship cabin catalogue.
   if not label:
    for parent in list(i.iterancestors())[:4]:
     heading=clean(' '.join(parent.xpath('./h2//text()|./h3//text()|./h4//text()')))
     if re.match(r'^(?:Days?\s+\d+|第\s*\d+)',heading,re.I):
      label='航线风光';break
   if not label:continue
   rank=0
  if url in seen:continue
  seen.add(url);out.append((rank,url,label))
 return sorted(out,key=lambda x:x[0])
def scenery(h,page,agency=False):
 out=[];seen=set()
 for _,url,label in photo_candidates(h,page,agency)[:16]:
  pic=asset(url,page)
  if not pic or pic['file'] in seen:continue
  seen.add(pic['file']);out.append({'label':label,'photo':pic,'kind':'agency-reference' if agency else 'operator'})
  if len(out)>=8:break
 return out
def agency_days(h,v):
 # Newayer's own published route rhythm, labelled as a reference, not an official daily guarantee.
 total=(datetime.date.fromisoformat(v['end'])-datetime.date.fromisoformat(v['start'])).days+1
 result={}
 for node in h.xpath('//h4'):
  title=clean(node.text_content())
  if not title or len(title)>110:continue
  for parent in [node.getparent(),node.getparent().getparent()]:
   if parent is None:continue
   t=clean(parent.text_content())
   m=re.search(r'\bDAY\s*(\d+)\s*(\d{1,2})月(\d{1,2})日',t,re.I)
   if not m or len(re.findall(r'\bDAY\s*\d+',t,re.I))!=1:continue
   a=int(m.group(1))
   if not 1<=a<=total:continue
   d=datetime.date.fromisoformat(v['start'])+datetime.timedelta(days=a-1)
   if (d.month,d.day)!=(int(m.group(2)),int(m.group(3))):continue
   result[a]={'startDay':a,'endDay':a,'summary':title};break
 rows=list(result.values())
 return sorted(rows,key=lambda x:x['startDay']) if valid_days(rows,v) else []
def numbered_days(h,v):
 # Headings with complete consecutive day coverage, including ranges. Do not fabricate missing days.
 total=(datetime.date.fromisoformat(v['end'])-datetime.date.fromisoformat(v['start'])).days+1
 rx=re.compile(r'^(?:Days?\s*|第\s*)(\d+)\s*(?:天|日)?\s*(?:[-–—至~～]\s*(?:Day\s*|第\s*)?(\d+)\s*(?:天|日)?)?\s*(?:天|日)?\s*(.*)',re.I)
 rows={}
 for node in h.xpath('//h1|//h2|//h3|//h4|//h5|//strong|//span|//div'):
  if len(node)>3:continue
  heading=clean(node.text_content())
  if len(heading)>150:continue
  m=rx.match(heading)
  if not m:continue
  a=int(m.group(1));b=int(m.group(2) or a)
  if not 1<=a<=b<=total:continue
  title=re.sub(r'^\([^)]*\)\s*','',m.group(3)).strip(' :：|·-')
  if not title:
   sibling=node.getnext()
   if sibling is not None:
    title=clean(sibling.text_content()).strip(' :：|·-')
  if not title or len(title)>120 or rx.match(title):continue
  rows.setdefault(a,{'startDay':a,'endDay':b,'summary':title})
 result=list(rows.values())
 return sorted(result,key=lambda x:x['startDay']) if valid_days(result,v) else []
def operator_page(v):
 if v['provider']=='oceanwide' or (v['provider'].startswith('poseidon') and 'poseidonexpeditions.com/' in v['source']):return v['source']
 if v['ship']=='seaventure':
  m=re.search(r'-voyage-(\d+)(?:/|$)',v['source'])
  if m:return 'https://www.66expeditions.com/routeDetails?cruiseId=8&lang=zh&voyageId='+m.group(1)
 # Explicit official route families, not date-specific claims. Dates and ship must be verified.
 slug=v['source']
 if '/trips/quark-' in slug:
  for k in ['antarctic-explorer-discovering-the-7th-continent','antarctic-express-cruise-south-fly-north','antarctic-express-fly-south-cruise-north','antarctic-express-fly-the-drake']:
   if k in slug:return 'https://www.quarkexpeditions.com/expeditions/'+k
 if '/trips/aurora-' in slug:
  for k,p in [('antarctica-complete','antarctica-complete'),('across-the-antarctic-circle','antarctic-circle'),('spirit-of-antarctica','spirit-of-antarctica'),('antarctic-peninsula-fly-the-drake','antarctic-peninsula-fly')]:
   if k in slug:return 'https://www.aurora-expeditions.com/expedition/'+p
 # Official destination galleries are references, never proof of a particular sailing's itinerary.
 if '/trips/a21-' in slug:
  if '穿圈' in v['title']:return 'https://www.antarctica21.com/our-expeditions/polar-circle-air-cruise'
  if '双飞' in v['title']:return 'https://www.antarctica21.com/our-expeditions/classic-antarctica-air-cruise'
  return 'https://www.antarctica21.com/our-expeditions/antarctica-south-georgia-air-cruise'
 if '/trips/swan-' in slug:return 'https://www.swanhellenic.com/destinations/antarctic'
 if '/trips/silversea-' in slug:return 'https://www.silversea.com/destinations/antarctica-cruise.html'
 if '/trips/seabourn-' in slug:return 'https://www.seabourn.com/en/us/cruise-destinations/antarctica'
 if '/trips/atlas-' in slug:return 'https://atlasoceanvoyages.com/news/atlas-ocean-voyages-announces-new-2026-2027-antarctic-expeditions'
 return None
def merge_gallery(old,new):
 result=[];seen=set()
 for x in new+old:
  f=x.get('photo',{}).get('file')
  if f and f not in seen:seen.add(f);result.append(x)
 return result[:8]
def voyage(v):
 k=v['id']; old=M['voyages'].get(k,{})
 if old.get('source',v['source'])!=v['source']:old={}
 r={**old,'source':v['source'],'attempted':NOW}
 page=operator_page(v)
 try:
  if page:
   h=dom(page);title=h.xpath('string(//title)')
   exact=(k.lower() in title.lower()) if v['provider']=='oceanwide' else exact_dates(h,v)
   ship=next(s for s in D['ships'] if s['id']==v['ship'])
   if not v['provider']=='oceanwide' and not v['provider'].startswith('poseidon'):
    exact=exact and (norm(ship['name']) in norm(h.text_content()) or ship.get('cn','?') in h.text_content())
   # Shared operator route images are usable as labelled references, never as an exact departure.
   generic=v['provider']=='newayer' and v['ship']!='seaventure'
   if generic:exact=False
   if exact:
    photos=scenery(h,page)
    if photos:r['gallery']=merge_gallery(r.get('gallery',[]),photos)
    if exact:
     r['officialPage']=page;r['checked']=NOW
     if v['provider']=='oceanwide':
      r.update(details(h,v));ims=h.xpath('//*[@id="modal-itinerary-map"]//img')
      if ims:
       pic=asset(imgurl(ims[0],page),page)
       if pic:r['map']=pic
      if details(h,v).get('itinerary'):r['itineraryKind']='operator'
     else:
      rows=numbered_days(h,v)
      if rows:r.update(itinerary=rows,itineraryKind='operator',itinerarySource=page)
 except Exception as ex:print('OPERATOR',k,str(ex)[:90],flush=True)
 # All agent-catalog voyages have their own matching public product pages; use only verified dates and label references.
 if v['provider']=='newayer' and (len([g for g in r.get('gallery',[]) if g.get('kind')!='destination-reference'])<4 or not r.get('itinerary') or r.get('itineraryKind')=='operator-route-reference'):
  try:
   h=dom(v['source'])
   if exact_dates(h,v):
    if not r.get('itinerary') or r.get('itineraryKind')=='operator-route-reference':
     rows=agency_days(h,v)
     if rows:r.update(itinerary=rows,itineraryKind='agency-reference',itinerarySource=v['source'])
    r['checked']=NOW
  except Exception as ex:print('AGENCY',k,str(ex)[:90],flush=True)
 # Retain only images tied to the exact operator page, even after a temporary fetch failure.
 allowed={r.get('officialPage')}
 if v['provider']!='newayer':allowed.add(v['source'])
 allowed.discard(None)
 r['gallery']=[g for g in r.get('gallery',[]) if g.get('photo',{}).get('page') in allowed and g.get('kind','operator')=='operator' and not re.search(r'参考|reference',g.get('label',''),re.I)]
 r.pop('cover',None)
 ship_photo=M['ships'].get(v['ship'],{}).get('photo')
 if ship_photo:r['cover']=ship_photo
 print('VOYAGE',k,'photos',len(r.get('gallery',[])),'days',len(r.get('itinerary',[])),r.get('itineraryKind',''),flush=True)
 return k,r
def responsive_media():
 # Store each real pixel size once, shared across all voyages. No upscaling.
 groups={}
 def visit(x):
  if isinstance(x,dict):
   if all(k in x for k in ('file','source','page')):
    groups.setdefault(x['file'],[]).append(x)
   else:
    for value in x.values():visit(value)
  elif isinstance(x,list):
   for value in x:visit(value)
 visit(M.get('ships',{}));visit(M.get('voyages',{}))
 def variants(item):
  file,refs=item
  try:
   p=Path(file)
   if not p.exists():return 0
   with Image.open(p) as img:
    w,h=img.size;out=[]
    if w>=480:
     for target in (320,640,1200):
      if w<=target*1.15:continue
      new=p.with_name(p.stem+'-'+str(target)+'.webp')
      if not new.exists():
       small=img.convert('RGB');small.thumbnail((target,round(h*target/w)),Image.Resampling.LANCZOS)
       small.save(new,format='WEBP',quality=86,method=4)
      out.append({'file':str(new),'width':target})
    for ref in refs:ref.update(width=w,height=h,variants=out)
    return len(out)
  except Exception as e:print('RESPONSIVE_RETAINED',file,str(e)[:80],flush=True);return 0
 with concurrent.futures.ThreadPoolExecutor(max_workers=3) as ex:
  n=sum(ex.map(variants,groups.items()))
 print('RESPONSIVE',n,'optimized variants across',len(groups),'original images',flush=True)
def main():
 upgrade_existing_images()
 with concurrent.futures.ThreadPoolExecutor(max_workers=5) as ex:
  for k,r in ex.map(ship_with_fallback,D['ships']):
   if r:M['ships'][k]=r
 vs=[v for v in D['voyages'] if v.get('listed')!=False and not v.get('duplicateOf') and v['start']>=datetime.date.today().isoformat()]
 # All providers compete on missing content and oldest attempts. Uncollected voyages first.
 vs.sort(key=lambda v:(bool(M['voyages'].get(v['id'],{}).get('itinerary') or v.get('itinerary')),len(M['voyages'].get(v['id'],{}).get('gallery',[]))>=4,bool(M['ships'].get(v['ship'],{}).get('photo')),M['voyages'].get(v['id'],{}).get('attempted',''),v['start']))
 limit=int(os.environ.get('OFFBEAT_MEDIA_BATCH','56'))
 with concurrent.futures.ThreadPoolExecutor(max_workers=5) as ex:
  for k,r in ex.map(voyage,vs[:limit]):
   if r:M['voyages'][k]=r
 # Coverage audit records actual exact and reference material separately.
 audit={'active':len(vs),'cover':0,'gallery4':0,'itinerary':0,'officialItinerary':0,'agencyItinerary':0,'missing':[]}
 for v in vs:
  r=M['voyages'].get(v['id'],{});s=M['ships'].get(v['ship'],{})
  photos=r.get('gallery',[]);rows=r.get('itinerary',[]) or v.get('itinerary',[])
  has=valid_days(rows,v)
  cover=bool(photos or s.get('photo'));gallery=len(photos)>=4
  audit['cover']+=cover;audit['gallery4']+=gallery;audit['itinerary']+=has
  if has:
   key='agencyItinerary' if r.get('itineraryKind')=='agency-reference' else 'referenceItinerary' if r.get('itineraryKind')=='operator-route-reference' else 'officialItinerary'
   audit[key]=audit.get(key,0)+1
  if not all([cover,gallery,has]):audit['missing'].append({'id':v['id'],'ship':v['ship'],'provider':v['provider'],'cover':cover,'photos':len(photos),'itinerary':has})
 M['coverage']=audit
 responsive_media()
 print('COVERAGE',json.dumps({k:v for k,v in audit.items() if k!='missing'}),flush=True)
 FILE.write_text(json.dumps(M,ensure_ascii=False,indent=2)+'\n')
 Path('offbeat-media.js').write_text('window.OFFBEAT_MEDIA = '+json.dumps(M,ensure_ascii=False)+';\n')
if __name__=='__main__':main()
