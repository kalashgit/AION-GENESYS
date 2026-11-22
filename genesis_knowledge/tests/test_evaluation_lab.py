"""Invented fixtures only. No dataset downloads or provider prices in tests."""
import copy,json,tempfile,unittest
from dataclasses import replace
from decimal import Decimal
from pathlib import Path
from genesis_knowledge.market_replay.observations import Error,canonical,sha
from genesis_knowledge.tests.test_binance_vision import mock_fetch,NOW,csv_bytes,archive
from genesis_knowledge.market_replay import vision
from genesis_knowledge.evaluation_lab.engine import (PROTOCOL,validate_protocol,Registry,regime,bootstrap,
    audit_strategy,risk_match,promotion,diagnose,fold,validate_partition)
from genesis_knowledge.evaluation_lab.archives import spec,unpack,parse

def ledger():
    obs=vision.parse_csv(csv_bytes(),received=NOW)
    protocol={'development_end_utc':vision.utc(vision.START+(8928*60//100)*300),'costs':PROTOCOL['costs'],'risk':PROTOCOL['risk']}
    return obs,vision.score(obs,protocol)

class ProtocolTests(unittest.TestCase):
    def test_frozen_rule_and_sources(self):validate_protocol()
    def test_october_cannot_become_holdout(self):
        with self.assertRaises(Error):validate_partition('2026-10','RESERVED_HOLDOUT')
    def test_calendar_and_reserved_are_distinct(self):
        self.assertEqual(PROTOCOL['calendar']['2026-09'],'VALIDATION');self.assertFalse(PROTOCOL['reserved']['fetch_allowed'])
    def test_registry_logs_reads_and_trials(self):
        with tempfile.TemporaryDirectory() as tmp:
            r=Registry(Path(tmp)/'events.jsonl');r.read('2026-10','EXPOSED_DIAGNOSTIC','a'*64)
            self.assertEqual(r.events[-1]['kind'],'DATA_READ');self.assertEqual(r.events[0]['label'],'EXPOSED_DIAGNOSTIC')
    def test_unregistered_variant_is_counted_and_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            r=Registry(Path(tmp)/'events.jsonl')
            with self.assertRaises(Error):r.trial('wick-lookback-4',source='DEVELOPMENT')
            self.assertEqual(len(r.events),1);self.assertEqual(r.events[0]['kind'],'HYPOTHESIS_ATTEMPT')
    def test_validation_cannot_write_development_curriculum(self):
        with tempfile.TemporaryDirectory() as tmp:
            r=Registry(Path(tmp)/'events.jsonl')
            with self.assertRaises(Error):r.propose({'lookback':4},source='VALIDATION')
    def test_embargo_and_purge(self):
        f=fold('2026-07');self.assertEqual(f['evaluation_start']-f['split'],900)
        self.assertEqual(f['split']-f['train_end'],900);self.assertLess(f['evaluation_end'],f['month_end'])

class AccountingTests(unittest.TestCase):
    def test_exact_fee_spread_slippage_reconcile(self):
        obs,result=ledger();r=audit_strategy(obs,result['strategies']['buy_hold'])
        self.assertLess(abs(Decimal(r['reconciliation_residual'])),Decimal('1e-24'))
        self.assertEqual(r['gross_counterfactual']['mode'],'DIAGNOSTIC_FIXED_SIGNALS_FIXED_QUANTITIES')
    def test_closed_trade_distribution_and_segmentation(self):
        obs,result=ledger();a=audit_strategy(obs,result['strategies']['sma_10_30'])
        self.assertEqual(sum(b['trades'] for b in a['segments']['session'].values()),a['statistics']['closed_trades'])
    def test_signal_and_next_fill_chronology(self):
        obs,result=ledger();r=copy.deepcopy(result['strategies']['buy_hold']);e=next(e for e in r['journal'] if e['event']=='BUY');e['execution_utc']=vision.utc(vision.START)
        with self.assertRaises(Error):audit_strategy(obs,r)
    def test_missing_costs_fail_closed(self):
        obs,result=ledger();r=copy.deepcopy(result['strategies']['buy_hold']);r['cost_assumptions']['spread_bps']=None
        with self.assertRaises(Error):audit_strategy(obs,r)
    def test_no_cash_creation_from_journal_tamper(self):
        obs,result=ledger();r=copy.deepcopy(result['strategies']['buy_hold']);r['journal'][0]['gross_cash_debit']='1'
        with self.assertRaises(Error):audit_strategy(obs,r)
    def test_exposure_matching_never_adds_leverage(self):
        obs,result=ledger();out=risk_match(obs,result['strategies'])
        self.assertTrue(all(Decimal(x['scale'])<=1 for x in out.values()))
    def test_zero_cost_not_executable(self):
        obs,result=ledger();a=audit_strategy(obs,result['strategies']['cash']);self.assertFalse(a['gross_counterfactual']['executable'])

class EvidenceTests(unittest.TestCase):
    def test_regimes_ignore_future_bars(self):
        obs,_=ledger();cut=obs.bars[40].time+300;a=regime(obs.bars,cut)
        changed=tuple(replace(b,close=b.close*20) if b.time>=cut else b for b in obs.bars)
        self.assertEqual(a,regime(changed,cut))
    def test_bootstrap_seed_deterministic_and_small_samples_honest(self):
        days={f'd{i}':str(i-10) for i in range(12)}
        self.assertEqual(bootstrap(days),bootstrap(days));self.assertIsNone(bootstrap({'one':'1'})['interval'])
    def test_exposed_positive_result_still_not_promoted(self):
        out=promotion(net1='1',net2='1',classification='EXPOSED_DIAGNOSTIC',blocks=50,trades=200,consistent=True,drawdown='1',relative='1')
        self.assertNotEqual(out['status'],'PAPER_SHADOW_ELIGIBLE');self.assertFalse(out['live_execution'])
    def test_negative_is_failed_after_costs(self):
        self.assertEqual(promotion(net1='-1',net2='-2',classification='VALIDATION',blocks=50,trades=200,consistent=True,drawdown='1',relative='1')['status'],'FAILED_AFTER_COSTS')
    def test_checksum_period_and_microseconds(self):
        s=spec('2026-10');z,c=archive();raw=unpack(z,c,s);self.assertEqual(len(parse(raw,s,received=NOW).bars),70)
        with self.assertRaises(Error):unpack(z,b'0'*64+b'  '+s['zip_name'].encode(),s)
        with self.assertRaises(Error):spec('2026-12')
    def test_diagnose_schema_and_twenty_replays(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);p=root/'capture';mock_fetch(p)
            out=diagnose(p,root/'out',accept=True,as_of=NOW,contract_fixture=True)
            self.assertEqual(out['schema'],'GenesisEvaluationFeed/1');self.assertEqual(out['classification'],'EXPOSED_DIAGNOSTIC')
            self.assertEqual(out['determinism']['runs'],20);self.assertFalse(out['broker_enabled'])

class AdditionalLabTests(unittest.TestCase):
    def test_open_position_segments_reconcile_full_pnl(self):
        obs,result=ledger();a=audit_strategy(obs,result['strategies']['buy_hold'])
        self.assertEqual(a['statistics']['closed_trades'],0)
        self.assertNotEqual(a['unrealized_pnl'],'0')
        for bins in a['segments'].values():self.assertAlmostEqual(float(sum(Decimal(b['total_pnl']) for b in bins.values())),float(a['net_profit']),places=10)

    def test_cost_replay_preserves_signals_in_declared_range(self):
        obs,result=ledger()
        signal_ids=lambda r:[(e['event'],e.get('signal_bar_id')) for e in r['journal']]
        for name in result['strategies']:
            self.assertEqual(signal_ids(result['strategies'][name]),signal_ids(result['sensitivity']['5'][name]))

    def test_regime_segmentation_pnl_not_only_counts(self):
        obs,result=ledger();a=audit_strategy(obs,result['strategies']['sma_10_30'])
        for bins in a['segments'].values():self.assertAlmostEqual(float(sum(Decimal(b['total_pnl']) for b in bins.values())),float(a['net_profit']),places=10)

    def test_negative_units_and_foreign_source_rejected(self):
        obs,result=ledger();r=copy.deepcopy(result['strategies']['buy_hold']);r['journal'][0]['units']='-1'
        with self.assertRaises(Error):audit_strategy(obs,r)
        changed=replace(obs,identity={**obs.identity,'provider':'COINBASE_EXCHANGE'})
        with self.assertRaises(Error):audit_strategy(changed,result['strategies']['buy_hold'])

    def test_future_reserved_access_is_logged_before_rejection(self):
        with tempfile.TemporaryDirectory() as tmp:
            r=Registry(Path(tmp)/'events.jsonl')
            with self.assertRaises(Error):r.read('2026-12','RESERVED_HOLDOUT','x'*64)
            self.assertEqual(r.events[0]['kind'],'DATA_READ_ATTEMPT')

    def test_protocol_rejects_in_memory_parameter_mutation(self):
        from unittest.mock import patch
        from genesis_knowledge.market_replay import portfolio
        with patch.dict(portfolio.RULE,{'lookback':4}):
            with self.assertRaises(Error):validate_protocol()

    def test_midnight_close_is_previous_utc_day_block(self):
        from genesis_knowledge.evaluation_lab.engine import daily
        days=daily([{'utc':'2026-10-31T23:55:00Z','equity':'1000'},{'utc':'2026-11-01T00:00:00Z','equity':'999'}])
        self.assertEqual(list(days),['2026-10-31']);self.assertEqual(Decimal(days['2026-10-31']),Decimal('-0.1'))

    def test_multiple_archive_utc_boundaries_and_refusal_of_wrong_month(self):
        july=spec('2026-07');august=spec('2026-08');self.assertEqual(july['end'],august['start'])
        raw=csv_bytes(offset=july['start'])
        self.assertEqual(len(parse(raw,july,received=NOW).bars),70)
        self.assertEqual(len(parse(raw,august,received=NOW).bars),0)
