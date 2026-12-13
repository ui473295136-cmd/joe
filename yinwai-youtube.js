/* Direct official YouTube Data API adapter. No migration intermediary. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.YinwaiYouTube=api;})(typeof globalThis==='object'?globalThis:this,function(){
'use strict';
const base='https://www.googleapis.com/youtube/v3/';
const scope='https://www.googleapis.com/auth/youtube.force-ssl';
function playlistId(input){const s=String(input||'').trim();let id=s;if(/^https:/i.test(s)){let u;try{u=new URL(s);}catch{throw Error('无效 YouTube 歌单链接');}if(u.protocol!=='https:'||!['www.youtube.com','youtube.com','music.youtube.com','youtu.be'].includes(u.hostname)||u.username||u.password)throw Error('请提供 YouTube 官方歌单链接');id=u.searchParams.get('list')||'';}if(!/^[A-Za-z0-9_-]{10,128}$/.test(id))throw Error('请提供有效 YouTube 歌单 ID');return id;}
function createClient({token,fetcher=fetch}){
 if(typeof token!=='string'||!token.trim())throw Error('请先完成 Google 官方授权');
 async function req(path,params,body){
  const u=new URL(path,base);for(const [k,v] of Object.entries(params||{}))if(v!==undefined)u.searchParams.set(k,String(v));
  const r=await fetcher(u.href,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(20000)});
  let d;try{d=await r.json();}catch{throw Error('YouTube 返回了无效响应');}if(!r.ok){const err=Error(r.status===401?'授权已过期，请重新连接':r.status===403?'权限不足或平台额度受限':'YouTube 请求失败（'+r.status+'）');err.status=r.status;throw err;}return d;
 }
 async function readPlaylist(input,onProgress=()=>{}){const id=playlistId(input);const meta=await req('playlists',{part:'snippet,contentDetails',id});if(!meta.items?.[0])throw Error('歌单不存在或无访问权限');const expected=Number(meta.items[0].contentDetails?.itemCount)||0;if(expected>15000)throw Error('歌单超过 15000 首，请分批处理');const tracks=[];let nextPageToken;const tokens=new Set();let omitted=0;
  do{const d=await req('playlistItems',{part:'snippet,contentDetails',playlistId:id,maxResults:50,pageToken:nextPageToken});for(const item of d.items||[]){const s=item.snippet||{},videoId=item.contentDetails?.videoId||s.resourceId?.videoId;if(!/^[A-Za-z0-9_-]{11}$/.test(videoId||'')||!s.title||/^(private video|deleted video)$/i.test(s.title)){omitted++;continue;}tracks.push({id:videoId,name:s.title,artists:s.videoOwnerChannelTitle?[s.videoOwnerChannelTitle]:[],album:'',durationMs:0,isrc:'',version:''});if(tracks.length>15000)throw Error('歌单过大');}onProgress(tracks.length);nextPageToken=d.nextPageToken;if(nextPageToken){if(tokens.has(nextPageToken))throw Error('平台返回了重复分页，已停止读取');tokens.add(nextPageToken);if(tokens.size>300)throw Error('分页超过限制');}}while(nextPageToken);
  return {name:meta.items[0].snippet?.title||'YouTube 歌单',id,tracks,expected,omitted};
 }
 async function createPrivate(name){const title=String(name||'').trim().slice(0,150);if(!title)throw Error('请填写歌单名');const p=await req('playlists',{part:'snippet,status'},{snippet:{title,description:'由音外创建'},status:{privacyStatus:'private'}});if(!p.id)throw Error('创建结果未知，请在 YouTube 检查后再操作');return p.id;}
 async function appendOne(id,videoId){if(!/^[A-Za-z0-9_-]{11}$/.test(videoId))throw Error('无效视频 ID');const result=await req('playlistItems',{part:'snippet'},{snippet:{playlistId:playlistId(id),resourceId:{kind:'youtube#video',videoId}}});if(!result.id)throw Error('写入结果未知，请检查目标歌单');return result.id;}
 return {readPlaylist,createPrivate,appendOne};
}
return {scope,playlistId,createClient};
});