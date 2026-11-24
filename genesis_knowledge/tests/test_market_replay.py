"""Synthetic interface fixtures only; never substitute these for provider evidence."""
import io
import json
import tempfile
import unittest
from dataclasses import replace
from decimal import Decimal
from pathlib import Path
from urllib.error import HTTPError, URLError

from genesis_knowledge.market_replay.observations import (parse_response, collect, load_capture, Error, canonical, sha, SOURCE)
from genesis_knowledge.market_replay.portfolio import compare, replay, Costs, Config, make_feed

START = 1795305600  # UTC aligned; prices below are invented test fixtures.
RECEIPT = START + 100 * 300

def rows(n=60):
    return [[START+i*300, 90+i, 110+i, 100+i, 102+i, 7] for i in range(n)]

def sample(n=60, raw=None):
    return parse_response(json.dumps(raw if raw is not None else rows(n)).encode(), start=START,
                          end=START+n*300, seconds=300, received=RECEIPT, requested=RECEIPT-1)

class ObservationTests(unittest.TestCase):
    def test_shape_sort_identity_and_receipts(self):
        obs = sample(raw=rows()[::-1])
        self.assertEqual(len(obs.bars), 60)
        self.assertEqual(obs.bars[0].open, Decimal(100))
        self.assertEqual(obs.source, SOURCE)
        self.assertEqual(obs.first_observed, RECEIPT)
        self.assertGreater(obs.first_observed, obs.bars[-1].time+300)
        self.assertEqual(obs.data_class, 'HISTORICAL_RECONSTRUCTION')

    def test_malformed_nonfinite_negative_contradictory(self):
        for value in (-1, 0, 'NaN', 'Infinity', True, {}, '1e999'):
            r=rows(2); r[0][3]=value
            with self.subTest(value=value):
                obs=sample(2,r)
                self.assertEqual(len(obs.bars),1)
                self.assertEqual(len(obs.quality['excluded']),1)
        self.assertEqual(len(sample(2,[[START,90,80,100,102,1]]).bars),0)

    def test_conflicting_duplicates_quarantine_both(self):
        r=rows(2); r.append([START,90,110,100,103,7])
        obs=sample(2,r)
        self.assertEqual([b.time for b in obs.bars],[START+300])
        self.assertEqual(obs.quality['conflicts'],[START])

    def test_identical_duplicates_counted(self):
        r=rows(2); r.append(r[0]); self.assertEqual(sample(2,r).quality['duplicates'],1)

    def test_gaps_partial_alignment_and_outside(self):
        r=rows(3); r[1][0]+=1
        obs=sample(3,r)
        self.assertEqual(obs.quality['missing_intervals'],1)
        obs=parse_response(json.dumps(rows(3)).encode(),start=START,end=START+900,seconds=300,
                           received=START+750,requested=START+749)
        self.assertEqual(len(obs.bars),2)
        self.assertIn('INCOMPLETE',str(obs.quality))

    def test_bounded_request_and_response(self):
        for sec, end in ((15, START+300),(300,START+301*300)):
            with self.assertRaises(Error):
                parse_response(b'[]',start=START,end=end,seconds=sec,received=RECEIPT,requested=RECEIPT)
        with self.assertRaises(Error): sample(300,rows(301))
        with self.assertRaises(Error): sample(raw={})

    def test_capture_immutable_and_verified(self):
        class Response(io.BytesIO):
            status=200
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/'capture'
            obs=collect(path,start=START,end=START+600,seconds=300,
                        opener=lambda *a,**k:Response(json.dumps(rows(2)).encode()),clock=lambda:RECEIPT)
            self.assertEqual(load_capture(path),obs)
            with self.assertRaises(FileExistsError): collect(path,start=START,end=START+600)
            (path/'raw.json').chmod(0o600);(path/'raw.json').write_bytes(b'[]')
            with self.assertRaises(Error): load_capture(path)

    def test_429_retry_after_and_offline_fail_closed(self):
        calls=[]; waits=[]
        def limited(*a,**k):
            calls.append(1);raise HTTPError('url',429,'limited',{'Retry-After':'2'},io.BytesIO(b'rate limit'))
        with tempfile.TemporaryDirectory() as tmp:
            with self.assertRaises(Error):collect(Path(tmp)/'rate',start=START,end=START+600,
                opener=limited,clock=lambda:RECEIPT,sleep=waits.append)
            self.assertEqual(len(calls),2);self.assertEqual(waits,[2])
            self.assertEqual(json.loads((Path(tmp)/'rate'/'manifest.json').read_text())['status'],'BLOCKED')
            with self.assertRaises(Error):collect(Path(tmp)/'off',start=START,end=START+600,
                opener=lambda *a,**k: (_ for _ in ()).throw(URLError('offline')),clock=lambda:RECEIPT)

    def test_mixed_identity_and_backdated_receipts_rejected(self):
        with self.assertRaises(Error):parse_response(b'[]',start=START,end=START+600,seconds=300,
            received=RECEIPT,requested=RECEIPT+1)
        with tempfile.TemporaryDirectory() as tmp:
            class Response(io.BytesIO): status=200
            p=Path(tmp)/'capture';collect(p,start=START,end=START+600,opener=lambda *a,**k:Response(b'[]'),clock=lambda:RECEIPT)
            m=json.loads((p/'manifest.json').read_text());m['source']['venue']='ETORO'
            (p/'manifest.json').chmod(0o600);(p/'manifest.json').write_text(json.dumps(m))
            with self.assertRaises(Error):load_capture(p)

