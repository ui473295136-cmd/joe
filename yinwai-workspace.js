/* Local matching and optional direct official-provider authorization. */
(function(){
'use strict';
const C=window.YinwaiCore,$=id=>document.getElementById(id),key='yinwai.local.plans.v1';
let lists={from:null,to:null},rows=[],page=0,seq=0;const per=30;
let history=[];try{const v=JSON.parse(localStorage.getItem(key)||'[]');if(Array.isArray(v))history=v.filter(x=>x&&typeof x==='object'&&x.report?.schema==='yinwai.playlist-plan.v1').slice(0,10);}catch{}
function el(tag,text,cls){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;}
function status(s){$('nativeStatus').textContent=s;}
for(const id of ['nativeSource','nativeTarget'])for(const [v,n] of Object.entries(C.platforms)){const opt=el('option',n);opt.value=v;$(id).append(opt);}
$('nativeSource').value='netease';$('nativeTarget').value='qqmusic';
function clear(){rows=[];page=0;$('nativeRows').replaceChildren();$('nativeResult').hidden=true;}
function get(side){return lists[side]||C.parseText($(side==='from'?'nativeFrom':'nativeTo').value);}
function count(side){const box=$(side==='from'?'nativeFromCount':'nativeToCount');try{box.textContent=get(side).length+' 首';return true;}catch{box.textContent='';return false;}}
function sync(){const a=count('from'),b=count('to'),same=$('nativeSource').value===$('nativeTarget').value;$('nativeMatch').disabled=!a||!b||same||ytBusy;$('nativeAvailability').textContent=same?'请选择不同的来源与目标平台。':providerEnabled&&($('nativeSource').value==='ytmusic'||$('nativeTarget').value==='ytmusic')?'YouTube 可通过官方授权读取及写入；其他平台使用本地清单。':'可对比两份歌曲清单并生成迁移方案。音乐账号自动读取及写入暂未开放。';syncProvider();}
function changed(){seq++;clear();status('');sync();}
function setList(side,tracks){if(side==='to')verifiedTarget=false;lists[side]=C.normalizeList(tracks);$(side==='from'?'nativeFrom':'nativeTo').value=C.toText(lists[side]);changed();}
for(const [side,id] of [['from','nativeFrom'],['to','nativeTo']]){$(id).addEventListener('input',()=>{lists[side]=null;if(side==='to')verifiedTarget=false;changed();});$(id+'File').addEventListener('change',async()=>{const f=$(id+'File').files[0];if(!f)return;const run=++seq;try{if(f.size>10000000)throw Error('文件最大 10 MB');const text=await f.text();if(run!==seq)return;const v=/\.json$/i.test(f.name)?C.parseJSON(text):{name:f.name.replace(/\.txt$/i,''),tracks:C.parseText(text)};setList(side,v.tracks);if(side==='from'&&v.name)$('nativeName').value=v.name;status('已导入 '+v.tracks.length+' 首。');}catch(e){if(run===seq)status(e.message);}finally{$(id+'File').value='';}});}
$('nativeSource').onchange=changed;$('nativeTarget').onchange=()=>{verifiedTarget=false;changed();};
$('nativeSwap').onclick=()=>{verifiedTarget=false;const a=$('nativeSource').value,b=$('nativeTarget').value;$('nativeSource').value=b;$('nativeTarget').value=a;[lists.from,lists.to]=[lists.to,lists.from];const t=$('nativeFrom').value;$('nativeFrom').value=$('nativeTo').value;$('nativeTo').value=t;$('nativeName').value='';changed();};
$('nativeDedup').onclick=()=>{try{const a=get('from'),b=C.dedupe(a);setList('from',b);status('已去除 '+(a.length-b.length)+' 首完全重复歌曲。');}catch(e){status(e.message);}};
window.yinwaiPrepareTransfer=(name,tracks)=>{try{setList('from',tracks);$('nativeName').value=name||'我的歌单';status('已导入 '+tracks.length+' 首来源歌曲。');$('liveTransfer').scrollIntoView({behavior:'smooth'});}catch(e){status(e.message);}};
function describe(t){return [t.name,t.artists.join(' / '),t.album,t.version].filter(Boolean).join(' · ');}
function report(){return C.makeReport($('nativeName').value,$('nativeSource').value,$('nativeTarget').value,rows);}
function render(){syncProvider();const s=C.summary(rows);$('nativeTotal').textContent=s.total;$('nativeMatched').textContent=s.matched;$('nativeReview').textContent=s.review;$('nativeMissing').textContent=s.missing+s.skipped;const items=$('nativeFilter').checked?rows.filter(r=>r.selected===null):rows;const pages=Math.max(1,Math.ceil(items.length/per));page=Math.max(0,Math.min(page,pages-1));$('nativePage').textContent=(page+1)+' / '+pages;$('nativePrev').disabled=page===0;$('nativeNext').disabled=page>=pages-1;$('nativeExport').disabled=!s.matched;const root=$('nativeRows');root.replaceChildren();if(!items.length)root.append(el('p','没有需要核对的歌曲。'));
for(const r of items.slice(page*per,(page+1)*per)){const card=el('div',undefined,'native-result');card.append(el('strong',(r.index+1)+'. '+describe(r.source)),el('span',r.selected!==null?'已匹配':r.status==='review'?'待确认':r.status==='skipped'?'已跳过':'本次清单未找到','tag '+(r.selected!==null?'ok':'warn')));if(r.candidates.length){const select=el('select');select.setAttribute('aria-label','核对 '+r.source.name);const blank=el('option','不选择 / 跳过');blank.value='';select.append(blank);for(const c of r.candidates){const o=el('option',describe(c)+' · '+c.score+' 分');o.value=String(c.index);select.append(o);}select.value=r.selected===null?'':String(r.selected);select.onchange=()=>{r.selected=select.value===''?null:Number(select.value);r.status=r.selected===null?'skipped':'matched';render();};card.append(select);}root.append(card);}}
$('nativeFilter').onchange=()=>{page=0;render();};$('nativePrev').onclick=()=>{page--;render();};$('nativeNext').onclick=()=>{page++;render();};
$('nativeMatch').onclick=()=>{try{if($('nativeSource').value===$('nativeTarget').value)throw Error('请选择不同的平台');const a=get('from'),b=get('to');rows=C.match(a,b);writeBlocked=false;page=0;$('nativeResult').hidden=false;render();status('已核对 '+rows.length+' 首歌曲。结果仅基于您提供的两份清单，尚未写入平台。');}catch(e){clear();status(e.message);}};
function saveBlob(name,data,type){const u=URL.createObjectURL(new Blob([data],{type}));const a=el('a');a.href=u;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),3000);}
$('nativeReport').onclick=()=>{try{saveBlob('音外-迁移方案.json',JSON.stringify(report(),null,2),'application/json;charset=utf-8');}catch(e){status(e.message);}};
$('nativeExport').onclick=()=>{const a=rows.map(r=>r.candidates.find(c=>c.index===r.selected)).filter(Boolean);if(a.length)saveBlob('音外-已选歌曲.txt',C.toText(a),'text/plain;charset=utf-8');};
function persist(next){try{localStorage.setItem(key,JSON.stringify(next));history=next;return true;}catch{status('本机存储空间不足或已禁用，请先导出迁移方案。');return false;}}
$('nativeSave').onclick=()=>{try{const v={id:Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8),report:report(),from:get('from'),to:get('to')};if(persist([v,...history].slice(0,10))){renderHistory();status('任务已保存在此浏览器。');}}catch(e){status(e.message);}};
function renderHistory(){const host=$('nativeHistory');host.replaceChildren();if(!history.length)host.append(el('small','暂无任务'));for(const v of history){const row=el('div',undefined,'native-result');row.append(el('strong',v.report.name),el('p',(C.platforms[v.report.source]||'来源')+' → '+(C.platforms[v.report.target]||'目标')+' · '+v.report.summary?.total+' 首'));const buttons=el('div',undefined,'native-actions'),restore=el('button','恢复任务','secondary'),remove=el('button','删除','secondary');restore.onclick=()=>{try{$('nativeSource').value=v.report.source;$('nativeTarget').value=v.report.target;setList('from',v.from);setList('to',v.to);$('nativeName').value=v.report.name;rows=C.match(get('from'),get('to'));for(let i=0;i<rows.length;i++){const old=v.report.tracks[i];if(!old)continue;if(old.match){const c=rows[i].candidates.find(x=>x.index===old.match.index);if(c){rows[i].selected=c.index;rows[i].status='matched';}}else{rows[i].selected=null;rows[i].status=old.status;}}page=0;$('nativeResult').hidden=false;render();status('已恢复本机任务，尚未写入平台。');}catch(e){status('任务无法恢复：'+e.message);}};remove.onclick=()=>{if(confirm('删除此本机任务？')&&persist(history.filter(x=>x.id!==v.id)))renderHistory();};buttons.append(restore,remove);row.append(buttons);host.append(row);}}

