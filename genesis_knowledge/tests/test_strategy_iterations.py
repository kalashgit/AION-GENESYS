"""Invented contract fixtures only; never fetch historical archives in tests."""
import copy,json,tempfile,unittest
from dataclasses import replace
from decimal import Decimal as D
from pathlib import Path
from genesis_knowledge.market_replay import vision,portfolio
from genesis_knowledge.market_replay.observations import Error,canonical,sha
from genesis_knowledge.tests.test_binance_vision import csv_bytes,NOW
from genesis_knowledge.strategy_iterations.signals import Signal,aggregate_4h,IDS
from genesis_knowledge.strategy_iterations.replay import replay
from genesis_knowledge.strategy_iterations.metrics import efficiency,founder
from genesis_knowledge.strategy_iterations.engine import validate_protocol,classification,deterministic

def fixture():return vision.parse_csv(csv_bytes(),received=NOW)

class IterationTests(unittest.TestCase):
 def test_protocol_pins_registration_and_frozen_sources(self):validate_protocol()
 def test_known_month_never_clean_holdout(self):
  self.assertEqual(classification('2026-10'),'EXPOSED_DIAGNOSTIC')
  with self.assertRaises(Error):classification('2026-12')
 def test_exact_candidate_budget(self):
  self.assertEqual(len([s for s in IDS if s.endswith('_v1') and not s.endswith('control_v1')]),3)
  with self.assertRaises(Error):Signal('unregistered_v2')
 def test_frozen_baseline_parity(self):
  o=fixture();p={'development_end_utc':vision.utc(o.start),'costs':{'fee_bps':'10','slippage_bps':'5','spread_bps':'10'},'risk':{'initial_cash':'1000','entry_fraction':'0.10'}}
  frozen=vision.score(o,p)
  for name in portfolio.STRATEGIES:
   for m in (1,2,5):
    a=replay(o,name,stress=m);b=frozen['strategies'][name] if m==1 else frozen['sensitivity'][str(m)][name]
    for k in ('equity','cash','units','net_return_pct','max_drawdown_pct','entries','exits','total_costs','equity_curve'):self.assertEqual(a[k],b[k],(name,m,k))
    for x,y in zip(a['journal'],b['journal']):
     for k in ('event','reason','decision_utc','execution_utc','units','costs'):self.assertEqual(x.get(k),y.get(k))
 def test_all_three_future_perturbation(self):
  o=fixture();bars=o.bars;cut=bars[40].time;changed=[]
  for b in bars:
   if b.time>=cut:
    b=replace(b,low=b.low*20,high=b.high*20,open=b.open*20,close=b.close*20)
    payload=[b.time,*map(portfolio.fmt,(b.low,b.high,b.open,b.close,b.volume))]
    b=replace(b,bar_id=sha(canonical(['BinanceVisionSpotBar/1',vision.IDENTITY,payload])))
   changed.append(b)
  for name in IDS:
   a=replay(o,name);b=replay(replace(o,bars=tuple(changed)),name)
   self.assertEqual(a['equity_curve'][:40],b['equity_curve'][:40])
   before=lambda r:[e for e in r['journal'] if e.get('execution_utc','9999')<vision.utc(cut)]
   self.assertEqual(before(a),before(b))
 def test_warmup_and_gap(self):
  bars=fixture().bars;s=Signal('sma_hysteresis_v1')
  for b in bars[:29]:self.assertNotEqual(s.step(b,False,0)[0],'BUY')
  s.step(bars[40],False,0);self.assertEqual(len(s.history),1)
 def test_cooldown_boundary(self):
  s=Signal('wick_cooldown_v1');s.exited(10000)
  self.assertEqual(s.cooldown_until,13600)
 def test_hysteresis_uses_both_trend_and_band(self):
  s=Signal('sma_hysteresis_v1');bars=fixture().bars
  for b in bars[:35]:s.step(b,False,0)
  self.assertGreater(s.ops,0)
  self.assertIn(s.step(bars[35],True,4)[0],('HOLD','SELL'))
 def test_four_hour_partial_not_fabricated(self):
  self.assertEqual(aggregate_4h(fixture().bars[:47]),[])
 def test_four_hour_exact_ohlc_and_gap_rejected(self):
  bars=vision.parse_csv(csv_bytes(offset=vision.START),received=NOW).bars;out=aggregate_4h(bars[:48]);self.assertEqual(len(out),1)
  self.assertEqual(out[0].volume,sum(b.volume for b in bars[:48]));self.assertEqual(out[0].high,max(b.high for b in bars[:48]))
  self.assertEqual(aggregate_4h(bars[:20]+bars[21:49]),[])
 def test_four_hour_mixed_identity_rejected(self):
  bars=list(fixture().bars[:48]);bars[-1]=replace(bars[-1],source_identity_sha256='0'*64)
  with self.assertRaises(Error):aggregate_4h(bars)
 def test_next_open_and_gap(self):
  o=fixture();r=replay(o,'buy_hold');e=r['journal'][0];self.assertEqual(e['decision_utc'],e['execution_utc'])
  r=replay(replace(o,bars=(o.bars[0],*o.bars[2:])),'buy_hold');self.assertEqual(r['journal'][0]['reason'],'GAP_NO_CAUSAL_FILL')
 def test_no_leverage_and_cost_stresses(self):
  o=fixture();r=[replay(o,'buy_hold',stress=m) for m in (1,2,5)]
  self.assertTrue(all(D(e['gross_cash_debit'])<=100 for e in r[0]['journal'] if e['event']=='BUY'))
  self.assertGreater(D(r[2]['total_costs']),D(r[0]['total_costs']))
  with self.assertRaises(Error):replay(o,'cash',stress=0)
 def test_source_rights_cannot_be_promoted(self):
  o=fixture()
  with self.assertRaises(Error):replay(replace(o,identity={**o.identity,'provider':'COINBASE'}),'wick_sma_gate_v1')
 def test_twenty_replays_no_timing_hash(self):
  o=fixture();r,d=deterministic(o,['wick_sma_gate_v1'],repeats=20);self.assertEqual(d['unique_hashes'],1)
 def test_founder_formulas_roundtrips(self):
  a={'net_return_pct':'-5','equity':'950','entries':10,'exits':9};b={'net_return_pct':'-1','equity':'990','entries':3,'exits':3}
  f=founder(b,a);self.assertEqual(float(f['learning_option_A_pp_per_iteration']),4);self.assertEqual(float(f['learning_option_B_fraction']),.8);self.assertEqual(f['completed_round_trips'],3)
 def test_founder_zero_loss_is_na(self):
  a={'net_return_pct':'0','equity':'1000','entries':0,'exits':0};self.assertIsNone(founder(a,a)['learning_option_B_fraction'])
 def test_composite_exact_weights_and_zero_model(self):
  a={'p95_signal_ms':2,'cpu_seconds_per_10000_bars':2,'peak_rss_mb':20,'model_calls_per_10000_bars':0,'model_tokens_per_10000_bars':0,'hotpath_ops_per_10000_bars':200,'processed_bars':1000}
  b={**a,'p95_signal_ms':1,'cpu_seconds_per_10000_bars':1,'peak_rss_mb':10,'hotpath_ops_per_10000_bars':100}
  x=efficiency(-5,-2.5,10,5,a,b);self.assertAlmostEqual(x['composite_pct'],50);self.assertEqual(x['eligible_resource_metrics'],['cpu_seconds_per_10000_bars','peak_rss_mb'])
 def test_missing_or_tiny_telemetry_not_zero(self):
  self.assertIsNone(efficiency(-5,-2,10,2,{}, {})['composite_pct'])
 def test_cash_cannot_game_learning(self):
  self.assertEqual(efficiency(-5,0,10,0,{}, {})['status'],'INELIGIBLE_NO_TRADING')

