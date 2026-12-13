// Public, bounded playlist-link handoff. Does not read or write the project database.
const origin='https://ui473295136-cmd.github.io';
const cors={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'authorization, apikey, content-type','Vary':'Origin','Cache-Control':'no-store','Content-Type':'application/json; charset=utf-8'};
const dests=new Set(['applemusicapp','spotify','neteasemusic','qqmusic','kugou','ytmusic']);
const recent=new Map<string,{start:number,count:number}>();
function reply(status:number,body:unknown){return new Response(JSON.stringify(body),{status,headers:cors});}
function str(x:unknown,max:number){return typeof x==='string'&&x.trim().length<=max?x.trim():'';}
Deno.serve(async req=>{
 if(req.headers.get('origin')!==origin)return reply(403,{error:'来源不受支持'});
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
 if(req.method!=='POST')return reply(405,{error:'仅支持 POST'});
 if(!req.headers.get('content-type')?.toLowerCase().startsWith('application/json'))return reply(415,{error:'无效数据格式'});
 const now=Date.now(), ip=(req.headers.get('x-forwarded-for')||'unknown').split(',')[0].trim();
 for(const [k,v] of recent)if(now-v.start>=60000)recent.delete(k);
 if(recent.size>2000&&!recent.has(ip))return reply(429,{error:'请求繁忙'});
 const bucket=recent.get(ip)||{start:now,count:0};
 if(bucket.count>=10)return reply(429,{error:'请求频繁，请稍后重试'});
 bucket.count++;recent.set(ip,bucket);
 try{
  if(Number(req.headers.get('content-length')||0)>262144)return reply(413,{error:'清单过大'});
  const reader=req.body?.getReader();if(!reader)return reply(400,{error:'缺少清单'});
  const chunks:Uint8Array[]=[];let total=0;
  for(;;){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>262144){await reader.cancel();return reply(413,{error:'清单过大'});}chunks.push(value);}
  const bytes=new Uint8Array(total);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length;}
  const data=JSON.parse(new TextDecoder().decode(bytes));
  const title=str(data?.title,160),list=data?.tracklist,dest=data?.destination;
  if(!title||!Array.isArray(list)||list.length<1||list.length>200||(dest!==undefined&&!dests.has(dest)))return reply(400,{error:'请检查歌单名称、目标和歌曲数量'});
  const tracklist=[];
  for(const t of list){const title=str(t?.title,500);if(!title)return reply(400,{error:'歌曲名称为空或过长'});if(t.artists!==undefined&&(!Array.isArray(t.artists)||t.artists.length>20||t.artists.some((a:unknown)=>!str(a,300))))return reply(400,{error:'歌手格式错误'});const album=str(t.album,500),isrc=str(t.isrc,20);tracklist.push({title,...(t.artists?.length?{artists:t.artists.map((a:string)=>a.trim())}:{}),...(album?{album}:{}),...(isrc?{isrc}:{})});}
  const payload={title,sourceName:'音外',tracklist,...(dest?{destination:dest}:{})};
  const upstream=await fetch('https://soundiiz.com/go/import-playlist',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),redirect:'error',signal:AbortSignal.timeout(15000)});
  if(!upstream.ok)return reply(upstream.status===429?429:502,{error:'迁移服务暂时不可用'});
  const r=await upstream.json();let link:URL;try{link=new URL(r.shareUrl);}catch{return reply(502,{error:'无效迁移链接'});}
  if(r.status!=='success'||Number(r.nbTracks)!==tracklist.length||link.origin!=='https://soundiiz.com'||link.username||link.password||!/^\/go\/import-playlist\/[A-Za-z0-9_-]+\/?$/.test(link.pathname))return reply(502,{error:'迁移服务未完整接收清单'});
  return reply(200,{status:'success',nbTracks:r.nbTracks,shareUrl:link.href,...(Number.isFinite(r.expiresAt)?{expiresAt:r.expiresAt}:{})});
 }catch{return reply(400,{error:'请求格式错误或迁移服务暂时不可用'});}
});