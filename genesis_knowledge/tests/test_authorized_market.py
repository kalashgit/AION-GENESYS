"""Invented contract fixtures only. No real rights granted or network calls."""
import copy
from dataclasses import replace
import json
from pathlib import Path
import subprocess
import tempfile
import unittest
from genesis_knowledge.market_replay.observations import Error,canonical,sha
from genesis_knowledge.market_replay.authorized_fixture import PROFILE,IDENTITY,START,data_bytes,profile_bytes
from genesis_knowledge.market_replay.authorized import verify_profile,parse_import,prepare,evaluate_prepared,demo

NOW=START+90000

def doc():return json.loads(data_bytes())
def parsed(value=None):
    return parse_import(canonical(value) if value is not None else data_bytes(),PROFILE,received=NOW,synthetic=True)

class RightsTests(unittest.TestCase):
    def test_registered_fixture_is_not_real_authorization(self):
        review=verify_profile(PROFILE,as_of=NOW,synthetic=True)
        self.assertEqual(review['status'],'VERIFIED_SYNTHETIC_ONLY')
        with self.assertRaisesRegex(Error,'BLOCKED_DATA_RIGHTS'):verify_profile(PROFILE,as_of=NOW)

    def test_unknown_provider_or_self_attested_profile_blocked(self):
        p=copy.deepcopy(PROFILE);p['profile_id']='human-says-yes';p['verified']=True
        with self.assertRaises(Error):verify_profile(p,as_of=NOW)
        p=copy.deepcopy(PROFILE);p['internal_ai_evaluation']=False
        with self.assertRaises(Error):verify_profile(p,as_of=NOW,synthetic=True)

    def test_coinbase_and_etoro_never_bypass(self):
        for provider in ('COINBASE_EXCHANGE','ETORO'):
            p=copy.deepcopy(PROFILE);p['identity']['provider']=provider
            with self.assertRaisesRegex(Error,'BLOCKED_DATA_RIGHTS'):verify_profile(p,as_of=NOW,synthetic=True)

    def test_profile_metadata_not_authority_and_identity_must_match(self):
        value=doc();value['rights']={'verified':True}
        with self.assertRaises(Error):parsed(value)
        for key,val in [('instrument_type','PERPETUAL'),('price_basis','MARK'),('venue','BINANCE'),('symbol','BTC-USDT'),('quote','USDT')]:
            value=doc();value['bars'][0][key]=val
            with self.subTest(key=key),self.assertRaises(Error):parsed(value)

class ImportTests(unittest.TestCase):
    def test_utc_hash_receipt_and_source_preserved(self):
        obs=parsed()
        self.assertEqual(obs.received,NOW);self.assertEqual(obs.data_class,'SYNTHETIC_FIXTURE')
        self.assertEqual(obs.identity,IDENTITY);self.assertEqual(obs.raw_sha256,sha(data_bytes()))
        self.assertGreater(obs.received,obs.bars[-1].time+300)

    def test_malformed_and_partial_rows_quarantined(self):
        for key,val in [('open','NaN'),('close','-1'),('high','0'),('volume','-1'),('completed',False),('end_utc','2026-11-22T00:00:01Z')]:
            d=doc();d['bars'][0][key]=val;obs=parsed(d)
            self.assertEqual(len(obs.bars),89);self.assertTrue(obs.quality['quarantine'])

    def test_duplicate_conflict_quarantines_both_and_gaps_remain(self):
        d=doc();r=copy.deepcopy(d['bars'][3]);r['close']=r['open'];d['bars'].insert(4,r)
        obs=parsed(d);self.assertEqual(len(obs.bars),89);self.assertEqual(obs.quality['missing_intervals'],1)
        self.assertEqual(obs.quality['conflicts'],1)

    def test_identical_duplicate_and_missing_volume(self):
        d=doc();d['bars'].insert(1,copy.deepcopy(d['bars'][0]));d['bars'][5]['volume']=None
        obs=parsed(d);self.assertEqual(len(obs.bars),90);self.assertEqual(obs.quality['duplicates'],1)
        self.assertIsNone(obs.bars[4].volume)

    def test_out_of_order_and_unbounded_payload_reject(self):
        d=doc();d['bars'][0],d['bars'][1]=d['bars'][1],d['bars'][0]
        with self.assertRaises(Error):parsed(d)
        d=doc();d['bars']*=4
        with self.assertRaises(Error):parsed(d)