class AdditionalIterationTests(unittest.TestCase):
 def test_cooldown_actually_suppresses_and_allows_boundary(self):
  from unittest.mock import patch
  b=fixture().bars[0];s=Signal('wick_cooldown_v1');s.exited(b.time)
  with patch.object(portfolio,'signal',return_value=('BUY','FIXTURE_WICK')):
   self.assertEqual(s.step(b,False,0)[0],'FLAT')
   self.assertEqual(s.step(replace(b,time=b.time+11*300),False,0)[0],'BUY')
  self.assertEqual(s.skipped_signals,1)
 def test_hysteresis_inside_band_cannot_churn(self):
  bars=fixture().bars;s=Signal('sma_hysteresis_v1')
  for b in bars[:30]:s.step(replace(b,close=D('100')),False,0)
  self.assertEqual(s.step(replace(bars[30],close=D('100.05')),False,0)[0],'FLAT')
  self.assertEqual(s.step(replace(bars[31],close=D('100.20')),False,0)[0],'BUY')
 def test_four_hour_control_fills_only_after_complete_warmup(self):
  from genesis_knowledge.market_replay.authorized import ResearchBar
  bars=[]
  for i in range(2500):
   t=vision.START+i*300;p=D(100)+D(i)/10;values=[t,*map(portfolio.fmt,(p-1,p+2,p,p+1,D(7)))]
   bars.append(ResearchBar(t,p-1,p+2,p,p+1,D(7),sha(canonical(['BinanceVisionSpotBar/1',vision.IDENTITY,values])),sha(canonical(vision.IDENTITY))))
  o=replace(fixture(),bars=tuple(bars),start=vision.START)
  for name in ('ema20_50_4h_long_flat_control_v1','donchian20_10_4h_control_v1'):
   r=replay(replace(o,bars=tuple(bars[2400:])),name,warmup_bars=tuple(bars[:2400]));self.assertEqual(r['entries'],1)
   event=next(e for e in r['journal'] if e['event']=='BUY');fill=vision.stamp(event['execution_utc']);self.assertEqual(fill%14400,0);self.assertGreaterEqual(fill,vision.START+51*14400)
 def test_profile_has_real_units_and_zero_model_work(self):
  from genesis_knowledge.strategy_iterations.profiling import measure,encode
  bs=fixture().bars;r=measure('sma_hysteresis_v1',{'bars':encode(bs),'prefix':[],'events':{'sma_hysteresis_v1':[]}})
  self.assertEqual(r['processed_bars'],70);self.assertGreater(r['cpu_seconds_per_10000_bars'],0);self.assertGreater(r['peak_rss_mb'],0);self.assertEqual(r['model_calls_per_10000_bars'],0)
 def test_common_window_prewarms_every_strategy(self):
  from genesis_knowledge.strategy_iterations.engine import scenario
  o=fixture()
  with self.assertRaises(Error):scenario(o)
 def test_parameter_mutation_rejected(self):
  from unittest.mock import patch
  from genesis_knowledge.strategy_iterations import engine
  with patch.dict(engine.PROTOCOL,{'candidate_budget':4}):
   with self.assertRaises(Error):engine.validate_protocol()
 def test_resource_regressions_are_not_clipped(self):
  a={'p95_signal_ms':1,'cpu_seconds_per_10000_bars':1,'peak_rss_mb':1,'model_calls_per_10000_bars':0,'model_tokens_per_10000_bars':0,'hotpath_ops_per_10000_bars':1,'processed_bars':1000};b={**a,'p95_signal_ms':2,'cpu_seconds_per_10000_bars':2,'peak_rss_mb':2,'hotpath_ops_per_10000_bars':2}
  e=efficiency(-1,-1,10,10,a,b);self.assertLess(e['composite_pct'],0)