const clientId=window.YinwaiProviderConfig?.youtubeClientId||'';
const providerEnabled=/^[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/.test(clientId);
let token='',expires=0,tokenClient=null,ytBusy=false,verifiedTarget=false,writeBlocked=false;
function ytStatus(s){$('ytStatus').textContent=s;}
function activeToken(){return !!token&&Date.now()<expires;}
function syncProvider(){
 const from=$('nativeSource').value==='ytmusic',to=$('nativeTarget').value==='ytmusic',active=activeToken();
 $('nativeProvider').hidden=!providerEnabled||(!from&&!to);
 $('ytConnect').disabled=ytBusy||!tokenClient;
 $('ytDisconnect').hidden=!active;$('ytDisconnect').disabled=ytBusy;
 $('ytReadFrom').disabled=!active||ytBusy||!from;
 $('ytReadTo').disabled=!active||ytBusy||!to;
 $('ytWrite').disabled=!active||ytBusy||!to||!verifiedTarget||writeBlocked||!rows.some(r=>r.selected!==null);
}
function ytClient(){if(!activeToken())throw Error('请先通过 Google 官方授权');return window.YinwaiYouTube.createClient({token});}
function readProvider(side){return async()=>{if(ytBusy)return;const platform=side==='from'?'nativeSource':'nativeTarget';if($(platform).value!=='ytmusic')return;const run=++seq;ytBusy=true;sync();try{
 const p=await ytClient().readPlaylist($('ytList').value,n=>{if(run===seq)ytStatus('已读取 '+n+' 个视频…');});
 if(run!==seq||$(platform).value!=='ytmusic')return;
 if(!p.tracks.length)throw Error('没有可读取的视频');
 setList(side,p.tracks);if(side==='from')$('nativeName').value=p.name;else verifiedTarget=true;
 ytStatus('已读取 '+p.tracks.length+' 个视频'+(p.omitted?'；略过 '+p.omitted+' 个不可用项目':'')+'。请核对视频标题及频道。');
 }catch(e){ytStatus(e.message);}finally{ytBusy=false;sync();}};}
if(providerEnabled){
 const script=document.createElement('script');script.src='https://accounts.google.com/gsi/client';script.async=true;script.onload=()=>{try{tokenClient=google.accounts.oauth2.initTokenClient({client_id:clientId,scope:window.YinwaiYouTube.scope,callback:r=>{if(r.error||!r.access_token||!google.accounts.oauth2.hasGrantedAllScopes(r,window.YinwaiYouTube.scope)){token='';expires=0;ytStatus('授权未完成。');sync();return;}token=r.access_token;expires=Date.now()+Math.max(0,Number(r.expires_in)-30)*1000;ytStatus('已连接 YouTube；授权仅保存在当前页面。');sync();},error_callback:()=>{ytStatus('授权窗口未完成，请重试。');sync();}});sync();}catch{ytStatus('官方授权组件初始化失败。');}};
 script.onerror=()=>ytStatus('Google 官方授权组件加载失败。');document.head.append(script);
 $('ytConnect').onclick=()=>{if(tokenClient&&!ytBusy)tokenClient.requestAccessToken({prompt:'consent'});};
 $('ytDisconnect').onclick=()=>{const old=token;token='';expires=0;verifiedTarget=false;sync();if(old)google.accounts.oauth2.revoke(old,()=>{});ytStatus('已断开授权。');};
 $('ytReadFrom').onclick=readProvider('from');$('ytReadTo').onclick=readProvider('to');
 $('ytWrite').onclick=async()=>{if($('ytWrite').disabled)return;const selected=rows.map(r=>r.candidates.find(c=>c.index===r.selected)).filter(Boolean);if(!selected.length)return;
 const name=$('nativeName').value.trim()||'我的歌单';if(!confirm('将在已授权 YouTube 账号中创建新的私密歌单「'+name+'」，添加 '+selected.length+' 个已选视频。确认继续？'))return;
 ytBusy=true;writeBlocked=true;sync();let id='',written=0;try{const api=ytClient();id=await api.createPrivate(name);for(const t of selected){await api.appendOne(id,t.id);written++;ytStatus('目标歌单已创建；已确认写入 '+written+' / '+selected.length+' 个视频。');}ytStatus('YouTube API 已确认写入 '+written+' 个视频。请到 YouTube 核对歌单：'+id);}catch(e){ytStatus(e.message+'。已确认写入 '+written+' 个；'+(id?'目标歌单 ID：'+id+'。':'')+'请先核对账号，避免重复创建。不会自动重试。');}finally{ytBusy=false;sync();}};
}
sync();renderHistory();
})();