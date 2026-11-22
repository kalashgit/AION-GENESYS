"""Invented archive bytes and mock HTTP only; never provider data in CI."""
import copy,csv,io,json,tempfile,unittest,zipfile
from pathlib import Path
from genesis_knowledge.market_replay.observations import Error,sha,canonical
from genesis_knowledge.market_replay.vision import (PROFILE,IDENTITY,ZIP_NAME,CSV_NAME,START,END,
    unpack_archive,parse_csv,fetch,evaluate,require_acceptance)
NOW=END+86400*22

def csv_bytes(n=70,offset=None):
    # Invented prices around later-window boundary; not real observations.
    first=START+(8928*60//100)*300 if offset is None else offset
    rows=[]
    for i in range(n):
        p=100+i;u=(first+i*300)*1000000
        rows.append([str(u),str(p),str(p+5),str(p-5),str(p+1),'7',str(u+300000000-1),str(p*7),'4','3',str(p*3),'0'])
    return ('\n'.join(','.join(row) for row in rows)+'\n').encode()

def archive(raw=None,name=CSV_NAME):
    stream=io.BytesIO()
    with zipfile.ZipFile(stream,'w',zipfile.ZIP_DEFLATED) as z:z.writestr(name,raw if raw is not None else csv_bytes())
    data=stream.getvalue();return data,(sha(data)+'  '+ZIP_NAME+'\n').encode()

class Response(io.BytesIO):
    status=200
    headers={}
    def __init__(self,data,url):super().__init__(data);self.url=url
    def geturl(self):return self.url

def mock_fetch(root,raw=None):
    zipped,checksum=archive(raw)
    def opener(req,timeout):return Response(checksum if req.full_url.endswith('.CHECKSUM') else zipped,req.full_url)
    return fetch(root,accept=True,opener=opener,clock=lambda:NOW,spread='10')

class ArchiveTests(unittest.TestCase):
    def test_explicit_terms_opt_in_precedes_network_and_files(self):
        with tempfile.TemporaryDirectory() as tmp:
            dest=Path(tmp)/'capture'
            with self.assertRaisesRegex(Error,'TERMS_OPT_IN_REQUIRED'):
                fetch(dest,accept=False,opener=lambda *a,**k:self.fail('must not contact provider'))
            self.assertFalse(dest.exists())

    def test_scope_cannot_enable_live_or_training(self):
        for use in ('live_orders','live_signals','ml_training','commercial'):
            with self.assertRaises(Error):require_acceptance(True,use=use)
        self.assertFalse(PROFILE['ml_training']);self.assertFalse(PROFILE['live_execution'])

    def test_official_checksum_and_member(self):
        data,checksum=archive();self.assertEqual(unpack_archive(data,checksum),csv_bytes())
        with self.assertRaisesRegex(Error,'CHECKSUM'):unpack_archive(data,b'0'*64+b'  '+ZIP_NAME.encode()+b'\n')

    def test_bad_zip_traversal_multiple_members_bomb(self):
        with self.assertRaises(Error):unpack_archive(b'bad zip',(sha(b'bad zip')+'  '+ZIP_NAME).encode())
        for name in ('../secret.csv','/tmp/a.csv','other.csv'):
            with self.assertRaises(Error):unpack_archive(*archive(name=name))
        with self.assertRaises(Error):unpack_archive(*archive(b'0'*17000000))

    def test_twelve_columns_and_microseconds(self):
        obs=parse_csv(csv_bytes(),received=NOW)
        self.assertEqual(len(obs.bars),70);self.assertEqual(obs.identity['quote'],'USDT')
        rows=csv_bytes().decode().splitlines();row=rows[0].split(',');row[0]=str(int(row[0])//1000);rows[0]=','.join(row)
        obs=parse_csv(('\n'.join(rows)).encode(),received=NOW)
        self.assertEqual(len(obs.bars),69);self.assertTrue(obs.quality['quarantine'])
        with self.assertRaises(Error):parse_csv(b'1,2,3\n',received=NOW)

    def test_alignment_inclusive_close_and_incomplete_exclusion(self):
        row=csv_bytes(1).decode().strip().split(',');row[6]=str(int(row[6])-1)
        obs=parse_csv((','.join(row)+'\n').encode(),received=NOW)
        self.assertEqual(len(obs.bars),0)
        obs=parse_csv(csv_bytes(1),received=START+1)
        self.assertEqual(len(obs.bars),0)

    def test_nonfinite_negative_and_ohlc_conflicts_quarantine(self):
        for index,value in ((1,'NaN'),(4,'-1'),(2,'0'),(5,'-1')):
            rows=csv_bytes().decode().splitlines();row=rows[0].split(',');row[index]=value;rows[0]=','.join(row)
            self.assertEqual(len(parse_csv(('\n'.join(rows)).encode(),received=NOW).bars),69)

    def test_duplicate_conflict_and_missing_buckets(self):
        rows=csv_bytes().decode().splitlines();rows.insert(1,rows[0]);obs=parse_csv(('\n'.join(rows)).encode(),received=NOW)
        self.assertEqual(obs.quality['duplicates'],1)
        row=rows[1].split(',');row[4]=row[1];rows[1]=','.join(row)
        obs=parse_csv(('\n'.join(rows)).encode(),received=NOW)
        self.assertEqual(obs.quality['conflicts'],1);self.assertEqual(len(obs.bars),69)
        self.assertEqual(obs.quality['missing_intervals'],8928-69)

class ReplayTests(unittest.TestCase):
    def test_receipt_frozen_source_risk_and_twenty_replays(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'capture';mock_fetch(p)
            feed=evaluate(p,accept=True,as_of=NOW)
            self.assertEqual(feed['rights']['status'],'PERSONAL_NONPRODUCTION_BACKTEST_ONLY')
            self.assertEqual(feed['source']['product'],'BTCUSDT');self.assertEqual(feed['source']['quote'],'USDT')
            self.assertEqual(feed['receipt_utc'],json.loads((p/'acceptance.json').read_text())['received_utc'])
            self.assertEqual(feed['determinism']['runs'],20);self.assertEqual(feed['determinism']['unique_hashes'],1)
            self.assertEqual(feed['protocol']['risk']['initial_cash'],'1000')
            self.assertEqual(set(feed['sensitivity']),{'2','5'})
            self.assertEqual(feed['strategies']['cash']['net_return_pct'],'0')

    def test_declined_replay_and_modified_receipt_fail_closed(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'capture';mock_fetch(p)
            with self.assertRaises(Error):evaluate(p,accept=False,as_of=NOW)
            a=p/'acceptance.json';v=json.loads(a.read_text());v['owner_accepted']=False;a.chmod(0o600);a.write_bytes(canonical(v))
            with self.assertRaises(Error):evaluate(p,accept=True,as_of=NOW)

    def test_next_bar_fill_and_quote_currency_not_usd(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'capture';mock_fetch(p)
            out=evaluate(p,accept=True,as_of=NOW,compact=False)
            buy=next(e for e in out['strategies']['buy_hold']['journal'] if e['event']=='BUY')
            self.assertNotEqual(buy['signal_bar_id'],buy['fill_bar_id']);self.assertLessEqual(float(buy['gross_cash_debit']),100)
            self.assertEqual(buy['source']['quote'],'USDT');self.assertFalse(out['broker_enabled'])

    def test_frozen_plan_changes_and_no_data_committed(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'capture';mock_fetch(p)
            f=p/'plan.json';v=json.loads(f.read_text());v['costs']['spread_bps']='0';f.chmod(0o600);f.write_bytes(canonical(v))
            with self.assertRaises(Error):evaluate(p,accept=True,as_of=NOW)
        import subprocess
        self.assertEqual(subprocess.check_output(['git','ls-files','.market-replay'],text=True),'')
