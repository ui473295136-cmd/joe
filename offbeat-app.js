(()=>{'use strict';
const D=window.OFFBEAT_DATA,G=window.OffbeatGroups,M=window.OffbeatMoney,$=id=>document.getElementById(id);
const S=new Map(D.ships.map(s=>[s.id,s])),V=new Map(D.voyages.map(v=>[v.id,v])),R=new Map(D.regions),nf=new Intl.NumberFormat('en-US');
const days=v=>Math.round((Date.parse(v.end)-Date.parse(v.start))/86400000)+1;
let currency='CNY';try{if(localStorage.getItem('offbeat.currency')==='USD')currency='USD';}catch{}
const price=v=>M.format(v.price,v.currency||'USD',currency),converted=v=>M.convert(v.price,v.currency||'USD','USD')??Infinity;
function currencyControl(){const wrap=e('div',undefined,'currency-control'),toggle=e('div',undefined,'currency-switch');for(const [code,label] of [['USD','$'],['CNY','¥']]){const b=button(label,code===currency?'active':'',()=>{if(currency===code)return;currency=code;try{localStorage.setItem('offbeat.currency',code);}catch{}document.dispatchEvent(new CustomEvent('offbeat-currency'));});b.setAttribute('aria-label',code==='USD'?'美元':'人民币');b.setAttribute('aria-pressed',String(currency===code));toggle.append(b);}wrap.append(toggle,e('small','1美元 ≈ '+M.convert(1,'USD','CNY').toFixed(2)+'元 · '+M.fx.date.slice(5)+'参考汇率','fx-caption'));return wrap;}
document.addEventListener('offbeat-currency',()=>{if(!$('homeContent').hidden)render();});

const e=(tag,t,cls)=>{const n=document.createElement(tag);if(t!==undefined)n.textContent=t;if(cls)n.className=cls;return n;};
function button(t,cls,fn){const b=e('button',t,cls);b.type='button';b.onclick=fn;return b;}
function link(t,url){return e('p','资料来源：'+(String(url).includes('oceanwide-expeditions.com')?'Oceanwide Expeditions':String(url).includes('poseidonexpeditions.com')?'Poseidon Expeditions':String(url).includes('newayer.com')?'船客公开目录':'船司公开资料'),'company');}
function load(k){try{const a=JSON.parse(localStorage.getItem(k)||'[]');return new Set(Array.isArray(a)?a.filter(x=>V.has(x)):[]);}catch{return new Set();}}
let fav=load('offbeat.favorites.v1'),compare=load('offbeat.compare.v1'),region='all',onlyFav=false,shipFilter='',toastTimer;const expanded=new Set();let page=0;const PAGE_SIZE=10;
const modal=$('modal'),body=$('dialogBody');
function toast(t){$('toast').textContent=t;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,3000);}
function open(title){$('dialogTitle').textContent=title;body.replaceChildren();if(!modal.open)modal.showModal();modal.scrollTop=0;}
$('closeModal').onclick=()=>modal.close();
modal.addEventListener('click',ev=>{if(ev.target===modal){const r=modal.getBoundingClientRect();if(ev.clientX<r.left||ev.clientX>r.right||ev.clientY<r.top||ev.clientY>r.bottom)modal.close();}});
function store(){try{localStorage.setItem('offbeat.favorites.v1',JSON.stringify([...fav]));}catch{toast('浏览器存储不可用，本次收藏仅在当前页面保存。');}}
function opt(parent,value,label){const x=e('option',label);x.value=value;parent.append(x);}
for(const m of [...new Set(D.voyages.map(v=>v.start.slice(0,7)))].sort())opt($('month'),m,m.replace('-','年')+'月');
for(const c of [...new Set(D.ships.map(s=>s.company))].sort())opt($('company'),c,c);
$('statVoyages').textContent=D.voyages.filter(v=>v.listed!==false&&!v.duplicateOf&&v.start>=new Date().toISOString().slice(0,10)).length;$('statShips').textContent=D.ships.length;$('statRegions').textContent=new Set(D.voyages.map(v=>v.region)).size;$('dataDate').textContent='免费查询 · 微信咨询';
function regions(){const h=$('regions');const old=h.scrollLeft;h.replaceChildren();for(const [key,label] of D.regions){const b=button(label,'region'+(region===key?' active':''),()=>{region=key;shipFilter='';page=0;render();});b.setAttribute('aria-pressed',String(region===key));h.append(b);}h.scrollLeft=old;const active=h.querySelector('.active');if(active){const box=active.getBoundingClientRect(),area=h.getBoundingClientRect();if(box.right>area.right||box.left<area.left)h.scrollLeft+=box.left-area.left-12}}
function voyageMedia(v){const m=window.OFFBEAT_MEDIA?.voyages?.[v.id];return m&&(m.source||m.map?.page||v.source)===v.source?m:{};}
function displayPhotoLabel(label){return String(label).replace(/\s*·\s*目的地参考（[^）]*）/g,' · 目的地参考').replace(/船客官网\s*·\s*航线参考/g,'航线参考').replace(/船司目的地参考/g,'目的地参考').replace(/船司航线参考/g,'航线参考');}
function voyagePictures(v){const m=voyageMedia(v),s=window.OFFBEAT_MEDIA?.ships?.[v.ship],exact=(m.gallery||[]).map(x=>({photo:x.photo||x,label:displayPhotoLabel(x.label||'航线风光')}));let fallback=[];if(exact.length<4){const related=D.voyages.filter(x=>x.id!==v.id&&x.ship===v.ship&&x.provider===v.provider&&G.key(x)===G.key(v)&&voyageMedia(x).gallery?.length);fallback=related.flatMap(other=>voyageMedia(other).gallery.slice(0,5).map(x=>({photo:x.photo||x,label:displayPhotoLabel(x.label||'航线风光')+' · 同航线参考'})));}const items=[...(s?.photo?[{photo:s.photo,label:'邮轮实拍'}]:[]),...exact,...fallback],seen=new Set();return items.filter(x=>x.photo?.file&&!seen.has(x.photo.file)&&seen.add(x.photo.file)).slice(0,9);}
function prepareImage(img,pic,sizes='100vw',eager=false){img.classList.add('photo-pending');img.addEventListener('error',ev=>{if(img.srcset){ev.stopImmediatePropagation();img.removeAttribute('srcset');img.src=pic.file}},{once:true});img.decoding='async';img.loading=eager?'eager':'lazy';if(eager)img.fetchPriority='high';const variants=(pic.variants||[]).filter(x=>x.file&&x.width);const srcset=[...variants,...(pic.width?[{file:pic.file,width:pic.width}]:[])];if(srcset.length>1){img.srcset=srcset.map(x=>x.file+' '+x.width+'w').join(', ');img.sizes=sizes;}img.addEventListener('load',()=>{img.classList.remove('photo-pending');img.classList.add('photo-ready');},{once:true});img.src=pic.file;if(img.complete&&img.naturalWidth)img.classList.remove('photo-pending');return img;}
function mediaImage(pic,label,cls,fallback){if(!pic?.file)return e('div',fallback||label,'photo-unavailable');const img=e('img',undefined,cls);prepareImage(img,pic,'(max-width: 620px) 130px, 240px');img.alt=label;img.onerror=()=>img.replaceWith(e('div',fallback||'图片暂未提供','photo-unavailable'));return img;}
function voyageCover(v,s){const x=voyagePictures(v)[0];return x?mediaImage(x.photo,x.label,'ship-photo','航次照片暂未提供'):e('div',s.cn||s.name,'photo-unavailable');}
function shipPhoto(s){const pic=window.OFFBEAT_MEDIA?.ships?.[s.id]?.photo;if(!pic)return e("div",s.name,"photo-unavailable");const i=e("img",undefined,"ship-photo");prepareImage(i,pic,'(max-width: 620px) 120px, 220px');i.alt=s.name;i.onerror=()=>i.replaceWith(e("div",s.name,"photo-unavailable"));return i;}
function shipSVG(){const d=e('div');d.innerHTML='<svg viewBox="0 0 220 70" aria-hidden="true"><path d="M12 57H208L188 68H39Z" fill="#385866"/><path d="M22 56H198L181 45H43Z" fill="#607e86"/><path d="M57 44V26H151V44M80 26V16H127V26M103 16V5" stroke="#385866" stroke-width="3" fill="#d5dfd7"/><path d="M64 34H145M87 21H121" stroke="#385866" stroke-width="3" stroke-dasharray="6 4"/><path d="M5 69H215" stroke="#a8c0bf" stroke-width="2"/></svg>';return d.firstChild;}
function cover(v){const c=e('div',undefined,'cover '+v.region);const d=e('div');
const art={
antarctica:'<path d="M0 124L55 71 79 93 132 21 172 68 201 45 254 93 300 53 360 124Z" fill="#f0f7f1"/><path d="M0 127L80 99 132 21 145 81 169 70 226 124Z" fill="#84aab7" opacity=".75"/><path d="M0 129Q150 113 360 128V160H0Z" fill="#557f91"/><path d="M196 131L226 112 250 130 230 136Z" fill="#dbeceb"/>',
arctic:'<path d="M0 110L38 90 94 25 141 83 190 37 231 87 283 15 360 105V160H0Z" fill="#8aa4ad"/><path d="M55 69L94 25 131 70 102 56 92 68 81 54Z M253 49L283 15 315 56 291 43 278 50Z" fill="#f3f7f0"/><path d="M0 115Q160 101 360 115V160H0Z" fill="#547b8a"/><path d="M10 137L88 130 120 144 57 149Z M209 130L263 117 309 135 270 144Z" fill="#dce9e6"/>',
atlantic:'<path d="M0 128L46 74 99 65 146 104 194 31 246 46 280 90 360 68V160H0Z" fill="#6a8876"/><path d="M194 31L246 46 280 90 360 68 360 128 238 137 212 100Z" fill="#435e5b"/><path d="M0 126L119 114 176 140 360 128V160H0Z" fill="#688e9a"/><path d="M217 55L219 105" stroke="#e9f1d9" stroke-width="3"/>'};
d.innerHTML='<svg viewBox="0 0 360 160" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><g fill="none" stroke="#fff" opacity=".3"><ellipse cx="278" cy="30" rx="94" ry="65"/><ellipse cx="278" cy="30" rx="116" ry="81"/><ellipse cx="278" cy="30" rx="138" ry="97"/></g>'+ (art[v.region]||art.atlantic)+'</svg>';c.append(d.firstChild,e('span',R.get(v.region)||v.region,'cover-label'));
const b=button(fav.has(v.id)?'♥':'♡','fav'+(fav.has(v.id)?' on':''),()=>{if(fav.has(v.id))fav.delete(v.id);else{fav.add(v.id);window.OffbeatV2?.track('favorite',v.id);}store();render();});b.setAttribute('aria-label',(fav.has(v.id)?'取消收藏 ':'收藏 ')+v.title);c.append(b);return c;}
function saveCompare(){try{localStorage.setItem('offbeat.compare.v1',JSON.stringify([...compare]));}catch{}}
function selected(v){window.OffbeatV2?.track('compare',v.id);if(compare.has(v.id))compare.delete(v.id);else{if(compare.size>=3){toast('每次最多对比3个航次。');return;}compare.add(v.id);}saveCompare();if(!$('homeContent').hidden)render();else updateCompareBar();document.dispatchEvent(new CustomEvent('offbeat-selection'));}
function toggleFavorite(v){const added=!fav.has(v.id);if(added){fav.add(v.id);window.OffbeatV2?.track('favorite',v.id);}else fav.delete(v.id);store();if(!$('homeContent').hidden)render();toast(added?'已收藏航次':'已取消收藏');document.dispatchEvent(new CustomEvent('offbeat-selection'));}
function favoriteButton(v,cls='outline'){const b=button('',cls,()=>toggleFavorite(v));const update=()=>{const on=fav.has(v.id);b.textContent=on?'♥ 已收藏':'♡ 收藏航次';b.setAttribute('aria-pressed',String(on));};update();return b;}
function updateCompareBar(){$('comparebar').hidden=!compare.size||$('homeContent').hidden;$('comparetext').textContent='已选 '+compare.size+' / 3 个航次';$('showCompare').disabled=compare.size<2;}
function voyageLink(v){const a=e('a','查看详情','primary');a.href='index.html?voyage='+encodeURIComponent(v.id);return a;}
const SHIP_TAGS={"hondius":["7层私人阳台舱","公共观景厅"],"plancius":["108客小船","大窗观景厅","Basecamp活动航次"],"ortelius":["部分航次直升机体验","雪丘岛航次"],"sea-spirit":["全套房","船上电梯"],"rembrandt":["33客帆船","冲锋舟登陆"],"le-commandant-charcot":["PC2级破冰船","深海冰区航行"],"seaventure":["地道中餐","中文广播及通知","硬核探险","专业极地探险队"],"sylvia-earle":["玻璃观景厅","科学中心","公民科学活动"],"ultramarine":["两架直升机","20艘冲锋舟"],"world-voyager":["玻璃穹顶观景厅","有阳台舱"],"silver-wind":["全套房","管家服务","全景休息厅"],"douglas-mawson":["独立单人舱"],"silver-cloud":["摄影工作室","有阳台套房"],"sh-minerva":["PC5冰级","152客小船"],"world-traveller":["下沉式观景窗","有私人露台舱"],"ocean-explorer":["138客小船","7间单人套房"],"sh-diana":["192客","桑拿健身设施"],"le-lyrial":["有私人阳台舱","部分舱房仅有窗"],"l-austral":["部分客舱可连通"],"seabourn-venture":["全阳台套房","配备潜水艇"],"seabourn-pursuit":["全阳台套房","观景厅直通露台"],"sh-vega":["152客小船","全景观景厅","露天按摩浴池"],"le-boreal":["部分客舱可连通"],"le-soleal":["有阳台舱"],"greg-mortimer":["液压观景平台"],"world-navigator":["临水观景甲板","加热观景座椅"],"magellan-explorer":["南极飞船航次","飞船航次最多88客"],"magellan-discoverer":["最多88客","全私人阳台","单人阳台舱"]};
function shipTags(s){const row=e('div',undefined,'tags ship-tags');const list=SHIP_TAGS[s.id]||[];for(const t of list)row.append(e('span',t,'tag'));return row;}
function card(g){const ship=S.get(g.ship),vs=g.departures,c=e('article',undefined,'card group-card');c.dataset.group=g.key;if(vs.every(soldOut))c.classList.add('all-sold-out');const head=e('div',undefined,'group-head'),art=e('div',undefined,'group-art');art.append(voyageCover(vs[0],ship));const label=e('div',undefined,'group-label');label.append(e('span',ship.company+(ship.cn&&ship.cn!==ship.name?' / '+ship.name:''),'company'),e('h3',(ship.cn||ship.name)+' · '+g.title),e('small',vs.length+' 个出发日期','company'));head.append(art,label);c.append(head);
const dep=e('div',undefined,'departure-list'),isExpanded=expanded.has(g.key),visible=isExpanded?vs:vs.slice(0,1);
for(const v of visible){const row=e('div',undefined,'departure-row');row.dataset.id=v.id;const sold=soldOut(v);if(sold){row.classList.add('is-sold-out');row.dataset.availability='sold-out';}const left=e('div',undefined,'departure-info');left.append(e('strong',v.start+' — '+v.end,'departure-date'),e('small',days(v)+'天'+(v.ports&&!/待核实|待确认/.test(v.ports)?' · '+v.ports:''),'company'));const tags=e('div',undefined,'tags');tags.append(stockLabel(v));G.badges(v).forEach(x=>tags.append(e('span',x,'tag')));if(tags.childNodes.length)left.append(tags);const right=e('div',undefined,'departure-price');const detailLink=voyageLink(v);if(sold){detailLink.classList.add('sold-out-link');right.append(e('strong','售罄','sold-out-label'),detailLink);}else{const save=savings(v);if(save)right.append(save);right.append(e('strong',price(v)),e('small',v.price===null?'':'/人起','company'),detailLink);}const actions=e('div',undefined,'departure-tools');const fb=button(fav.has(v.id)?'♥':'♡','mini-fav'+(fav.has(v.id)?' on':''),()=>toggleFavorite(v));fb.setAttribute('aria-label','收藏 '+v.start+' '+g.title);fb.setAttribute('aria-pressed',String(fav.has(v.id)));actions.append(fb,button(compare.has(v.id)?'已对比':'+ 对比','mini-compare comparebtn',()=>selected(v)));row.append(left,right,actions);dep.append(row);}c.append(dep);
if(vs.length>1){const toggle=button(isExpanded?'收起出发日期':'查看全部 '+vs.length+' 个出发日期','expand-dates',()=>{if(isExpanded)expanded.delete(g.key);else expanded.add(g.key);render();const updated=[...$('cards').children].find(n=>n.dataset.group===g.key);const next=updated?.querySelector('.expand-dates');next?.focus({preventScroll:true});if(isExpanded&&updated&&updated.getBoundingClientRect().bottom<100)updated.scrollIntoView({block:'start'});});toggle.setAttribute('aria-expanded',String(isExpanded));c.append(toggle);}return c;}
function advancedMatch(v){const c=$('cabin').value,l=$('language').value,from=$('fromDate').value,to=$('toDate').value;return (!c||(v.cabins||[]).some(x=>x.name===c))&&(!l||(l==='cn'?v.language.includes('CN'):v.language.includes('英语')||v.language.includes('EN')))&&(!from||v.start>=from)&&(!to||v.start<=to);}
for(const [id,items] of [['cabin',D.voyages.flatMap(v=>(v.cabins||[]).map(c=>c.name))]])for(const x of [...new Set(items)].sort())opt($(id),x,x);

let filters={},draft={},draftSort='date',clearCalendarOnApply=false;
const filterRoot=$('homeFilters'),filterToggle=$('filterToggle');
const liveVoyages=D.voyages.filter(v=>v.listed!==false&&!v.duplicateOf&&v.start>=new Date().toISOString().slice(0,10));
const unique=a=>[...new Set(a.filter(Boolean))];
const known=x=>x&&!/待核实|待确认|未知/.test(x);
const fresh=c=>c.fetchedAt&&Date.now()-Date.parse(c.fetchedAt)>=0&&Date.now()-Date.parse(c.fetchedAt)<3*3600000;
const soldOut=v=>/售罄|sold\s*out|fully\s*booked/i.test(String(v.availability||v.status||''))||v.soldOut===true;
const bookable=v=>!soldOut(v)&&(v.cabins||[]).some(c=>fresh(c)&&/^[1-9]\d*(?:间舱|个[男女]性拼房床位)/.test(c.status||''));
function inventory(v){if(soldOut(v))return {label:'售罄',kind:'sold'};if(bookable(v))return {label:'有余位',kind:'available'};if((v.cabins||[]).some(c=>fresh(c)&&/候补|waitlist/i.test(c.status||'')))return {label:'有候补舱',kind:'waitlist'};return {label:'余位待确认',kind:'unknown'};}
function stockLabel(v){const x=inventory(v);return e('span',x.label,'stock-label stock-'+x.kind);}
function discount(v){if(soldOut(v)||!Number.isFinite(v.price)||v.price<=0)return null;const direct=Number.isFinite(v.originalPrice)&&v.originalPrice>v.price?v.originalPrice:null;const matches=(v.cabins||[]).filter(c=>c.price===v.price&&Number.isFinite(c.originalPrice)&&c.originalPrice>c.price);const old=direct??(matches.length?Math.min(...matches.map(c=>c.originalPrice)):null);return old?{old,save:old-v.price}:null;}
function savings(v){const d=discount(v);if(!d)return null;const row=e('div',undefined,'fare-savings');row.append(e('s',price({price:d.old,currency:v.currency}),'fare-original'),e('span','省 '+price({price:d.save,currency:v.currency}),'fare-discount'));return row;}
const routeRange=v=>{
 const t=[v.title,v.originalTitle,...(v.tags||[])].join(' '),circ=/南极圈|穿圈|antarctic circle|polar circle/i.test(t),f=/福克兰|Falkland|三岛/i.test(t),g=/南乔治亚|South Georgia|双岛|三岛/i.test(t);
 if(v.region!=='antarctica')return G.routeName(v);
 if(/罗斯海|Ross Sea/i.test(t))return '罗斯海';
 if(/威德尔|Weddell/i.test(t))return '威德尔海'+(circ?'＋极圈':'');
 if(/半环南极|semi.circumnavigation/i.test(t))return '半环南极';
 if(f&&g)return '三岛'+(circ?'＋极圈':'');
 if(g)return '半岛＋南乔治亚'+(circ?'＋极圈':'');
 if(f)return '半岛＋福克兰'+(circ?'＋极圈':'');
 if(/南极|Antarct/i.test(t))return '南极半岛'+(circ?'＋极圈':'');
 return G.routeName(v);
};
const transport=v=>G.flight(v)||(/海上航行|船去船回/.test(v.transport||'')?'船去船回':'');
const holidays=v=>{const names=[];for(let y=Number(v.start.slice(0,4));y<=Number(v.end.slice(0,4));y++){for(const [n,md] of [['元旦','01-01'],['情人节','02-14'],['圣诞节','12-25']]){const d=y+'-'+md;if(v.start<=d&&d<=v.end)names.push(n);}const spring={2026:'02-17',2027:'02-06',2028:'01-26',2029:'02-13',2030:'02-03'}[y];if(spring&&v.start<=y+'-'+spring&&y+'-'+spring<=v.end)names.push('春节');}return names;};
const balcony=v=>{const cs=v.cabins||[],cat=window.OFFBEAT_MEDIA?.ships?.[v.ship]?.catalog||[];return [...cs,...cat].some(c=>/阳台|balcony|veranda/i.test([c.name,c.en,...(c.features||[])].join(' ')))?['有阳台房']:[];};
const occupancy=v=>{const cs=[...(v.cabins||[]),...(window.OFFBEAT_MEDIA?.ships?.[v.ship]?.catalog||[])];const n=Math.max(0,...cs.map(c=>Number(c.occupancy||c.capacity)||0));return [...(n>=3?['3人']:[]),...(n>=4?['4人及以上']:[])];};
const specs=[
 ['available','余位',v=>[...(bookable(v)?['仅看可订']:[]),inventory(v).label]],
 ['tags','航次标签',v=>unique(G.badges(v).filter(x=>!['飞去飞回','飞去船回','船去飞回','飞船组合'].includes(x)))],
 ['month','出发月份',v=>[v.start.slice(0,7)]],
 ['route','航线范围',v=>[routeRange(v)]],
 ['fleet','船司 / 船',v=>['company:'+S.get(v.ship).company,'ship:'+v.ship]],
 ['duration','天数',v=>[days(v)<=10?'10天及以内':days(v)<=15?'11–15天':days(v)<=20?'16–20天':'21天及以上']],
 ['holiday','节假日',holidays],
 ['size','船型',v=>{const n=Number(S.get(v.ship).capacity);return n>0?[n<120?'小型 · 120人以下':n<=200?'中型 · 120–200人':'大型 · 200人以上']:[];}],
 ['transport','进出方式',v=>transport(v)?[transport(v)]:[]],
 ['balcony','阳台房',balcony],
 ['occupancy','房间可住人数',occupancy],
 ['activity','活动',v=>(v.activities||[]).map(x=>x.name||x)],
 ['port','出发港口',v=>known(v.ports)?[v.ports.split('→')[0].trim()]:[]]
];
const rows=new Map(liveVoyages.map(v=>[v.id,Object.fromEntries(specs.map(([k,t,f])=>[k,unique(f(v))]))]));
function facetMatch(v,state,skip){const r=rows.get(v.id);if(!r)return false;return Object.entries(state).every(([k,vals])=>k===skip||!vals.length||vals.some(x=>r[k]?.includes(x)));}
function compareVoyages(a,b){const order=$('sort').value,pa=converted(a),pb=converted(b);if(order==='price'||order==='price-desc'){if(soldOut(a)!==soldOut(b))return soldOut(a)?1:-1;if(Number.isFinite(pa)!==Number.isFinite(pb))return Number.isFinite(pa)?-1:1;if(Number.isFinite(pa)&&pa!==pb)return order==='price'?pa-pb:pb-pa;}if(order==='days'&&days(a)!==days(b))return days(a)-days(b);return a.start.localeCompare(b.start)||a.end.localeCompare(b.end)||a.id.localeCompare(b.id);}
function scoped(){return liveVoyages.filter(v=>(clearCalendarOnApply||(!$('fromDate').value||v.start>=$('fromDate').value)&&(!$('toDate').value||v.start<=$('toDate').value))&&(region==='all'||v.region===region)&&(!onlyFav||fav.has(v.id))&&(!shipFilter||shipFilter===v.ship));}
function updateFilterBadge(){if(!filterToggle)return;const n=Object.values(filters).reduce((a,b)=>a+b.length,0);filterToggle.textContent=n?'筛选 · '+n:'筛选';}
function setupFilters(){
 if(!filterRoot||!filterToggle)return;
 const d=e('dialog',undefined,'filter-dialog');d.id='facetDialog';d.setAttribute('aria-label','筛选航次');
 const head=e('div',undefined,'facet-head'),close=button('×','facet-close',()=>d.close());close.setAttribute('aria-label','关闭筛选');head.append(close,e('strong','筛选航次'),e('span'));
 const scroll=e('div',undefined,'facet-scroll');const content=e('div');
 const sort=e('select');sort.setAttribute('aria-label','价格排序');for(const [v,t] of [['date','出发日期'],['price','价格从低到高'],['price-desc','价格从高到低'],['days','天数从短到长']])opt(sort,v,t);
 const sr=e('div',undefined,'facet-sort');sr.append(e('strong','排序方式'),sort);scroll.append(sr,content);
 const foot=e('div',undefined,'facet-foot'),clear=button('全部清除','facet-clear',()=>{draft={};draftSort='date';clearCalendarOnApply=true;sort.value='date';draw();}),apply=button('显示航次','facet-apply',()=>{filters=JSON.parse(JSON.stringify(draft));$('sort').value=draftSort;for(const id of ['month','company','duration','cabin','language'])$(id).value='';if(clearCalendarOnApply){$('fromDate').value='';$('toDate').value='';}page=0;expanded.clear();render();d.close();$('voyages').scrollIntoView({block:'start'});});foot.append(clear,apply);d.append(head,scroll,foot);document.body.append(d);
 let expandedCompanies=new Set(),showAllCompanies=false;
 function draw(){const base=scoped(),universe=base,counted=base.filter(v=>facetMatch(v,draft));apply.textContent='显示 '+counted.length+' 个航次';content.replaceChildren();
 for(const [key,title] of specs){let values=unique(universe.flatMap(v=>rows.get(v.id)[key]||[]));if(key==='available'&&!values.length)values=['仅看可订'];if(!values.length)continue;
 const block=e('section',undefined,'facet-section');block.append(e('h3',title));const eligible=base.filter(v=>facetMatch(v,draft,key));const counts=new Map();for(const v of eligible)for(const x of rows.get(v.id)[key])counts.set(x,(counts.get(x)||0)+1);
 function chip(x,label=x){const active=(draft[key]||[]).includes(x),n=counts.get(x)||0;const b=button('', 'facet-chip'+(active?' active':''),()=>{let arr=draft[key]||[];if(arr.includes(x))arr=arr.filter(y=>y!==x);else arr=[...arr,x];if(key==='fleet'){if(x.startsWith('company:')){const co=x.slice(8);arr=arr.filter(y=>!y.startsWith('ship:')||S.get(y.slice(5))?.company!==co);}else{const co=S.get(x.slice(5))?.company;arr=arr.filter(y=>y!=='company:'+co);}}draft[key]=arr;draw();});b.append(e('span',label),e('small',String(n)));b.disabled=!active&&!n;b.setAttribute('aria-pressed',String(active));return b;}
 function chipRow(xs){const row=e('div',undefined,'facet-chips');for(const x of xs)row.append(chip(x));return row;}
 if(key==='month'){for(const y of unique(values.sort().map(x=>x.slice(0,4)))){block.append(e('p',y,'facet-year'));const row=e('div',undefined,'facet-chips');for(const x of values.filter(x=>x.startsWith(y)))row.append(chip(x,Number(x.slice(5))+'月'));block.append(row);}}
 else if(key==='fleet'){const companies=values.filter(x=>x.startsWith('company:')).sort((a,b)=>a.localeCompare(b));for(const co of (showAllCompanies?companies:companies.slice(0,6))){const row=e('div',undefined,'facet-company');const b=chip(co,co.slice(8));const more=button(expandedCompanies.has(co)?'−':'+','facet-expand',()=>{if(expandedCompanies.has(co))expandedCompanies.delete(co);else expandedCompanies.add(co);draw();});more.setAttribute('aria-label','展开或收起 '+co.slice(8)+' 船只');row.append(b,more);block.append(row);if(expandedCompanies.has(co)){const children=e('div',undefined,'facet-chips facet-ships');for(const x of values.filter(x=>x.startsWith('ship:')&&S.get(x.slice(5))?.company===co.slice(8))){const s=S.get(x.slice(5));children.append(chip(x,s.cn||s.name));}block.append(children);}}if(companies.length>6)block.append(button(showAllCompanies?'收起船司':'展开全部 '+companies.length+' 家船司','facet-clear',()=>{showAllCompanies=!showAllCompanies;draw();}));}
 else{if(key==='duration')values=['10天及以内','11–15天','16–20天','21天及以上'].filter(x=>values.includes(x));else if(key==='transport')values=['飞去船回','船去飞回','飞去飞回','船去船回','飞船组合','异地上下船'].filter(x=>values.includes(x));else values.sort((a,b)=>(counts.get(b)||0)-(counts.get(a)||0));block.append(chipRow(values));}
 if(key==='available')block.append(e('p','仅统计近期船司明确显示有余位的航次，未确认余位不计入。','facet-note'));if(key==='occupancy')block.append(e('p','按已知房型最大入住人数筛选，实际可住人数以船方确认为准。','facet-note'));if(key==='balcony')block.append(e('p','仅统计已有明确阳台房资料的船只。','facet-note'));content.append(block);
 }}
 filterToggle.onclick=()=>{clearCalendarOnApply=false;draft=JSON.parse(JSON.stringify(filters));draftSort=$('sort').value;sort.value=draftSort;draw();d.showModal();scroll.scrollTop=0;};
 sort.onchange=()=>{draftSort=sort.value;};d.addEventListener('close',()=>{document.body.classList.remove('facet-open');filterToggle.setAttribute('aria-expanded','false');});filterToggle.addEventListener('click',()=>{if(d.open){document.body.classList.add('facet-open');filterToggle.setAttribute('aria-expanded','true');}});
}
setupFilters();
function rememberSearch(){try{history.replaceState({...history.state,list:true},'');sessionStorage.setItem('offbeat.search.v1',JSON.stringify({filters,sort:$('sort').value,region,onlyFav,shipFilter,page,expanded:[...expanded],from:$('fromDate').value,to:$('toDate').value,scroll:window.scrollY}));}catch{}}
function restoreSearch(){if(!new URLSearchParams(location.search).has('back')&&!history.state?.list)return;try{const s=JSON.parse(sessionStorage.getItem('offbeat.search.v1')||'null');if(!s)return;filters=s.filters||{};$('sort').value=s.sort||'date';$('fromDate').value=s.from||'';$('toDate').value=s.to||'';region=R.has(s.region)?s.region:'all';onlyFav=!!s.onlyFav;shipFilter=S.has(s.shipFilter)?s.shipFilter:'';page=Math.max(0,Number(s.page)||0);for(const k of s.expanded||[])expanded.add(k);requestAnimationFrame(()=>window.scrollTo({top:s.scroll||0,behavior:'instant'}));}catch{}}

function getFiltered(){const m=$('month').value,c=$('company').value,d=$('duration').value;
const list=D.voyages.filter(v=>{if(v.listed===false||v.duplicateOf||v.start<new Date().toISOString().slice(0,10))return false;const s=S.get(v.ship),n=days(v);return facetMatch(v,filters)&&advancedMatch(v)&&(region==='all'||region===v.region)&&(!onlyFav||fav.has(v.id))&&(!shipFilter||shipFilter===v.ship)&&(!m||v.start.startsWith(m))&&(!c||s.company===c)&&(!d||(d==='short'?n<=10:d==='mid'?n>=11&&n<=15:n>=16));});
return list.sort(compareVoyages);}
function render(){updateFilterBadge();const cal=$('calendarToggle');if(cal){cal.textContent='出发日历';cal.setAttribute('aria-pressed',String(!!($('fromDate').value||$('toDate').value)));}const curr=$('currencyHome');if(curr)curr.replaceChildren(currencyControl());regions();$('favCount').textContent=fav.size;$('onlyFav').setAttribute('aria-pressed',String(onlyFav));$('onlyFav').className=onlyFav?'pill':'outline';const list=getFiltered(),groups=G.group(list),root=$('cards');const selectedBar=$('activeFilters');if(selectedBar){selectedBar.replaceChildren();for(const [key,vals] of Object.entries(filters))for(const value of vals){const label=key==='fleet'?(value.startsWith('company:')?value.slice(8):(S.get(value.slice(5))?.cn||S.get(value.slice(5))?.name||value)):key==='month'?value.replace('-','年')+'月':value;selectedBar.append(button(label+' ×','active-filter',()=>{filters[key]=filters[key].filter(x=>x!==value);page=0;render();}));}if($('fromDate').value||$('toDate').value)selectedBar.append(button(($('fromDate').value===$('toDate').value?$('fromDate').value:[$('fromDate').value||'不限',$('toDate').value||'不限'].join(' — '))+' ×','active-filter',()=>{$('fromDate').value='';$('toDate').value='';page=0;render();}));if(shipFilter)selectedBar.append(button(S.get(shipFilter).name+' ×','active-filter',()=>{shipFilter='';page=0;render()}));
selectedBar.hidden=!selectedBar.childNodes.length;
$('featured').classList.toggle('quiet',!selectedBar.hidden||region!=='all'||onlyFav||page>0||$('sort').value!=='date');
document.querySelector('#voyages h2').textContent=onlyFav?'我的收藏':region==='all'?'全部航次':R.get(region);
}root.replaceChildren();for(const g of groups)g.departures.sort(compareVoyages);groups.sort((a,b)=>compareVoyages(a.departures[0],b.departures[0]));$('resultsCount').textContent=groups.length+' 条航线 · '+list.length+' 个出发日期'+(shipFilter?' · '+S.get(shipFilter).name:'')+(onlyFav?' · 我的收藏':'');
page=Math.min(page,Math.max(0,Math.ceil(groups.length/PAGE_SIZE)-1));for(const g of groups.slice(page*PAGE_SIZE,(page+1)*PAGE_SIZE))root.append(card(g));const pager=$('pagination');pager.replaceChildren();if(groups.length>PAGE_SIZE){const n=Math.ceil(groups.length/PAGE_SIZE),prev=button('上一页','outline',()=>{page--;render();$('voyages').scrollIntoView();}),next=button('下一页','outline',()=>{page++;render();$('voyages').scrollIntoView();});prev.disabled=page===0;next.disabled=page>=n-1;pager.append(prev,e('span',(page+1)+' / '+n,'company'),next);}if(!list.length){const empty=e('div',undefined,'empty');if(onlyFav&&!fav.size){empty.append(e('h3','还没有收藏航次'),e('p','点击出发日期旁的 ♡，就能在这里找到它。'),button('继续浏览','outline',()=>{onlyFav=false;render()}));}else empty.append(e('h3','暂未找到匹配航次'),e('p',region!=='all'&&!D.voyages.some(v=>v.region===region)?'暂时没有符合条件的航次。':'试试调整条件，或查看全部航次。'),button('查看全部航次','outline',reset));root.append(empty);}
updateCompareBar();}
function reset(){filters={};region='all';onlyFav=false;shipFilter='';expanded.clear();page=0;for(const id of ['month','company','duration','cabin','language','fromDate','toDate'])$(id).value='';$('sort').value='date';render();}
for(const id of ['month','company','duration','sort','cabin','language','fromDate','toDate'])$(id).addEventListener('change',ev=>{if(ev.isComposing)return;page=0;render();});
$('reset').onclick=reset;$('onlyFav').onclick=()=>{onlyFav=!onlyFav;page=0;render();};$('clearCompare').onclick=()=>{compare.clear();saveCompare();render();};
function openCalendar(){
 open('出发日历');
 const list=liveVoyages.filter(v=>(region==='all'||v.region===region)&&(!shipFilter||v.ship===shipFilter)&&(!onlyFav||fav.has(v.id))&&facetMatch(v,filters,'month'));
 const today=new Date().toISOString().slice(0,10);
 const from=e('input'),to=e('input');from.type=to.type='date';from.min=to.min=today;from.value=$('fromDate').value;to.value=$('toDate').value;
 const fields=e('div',undefined,'calendar-range');for(const [label,input] of [['最早出发',from],['最晚出发',to]]){const l=e('label',label);l.append(input);fields.append(l);}
 let view=(from.value||list.map(v=>v.start).sort()[0]||today).slice(0,7);
 const top=e('div',undefined,'calendar-top'),label=e('strong'),grid=e('div',undefined,'calendar-grid'),tip=e('p','点击日期查看当天出发的航次，也可选择日期范围。','company');
 const step=n=>{const [y,m]=view.split('-').map(Number);view=new Date(Date.UTC(y,m-1+n,1)).toISOString().slice(0,7);draw();};
 top.append(button('‹','outline',()=>step(-1)),label,button('›','outline',()=>step(1)));
 function draw(){label.textContent=view;grid.replaceChildren();for(const x of ['一','二','三','四','五','六','日'])grid.append(e('small',x,'calendar-week'));const [y,m]=view.split('-').map(Number),offset=(new Date(Date.UTC(y,m-1,1)).getUTCDay()+6)%7,n=new Date(Date.UTC(y,m,0)).getUTCDate();for(let i=0;i<offset;i++)grid.append(e('span'));for(let day=1;day<=n;day++){const date=view+'-'+String(day).padStart(2,'0'),matches=list.filter(v=>v.start===date),available=matches.filter(v=>!soldOut(v));const b=button(String(day),'calendar-day',()=>{from.value=date;to.value=date;draw();});b.disabled=!matches.length||date<today;b.dataset.date=date;if(matches.length)b.append(e('small',String(matches.length),'calendar-count'));if(matches.length&&!available.length)b.classList.add('calendar-sold');if(from.value&&date>=from.value&&date<=(to.value||from.value))b.classList.add('calendar-selected');b.setAttribute('aria-label',date+' · '+matches.length+' 个航次');grid.append(b);}}
 from.onchange=()=>{if(from.value)view=from.value.slice(0,7);if(to.value&&from.value>to.value)to.value=from.value;draw();};to.onchange=()=>{if(from.value&&to.value&&to.value<from.value)from.value=to.value;draw();};
 const actions=e('div',undefined,'calendar-actions');actions.append(button('清除日期','outline',()=>{from.value=to.value='';draw();}),button('显示航次','primary',()=>{$('fromDate').value=from.value;$('toDate').value=to.value;delete filters.month;$('month').value='';page=0;modal.close();render();$('voyages').scrollIntoView({behavior:'smooth'});}));
 body.append(fields,top,grid,tip,actions);draw();
}
$('calendarToggle').onclick=openCalendar;
function gridCell(g,l,t){const c=e('div');c.append(e('small',l),e('strong',t));g.append(c);}
function detail(v){const s=S.get(v.ship);open('航次 '+v.id);body.append(e('div',s.company+' / '+s.name,'company'),e('h2',v.title));const g=e('div',undefined,'detailgrid');gridCell(g,'出发日期',v.start);gridCell(g,'结束日期',v.end);gridCell(g,'船上行程',days(v)+'天（按首尾日计算）');gridCell(g,'上下船港口',v.ports);gridCell(g,'参考船票 / 人',price(v));gridCell(g,'载客量',s.capacity? s.capacity+'人':'待核实');body.append(g,e('h3','计划航线'));const r=e('div',undefined,'route-list');v.route.forEach((x,i)=>{if(i)r.append(e('small','→'));r.append(e('span',x));});body.append(r,e('p','路线为概览，不代表每日行程或保证登陆。'+v.note,'note'),link('船司公开航次资料 ↗',v.source),e('p','参考价为公开报价快照，可能涉及指定舱型、拼房、候补或额外费用；价格、余舱及可预订性均须重新确认。','note'));body.append(button('微信咨询余舱及报价','primary',()=>consult(v)),button('测算完整旅行预算','outline',()=>cost(v)));}
function contactText(v){const s=S.get(v.ship);return '您好，我在「地球有点偏」看到这个航次，想咨询单船票。\\n航次：'+v.title+'\\n船只：'+s.name+'\\n日期：'+v.start+' 至 '+v.end+'\\n想了解：实际船票价格、可选舱型、余舱和费用包含。';}
async function copy(value,area){try{await navigator.clipboard.writeText(value);toast('已复制咨询信息');}catch{area.focus();area.select();try{if(document.execCommand('copy'))toast('已复制咨询信息');else toast('请手动复制选中的文字');}catch{toast('请手动复制选中的文字');}}}
function contactBlock(){const block=e('div',undefined,'wechat-contact');block.append(e('strong','行程咨询'),e('p','微信扫一扫，或在手机上长按识别二维码。','wechat-help'));if(D.contact.qr){const img=e('img');img.src=D.contact.qr;img.alt='行程咨询微信二维码';img.className='contactqr';img.width=210;img.height=210;block.append(img);const a=e('a','保存二维码','outline qr-save');a.href=D.contact.qr;a.download='地球有点偏-微信咨询.png';block.append(a);}if(D.contact.wechat)block.append(e('p','微信号：'+D.contact.wechat));block.append(e('p',D.contact.operator?'预订服务：'+D.contact.operator:'价格及余舱以确认时为准。','note'));return block;}
function consult(v,interest=''){window.OffbeatV2?.track('consult',v?.id||'general',interest);open('行程咨询');body.append(e('h2','这趟旅行，值得聊一聊。'));if(v){body.append(e('p','复制航次咨询信息，添加微信后发送给顾问。'));const t=e('textarea');t.value=contactText(v).replace(/\\n/g,'\n')+(interest?'\n意向：'+interest:'');t.setAttribute('aria-label','航次咨询信息');t.readOnly=true;body.append(t,button('复制航次咨询信息','primary',()=>copy(t.value,t)));}if(D.contact.qr||D.contact.wechat)body.append(contactBlock());else body.append(e('p','微信客服尚未配置。','note'));}
$('openContact').onclick=()=>consult(null);
function shipFact(v,pattern){const sm=window.OFFBEAT_MEDIA?.ships?.[v.ship]||{};return (sm.specs||[]).find(([k])=>pattern.test(k))?.[1]||'—';}
function compareShips(){open('邮轮对比');const controls=e('div',undefined,'ship-compare-controls'),selects=[],tableWrap=e('div',undefined,'table-scroll');const ids=[...new Set([...compare].map(id=>V.get(id)?.ship).filter(Boolean))];for(let i=0;i<3;i++){const sel=e('select');sel.setAttribute('aria-label','选择邮轮 '+(i+1));opt(sel,'','选择邮轮');for(const ship of D.ships)opt(sel,ship.id,ship.cn+' / '+ship.name);sel.value=ids[i]||'';sel.onchange=draw;selects.push(sel);controls.append(sel);}
 function draw(){const chosen=[...new Set(selects.map(x=>x.value).filter(Boolean))];tableWrap.replaceChildren();if(chosen.length<2){tableWrap.append(e('p','请选择至少两艘邮轮。','company'));return;}const table=e('table',undefined,'compare-table ship-compare-table'),ships=chosen.map(id=>S.get(id));const header=e('tr');header.append(e('th','邮轮'));for(const s of ships){const cell=e('td');cell.append(shipPhoto(s),e('strong',s.cn||s.name));header.append(cell);}table.append(header);const fields=[['船司',s=>s.company],['载客量',s=>s.capacity?s.capacity+'人':'—'],['冰级',s=>shipFact({ship:s.id},/冰级|抗冰等级/)],['船长',s=>shipFact({ship:s.id},/船长/)],['船员',s=>shipFact({ship:s.id},/^船员$/)],['房型',s=>(window.OFFBEAT_MEDIA?.ships?.[s.id]?.catalog||[]).length?String(window.OFFBEAT_MEDIA.ships[s.id].catalog.length)+' 种':'—'],['已知阳台房',s=>liveVoyages.some(v=>v.ship===s.id&&balcony(v).length)?'有':'—'],['未来航次',s=>String(liveVoyages.filter(v=>v.ship===s.id).length)]];for(const [name,fn] of fields){const tr=e('tr');tr.append(e('th',name));for(const s of ships)tr.append(e('td',fn(s)));table.append(tr);}tableWrap.append(table);}
 body.append(controls,tableWrap,e('p','— 表示暂未确认，不代表没有该设施。','company'));draw();
}
$('shipCompareToggle').onclick=compareShips;
$('showCompare').onclick=()=>{const vs=[...compare].map(id=>V.get(id));if(vs.length<2)return;open('航次横向对比');const wrap=e('div',undefined,'table-scroll'),table=e('table',undefined,'compare-table');const rows=[['航线',v=>G.routeName(v)],['船只',v=>S.get(v.ship).name],['船司',v=>S.get(v.ship).company],['出发',v=>v.start],['结束',v=>v.end],['天数',v=>days(v)+'天'],['参考价',price],['港口',v=>v.ports],['亮点',v=>G.badges(v).join(' / ')],['余位',v=>inventory(v).label],['载客量',v=>S.get(v.ship).capacity?S.get(v.ship).capacity+'人':'—'],['冰级',v=>shipFact(v,/冰级|抗冰等级/)],['船长',v=>shipFact(v,/船长/)],['阳台房',v=>balcony(v).length?'有':'—']];for(const [title,fn] of rows){const tr=e('tr');tr.append(e('th',title));vs.forEach(v=>tr.append(e('td',fn(v))));table.append(tr);}wrap.append(table);body.append(wrap,e('p','每人参考价格；换算金额仅供比较，实际结算以船方报价为准。','note'));for(const v of vs){const b=button(soldOut(v)?'售罄 '+S.get(v.ship).name:'咨询 '+S.get(v.ship).name+' '+v.start,'primary',()=>consult(v));b.disabled=soldOut(v);body.append(b);}body.append(button('邮轮对比','outline',compareShips));};
function cost(v){open('旅行总预算计算器');body.append(e('h2','船票之外，还需要多少？'),e('p','以下均为用户自行输入的预算，不是实际报价。'));const g=e('div',undefined,'costs');const fields=[['船票（USD / 人）',v?M.convert(v.price,v.currency,'USD')??0:0],['自填美元兑人民币汇率',Number(M.convert(1,'USD','CNY').toFixed(4))],['国际机票（人民币）',0],['酒店及地面交通（人民币）',0],['签证、保险及其他（人民币）',0],['单房差（人民币）',0]];const inputs=[];fields.forEach(([name,val],i)=>{const c=e('div',undefined,'field'),l=e('label',name),x=e('input');x.type='number';x.min='0';x.step=i===1?'0.01':'1';x.value=val;x.id='cost-'+i;l.htmlFor=x.id;c.append(l,x);g.append(c);inputs.push(x);});body.append(g,e('p','预计总支出（人民币 / 人）','company'));const total=e('div','', 'cost-total');body.append(total,e('p','汇率为可编辑的示例参数，不是实时汇率。各项费用是否已包含需自行核实，避免重复计算。','note'));const calc=()=>{const a=inputs.map(x=>Math.max(0,Number(x.value)||0));total.textContent='¥ '+nf.format(Math.round(a[0]*a[1]+a.slice(2).reduce((s,x)=>s+x,0)));};inputs.forEach(x=>x.oninput=calc);calc();}
$('openBudget').onclick=()=>cost(null);
for(const s of D.ships){const c=e('article',undefined,'ship');c.append(shipPhoto(s),e('h3',s.name),e('small',s.cn),e('p',s.company),shipTags(s));c.append(button('查看航次','outline',()=>{reset();shipFilter=s.id;render();$('voyages').scrollIntoView();}));$('shipgrid').append(c);}
if(!document.body.dataset.voyage&&!new URLSearchParams(location.search).has('voyage')){restoreSearch();render();}
document.addEventListener('click',ev=>{if(!$('homeContent').hidden&&ev.target.closest('a[href*="?voyage="]'))rememberSearch()},true);
window.OffbeatApp={consult,cost,render,reset,price,days,e,button,link,gridCell,toast,opt,currencyControl,voyagePictures,voyageMedia,soldOut,inventory,stockLabel,discount,savings,prepareImage,toggleFavorite,favoriteButton,isFavorite:v=>fav.has(v.id),isCompared:v=>compare.has(v.id),selected,compareShips,updateCompareBar,shipTags};
})();
(() => {
  const byId = id => document.getElementById(id);
  const panel = byId('homeFilters');
  panel.append(document.querySelector('.filterbox'), document.querySelector('.morefilters'));
  panel.hidden = true;
  const quick=document.createElement('div');quick.id='quick';
  quick.append(byId('calendarToggle'),byId('filterToggle'));panel.before(quick);
  function openFleet() {
    if (location.hash === '#ships') byId('fleetFold').open = true;
  }
  window.addEventListener('hashchange', openFleet);
  openFleet();

  const data = window.OFFBEAT_DATA;
  const ships = new Map(data.ships.map(ship => [ship.id, ship]));
  const used = new Set();
  const today = new Date().toISOString().slice(0, 10);
  const featured = byId('featured');
  const track = featured.querySelector('.slide-track');
  const controls = featured.querySelector('.slide-controls');
  const prices = [];
  for (const voyage of [...data.voyages].sort((a,b) => a.start.localeCompare(b.start))) {
    const heroPhoto=window.OffbeatApp.voyagePictures(voyage)[0]?.photo;const picture=heroPhoto?.file;
    if (!window.OFFBEAT_MEDIA?.ships?.[voyage.ship]?.photo || !picture || window.OffbeatApp.soldOut(voyage) || used.has(voyage.ship) || voyage.listed === false || voyage.duplicateOf || voyage.start <= today || !voyage.price) continue;
    used.add(voyage.ship);
    const slide = document.createElement('a');
    slide.className = 'feature-slide';
    slide.href = 'index.html?voyage=' + encodeURIComponent(voyage.id);
    const img = document.createElement('img');
    window.OffbeatApp.prepareImage(img,heroPhoto,'(max-width: 620px) 90vw, 1100px',used.size===1);
    img.alt = window.OffbeatApp.voyagePictures(voyage)[0]?.label || ships.get(voyage.ship).name; img.onerror=()=>img.remove();
    const caption = document.createElement('div');
    caption.className = 'feature-caption';
    const title = document.createElement('strong');
    title.textContent = window.OffbeatGroups.routeName(voyage);
    const details = document.createElement('small');
    details.textContent = [voyage.start, window.OffbeatApp.days(voyage)+'天', ships.get(voyage.ship).name].join(' · ');
    const fare = document.createElement('b');
    const refresh = () => { fare.textContent = window.OffbeatApp.price(voyage)+' 起 / 人'; };
    refresh();
    prices.push(refresh);
    caption.append(title, details, fare);
    slide.append(img, caption);
    track.append(slide);
    const dot = document.createElement('button');
    dot.setAttribute('aria-label', '查看' + title.textContent);
    dot.setAttribute('aria-pressed', String(used.size === 1));
    dot.onclick = () => track.scrollTo({left:slide.offsetLeft-track.firstElementChild.offsetLeft,behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'});
    controls.append(dot);
    if (used.size === 4) break;
  }
  featured.hidden = !used.size;
  track.addEventListener('scroll', () => {
    const current = Math.round(track.scrollLeft / track.clientWidth);
    [...controls.children].forEach((dot,i) => dot.setAttribute('aria-pressed', String(i === current)));
  }, {passive:true});
  document.addEventListener('offbeat-currency', () => prices.forEach(refresh => refresh()));
})();
