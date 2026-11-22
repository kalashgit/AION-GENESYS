import index from '../contracts/v1/contracts.schema.json' with {type:'json'};
import {strictResearchParse,strictLegacyParse,canonicalResearch} from './research-codec.js';
const defs=index.$defs,kinds={EVIDENCE:'EvidenceRecord/1',HYPOTHESIS:'Hypothesis/1',EXPERIMENT:'ExperimentSpec/1',EVALUATION:'EvaluationReceipt/1',LEARNING:'EvidenceLearningRecord/1',MODEL_CALL:'ModelCall/1',LEGACY:'LegacyProjection/1'};
const fail=reason=>{throw new Error(reason);};
function legacyCheck(p){
 const doc=strictLegacyParse(p.legacy_json);if(!doc||doc.schema!==p.legacy_schema)fail('LEGACY_VERSION_BINDING');
 const denied=new Set(['broker_orders','execution_authority','live_signals','live_execution','ml_training','model_training_authorized','strategy_promotion','automatic_memory_promotion','weights_updated']);
 function visit(v){if(v&&typeof v==='object')for(const[k,x]of Object.entries(v)){if(denied.has(k)&&x!==false&&x!==0)fail('LEGACY_AUTHORITY');visit(x);}}visit(doc);
}
function check(v,s){
 if(s.$ref)return check(v,defs[s.$ref.replace('#/$defs/','')]);
 if(s.anyOf){for(const branch of s.anyOf){try{check(v,branch);return;}catch{}}fail('SCHEMA_UNION');}
 if('const'in s&&v!==s.const)fail('SCHEMA_CONST');if(s.enum&&!s.enum.includes(v))fail('SCHEMA_ENUM');
 if(s.type==='object'){if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).length!==s.required.length||s.required.some(k=>!Object.hasOwn(v,k)))fail('SCHEMA_FIELDS');for(const[k,x]of Object.entries(v))check(x,s.properties[k]);}
 else if(s.type==='array'){if(!Array.isArray(v)||v.length<s.minItems||v.length>s.maxItems)fail('SCHEMA_ARRAY');for(const x of v)check(x,s.items);}
 else if(s.type==='string'){if(typeof v!=='string'||[...v].length<s.minLength||[...v].length>s.maxLength)fail('SCHEMA_STRING');if(s.pattern&&new RegExp(s.pattern).exec(v)?.[0]!==v)fail('SCHEMA_PATTERN');}
 else if(s.type==='integer'){if(!Number.isSafeInteger(v)||v<s.minimum||v>s.maximum)fail('SCHEMA_INTEGER');}
 else if(s.type==='boolean'&&typeof v!=='boolean')fail('SCHEMA_BOOLEAN');else if(s.type==='null'&&v!==null)fail('SCHEMA_NULL');
}
const unsigned=v=>Array.isArray(v)?v.map(unsigned):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).filter(([k])=>k!=='signature').map(([k,x])=>[k,unsigned(x)])):v;
export async function researchContentHash(v){const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(canonicalResearch(unsigned(v))));return [...new Uint8Array(hash)].map(x=>x.toString(16).padStart(2,'0')).join('');}
export function validateResearchObject(value){
 const v=strictResearchParse(canonicalResearch(value)),name=v?.schema;if(typeof name!=='string'||!defs[name.replace('/','_')])fail('UNKNOWN_CONTRACT_VERSION');check(v,defs[name.replace('/','_')]);
 if(name==='EvidenceRecord/1'&&v.event_ms>v.observed_ms)fail('FUTURE_EVIDENCE');if(v.scope&&v.scope.start_ms>=v.scope.end_ms)fail('SCOPE_INTERVAL');
 if(name==='Hypothesis/1'&&(Number(v.primary_endpoint.minimum_effect)<0||new Set(v.prior_evidence.map(x=>x.evidence_id)).size!==v.prior_evidence.length))fail('HYPOTHESIS_ENDPOINT_OR_REFS');
 if(name==='ExperimentSpec/1'){
  const ids=v.metrics.map(m=>m.metric_id);if(!ids.includes(v.primary_metric_id)||new Set(ids).size!==ids.length||new Set(v.seeds).size!==v.seeds.length)fail('UNREGISTERED_PRIMARY_OR_SEED');
  if(!v.arms.some(a=>a.role==='CANDIDATE')||!v.arms.some(a=>a.role==='BASELINE')||new Set(v.arms.map(a=>a.id)).size!==v.arms.length)fail('COMPARATOR_REQUIRED');
  if(['fee_bps','slippage_bps','full_spread_bps'].some(k=>Number(v.costs[k])<0))fail('NEGATIVE_COST');
  for(const s of v.splits)if(!(s.feature_start_ms<=s.feature_end_ms&&s.feature_end_ms<=s.label_start_ms&&s.label_start_ms<s.label_end_ms))fail('SPLIT_LOOKAHEAD');
 }
 if(name==='LegacyProjection/1')legacyCheck(v);
 if(name==='ModelCall/1'){
  if(v.status==='VALID'&&v.output_hash===null)fail('VALID_CALL_MISSING_OUTPUT');
  if(v.usage.source==='PROVIDER_REPORTED'&&(v.usage.prompt_tokens===null||v.usage.output_tokens===null))fail('REPORTED_USAGE_MISSING');
 }
 return v;
}
export async function validateResearchEnvelope(raw){
 const v=validateResearchObject(strictResearchParse(raw));if(v.schema!=='ResearchEnvelope/1')fail('ENVELOPE_VERSION_REQUIRED');const p=validateResearchObject(v.payload);
 if(kinds[v.kind]!==p.schema||v.payload_sha256!==await researchContentHash(p))fail('PAYLOAD_HASH_OR_KIND_MISMATCH');if(v.as_of_ms>v.created_ms)fail('FUTURE_CUTOFF');
 if(p.tenant&&p.tenant!==v.tenant)fail('CROSS_TENANT_BINDING');if(p.id&&p.id!==v.id)fail('ID_BINDING');
 if(p.schema==='EvidenceRecord/1'&&p.observed_ms>v.as_of_ms)fail('POST_CUTOFF_EVIDENCE');if(p.schema==='Hypothesis/1'&&p.prior_evidence.some(r=>r.observed_ms>v.as_of_ms))fail('POST_CUTOFF_REFERENCE');
 if(p.schema==='LegacyProjection/1'){
  // Preserve original IEEE754/numeric bytes; never use the new codec to rehash a legacy snapshot.
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(p.legacy_json));const hex=[...new Uint8Array(hash)].map(x=>x.toString(16).padStart(2,'0')).join('');if(hex!==p.legacy_sha256)fail('LEGACY_BYTES_CHANGED');
 }
 return v;
}
