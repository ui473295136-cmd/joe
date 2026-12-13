(function(root,factory){const x=factory();if(typeof module==='object'&&module.exports)module.exports=x;else root.OffbeatGroups=x;})(typeof window!=='undefined'?window:globalThis,()=>{
const norm=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'');
const raw=v=>String(v.originalTitle||v.title||'');
const regions={antarctica:'南极',arctic:'北极',atlantic:'北大西洋',galapagos:'加拉帕戈斯',alaska:'阿拉斯加',other:'探险航线'};
function routeName(v){
 let t=String(v.title||'').replace(/^[^·]+号\s*[·•]\s*/,'').replace(/^\s*\d+\s*(?:天|晚)\s*/,'').replace(/^\s*\d+\s*Days?\s*/i,'').trim();
 const all=raw(v)+' '+t;
 if(v.region==='antarctica'){
  const circle=/南极圈|穿圈|polar circle|antarctic circle/i.test(all),falk=/福克兰|Falkland/i.test(all),georgia=/南乔治亚|South Georgia|南极三岛|南极双岛/i.test(all);
  if(georgia)return (falk||/三岛/.test(all)?'福克兰群岛 · 南乔治亚岛 · 南极半岛':'南乔治亚岛 · 南极半岛')+(circle?' · 南极圈':'');
  if(/威德尔|Weddell/i.test(all))return '威德尔海'+(/雪丘|Snow Hill/i.test(all)?' · 雪丘岛':'');
  if(/罗斯海|Ross Sea/i.test(all))return '罗斯海';
  if(circle)return '南极半岛 · 南极圈'+(/长城站/.test(all)?' · 长城站':'');
  if(/至| to |→/i.test(t)&&/港|岛|城/.test(t))return t;
  if(/南极|半岛|Antarctica|Antarctic Peninsula/i.test(all))return '南极半岛'+(/长城站/.test(all)?' · 长城站':'');
 }
 if(v.region==='arctic'){
  if(/格陵兰|Greenland/i.test(all)){const a=/冰岛|Iceland/i.test(all),b=/斯瓦尔巴|斯匹次|Svalbard|Spitsbergen/i.test(all);return [b?'斯瓦尔巴群岛':'','格陵兰',a?'冰岛':''].filter(Boolean).join(' · ');}
  if(/扬马延|Jan Mayen/i.test(all))return '北大西洋 · 扬马延 · 斯瓦尔巴群岛';
  if(/北极点|North Pole/i.test(all))return '北极点';
  if(/斯瓦尔巴|斯匹次|Svalbard|Spitsbergen/i.test(all))return /环航|around Spitsbergen|circumnavigat/i.test(all)?'斯瓦尔巴环航'+(/Nordaustlandet|东北地岛/i.test(all)?' · 东北地岛':''):/north|北斯|北部/i.test(all)?'北斯瓦尔巴群岛':'斯瓦尔巴群岛';
 }
 t=t.replace(/\s*[·•]\s*(?:经典探索|观鲸主题|季末观鲸|摄影主题|观鸟主题|极光主题|滑雪主题|Basecamp\s*活动航次|活动航次)\s*$/ig,'').replace(/^\s*经典/,'');
 return t||regions[v.region]||'探险航线';
}
function flight(v){const t=raw(v)+' '+(v.transport||'');if(/双飞|飞去飞回|fly[\s-]*fly|fly both/i.test(t))return '飞去飞回';if(/飞去船回/.test(t))return '飞去船回';if(/船去飞回/.test(t))return '船去飞回';if(/单飞|飞船|fly\s*(?:&|and)\s*sail/i.test(t))return '飞船组合';if(v.provider==='newayer'&&/威廉姆斯港至|乔治王岛至/.test(t))return '异地上下船';return '';}
function badges(v){const t=raw(v)+' '+(v.highlights||[]).join(' ')+' '+(v.language||'')+' '+(v.tags||[]).join(' '),a=v.activities||[],b=[];if(/中文包船|全船中文包船|Chinese\s+charter/i.test(t))b.push('中文包船');else if(v.ship==='seaventure'&&!/无中文|不提供中文/.test(t))b.push('中文服务','地道中餐');else if(/\bCN\b|中文服务|中文领队/i.test(t)&&!/无中文|不提供中文/.test(t))b.push('中文服务（以确认为准）');
 const f=flight(v);if(f)b.push(f);
 if(/硬核探险|Extreme\b|Farthest North|破冰|icebreaker/i.test(t))b.push('硬核探险');
 if(/南极圈|穿圈|polar circle|antarctic circle/i.test(t))b.push('深入南极圈');
 if(/南乔治亚|South Georgia|南极三岛/i.test(t))b.push('南乔治亚岛');
 if(/环航|circumnavigat|around Spitsbergen/i.test(t))b.push('环航探索');
 if(/Basecamp/i.test(t))b.push('多项户外活动');
 if(/观鲸|whale watch/i.test(t)||(v.wildlife||[]).includes('鲸类'))b.push('鲸类观测');
 if(/polar bear|北极熊/i.test(t)||(v.wildlife||[]).includes('北极熊'))b.push('北极熊观测');
 for(const x of a)if(['摄影','皮划艇','露营','登山','潜水','观鸟','雪鞋','徒步'].includes(x.name))b.push(x.name+'体验');
 return [...new Set(b)].slice(0,5);}
function key(v){const r=routeName(v),t=raw(v);const p=String(v.ports||'');const ports=/待核实|待确认/.test(p)?'':p;
 // Keep geographically or operationally different trips separate; dates and duration are intentionally excluded.
 const extra=[/Elephant Island|象岛/i.test(t)?'象岛':'',/Scoresby Sund|斯科斯比/i.test(t)?'斯科斯比':'',/长城站/.test(t)?'长城站':'',/雪丘|Snow Hill/i.test(t)?'雪丘岛':''].filter(Boolean).join('|');
 const shipIdentity=v.ship.startsWith('ny-')?v.ship+'|'+String(v.title||'').split('·')[0].trim():v.ship;const land=/Nordaustlandet|东北地岛/i.test(t)?'东北地岛':'';return [shipIdentity,v.region,norm(r),norm(flight(v)),norm(ports),extra,land].join('|');}
function group(vs){const m=new Map();for(const v of vs){const k=key(v);if(!m.has(k))m.set(k,{key:k,title:routeName(v),ship:v.ship,region:v.region,departures:[]});m.get(k).departures.push(v);}for(const g of m.values())g.departures.sort((a,b)=>a.start.localeCompare(b.start)||a.end.localeCompare(b.end)||a.id.localeCompare(b.id));return [...m.values()];}
const OPERATOR_DOMAINS={"Oceanwide Expeditions":"oceanwide-expeditions.com","Poseidon Expeditions":"poseidonexpeditions.com","66° Expeditions":"66expeditions.com","PONANT":"ponant.com","Aurora Expeditions":"aurora-expeditions.com","Quark Expeditions":"quarkexpeditions.com","Silversea Cruises":"silversea.com","Swan Hellenic":"swanhellenic.com","Atlas Ocean Voyages":"atlasoceanvoyages.com","Seabourn":"seabourn.com","Antarctica21":"antarctica21.com"};
function officialHost(url){return (String(url||'').match(/^https:\/\/([^/?#:]+)(?::443)?(?:[/?#]|$)/i)?.[1]||'').toLowerCase();}
function withinHost(host,domain){return !!domain&&(host===domain||host.endsWith('.'+domain));}
function normalizedPage(url){const host=officialHost(url);if(!host)return '';const path=String(url).replace(/^https:\/\/[^/?#]+/i,'').split('#')[0];const [p,q]=path.split('?');return host.replace(/^www\./,'')+(p||'/').replace(/\/+$/,'')+(q?'?'+q:'');}
function uniquePhotos(items){const seen=new Set();return items.filter(x=>{const p=x?.photo||x;if(!p?.file)return false;const keys=[p.file,p.source].filter(Boolean);if(keys.some(k=>seen.has(k)))return false;keys.forEach(k=>seen.add(k));return true;});}
function exactVoyagePhotos(v,ship,row,items=row?.gallery||[]){if(!row||row.source!==v.source)return [];const domain=OPERATOR_DOMAINS[ship?.company];if(!domain)return [];const allowed=new Set([v.source,row.officialPage].filter(p=>withinHost(officialHost(p),domain)).map(normalizedPage));if(!allowed.size)return [];return uniquePhotos(items.filter(x=>{const p=x?.photo||x;const imageHost=officialHost(p?.source);if(!p?.file||!imageHost||!Number.isFinite(p.width)||p.width<1050||!allowed.has(normalizedPage(p.page)))return false;if(x.kind&&x.kind!=='operator')return false;if(/参考|reference/i.test(String(x.label||'')))return false;const foreign=Object.values(OPERATOR_DOMAINS).some(d=>d!==domain&&withinHost(imageHost,d));return !foreign&&!withinHost(imageHost,'newayer.com');}).map(x=>({label:x.label||'航线风光',photo:x.photo||x,kind:'operator'})));}
function voyagePhotoIndex(catalog,media){const ships=new Map(catalog.ships.map(s=>[s.id,s])),index=new Map(),owners=new Map();for(const v of catalog.voyages){const photos=exactVoyagePhotos(v,ships.get(v.ship),media.voyages?.[v.id]);index.set(v.id,photos);for(const x of photos){for(const k of [x.photo.file,x.photo.source]){if(!k)continue;if(!owners.has(k))owners.set(k,new Set());owners.get(k).add(v.ship);}}}for(const [id,photos] of index)index.set(id,photos.filter(x=>[x.photo.file,x.photo.source].filter(Boolean).every(k=>owners.get(k)?.size===1)));return index;}
return {routeName,flight,badges,key,group,uniquePhotos,exactVoyagePhotos,voyagePhotoIndex};
});