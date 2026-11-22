import {readFileSync} from 'node:fs';import {createHash} from 'node:crypto';import {strictResearchParse,canonicalResearch} from '../terminal/research-codec.js';
const rows=JSON.parse(readFileSync(new URL('../contracts/vectors.json',import.meta.url),'utf8'));const hashes=[];
for(const v of rows){let result;try{const value=strictResearchParse(v.raw);result=createHash('sha256').update(canonicalResearch(value)).digest('hex');}catch(e){if(!v.reject)throw e;hashes.push('REJECT');continue;}if(v.reject||result!==v.sha256)throw Error('Vector mismatch '+v.id);hashes.push(result);}
console.log(JSON.stringify({schema:'ContractVectorReceipt/1',count:rows.length,normalized_sha256:createHash('sha256').update(JSON.stringify(hashes)).digest('hex')}));
