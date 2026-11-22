"""Explicit SYNTHETIC UI contract only; does not fetch or profile real markets."""
from genesis_knowledge.tests.test_strategy_iterations import fixture
from genesis_knowledge.strategy_iterations.engine import PROTOCOL,PROTOCOL_HASH,validate_protocol
from genesis_knowledge.strategy_iterations.signals import IDS,CANDIDATES
from genesis_knowledge.strategy_iterations.replay import replay
from genesis_knowledge.strategy_iterations.metrics import founder
from genesis_knowledge.evaluation_lab.engine import audit_strategy
from genesis_knowledge.market_replay import vision
from genesis_knowledge.market_replay.observations import sha,canonical,utc

def feed_fixture():
 o=fixture();r={n:{str(m):replay(o,n,stress=m) for m in (1,2,5)} for n in IDS};strategies={}
 for n,rs in r.items():
  old='sma_10_30' if n=='sma_hysteresis_v1' else 'genesis_wick';m=founder(rs['1'],r[old]['1']);m['comparison_strategy']=old;a=audit_strategy(o,rs['1'])
  a['gross_counterfactual'].pop('curve')
  strategies[n]={'candidate_version':n,'role':'GENESIS_CANDIDATE' if n in CANDIDATES else 'INDEPENDENT_CONTROL','status':'INSUFFICIENT_EVIDENCE','promotion':'NONE; RETROSPECTIVE_NONPRODUCTION_ONLY','founder':m,'efficiency':{'composite_pct':None,'status':'NOT_MEASURED'},'after_costs':rs,'cost_attribution':a,'statistics':a['statistics'],'capital_matched':{'net_return_pct':'0'},'paired_bootstrap':{},'profiling':None}
 return {'schema':'GenesisEffectivenessFeed/1','run_id':PROTOCOL['experiment_id'],'protocol_sha256':PROTOCOL_HASH,'implementation_sha256':sha(canonical(validate_protocol())),'source':vision.IDENTITY,'rights_scope':vision.SCOPE,'rights_profile_sha256':vision.PROFILE_HASH,'simulated':True,'broker_enabled':False,'live_signals':False,'ml_training':False,'evidence_class':'SYNTHETIC_CONTRACT_FIXTURE','classification':'EXPOSED_DIAGNOSTIC','exposure_after_read':'EXPOSED_RETROSPECTIVE / KNOWN_OUTCOME','month':'2026-10','period_start_utc':utc(o.bars[0].time),'period_end_utc':utc(o.bars[-1].time+300),'receipt_utc':utc(o.received),'raw_sha256':o.raw_sha256,'sample_bars':len(o.bars),'prewarm_bars':2400,'initial_cash':'1000','entry_budget':'100','costs':PROTOCOL['costs'],'strategies':strategies,'determinism':{'runs':20,'unique_hashes':1,'output_sha256':'a'*64},'telemetry_method':None,'research_job':{},'trial_budget':{'genesis_candidates':3,'independent_controls':2,'frozen_controls':4,'parameter_search':False},'limitations':['Synthetic contract, NOT measured historical performance.'],'attribution':'SYNTHETIC_CONTRACT_FIXTURE / invented values only'}
if __name__=='__main__':print(canonical(feed_fixture()).decode())
