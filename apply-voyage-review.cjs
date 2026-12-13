// Keep reviewed media separate from the automatic supplier feed.
const fs = require('node:fs');
const review = require('./verified-voyages.json');
const briefs = require('./ship-briefs.json');
module.exports = function applyReview(catalog) {
  const feed = fs.readFileSync('offbeat-media.js','utf8');
  const media = JSON.parse(feed.slice(feed.indexOf('=')+1).trim().replace(/;$/, ''));
  const check = (photo, minWidth=1050) => {
    if (!photo || photo.width < minWidth || !fs.existsSync(photo.file)) throw Error('Invalid photo '+photo?.file);
    return photo;
  };
  for (const {id} of catalog.ships) {
    const ship = media.ships[id] ??= {};
    if (id === 'seaventure') {
      // Keep the operator's native 800px image intact, without upscaling.
      Object.assign(ship,require('./seaventure.json'));
      ship.photo = check(review.ships[id],800);
      for (const item of [...ship.catalog,...ship.gallery]) check(item.photo,800);
    } else if (review.ships[id]) ship.photo = check(review.ships[id]);
    if (briefs[id]) ship.brief = briefs[id];
  }
  const audit = {active:0,cover:0,gallery4:0,itinerary:0,missing:[]};
  for (const v of catalog.voyages) {
    if (v.duplicateOf || v.listed===false || v.start<new Date().toISOString().slice(0,10)) continue;
    const rec = review.records[v.id];
    const row = media.voyages[v.id] ??= {};
    const length = (Date.parse(v.end)-Date.parse(v.start))/86400000+1;
    const complete = days => days?.length && days.every((d,i)=>d.summary && d.startDay===(i?days[i-1].endDay+1:1) && d.endDay>=d.startDay) && days.at(-1).endDay===length;
    if (rec && ['source','start','end','ship'].every(key=>rec[key]===v[key])) {
      if (row.source && row.source!==v.source) throw Error('Mismatched source '+v.id);
      row.source = v.source;
      if (!complete(row.itinerary) && complete(rec.itinerary)) {
        for (const key of ['itinerary','itineraryKind','officialPage','dateNote']) if(rec[key]) row[key]=rec[key];
      }
      row.gallery = rec.gallery.map(([id,label])=>({label,photo:check(review.photos[id])}));
      row.cover = media.ships[v.ship].photo;
    }
    audit.active++;
    const checks = {cover:Boolean(media.ships[v.ship]?.photo?.file),gallery4:new Set(row.gallery?.filter(x=>x.photo?.width>=1050).map(x=>x.photo.file)).size>=4,itinerary:complete(row.itinerary)};
    for (const key of Object.keys(checks)) if (checks[key]) audit[key]++;
    if (!Object.values(checks).every(Boolean)) audit.missing.push(v.id);
  }
  media.coverage=audit;
  console.log('Publication coverage',audit);
  return 'window.OFFBEAT_MEDIA = '+JSON.stringify(media)+';\n';
};
