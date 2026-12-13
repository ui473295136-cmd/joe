// Retired: Yinwai no longer routes playlists to a transfer intermediary.
Deno.serve((req)=>{
 const headers={"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","Access-Control-Allow-Origin":"https://ui473295136-cmd.github.io","Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"authorization, apikey, content-type"};
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 return new Response(JSON.stringify({error:"该迁移通道已停用，请使用音外工作台。"}),{status:410,headers});
});