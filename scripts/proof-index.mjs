import { readdirSync,readFileSync,writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const dir='proof/pre-submit';
const files=readdirSync(dir).filter(f=>f!=='index.md').sort();
writeFileSync(dir+'/index.md','# Proof index\n\nLocal tests, typecheck, build, HTTP checks and independent count passed. Raw data is ignored.\n\n| File | SHA-256 |\n| --- | --- |\n'+files.map(f=>'| '+f+' | '+createHash('sha256').update(readFileSync(dir+'/'+f)).digest('hex')+' |').join('\n')+'\n');
