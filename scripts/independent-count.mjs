import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const [rawPath, derivedPath, expectedPath, outputPath] = process.argv.slice(2);
const rawBytes = readFileSync(rawPath);
const raw = JSON.parse(rawBytes);
const derived = JSON.parse(readFileSync(derivedPath));
const expected = JSON.parse(readFileSync(expectedPath));
const canonical = x => Array.isArray(x) ? '['+x.map(canonical).join(',')+']' : x && typeof x === 'object' ? '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}' : JSON.stringify(x);
const sha = x => createHash('sha256').update(x).digest('hex');
const seen = new Set(), daily = new Map(), counts = {};
const mark = f => counts[f] = (counts[f] ?? 0)+1;
for(const r of raw){
 const key=canonical(r);
 if(seen.has(key)){mark('duplicate');continue} seen.add(key);
 const fields=['date','service','region','requests','errors','p95_ms','cost_usd'];
 if(fields.some(k=>!(k in r))) throw Error('Schema mismatch');
 if(fields.some(k=>r[k]===null||r[k]===undefined||r[k]==='')){mark('missing');continue}
 const date = typeof r.date==='string' && !Number.isNaN(Date.parse(r.date)) ? new Date(r.date).toISOString().slice(0,10) : '';
 if(!date){mark('bad_date');continue}
 const nums=[r.requests,r.errors,r.p95_ms,r.cost_usd];
 if(typeof r.service!=='string'||typeof r.region!=='string'||nums.some(n=>typeof n!=='number'||!Number.isFinite(n))){mark('bad_type');continue}
 if(nums.some(n=>n<0)){mark('negative');continue}
 if(!derived.meta.services.includes(r.service)){mark('unknown_service');continue}
 const k=r.service+'/'+date;const d=daily.get(k)??{usage:0,errors:0,count:0};
 d.usage+=r.requests;d.errors+=r.errors;d.count++;daily.set(k,d);
}
const matches=derived.rows.every(r=>{const d=daily.get(r.service+'/'+r.date);return d&&d.usage===r.usage&&d.errors/d.count===r.error});
const affected=Object.values(counts).reduce((a,b)=>a+b,0);
const checks={rawHash:sha(rawBytes)===derived.meta.rawSha256,rowsHash:sha(canonical(derived.rows))===derived.meta.rowsSha256,dailyMatches:matches&&daily.size===derived.rows.length,rawCount:raw.length===derived.meta.rawRows,affectedCount:affected===derived.meta.affectedRows,cleanPercent:Math.round(1000*(1-affected/raw.length))/10===expected.cleanRowsPercent,serviceCount:derived.meta.services.length===expected.services.length};
const result={rawRows:raw.length,derivedRows:derived.rows.length,affectedRows:affected,counts,checks,pass:Object.values(checks).every(Boolean)};
writeFileSync(outputPath,JSON.stringify(result,null,2)+'\n');console.log(result);if(!result.pass)process.exitCode=1;