class ReplayTests(unittest.TestCase):
    def test_preparation_freezes_before_scoring_and_twenty_identical(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'prepared';prepare(data_bytes(),PROFILE,p,received=NOW,synthetic=True,spread='10')
            out=evaluate_prepared(p,synthetic=True,as_of=NOW)
            self.assertEqual(out['determinism']['runs'],20)
            self.assertEqual(out['determinism']['unique_hashes'],1)
            self.assertEqual(out['real_evaluation'],'REAL_EVALUATION_NOT_EXECUTED')
            self.assertEqual(out['protocol']['development_bars'],54)
            self.assertEqual(out['protocol']['evaluation_bars'],36)
            self.assertEqual(out['strategies']['cash']['net_return_pct'],'0')
            self.assertIn('genesis_wick',out['strategies'])

    def test_protocol_or_raw_tamper_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'prepared';prepare(data_bytes(),PROFILE,p,received=NOW,synthetic=True,spread='10')
            target=p/'protocol.json';target.chmod(0o600);v=json.loads(target.read_text());v['costs']['spread_bps']='1';target.write_bytes(canonical(v))
            with self.assertRaises(Error):evaluate_prepared(p,synthetic=True,as_of=NOW)

    def test_unknown_spread_no_net_claim(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'prepared';prepare(data_bytes(),PROFILE,p,received=NOW,synthetic=True)
            out=evaluate_prepared(p,synthetic=True,as_of=NOW)
            self.assertEqual(out['strategies']['genesis_wick']['status'],'INSUFFICIENT_EXECUTION_DATA')
            self.assertIsNone(out['strategies']['genesis_wick']['net_return_pct'])

    def test_fills_prefix_only_and_stress(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'prepared';prepare(data_bytes(),PROFILE,p,received=NOW,synthetic=True,spread='10')
            out=evaluate_prepared(p,synthetic=True,as_of=NOW,compact=False)
            buys=out['strategies']['buy_hold']['journal'];fill=next(e for e in buys if e['event']=='BUY')
            self.assertNotEqual(fill['signal_bar_id'],fill['fill_bar_id'])
            self.assertEqual(fill['source']['provider'],'SYNTHETIC_LAB')
            self.assertLessEqual(float(fill['gross_cash_debit']),100)
            self.assertEqual(set(out['sensitivity']),{'2','5'})

    def test_demo_local_only_and_no_real_claim(self):
        with tempfile.TemporaryDirectory() as tmp:
            out=demo(Path(tmp)/'demo',received=NOW)
            self.assertEqual(out['schema'],'GenesisPaperFeed/2')
            self.assertEqual(out['rights']['status'],'VERIFIED_SYNTHETIC_ONLY')
            self.assertFalse(out['broker_enabled']);self.assertEqual(out['feed_status'],'HISTORICAL / STALE')
        tracked=subprocess.check_output(['git','ls-files','.market-replay'],text=True)
        self.assertEqual(tracked,'')

class AdditionalGates(unittest.TestCase):
    def test_row_attempt_to_self_grant_rights_fails_schema(self):
        d=doc();d['bars'][0]['internal_ai_evaluation']=True
        obs=parsed(d)
        self.assertEqual(len(obs.bars),89);self.assertTrue(obs.quality['quarantine'])

    def test_receipt_not_taken_from_input(self):
        d=doc();d['first_observed_utc']='2000-01-01T00:00:00Z'
        with self.assertRaises(Error):parsed(d)
        d=doc();d['bars'][-1]['completed']=False
        obs=parsed(d);self.assertEqual(obs.received,NOW)

    def test_gap_rejection_and_unknown_volume_abstention(self):
        d=doc();del d['bars'][55]
        for row in d['bars']:row['volume']=None
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'prepared';prepare(canonical(d),PROFILE,p,received=NOW,synthetic=True,spread='10')
            out=evaluate_prepared(p,synthetic=True,as_of=NOW,compact=False)
            self.assertIn('GAP_NO_CAUSAL_FILL',str(out['strategies']['buy_hold']['journal']))
            self.assertEqual(out['strategies']['genesis_wick']['entries'],0)
            self.assertEqual(out['quality']['missing_intervals'],1)

    def test_future_prices_cannot_change_earlier_decision_fill(self):
        original=doc();changed=doc();changed['bars'][-1].update(open='5000',close='5100',low='4900',high='5200')
        with tempfile.TemporaryDirectory() as tmp:
            outputs=[]
            for name,d in [('a',original),('b',changed)]:
                p=Path(tmp)/name;prepare(canonical(d),PROFILE,p,received=NOW,synthetic=True,spread='10')
                outputs.append(evaluate_prepared(p,synthetic=True,as_of=NOW,compact=False))
            for strategy in ('buy_hold','sma_10_30','genesis_wick'):
                a=outputs[0]['strategies'][strategy]['journal'];b=outputs[1]['strategies'][strategy]['journal']
                self.assertEqual(a[:1],b[:1])

    def test_raw_tamper_and_expired_profile_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'prepared';prepare(data_bytes(),PROFILE,p,received=NOW,synthetic=True,spread='10')
            f=p/'input.json';f.chmod(0o600);v=doc();v['bars'][0]['close']='103';f.write_bytes(canonical(v))
            with self.assertRaises(Error):evaluate_prepared(p,synthetic=True,as_of=NOW)
        from datetime import datetime,timezone
        with self.assertRaises(Error):verify_profile(PROFILE,as_of=int(datetime(2100,1,1,tzinfo=timezone.utc).timestamp()),synthetic=True)

    def test_cli_rights_gate_precedes_any_market_file_read(self):
        import contextlib,io
        from unittest.mock import patch
        from genesis_knowledge.market_replay.authorized import main
        args=['authorized','prepare','--profile','.market-replay/profile.json',
              '--input','.market-replay/market.json','--out','.market-replay/must-not-exist']
        unapproved=copy.deepcopy(PROFILE);unapproved['profile_id']='not-independently-reviewed'
        with patch('sys.argv',args),patch('genesis_knowledge.market_replay.authorized.read_local',return_value=canonical(unapproved)) as read:
            with contextlib.redirect_stderr(io.StringIO()):self.assertEqual(main(),2)
            self.assertEqual(read.call_count,1)  # Profile read only; no market data touched.

    def test_shared_arithmetic_preserves_coinbase_denial(self):
        from genesis_knowledge.market_replay.portfolio import _simulate,Costs,Config
        from genesis_knowledge.market_replay.observations import SOURCE
        from genesis_knowledge.tests.test_market_replay import sample
        result=_simulate(sample(),'genesis_wick',Costs(),Config(),stress=1,
                         base={'net_return_pct':None},source=SOURCE)
        self.assertEqual(result['status'],'BLOCKED_PROVIDER_AI_TERMS')
        self.assertIsNone(result['net_return_pct'])
