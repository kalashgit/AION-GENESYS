"""Strict I03 contracts; shape/hash validity conveys no rights or independent approval."""
from dataclasses import dataclass
from decimal import Decimal
import hashlib,json,math
from pathlib import Path
from .codec import ContractError,canonical,loads,digest,MAX_BYTES
SCHEMAS=json.loads((Path(__file__).parent/'v1/contracts.schema.json').read_bytes())['$defs']
KINDS={'EVIDENCE':'EvidenceRecord/1','HYPOTHESIS':'Hypothesis/1','EXPERIMENT':'ExperimentSpec/1','EVALUATION':'EvaluationReceipt/1','LEARNING':'EvidenceLearningRecord/1','MODEL_CALL':'ModelCall/1','LEGACY':'LegacyProjection/1'}
LEGACY={'OracleGenesysRequest/2','FounderMetricSummary/1','OracleEvidenceIntake/1','CampaignResearchCycle/1'}

def _same(a,b):return type(a) is type(b) and a==b

def check(value,rule):
 import re
 if '$ref' in rule:return check(value,SCHEMAS[rule['$ref'].removeprefix('#/$defs/')])
 if 'anyOf' in rule:
  for branch in rule['anyOf']:
   try:check(value,branch);return
   except ContractError:pass
  raise ContractError('SCHEMA_UNION')
 if 'const' in rule and not _same(value,rule['const']):raise ContractError('SCHEMA_CONST')
 if 'enum' in rule and not any(_same(value,v) for v in rule['enum']):raise ContractError('SCHEMA_ENUM')
 t=rule.get('type')
 if t=='object':
  if type(value) is not dict or set(value)!=set(rule['required']):raise ContractError('SCHEMA_FIELDS')
  for k,v in value.items():check(v,rule['properties'][k])
 elif t=='array':
  if type(value) is not list or not rule.get('minItems',0)<=len(value)<=rule['maxItems']:raise ContractError('SCHEMA_ARRAY')
  for v in value:check(v,rule['items'])
 elif t=='string':
  if type(value) is not str or not rule.get('minLength',0)<=len(value)<=rule['maxLength']:raise ContractError('SCHEMA_STRING')
  if 'pattern' in rule and not re.fullmatch(rule['pattern'],value):raise ContractError('SCHEMA_PATTERN')
 elif t=='integer':
  if type(value) is not int or not rule['minimum']<=value<=rule['maximum']:raise ContractError('SCHEMA_INTEGER')
 elif t=='boolean' and type(value) is not bool:raise ContractError('SCHEMA_BOOLEAN')
 elif t=='null' and value is not None:raise ContractError('SCHEMA_NULL')

def unsigned(value):
 if isinstance(value,dict):return {k:unsigned(v) for k,v in value.items() if k!='signature'}
 if isinstance(value,list):return [unsigned(v) for v in value]
 return value

def content_digest(value):return digest(unsigned(value))

def validate(value):
 value=loads(canonical(value));name=value.get('schema') if isinstance(value,dict) else None
 if not isinstance(name,str) or name.replace('/','_') not in SCHEMAS:raise ContractError('UNKNOWN_CONTRACT_VERSION')
 check(value,SCHEMAS[name.replace('/','_')])
 if name=='EvidenceRecord/1' and value['event_ms']>value['observed_ms']:raise ContractError('FUTURE_EVIDENCE')
 if 'scope' in value and value['scope']['start_ms']>=value['scope']['end_ms']:raise ContractError('SCOPE_INTERVAL')
 if name=='Hypothesis/1':
  if Decimal(value['primary_endpoint']['minimum_effect'])<0:raise ContractError('NEGATIVE_MIN_EFFECT')
  if len({v['evidence_id'] for v in value['prior_evidence']})!=len(value['prior_evidence']):raise ContractError('DUPLICATE_EVIDENCE_REF')
 if name=='ExperimentSpec/1':
  ids=[m['metric_id'] for m in value['metrics']]
  if value['primary_metric_id'] not in ids or len(set(ids))!=len(ids) or len(set(value['seeds']))!=len(value['seeds']):raise ContractError('UNREGISTERED_PRIMARY_OR_SEED')
  if not any(a['role']=='CANDIDATE' for a in value['arms']) or not any(a['role']=='BASELINE' for a in value['arms']):raise ContractError('COMPARATOR_REQUIRED')
  if len({a['id'] for a in value['arms']})!=len(value['arms']):raise ContractError('DUPLICATE_ARM')
  if any(Decimal(value['costs'][k])<0 for k in ('fee_bps','slippage_bps','full_spread_bps')):raise ContractError('NEGATIVE_COST')
  for split in value['splits']:
   if not split['feature_start_ms']<=split['feature_end_ms']<=split['label_start_ms']<split['label_end_ms']:raise ContractError('SPLIT_LOOKAHEAD')
 if name=='LegacyProjection/1':
  if hashlib.sha256(value['legacy_json'].encode()).hexdigest()!=value['legacy_sha256']:raise ContractError('LEGACY_BYTES_CHANGED')
  if _legacy_decode(value['legacy_json'])['schema']!=value['legacy_schema']:raise ContractError('LEGACY_VERSION_BINDING')
 if name=='ModelCall/1':
  if value['status']=='VALID' and value['output_hash'] is None:raise ContractError('VALID_CALL_MISSING_OUTPUT')
  if value['usage']['source']=='PROVIDER_REPORTED' and any(value['usage'][k] is None for k in ('prompt_tokens','output_tokens')):raise ContractError('REPORTED_USAGE_MISSING')
 return value