class PortfolioTests(unittest.TestCase):
    def test_next_open_only_and_position_cap(self):
        obs=sample();out=replay(obs,'buy_hold',Costs(),Config())
        event=next(e for e in out['journal'] if e['event']=='BUY')
        self.assertEqual(event['decision_utc'],event['execution_utc']) # touching boundary; different bars
        self.assertNotEqual(event['signal_bar_id'],event['fill_bar_id'])
        self.assertEqual(event['reference_price'],'101')
        self.assertLessEqual(Decimal(event['gross_cash_debit']),100)
        self.assertEqual(event['status'],'SIMULATED / NOT BROKER FILLED')
        self.assertGreaterEqual(Decimal(out['cash']),0)

    def test_gap_never_filled(self):
        obs=sample(3,[rows(3)[0],rows(3)[2]])
        out=replay(obs,'buy_hold',Costs(),Config())
        self.assertEqual(out['entries'],0)
        self.assertIn('GAP_NO_CAUSAL_FILL',str(out))

    def test_unknown_or_zero_spread_has_no_net_claim(self):
        for spread in (None,'0'):
            out=replay(sample(),'buy_hold',Costs(spread_bps=spread),Config())
            self.assertEqual(out['status'],'INSUFFICIENT_EXECUTION_DATA')
            self.assertIsNone(out['net_return_pct'])

    def test_cost_stress_and_accounting(self):
        obs=sample();outs=[replay(obs,'buy_hold',Costs(),Config(),stress=m) for m in (1,2,5)]
        self.assertGreater(Decimal(outs[0]['net_return_pct']),Decimal(outs[-1]['net_return_pct']))
        for out in outs:
            self.assertAlmostEqual(float(Decimal(out['equity'])-1000),
                float(Decimal(out['realized_pnl'])+Decimal(out['unrealized_pnl'])),places=8)
            self.assertGreater(Decimal(out['total_costs']),0)

    def test_cash_empty_and_insufficient(self):
        out=replay(sample(),'cash',Costs(),Config())
        self.assertEqual(out['net_return_pct'],'0');self.assertEqual(out['entries'],0)
        self.assertEqual(out['equity'],'1000')
        self.assertEqual(replay(sample(1,[]),'cash',Costs(),Config())['status'],'INSUFFICIENT_MARKET_DATA')

    def test_rules_rights_and_twenty_replays(self):
        obs=sample();out=compare(obs)
        self.assertEqual(out['strategies']['genesis_wick']['status'],'BLOCKED_PROVIDER_AI_TERMS')
        fixture=replace(obs,data_class='SYNTHETIC_FIXTURE')
        outputs=[sha(canonical(compare(fixture))) for _ in range(20)]
        self.assertEqual(len(set(outputs)),1)
        self.assertEqual(compare(fixture)['strategies']['genesis_wick']['entries'],0)

    def test_feed_schema_and_chronological_protocol(self):
        obs=sample();feed=make_feed(obs)
        self.assertEqual(feed['schema'],'GenesisPaperFeed/1')
        self.assertEqual(feed['mode'],'REPLAY')
        self.assertFalse(feed['broker_enabled'])
        self.assertEqual(feed['feed_status'],'HISTORICAL / STALE')
        self.assertEqual(feed['protocol']['development_bars']+feed['protocol']['evaluation_bars'],60)
        self.assertEqual(feed['determinism']['runs'],20)
        self.assertEqual(feed['determinism']['unique_hashes'],1)

    def test_bad_risk_config(self):
        for config in (Config(initial_cash='-1'),Config(entry_fraction='1.1')):
            with self.assertRaises(Error):replay(sample(),'buy_hold',Costs(),config)
        with self.assertRaises(Error):replay(sample(),'unknown',Costs(),Config())

class CausalityStressTests(unittest.TestCase):
    def test_wick_exit_conserves_cash_and_future_cannot_change_earlier_fill(self):
        data=rows(12);data[3]=[START+900,89,111,100,104,7]
        obs=replace(sample(12,data),data_class='SYNTHETIC_FIXTURE')
        first=replay(obs,'genesis_wick',Costs(),Config())
        self.assertEqual(first['entries'],1);self.assertEqual(first['exits'],1)
        self.assertEqual(first['units'],'0')
        self.assertAlmostEqual(float(Decimal(first['cash'])-1000),float(first['realized_pnl']),places=8)
        changed=[list(row) for row in data];changed[-1]=[START+11*300,1,20000,10000,15000,7]
        future=replace(sample(12,changed),data_class='SYNTHETIC_FIXTURE')
        second=replay(future,'genesis_wick',Costs(),Config())
        self.assertEqual(first['journal'][:2],second['journal'][:2])

    def test_rate_limit_long_retry_after_does_not_retry_early(self):
        calls=[];waits=[]
        def limit(*args,**kwargs):
            calls.append(1);raise HTTPError('url',429,'rate',{'Retry-After':'120'},io.BytesIO(b'limited'))
        with tempfile.TemporaryDirectory() as tmp:
            with self.assertRaises(Error):collect(Path(tmp)/'capture',start=START,end=START+600,
                opener=limit,clock=lambda:RECEIPT,sleep=waits.append)
        self.assertEqual(len(calls),1);self.assertEqual(waits,[])

    def test_no_request_when_300_limit_exceeded(self):
        with tempfile.TemporaryDirectory() as tmp:
            with self.assertRaises(Error):collect(Path(tmp)/'capture',start=START,end=START+301*300,
                opener=lambda *args,**kwargs:self.fail('network must not run'))
            self.assertFalse((Path(tmp)/'capture').exists())
