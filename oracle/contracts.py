"""Small read-only I03 projection. No model dispatch, evaluation or promotion authority."""
from contracts.research import read_envelope,validate
from contracts.codec import ContractError

def inspect_research(raw,*,tenant):
 e=read_envelope(raw)
 if e['tenant']!=tenant:raise ContractError('CROSS_TENANT_INSPECTION')
 p=e['payload']
 return validate({'schema':'OracleResearchInspection/1','envelope_id':e['id'],'kind':e['kind'],'payload_sha256':e['payload_sha256'],'source_state':'UNVERIFIED_SOURCE_REPORTED','as_of_ms':e['as_of_ms'],
  'observations':[p['statement']] if p['schema']=='EvidenceRecord/1' else [],'hypothesis':p.get('claim'),'competing_explanation':p.get('competing_explanation'),'falsifier':p.get('falsifier'),'unknowns':p.get('unknowns',[]),
  'model_state':p.get('status','NOT_MEASURED') if p['schema']=='ModelCall/1' else 'NOT_MEASURED','memory_change':'NOT_APPROVED','reasoning_gain':'NOT_MEASURED','weights_change':'NOT_MEASURED','orders_authorized':False})
