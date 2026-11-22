import {readFileSync} from 'node:fs';import {validateResearchEnvelope,researchContentHash} from '../terminal/research-contract.js';
const file=process.argv[2]??new URL('../contracts/v1/vectors.json',import.meta.url);const rows=JSON.parse(readFileSync(file,'utf8'));const hashes=[];
for(const v of rows){let e;try{e=await validateResearchEnvelope(v.raw);}catch(err){if(v.accepted)throw err;hashes.push('REJECT');continue;}if(!v.accepted)throw Error('Accepted invalid '+v.id);const hash=await researchContentHash(e);if(hash!==v.content_sha256)throw Error('Hash mismatch '+v.id);hashes.push(hash);}
console.log(JSON.stringify({count:rows.length,sha256:await researchContentHash(hashes)}));