class ChallengeArchiveTests(unittest.TestCase):
 def test_two_month_allowlist_and_optin_precede_requests(self):
  from genesis_knowledge.strategy_iterations import archives
  self.assertEqual(archives.spec('2026-05')['end'],archives.spec('2026-06')['start'])
  with self.assertRaises(Error):archives.spec('2026-07')
  with tempfile.TemporaryDirectory() as tmp:
   path=Path(tmp)/'new'
   with self.assertRaises(Error):archives.collect('2026-05',path,accept=False,protocol_hash='a'*64,opener=lambda *a,**k:self.fail('No request before opt-in'))
   self.assertFalse(path.exists())
 def test_challenge_checksum_and_microsecond_period(self):
  import io,zipfile
  from genesis_knowledge.strategy_iterations import archives
  s=archives.spec('2026-05');raw=csv_bytes(offset=s['start']);stream=io.BytesIO()
  with zipfile.ZipFile(stream,'w',zipfile.ZIP_DEFLATED) as z:z.writestr(s['csv_name'],raw)
  data=stream.getvalue();checksum=(sha(data)+'  '+s['zip_name']+'\n').encode()
  self.assertEqual(archives.unpack(data,checksum,s),raw)
  o=archives.parse(raw,s,received=NOW);self.assertEqual(len(o.bars),70);self.assertEqual(o.bars[0].time,s['start'])
  with self.assertRaises(Error):archives.unpack(data,b'0'*64+b'  '+s['zip_name'].encode(),s)

class ProcessMemoryRegressionTests(unittest.TestCase):
 def test_memory_counter_excludes_inherited_parent_peak(self):
  import subprocess,sys
  code="""import subprocess,sys
allocation=bytearray(96*1024*1024)
child='from genesis_knowledge.strategy_iterations.profiling import process_peak_rss_mb; import resource,json; print(json.dumps([process_peak_rss_mb(),resource.getrusage(resource.RUSAGE_SELF).ru_maxrss/1024]))'
print(subprocess.check_output([sys.executable,'-c',child],text=True))
"""
  actual,inherited=json.loads(subprocess.check_output([sys.executable,'-c',code],text=True))
  self.assertGreater(actual,0);self.assertLess(actual,inherited)
