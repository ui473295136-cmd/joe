(()=>{'use strict';
const D=window.OFFBEAT_DATA,G=window.OffbeatGroups,M=window.OffbeatMoney,$=id=>document.getElementById(id);
const S=new Map(D.ships.map(s=>[s.id,s])),V=new Map(D.voyages.map(v=>[v.id,v])),R=new Map(D.regions),nf=new Intl.NumberFormat('en-US');
const days=v=>Math.round((Date.parse(v.end)-Date.parse(v.start))/86400000)+1;
let currency='CNY';try{if(localStorage.getItem('offbeat.currency')==='USD')currency='USD';}catch{}
const price=v=>M.format(v.price,v.currency||'USD',currency),converted=v=>M.convert(v.price,v.currency||'USD','USD')??Infinity;
function currencyControl(){const wrap=e('div',undefined,'currency-control'),toggle=e('div',undefined,'currency-switch');for(const [code,label] of [['USD','$'],['CNY','¥']]){const b=button(label,code===currency?'active':'',()=>{if(currency===code)return;currency=code;try{localStorage.setItem('offbeat.currency',code);}catch{}updateBudget();document.dispatchEvent(new CustomEvent('offbeat-currency'));});b.setAttribute('aria-label',code==='USD'?'美元':'人民币');b.setAttribute('aria-pressed',String(currency===code));toggle.append(b);}wrap.append(toggle,e('small','1美元 ≈ '+M.convert(1,'USD','CNY').toFixed(2)+'元 · '+M.fx.date.slice(5)+'参考汇率','fx-caption'));return wrap;}
function updateBudget(){const b=$('budget');if(!b)return;for(const o of b.options)o.textContent=o.value?M.format(Number(o.value),'USD',currency)+'以内':'不限预算';}
document.addEventListener('offbeat-currency',()=>{if(!$('homeContent').hidden)render();});

const e=(tag,t,cls)=>{const n=document.createElement(tag);if(t!==undefined)n.textContent=t;if(cls)n.className=cls;return n;};
function button(t,cls,fn){const b=e('button',t,cls);b.type='button';b.onclick=fn;return b;}
function link(t,url){return e('p','资料来源：'+(String(url).includes('oceanwide-expeditions.com')?'Oceanwide Expeditions':String(url).includes('poseidonexpeditions.com')?'Poseidon Expeditions':String(url).includes('newayer.com')?'船客公开目录':'船司公开资料'),'company');}
function load(k){try{const a=JSON.parse(localStorage.getItem(k)||'[]');return new Set(Array.isArray(a)?a.filter(x=>V.has(x)):[]);}catch{return new Set();}}
let fav=load('offbeat.favorites.v1'),compare=new Set(),region='all',onlyFav=false,shipFilter='',toastTimer;const expanded=new Set();let page=0;const PAGE_SIZE=10;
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
function regions(){const h=$('regions');h.replaceChildren();for(const [key,label] of D.regions){const b=button(label,'region'+(region===key?' active':''),()=>{region=key;shipFilter='';page=0;render();});b.setAttribute('aria-pressed',String(region===key));h.append(b);}}
function shipPhoto(s){const pic=window.OFFBEAT_MEDIA?.ships?.[s.id]?.photo;if(!pic)return e("div",s.name,"photo-unavailable");const i=e("img",undefined,"ship-photo");i.src=pic.file;i.alt=s.name+" · 船司图片";i.loading="lazy";i.onerror=()=>i.replaceWith(e("div",s.name,"photo-unavailable"));return i;}
function shipSVG(){const d=e('div');d.innerHTML='<svg viewBox="0 0 220 70" aria-hidden="true"><path d="M12 57H208L188 68H39Z" fill="#385866"/><path d="M22 56H198L181 45H43Z" fill="#607e86"/><path d="M57 44V26H151V44M80 26V16H127V26M103 16V5" stroke="#385866" stroke-width="3" fill="#d5dfd7"/><path d="M64 34H145M87 21H121" stroke="#385866" stroke-width="3" stroke-dasharray="6 4"/><path d="M5 69H215" stroke="#a8c0bf" stroke-width="2"/></svg>';return d.firstChild;}
function cover(v){const c=e('div',undefined,'cover '+v.region);const d=e('div');
const art={
antarctica:'<path d="M0 124L55 71 79 93 132 21 172 68 201 45 254 93 300 53 360 124Z" fill="#f0f7f1"/><path d="M0 127L80 99 132 21 145 81 169 70 226 124Z" fill="#84aab7" opacity=".75"/><path d="M0 129Q150 113 360 128V160H0Z" fill="#557f91"/><path d="M196 131L226 112 250 130 230 136Z" fill="#dbeceb"/>',
arctic:'<path d="M0 110L38 90 94 25 141 83 190 37 231 87 283 15 360 105V160H0Z" fill="#8aa4ad"/><path d="M55 69L94 25 131 70 102 56 92 68 81 54Z M253 49L283 15 315 56 291 43 278 50Z" fill="#f3f7f0"/><path d="M0 115Q160 101 360 115V160H0Z" fill="#547b8a"/><path d="M10 137L88 130 120 144 57 149Z M209 130L263 117 309 135 270 144Z" fill="#dce9e6"/>',
atlantic:'<path d="M0 128L46 74 99 65 146 104 194 31 246 46 280 90 360 68V160H0Z" fill="#6a8876"/><path d="M194 31L246 46 280 90 360 68 360 128 238 137 212 100Z" fill="#435e5b"/><path d="M0 126L119 114 176 140 360 128V160H0Z" fill="#688e9a"/><path d="M217 55L219 105" stroke="#e9f1d9" stroke-width="3"/>'};
d.innerHTML='<svg viewBox="0 0 360 160" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><g fill="none" stroke="#fff" opacity=".3"><ellipse cx="278" cy="30" rx="94" ry="65"/><ellipse cx="278" cy="30" rx="116" ry="81"/><ellipse cx="278" cy="30" rx="138" ry="97"/></g>'+ (art[v.region]||art.atlantic)+'</svg>';c.append(d.firstChild,e('span',R.get(v.region)||v.region,'cover-label'));
const b=button(fav.has(v.id)?'♥':'♡','fav'+(fav.has(v.id)?' on':''),()=>{if(fav.has(v.id))fav.delete(v.id);else{fav.add(v.id);window.OffbeatV2?.track('favorite',v.id);}store();render();});b.setAttribute('aria-label',(fav.has(v.id)?'取消收藏 ':'收藏 ')+v.title);c.append(b);return c;}
function selected(v){window.OffbeatV2?.track('compare',v.id);if(compare.has(v.id))compare.delete(v.id);else{if(compare.size>=3){toast('每次最多对比3个航次。');return;}compare.add(v.id);}render();}
function voyageLink(v){const a=e('a','查看详情','primary');a.href='index.html?voyage='+encodeURIComponent(v.id);return a;}
function card(g){const ship=S.get(g.ship),vs=g.departures,c=e('article',undefined,'card group-card');c.dataset.group=g.key;const head=e('div',undefined,'group-head'),art=e('div',undefined,'group-art');art.append(shipPhoto(ship));const label=e('div',undefined,'group-label');label.append(e('span',ship.company+(ship.cn&&ship.cn!==ship.name?' / '+ship.name:''),'company'),e('h3',(ship.cn||ship.name)+' · '+g.title),e('small',vs.length+' 个出发日期','company'));head.append(art,label);c.append(head);
const dep=e('div',undefined,'departure-list'),isExpanded=expanded.has(g.key),visible=isExpanded?vs:vs.slice(0,3);
for(const v of visible){const row=e('div',undefined,'departure-row');row.dataset.id=v.id;const left=e('div',undefined,'departure-info');left.append(e('strong',v.start+' — '+v.end,'departure-date'),e('small',days(v)+'天'+(v.ports&&!/待核实|待确认/.test(v.ports)?' · '+v.ports:''),'company'));const tags=e('div',undefined,'tags');G.badges(v).forEach(x=>tags.append(e('span',x,'tag')));if(tags.childNodes.length)left.append(tags);const right=e('div',undefined,'departure-price');right.append(e('strong',price(v)),e('small',v.price===null?'':'/人起','company'),voyageLink(v));const actions=e('div',undefined,'departure-tools');const fb=button(fav.has(v.id)?'♥':'♡','mini-fav',()=>{if(fav.has(v.id))fav.delete(v.id);else{fav.add(v.id);window.OffbeatV2?.track('favorite',v.id);}store();render();});fb.setAttribute('aria-label','收藏 '+v.start+' '+g.title);actions.append(fb,button(compare.has(v.id)?'已对比':'+ 对比','mini-compare comparebtn',()=>selected(v)));row.append(left,right,actions);if(v===visible[0]&&v.cabins?.length){const preview=e('div',undefined,'cabin-preview');for(const x of M.summary(v)){const cell=e('div');cell.append(e('small',x.name),e('strong',x.price===null?'—':price({price:x.price,currency:v.currency})));preview.append(cell);}row.append(preview);}dep.append(row);}c.append(dep);
if(vs.length>3)c.append(button(isExpanded?'收起出发日期':'查看全部 '+vs.length+' 个出发日期','expand-dates',()=>{if(isExpanded)expanded.delete(g.key);else expanded.add(g.key);render();}));return c;}
function advancedMatch(v){const c=$('cabin').value,l=$('language').value,from=$('fromDate').value,to=$('toDate').value;return (!c||(v.cabins||[]).some(x=>x.name===c))&&(!l||(l==='cn'?v.language.includes('CN'):v.language.includes('英语')||v.language.includes('EN')))&&(!from||v.start>=from)&&(!to||v.start<=to);}
for(const [id,items] of [['cabin',D.voyages.flatMap(v=>(v.cabins||[]).map(c=>c.name))]])for(const x of [...new Set(items)].sort())opt($(id),x,x);
function getFiltered(){const q=$('q').value.trim().toLowerCase(),m=$('month').value,c=$('company').value,b=Number($('budget').value)||Infinity,d=$('duration').value;
const list=D.voyages.filter(v=>{if(v.listed===false||v.duplicateOf||v.start<new Date().toISOString().slice(0,10))return false;const s=S.get(v.ship),n=days(v);return advancedMatch(v)&&(region==='all'||region===v.region)&&(!onlyFav||fav.has(v.id))&&(!shipFilter||shipFilter===v.ship)&&(!q||[v.title,v.id,s.name,s.cn,s.company,v.ports,...v.tags,...v.route].join(' ').toLowerCase().includes(q))&&(!m||v.start.startsWith(m))&&(!c||s.company===c)&&(b===Infinity||(converted(v)<=b))&&(!d||(d==='short'?n<=10:d==='mid'?n>=11&&n<=15:n>=16));});
return list.sort((a,b)=>$('sort').value==='price'?converted(a)-converted(b)||a.start.localeCompare(b.start):$('sort').value==='days'?days(a)-days(b)||a.start.localeCompare(b.start):a.start.localeCompare(b.start));}
function render(){const curr=$('currencyHome');if(curr)curr.replaceChildren(currencyControl());regions();$('favCount').textContent=fav.size;$('onlyFav').setAttribute('aria-pressed',String(onlyFav));$('onlyFav').className=onlyFav?'pill':'outline';const list=getFiltered(),groups=G.group(list),root=$('cards');root.replaceChildren();if($('sort').value==='price')groups.sort((a,b)=>Math.min(...a.departures.map(converted))-Math.min(...b.departures.map(converted)));else if($('sort').value==='days')groups.sort((a,b)=>Math.min(...a.departures.map(days))-Math.min(...b.departures.map(days)));$('resultsCount').textContent=groups.length+' 条航线 · '+list.length+' 个出发日期'+(shipFilter?' · '+S.get(shipFilter).name:'')+(onlyFav?' · 我的收藏':'');
page=Math.min(page,Math.max(0,Math.ceil(groups.length/PAGE_SIZE)-1));for(const g of groups.slice(page*PAGE_SIZE,(page+1)*PAGE_SIZE))root.append(card(g));const pager=$('pagination');pager.replaceChildren();if(groups.length>PAGE_SIZE){const n=Math.ceil(groups.length/PAGE_SIZE),prev=button('上一页','outline',()=>{page--;render();$('voyages').scrollIntoView();}),next=button('下一页','outline',()=>{page++;render();$('voyages').scrollIntoView();});prev.disabled=page===0;next.disabled=page>=n-1;pager.append(prev,e('span',(page+1)+' / '+n,'company'),next);}if(!list.length){const empty=e('div',undefined,'empty');empty.append(e('h3','暂未找到匹配航次'),e('p',region!=='all'&&!D.voyages.some(v=>v.region===region)?'暂时没有符合条件的航次。':'试试调整条件，或查看全部航次。'),button('查看全部航次','outline',reset));root.append(empty);}
$('comparebar').hidden=!compare.size;$('comparetext').textContent='已选 '+compare.size+' / 3 个航次';$('showCompare').disabled=compare.size<2;}
function reset(){region='all';onlyFav=false;shipFilter='';expanded.clear();page=0;for(const id of ['q','month','company','budget','duration','cabin','language','fromDate','toDate'])$(id).value='';$('sort').value='date';render();}
for(const id of ['q','month','company','budget','duration','sort','cabin','language','fromDate','toDate'])$(id).addEventListener(id==='q'?'input':'change',()=>{page=0;render();});
$('reset').onclick=reset;$('onlyFav').onclick=()=>{onlyFav=!onlyFav;page=0;render();};$('clearCompare').onclick=()=>{compare.clear();render();};
function gridCell(g,l,t){const c=e('div');c.append(e('small',l),e('strong',t));g.append(c);}
function detail(v){const s=S.get(v.ship);open('航次 '+v.id);body.append(e('div',s.company+' / '+s.name,'company'),e('h2',v.title));const g=e('div',undefined,'detailgrid');gridCell(g,'出发日期',v.start);gridCell(g,'结束日期',v.end);gridCell(g,'船上行程',days(v)+'天（按首尾日计算）');gridCell(g,'上下船港口',v.ports);gridCell(g,'参考船票 / 人',price(v));gridCell(g,'载客量',s.capacity? s.capacity+'人':'待核实');body.append(g,e('h3','计划航线'));const r=e('div',undefined,'route-list');v.route.forEach((x,i)=>{if(i)r.append(e('small','→'));r.append(e('span',x));});body.append(r,e('p','路线为概览，不代表每日行程或保证登陆。'+v.note,'note'),link('船司公开航次资料 ↗',v.source),e('p','参考价为公开报价快照，可能涉及指定舱型、拼房、候补或额外费用；价格、余舱及可预订性均须重新确认。','note'));body.append(button('微信咨询余舱及报价','primary',()=>consult(v)),button('测算完整旅行预算','outline',()=>cost(v)));}
function contactText(v){const s=S.get(v.ship);return '您好，我在「地球有点偏」看到这个航次，想咨询单船票。\\n航次：'+v.title+'\\n船只：'+s.name+'\\n日期：'+v.start+' 至 '+v.end+'\\n想了解：实际船票价格、可选舱型、余舱和费用包含。';}
async function copy(value,area){try{await navigator.clipboard.writeText(value);toast('已复制咨询信息');}catch{area.focus();area.select();try{if(document.execCommand('copy'))toast('已复制咨询信息');else toast('请手动复制选中的文字');}catch{toast('请手动复制选中的文字');}}}
function contactBlock(){const block=e('div',undefined,'wechat-contact');block.append(e('strong',D.contact.name?'旅行咨询 · '+D.contact.name:'旅行咨询'),e('p','微信扫一扫，或在手机上长按识别二维码。','wechat-help'));if(D.contact.qr){const img=e('img');img.src=D.contact.qr;img.alt='清风微信好友二维码';img.className='contactqr';img.width=210;img.height=210;block.append(img);const a=e('a','保存二维码','outline qr-save');a.href=D.contact.qr;a.download='地球有点偏-微信咨询.png';block.append(a);}if(D.contact.wechat)block.append(e('p','微信号：'+D.contact.wechat));block.append(e('p',D.contact.operator?'预订服务：'+D.contact.operator:'价格及余舱以确认时为准。','note'));return block;}
function consult(v,interest=''){window.OffbeatV2?.track('consult',v?.id||'general',interest);open('微信船票咨询');body.append(e('h2','这趟旅行，值得聊一聊。'));if(v){body.append(e('p','复制航次咨询信息，添加微信后发送给顾问。'));const t=e('textarea');t.value=contactText(v).replace(/\\n/g,'\n')+(interest?'\n意向：'+interest:'');t.setAttribute('aria-label','航次咨询信息');t.readOnly=true;body.append(t,button('复制航次咨询信息','primary',()=>copy(t.value,t)));}if(D.contact.qr||D.contact.wechat)body.append(contactBlock());else body.append(e('p','微信客服尚未配置。','note'));}
$('openContact').onclick=()=>consult(null);
$('showCompare').onclick=()=>{const vs=[...compare].map(id=>V.get(id));if(vs.length<2)return;open('航次横向对比');const wrap=e('div',undefined,'table-scroll'),table=e('table',undefined,'compare-table');const rows=[['航线',v=>G.routeName(v)],['船只',v=>S.get(v.ship).name],['船司',v=>S.get(v.ship).company],['出发',v=>v.start],['结束',v=>v.end],['天数',v=>days(v)+'天'],['参考价',price],['港口',v=>v.ports],['亮点',v=>G.badges(v).join(' / ')]];for(const [title,fn] of rows){const tr=e('tr');tr.append(e('th',title));vs.forEach(v=>tr.append(e('td',fn(v))));table.append(tr);}wrap.append(table);body.append(wrap,e('p','每人参考价格；换算金额仅供比较，实际结算以船方报价为准。','note'));for(const v of vs)body.append(button('咨询 '+S.get(v.ship).name+' '+v.start,'primary',()=>consult(v)));};
function cost(v){open('旅行总预算计算器');body.append(e('h2','船票之外，还需要多少？'),e('p','以下均为用户自行输入的预算，不是实际报价。'));const g=e('div',undefined,'costs');const fields=[['船票（USD / 人）',v?M.convert(v.price,v.currency,'USD')??0:0],['自填美元兑人民币汇率',Number(M.convert(1,'USD','CNY').toFixed(4))],['国际机票（人民币）',0],['酒店及地面交通（人民币）',0],['签证、保险及其他（人民币）',0],['单房差（人民币）',0]];const inputs=[];fields.forEach(([name,val],i)=>{const c=e('div',undefined,'field'),l=e('label',name),x=e('input');x.type='number';x.min='0';x.step=i===1?'0.01':'1';x.value=val;x.id='cost-'+i;l.htmlFor=x.id;c.append(l,x);g.append(c);inputs.push(x);});body.append(g,e('p','预计总支出（人民币 / 人）','company'));const total=e('div','', 'cost-total');body.append(total,e('p','汇率为可编辑的示例参数，不是实时汇率。各项费用是否已包含需自行核实，避免重复计算。','note'));const calc=()=>{const a=inputs.map(x=>Math.max(0,Number(x.value)||0));total.textContent='¥ '+nf.format(Math.round(a[0]*a[1]+a.slice(2).reduce((s,x)=>s+x,0)));};inputs.forEach(x=>x.oninput=calc);calc();}
$('openBudget').onclick=()=>cost(null);
for(const s of D.ships){const c=e('article',undefined,'ship');c.append(shipPhoto(s),e('h3',s.name),e('small',s.cn),e('p',s.company),e('p',s.capacity?'载客量 '+s.capacity+'人':''));c.append(button('查看航次','outline',()=>{reset();shipFilter=s.id;render();$('voyages').scrollIntoView();}));$('shipgrid').append(c);}
updateBudget();
if(!document.body.dataset.voyage&&!new URLSearchParams(location.search).has('voyage'))render();
window.OffbeatApp={consult,cost,render,reset,price,days,e,button,link,gridCell,toast,opt,currencyControl};
})();
(() => {
  const byId = id => document.getElementById(id);
  const panel = byId('homeFilters');
  panel.append(document.querySelector('.filterbox'), document.querySelector('.morefilters'));
  const toggle = byId('filterToggle');
  toggle.onclick = () => {
    panel.hidden = !panel.hidden;
    toggle.setAttribute('aria-expanded', String(!panel.hidden));
  };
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
    const picture = window.OFFBEAT_MEDIA.ships[voyage.ship]?.photo?.file;
    if (!picture || used.has(voyage.ship) || voyage.listed === false || voyage.duplicateOf || voyage.start < today || !voyage.price) continue;
    used.add(voyage.ship);
    const slide = document.createElement('a');
    slide.className = 'feature-slide';
    slide.href = 'index.html?voyage=' + encodeURIComponent(voyage.id);
    const img = document.createElement('img');
    img.src = picture;
    img.alt = ships.get(voyage.ship).name;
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
    dot.onclick = () => track.scrollTo({left:slide.offsetLeft-track.firstElementChild.offsetLeft,behavior:'instant'});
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