def envelope(payload,*,tenant,created_ms,as_of_ms,producer_sha):
 payload=validate(payload);kind=next((k for k,v in KINDS.items() if payload['schema']==v),None)
 if not kind:raise ContractError('UNENVELOPABLE_VERSION')
 result={'schema':'ResearchEnvelope/1','id':payload.get('id','legacy:'+content_digest(payload)[:32]),'tenant':tenant,'kind':kind,'mode':'READ_ONLY_RESEARCH','created_ms':created_ms,'as_of_ms':as_of_ms,'producer_sha':producer_sha,'payload_sha256':content_digest(payload),'payload':payload,'authority_ref':'unverified:local'}
 return read_envelope(canonical(result))

def read_envelope(raw):
 value=loads(raw);validate(value)
 if value['schema']!='ResearchEnvelope/1':raise ContractError('ENVELOPE_VERSION_REQUIRED')
 payload=validate(value['payload'])
 if KINDS[value['kind']]!=payload['schema'] or value['payload_sha256']!=content_digest(payload):raise ContractError('PAYLOAD_HASH_OR_KIND_MISMATCH')
 if value['as_of_ms']>value['created_ms']:raise ContractError('FUTURE_CUTOFF')
 if 'tenant' in payload and payload['tenant']!=value['tenant']:raise ContractError('CROSS_TENANT_BINDING')
 if 'id' in payload and payload['id']!=value['id']:raise ContractError('ID_BINDING')
 if payload['schema']=='EvidenceRecord/1' and payload['observed_ms']>value['as_of_ms']:raise ContractError('POST_CUTOFF_EVIDENCE')
 if payload['schema']=='Hypothesis/1' and any(r['observed_ms']>value['as_of_ms'] for r in payload['prior_evidence']):raise ContractError('POST_CUTOFF_REFERENCE')
 return value

@dataclass(frozen=True)
class Envelope:
 encoded:bytes
 def __post_init__(self):read_envelope(self.encoded)
 @classmethod
 def parse(cls,raw):return cls(canonical(read_envelope(raw)))
 def document(self):return loads(self.encoded)

def quarantine(raw):
 try:return {'status':'SHAPE_HASH_VALID_NOT_AUTHORIZED','envelope':read_envelope(raw)}
 except ContractError as e:return {'schema':'ContractQuarantine/1','status':'QUARANTINED','reason':str(e),'body_sha256':hashlib.sha256(raw.encode() if isinstance(raw,str) else raw).hexdigest()}

def _legacy_decode(raw):
 # Opaque preservation is not a replacement for each owning legacy validator.
 def pairs(xs):
  result={}
  for k,v in xs:
   if k in result or k in {'__proto__','constructor','prototype'}:raise ContractError('LEGACY_DUPLICATE_OR_PROTOTYPE')
   result[k]=v
  return result
 def constant(_):raise ContractError('LEGACY_NONFINITE')
 try:doc=json.loads(raw,object_pairs_hook=pairs,parse_constant=constant)
 except (ValueError,TypeError) as e:raise ContractError('LEGACY_JSON') from e
 if not isinstance(doc,dict) or doc.get('schema') not in LEGACY:raise ContractError('LEGACY_VERSION')
 def safety(v,depth=0):
  if depth>32:raise ContractError('LEGACY_DEPTH')
  if isinstance(v,float) and not math.isfinite(v):raise ContractError('LEGACY_NONFINITE')
  if isinstance(v,dict):
   for k,x in v.items():
    if k in {'broker_orders','execution_authority','live_signals','live_execution','ml_training','model_training_authorized','strategy_promotion','automatic_memory_promotion','weights_updated'} and x not in (False,0):raise ContractError('LEGACY_AUTHORITY')
    safety(x,depth+1)
  if isinstance(v,list):
   for x in v:safety(x,depth+1)
 safety(doc);return doc

def adapt_legacy(raw):
 if type(raw) is bytes:raw=raw.decode('utf8')
 if type(raw) is not str or len(raw.encode())>180000:raise ContractError('LEGACY_SIZE')
 doc=_legacy_decode(raw)
 return validate({'schema':'LegacyProjection/1','legacy_schema':doc['schema'],'legacy_json':raw,'legacy_sha256':hashlib.sha256(raw.encode()).hexdigest(),'trust':'UNVERIFIED_SOURCE_REPORTED','rights_effect':'NONE','training_approved':False,'promotion_approved':False})

def unwrap_legacy(projection):return validate(projection)['legacy_json']
