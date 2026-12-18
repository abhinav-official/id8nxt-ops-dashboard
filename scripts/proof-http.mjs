import { writeFile } from 'node:fs/promises';
const base = process.env.BASE_URL ?? 'http://localhost:3000';
const paths = ['/api/health','/api/summary','/api/services','/api/usage?service=search&limit=5','/api/usage?limit=5','/api/usage?limit=-1','/api/usage?service=unknown','/api/usage?from=2026-10-30&to=2026-10-01','/api/missing'];
const results = [];
for (const path of paths) { const r = await fetch(base + path); results.push({path,status:r.status,body:await r.json()}); }
await writeFile('proof/pre-submit/api-responses.json', JSON.stringify(results,null,2)+'\n');
if (results.some((r,i)=>r.status !== [200,200,200,200,200,400,404,400,404][i])) process.exitCode=1;
console.log(results.map(r=>r.path+' '+r.status).join('\n'));
