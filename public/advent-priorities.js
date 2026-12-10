// Browser-only, year-independent Advent preferences. No links or progress are imported.
const KEY="gewinnradar:advent:priorities:v1";
export function seriesKey(g){const id=g?.series_id??(typeof g?.id==="string"?g.id.replace(/-20\d{2}$/,""):"");return typeof id==="string"&&/^[a-z0-9][a-z0-9-]{2,99}$/.test(id)?id:null}
function record(g){const id=seriesKey(g);if(!id||typeof g.title!=="string"||!g.title.trim()||g.title.length>300||typeof g.organizer!=="string"||!g.organizer.trim()||g.organizer.length>200)return null;return {series_id:id,title:g.title,organizer:g.organizer}}
export function validateList(data){if(!data||data.schema_version!==1||!Array.isArray(data.calendars)||data.calendars.length>500)throw Error("Ungültige Prioritätsliste");const out=new Map();for(const g of data.calendars){if(typeof g?.series_id!=="string")throw Error("Ungültige Kalender-ID");const r=record(g);if(!r)throw Error("Ungültiger Kalender");out.set(r.series_id,r)}return [...out.values()]}
export function readPriorities(store){const raw=store.getItem(KEY);return raw===null?null:validateList(JSON.parse(raw))}
export function savePriorities(store,items){const calendars=validateList({schema_version:1,calendars:items});store.setItem(KEY,JSON.stringify({schema_version:1,calendars}));return calendars}
export function mergePriorities(existing,incoming){return validateList({schema_version:1,calendars:[...new Map([...existing,...incoming].map(g=>[g.series_id,g])).values()]})}
export function selectionFromBrowser(games,isPermanent){return validateList({schema_version:1,calendars:games.filter(g=>!isPermanent(g)).map(record)})}
export function exportPriorities(items){return JSON.stringify({schema_version:1,calendars:validateList({schema_version:1,calendars:items})},null,2)+"\n"}
export function priorityOrder(games,items){const ids=new Set(items.map(g=>g.series_id));return [...games].sort((a,b)=>Number(ids.has(seriesKey(b)))-Number(ids.has(seriesKey(a))))}
export function adventSeason(day){const y=Number(day.slice(0,4));return Math.max(2026,Number(day.slice(5,7))>=11?y:y-1)}
export function validAdventDay(day){return typeof day==="string"&&/^20\d{2}-12-(0[1-9]|1[0-9]|2[0-4])$/.test(day)&&Number(day.slice(0,4))>=2026}
export function seasonMatchesId(id,day){const year=typeof id==="string"&&id.match(/-(20\d{2})$/);return !year||year[1]===day.slice(0,4)}
export function verifiedSeasonCatalog(data,year,https=v=>{try{const u=new URL(v);return u.protocol==="https:"&&!u.username&&!u.password}catch{return false}},asOf=null){if(!data||data.schema_version!==1||!Array.isArray(data.confirmed))throw Error("Adventliste ungültig");if(year===2026)return data;const seen=new Set(),series=new Set();const confirmed=data.confirmed.filter(g=>{const key=seriesKey(g);if(!key||!record(g)||typeof g.id!=="string"||!(/^[a-z0-9][a-z0-9-]{2,99}$/.test(g.id))||!g.id.endsWith("-"+year)||seen.has(g.id)||series.has(key)||g.source_audit?.status!=="confirmed"||!new RegExp("^"+year+"-\\d{2}-\\d{2}$").test(g.source_audit.checked_on||"")||!validEvidenceDate(g.source_audit.checked_on,asOf)||!validAdventDay(g.starts_on)||!validAdventDay(g.ends_on)||!g.starts_on.startsWith(year+"-")||!g.ends_on.startsWith(year+"-")||g.starts_on>g.ends_on||![g.url,g.terms_url,g.source_audit.evidence_url].every(https))return false;seen.add(g.id);series.add(key);return true});return {schema_version:1,confirmed,review_candidates:[]}}

// Reject impossible or future evidence dates rather than trusting a year prefix.
function validEvidenceDate(value,asOf){const d=new Date(value+"T00:00:00Z");return !Number.isNaN(d.getTime())&&d.toISOString().slice(0,10)===value&&(!asOf||value<=asOf)}
// The exported file can be used as input to research; historical links are hints only.
export function priorityResearchQueue(exported,archive,targetYear=2027){
 if(!Number.isInteger(targetYear)||targetYear<2027||targetYear>2099)throw Error("Ungültiges Zieljahr");
 const items=validateList(exported),index=new Map();
 for(const g of archive?.confirmed??[]){const key=seriesKey(g);if(key){if(index.has(key))throw Error("Mehrdeutige historische Kalender-ID: "+key);index.set(key,g)}}
 return {schema_version:1,target_year:targetYear,priorities:items.map(g=>{const old=index.get(g.series_id);return {...g,status:"pending_revalidation",historical_year:old?2026:null,historical_calendar_id:old?.id??null,historical_url:old?.url??null,historical_terms_url:old?.terms_url??null}})};
}
