// ResearchCanonical/1; integer numbers only, decimal finance strings, UTF-16 key order.
export const MAX_RESEARCH_BYTES=256*1024;
const fail=m=>{throw new Error(m);};const denied=new Set(['__proto__','prototype','constructor']);
function checked(v,d=0,legacy=false){
 if(d>32)fail('DEPTH_LIMIT');if(v===null||typeof v==='boolean')return v;
 if(typeof v==='number'){if(legacy?!Number.isFinite(v):!Number.isSafeInteger(v))fail('INTEGER_BOUND');return v;}
 if(typeof v==='string'){for(const c of v){const n=c.codePointAt(0);if(n>=0xD800&&n<=0xDFFF)fail('INVALID_UNICODE');}if(new TextEncoder().encode(v).length>MAX_RESEARCH_BYTES)fail('STRING_LIMIT');return v;}
 if(Array.isArray(v)){if(v.length>(legacy?10000:128))fail('ARRAY_LIMIT');return v.map(x=>checked(x,d+1,legacy));}
 if(v&&typeof v==='object'){const keys=Object.keys(v).sort();if(keys.length>64||keys.some(k=>denied.has(k)))fail('OBJECT_KEYS');return Object.fromEntries(keys.map(k=>[checked(k,d+1,legacy),checked(v[k],d+1,legacy)]));}
 fail('UNSUPPORTED_SCALAR');
}
export function canonicalResearch(v){
 const encode=x=>Array.isArray(x)?'['+x.map(encode).join(',')+']':x&&typeof x==='object'?'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+encode(x[k])).join(',')+'}':JSON.stringify(x);
 const text=encode(checked(v));if(new TextEncoder().encode(text).length>MAX_RESEARCH_BYTES)fail('BODY_LIMIT');return text;
}
function parseDocument(raw,legacy){
 if(typeof raw!=='string'||new TextEncoder().encode(raw).length>MAX_RESEARCH_BYTES)fail('BODY_LIMIT');let i=0;
 const ws=()=>{while(/[\x20\t\r\n]/.test(raw[i]??'!'))i++;};
 function string(){const start=i++;while(i<raw.length){const c=raw[i++];if(c==='\\'){i++;continue;}if(c==='"')return JSON.parse(raw.slice(start,i));}fail('STRING');}
 function value(depth=0){
  if(depth>32)fail('DEPTH_LIMIT');ws();const c=raw[i];
  if(c==='"')return string();
  if(c==='{'){i++;ws();const out=Object.create(null);if(raw[i]==='}'){i++;return out;}for(;;){ws();if(raw[i]!=='"')fail('KEY');const k=string();if(Object.hasOwn(out,k))fail('DUPLICATE_KEY');if(denied.has(k))fail('OBJECT_KEYS');ws();if(raw[i++]!==':')fail('COLON');out[k]=value(depth+1);ws();const end=raw[i++];if(end==='}')return out;if(end!==',')fail('OBJECT');}}
  if(c==='['){i++;ws();const out=[];if(raw[i]===']'){i++;return out;}for(;;){out.push(value(depth+1));if(out.length>128)fail('ARRAY_LIMIT');ws();const end=raw[i++];if(end===']')return out;if(end!==',')fail('ARRAY');}}
  for(const [token,result]of [['true',true],['false',false],['null',null]])if(raw.startsWith(token,i)){i+=token.length;return result;}
  const match=raw.slice(i).match(legacy?/^-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?/:/^-?(?:0|[1-9][0-9]*)/);if(!match)fail('VALUE');i+=match[0].length;if(!legacy&&/[.eE]/.test(raw[i]??'!'))fail('NON_INTEGER_OR_NONFINITE_NUMBER');return Number(match[0]);
 }
 const v=value();ws();if(i!==raw.length)fail('TRAILING_INPUT');return checked(v,0,legacy);
}
export const strictResearchParse=raw=>parseDocument(raw,false);
export const strictLegacyParse=raw=>parseDocument(raw,true);
