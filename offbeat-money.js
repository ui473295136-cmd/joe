(function(root,factory){const x=factory();if(typeof module==='object'&&module.exports)module.exports=x;else root.OffbeatMoney=x;})(typeof window!=='undefined'?window:globalThis,()=>{
const fx=Object.freeze({date:'2026-12-11',source:'欧洲央行',rates:{EUR:1,USD:1.0820,CNY:7.2284}});
function convert(amount,from='USD',to='CNY'){if(amount===null||amount===undefined||!Number.isFinite(amount)||!fx.rates[from]||!fx.rates[to])return null;return amount*fx.rates[to]/fx.rates[from];}
const symbols={USD:'US$ ',CNY:'¥ ',EUR:'€ '};
function format(amount,currency='USD',target='CNY'){if(amount===null||amount===undefined)return '待询价';const n=convert(amount,currency,target);const unit=n===null?currency:target,value=n===null?amount:n;return (symbols[unit]||unit+' ')+new Intl.NumberFormat('en-US',{maximumFractionDigits:currency===unit?2:0}).format(value);}
function summary(v){const bins=[['三/四人舱',c=>c.occupancy>=3],['窗户双人',c=>c.occupancy===2&&(/Twin Window/i.test(c.en||'')||/双人观景窗/.test(c.name||''))],['阳台舱',c=>/balcony|阳台/i.test((c.en||'')+' '+(c.name||''))]];return bins.map(([name,match])=>{const values=(v.cabins||[]).filter(c=>match(c)&&Number.isFinite(c.price)).map(c=>c.price);return {name,price:values.length?Math.min(...values):null};});}
return {fx,convert,format,summary};
});