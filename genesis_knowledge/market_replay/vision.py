"""Official Binance Vision monthly spot archive -> personal historical backtest only.

No live signal/order/training capability. Owner opt-in is required for every CLI
operation. All archives, acceptance receipts and derived results stay local/ignored.
"""
from __future__ import annotations
import argparse
from dataclasses import asdict
from datetime import datetime,timezone
from decimal import Decimal,localcontext
import csv,io,json,re,stat,sys,time,zipfile
from pathlib import Path
from urllib.request import Request,build_opener
from urllib.error import HTTPError,URLError
from .observations import Error,NoRedirect,canonical,sha,dec,utc,text_decimal,write_new,strict_json
from .authorized import AuthorizedObservation,ResearchBar,_score,ENGINE_HASH as AUTH_HASH,CATALOG,stamp
from .portfolio import POLICY_HASH,SIMULATOR_HASH,Config,Costs

PROFILE=json.loads(Path(__file__).with_name('vision-profile.json').read_bytes())
PROFILE_HASH=sha(canonical(PROFILE))
IDENTITY=PROFILE['identity']
REVIEW=CATALOG['reviewed_profiles'][PROFILE['profile_id']]
ZIP_NAME='BTCUSDT-5m-2026-10.zip'
CSV_NAME=ZIP_NAME[:-4]+'.csv'
URL='https://data.binance.vision/data/spot/monthly/klines/BTCUSDT/5m/'+ZIP_NAME
CHECKSUM_URL=URL+'.CHECKSUM'
START=int(datetime(2026,10,1,tzinfo=timezone.utc).timestamp())
END=int(datetime(2026,11,1,tzinfo=timezone.utc).timestamp())
MAX_ZIP=8*1024*1024
MAX_CSV=16*1024*1024
MAX_ROWS=10000
SCOPE='PERSONAL_NONPRODUCTION_BACKTEST_ONLY'
ENGINE_HASH=sha(Path(__file__).read_bytes())


def require_acceptance(accept,*,use='personal_backtest',as_of=None):
    if accept is not True:raise Error('TERMS_OPT_IN_REQUIRED: --accept-vision-terms')
    if use!='personal_backtest':raise Error('VISION_LIVE_COMMERCIAL_OR_TRAINING_USE_DENIED')
    now=int(time.time()) if as_of is None else as_of
    if (REVIEW['profile_sha256']!=PROFILE_HASH or REVIEW['identity']!=IDENTITY or REVIEW['status']!=SCOPE or
        REVIEW['scope']!=SCOPE or not stamp(REVIEW['verified_utc'])<=now<stamp(REVIEW['valid_until_utc']) or
        PROFILE['live_execution'] is not False or PROFILE['live_signals'] is not False or PROFILE['ml_training'] is not False):
        raise Error('VISION_RIGHTS_SCOPE_OR_REVIEW_MISMATCH')


def unpack_archive(data,checksum):
    if len(data)>MAX_ZIP or len(checksum)>1024:raise Error('ARCHIVE_OR_CHECKSUM_TOO_LARGE')
    try:line=checksum.decode('ascii')
    except UnicodeDecodeError as exc:raise Error('INVALID_OFFICIAL_CHECKSUM') from exc
    match=re.fullmatch(r'([a-fA-F0-9]{64})[ \t]+\*?'+re.escape(ZIP_NAME)+r'\r?\n?',line)
    if not match or match[1].lower()!=sha(data):raise Error('OFFICIAL_CHECKSUM_MISMATCH')
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            members=archive.infolist()
            if len(members)!=1:raise Error('EXACTLY_ONE_CSV_MEMBER_REQUIRED')
            m=members[0]
            if (m.filename!=CSV_NAME or m.is_dir() or m.flag_bits&1 or stat.S_ISLNK(m.external_attr>>16) or
                m.file_size>MAX_CSV or m.file_size>max(1,m.compress_size)*200):
                raise Error('UNSAFE_ARCHIVE_MEMBER_OR_INFLATION')
            with archive.open(m) as file:raw=file.read(MAX_CSV+1)
            if len(raw)>MAX_CSV or len(raw)!=m.file_size:raise Error('INVALID_INFLATED_SIZE')
            return raw
    except (zipfile.BadZipFile,RuntimeError,NotImplementedError,EOFError,OSError) as exc:
        raise Error('INVALID_ZIP_OR_CRC') from exc


def parse_csv(raw,*,received):
    if type(received) is not int or received<START or len(raw)>MAX_CSV:raise Error('INVALID_RECEIPT_OR_CSV_SIZE')
    try:rows=list(csv.reader(io.StringIO(raw.decode('utf-8')),strict=True))
    except (UnicodeDecodeError,csv.Error) as exc:raise Error('INVALID_CSV') from exc
    if not rows or len(rows)>MAX_ROWS or any(len(row)!=12 for row in rows):raise Error('TWELVE_COLUMN_SPOT_CSV_REQUIRED')
    valid={};conflicts=set();quarantine=[];duplicates=0;previous=None
    for index,row in enumerate(rows):
        t=None
        try:
            # Since 2025-01-01, native SPOT timestamps are MICROSECONDS.
            if not re.fullmatch(r'\d{16}',row[0]) or not re.fullmatch(r'\d{16}',row[6]):raise Error('SPOT_MICROSECOND_TIMESTAMP_REQUIRED')
            opened=int(row[0]);closed=int(row[6]);t,remainder=divmod(opened,1000000)
            if remainder or t%300 or closed!=opened+300000000-1:raise Error('MISALIGNED_OPEN_OR_INCLUSIVE_CLOSE')
            if not START<=t<END:raise Error('OUTSIDE_FROZEN_MONTH')
            if previous is not None and t<previous:raise Error('OUT_OF_ORDER')
            previous=t
            if t+300>received:raise Error('INCOMPLETE_BAR')
            op,high,low,cl=(dec(v,positive=True) for v in row[1:5]);volume=dec(row[5]);quote_volume=dec(row[7])
            if not re.fullmatch(r'\d{1,12}',row[8]):raise Error('INVALID_TRADE_COUNT')
            taker_base,taker_quote=dec(row[9]),dec(row[10]);dec(row[11])
            if taker_base>volume or taker_quote>quote_volume:raise Error('TAKER_VOLUME_CONTRADICTION')
            if low>min(op,cl) or high<max(low,op,cl):raise Error('OHLC_CONTRADICTION')
            payload=[t,*map(text_decimal,(low,high,op,cl,volume))]
            b=ResearchBar(t,low,high,op,cl,volume,sha(canonical(['BinanceVisionSpotBar/1',IDENTITY,payload])),sha(canonical(IDENTITY)))
            if t in valid:
                if valid[t]!=b:conflicts.add(t);quarantine.append({'row':index,'time':t,'reason':'CONFLICTING_DUPLICATE; BOTH_EXCLUDED'})
                else:duplicates+=1
            else:valid[t]=b
        except (Error,ValueError,TypeError) as exc:
            if str(exc)=='OUT_OF_ORDER':raise Error('OUT_OF_ORDER') from exc
            if t is not None:conflicts.add(t)
            quarantine.append({'row':index,'reason':str(exc)})
    bars=tuple(b for t,b in sorted(valid.items()) if t not in conflicts)
    expected=max(0,(min(END,received//300*300)-START)//300)
    quality={'sample_bars':len(bars),'raw_rows':len(rows),'duplicates':duplicates,
             'conflicts':sum(t in valid for t in conflicts),'quarantine':quarantine,'quarantine_count':len(quarantine),
             'missing_intervals':expected-len(bars),'expected_completed_intervals':expected,
             'timestamp_unit':'MICROSECONDS_NATIVE_SPOT_2025_PLUS','spread':'NOT_SUPPLIED',
             'availability':'HISTORICAL_RECONSTRUCTION / BAR_CLOSE_AVAILABILITY_ASSUMED_NOT_OBSERVED',
             'executable_broker_quote':False}
    return AuthorizedObservation('BinanceVisionObservation/1',dict(IDENTITY),PROFILE_HASH,'HISTORICAL_RECONSTRUCTION',
                                 received,received,START,END,300,sha(raw),bars,quality)


def make_plan(*,spread):
    return {'schema':'VisionReplayPlan/1','identity':IDENTITY,'profile_sha256':PROFILE_HASH,
            'archive_url':URL,'checksum_url':CHECKSUM_URL,'start_utc':utc(START),'end_utc':utc(END),
            'development_end_utc':utc(START+((END-START)//300*60//100)*300),
            'policy_hash':POLICY_HASH,'simulator_hash':SIMULATOR_HASH,'authorized_scorer_hash':AUTH_HASH,
            'vision_adapter_hash':ENGINE_HASH,'risk':asdict(Config()),'costs':asdict(Costs(spread_bps=spread)),
            'rights_scope':SCOPE,'live_execution':False,'live_signals':False,'ml_training':False,
            'split':'60_PERCENT_EARLIER_TIME_DEVELOPMENT; LATER_40_PERCENT_EVALUATION; NO_TUNING',
            'attribution':PROFILE['attribution'],'license':PROFILE['license'],'license_url':PROFILE['license_url']}


def fetch(directory,*,accept=False,spread=None,opener=None,clock=time.time):
    require_acceptance(accept,as_of=int(clock()))
    dest=Path(directory);dest.mkdir(parents=True,exist_ok=False,mode=0o700)
    plan=make_plan(spread=spread);plan_hash=sha(canonical(plan))
    write_new(dest/'plan.json',canonical(plan))
    write_new(dest/'plan.lock.json',canonical({'schema':'VisionPlanLock/1','plan_sha256':plan_hash}))
    optin={'schema':'VisionOwnerOptIn/1','owner_accepted':True,'accepted_utc':utc(int(clock())),
           'acceptance_basis':'OWNER_CONFIRMED_TERMS_IN_SESSION; EXPLICIT_CLI_FLAG',
           'terms_url':PROFILE['dataset_terms_url'],'terms_version':PROFILE['dataset_terms_version'],
           'terms_sha256':PROFILE['terms_sha256'],'scope':SCOPE,'profile_sha256':PROFILE_HASH,
           'live_execution':False,'live_signals':False,'ml_training':False}
    write_new(dest/'opt-in.json',canonical(optin))
    opener=opener or build_opener(NoRedirect).open
    attempts=[]
    def get(url,limit):
        started=int(clock())
        req=Request(url,headers={'User-Agent':'AION-Personal-Nonproduction-Research/1','Accept':'application/octet-stream'})
        with opener(req,timeout=20) as response:
            if response.status!=200 or response.geturl()!=url:raise Error('OFFICIAL_HOST_OR_HTTP_STATUS_REJECTED')
            size=response.headers.get('Content-Length')
            if size is not None and (not size.isdigit() or int(size)>limit):raise Error('CONTENT_LENGTH_LIMIT')
            raw=response.read(limit+1)
        received=int(clock())
        if received<started or len(raw)>limit:raise Error('RECEIPT_OR_DOWNLOAD_SIZE_LIMIT')
        attempts.append({'url':url,'request_utc':utc(started),'receipt_utc':utc(received),'bytes':len(raw),'sha256':sha(raw)})
        return raw
    try:
        checksum=get(CHECKSUM_URL,1024);write_new(dest/(ZIP_NAME+'.CHECKSUM'),checksum)
        zipped=get(URL,MAX_ZIP);write_new(dest/ZIP_NAME,zipped)
        raw=unpack_archive(zipped,checksum);write_new(dest/CSV_NAME,raw)
        received=int(clock());obs=parse_csv(raw,received=received)
        receipt={**optin,'schema':'VisionAcceptanceReceipt/1','received_utc':utc(received),'requests':attempts,
                 'plan_sha256':plan_hash,'zip_sha256':sha(zipped),'checksum_sha256':sha(checksum),
                 'csv_sha256':sha(raw),'official_checksum_verified':True,'status':'VERIFIED_HISTORICAL_CAPTURE'}
        write_new(dest/'acceptance.json',canonical(receipt));write_new(dest/'quality.json',canonical(obs.quality))
        return obs
    except (Error,HTTPError,URLError,TimeoutError,OSError) as exc:
        write_new(dest/'blocked.json',canonical({'schema':'VisionCaptureBlocked/1','status':'PROVIDER_OR_VALIDATION_BLOCKED',
            'error':type(exc).__name__+': '+str(exc)[:200],'receipt_utc':utc(int(clock())),'requests':attempts}))
        raise Error('VISION_CAPTURE_BLOCKED: '+str(exc)[:200]) from exc


def read(path,limit=MAX_CSV):
    path=Path(path)
    if path.is_symlink() or not path.is_file() or path.stat().st_size>limit:raise Error('UNSAFE_OR_OVERSIZED_LOCAL_FILE')
    return path.read_bytes()


def frozen_input(directory,*,accept,as_of):
    require_acceptance(accept,as_of=as_of);root=Path(directory)
    plan=strict_json(read(root/'plan.json',16384));lock=strict_json(read(root/'plan.lock.json',4096))
    if lock!={'schema':'VisionPlanLock/1','plan_sha256':sha(canonical(plan))} or plan!=make_plan(spread=plan['costs']['spread_bps']):
        raise Error('FROZEN_PLAN_OR_CODE_MISMATCH')
    optin=strict_json(read(root/'opt-in.json',8192));receipt=strict_json(read(root/'acceptance.json',16384))
    if (receipt.get('schema')!='VisionAcceptanceReceipt/1' or receipt.get('owner_accepted') is not True or
        receipt.get('scope')!=SCOPE or receipt.get('profile_sha256')!=PROFILE_HASH or
        receipt.get('plan_sha256')!=lock['plan_sha256'] or receipt.get('official_checksum_verified') is not True or
        receipt.get('status')!='VERIFIED_HISTORICAL_CAPTURE' or
        any(receipt.get(k)!=v for k,v in optin.items() if k!='schema') or
        optin.get('terms_sha256')!=PROFILE['terms_sha256'] or optin.get('owner_accepted') is not True):
        raise Error('INVALID_OR_MODIFIED_OWNER_ACCEPTANCE_RECEIPT')
    if not stamp(receipt['accepted_utc'])<=stamp(receipt['received_utc'])<=as_of:raise Error('INVALID_RECEIPT_CHRONOLOGY')
    zipped=read(root/ZIP_NAME,MAX_ZIP);checksum=read(root/(ZIP_NAME+'.CHECKSUM'),1024)
    raw=unpack_archive(zipped,checksum)
    if (receipt['zip_sha256']!=sha(zipped) or receipt['checksum_sha256']!=sha(checksum) or receipt['csv_sha256']!=sha(raw) or
        raw!=read(root/CSV_NAME,MAX_CSV)):
        raise Error('FROZEN_ARCHIVE_OR_CSV_HASH_MISMATCH')
    return parse_csv(raw,received=stamp(receipt['received_utc'])),plan,receipt


def score(obs,protocol):
    result=_score(obs,protocol)
    for group in [result['strategies'],*result['sensitivity'].values()]:
        for name,r in group.items():
            with localcontext() as ctx:
                ctx.prec=80
                r['baseline_relative_net_pct']={s:text_decimal(Decimal(r['net_return_pct'])-Decimal(group[s]['net_return_pct']))
                    if r['net_return_pct'] is not None and group[s]['net_return_pct'] is not None else None for s in ('cash','buy_hold','sma_10_30')}
            r['outcomes']['confidence']='ONE_HISTORICAL_MONTH; EXPLORATORY_NOT_SEALED; NO_EDGE_CLAIM'
            r['usage_scope']=SCOPE;r['live_execution']=False;r['ml_training']=False
    return result


def compact_feed(feed):
    result=dict(feed)
    trim=lambda r:{k:v for k,v in r.items() if k not in ('journal','equity_curve')}
    result['strategies']={s:trim(r) for s,r in feed['strategies'].items()}
    result['sensitivity']={m:{s:trim(r) for s,r in group.items()} for m,group in feed['sensitivity'].items()}
    curve=feed['equity_curve'];n=len(curve)
    result['equity_curve']=[curve[round(i*(n-1)/199)] for i in range(200)] if n>200 else curve
    result['quality']={**feed['quality'],'quarantine':feed['quality']['quarantine'][:100]}
    return result


def evaluate(directory,*,accept=False,as_of=None,compact=True):
    as_of=int(time.time()) if as_of is None else as_of
    obs,plan,receipt=frozen_input(directory,accept=accept,as_of=as_of)
    split=stamp(plan['development_end_utc'])
    receipt_hash=sha(canonical(receipt))
    protocol={'schema':'VisionReplayProtocol/1','profile_sha256':PROFILE_HASH,'identity':IDENTITY,
        'scope':'HISTORICAL_RECONSTRUCTION','rights_scope':SCOPE,'owner_terms_opt_in':True,
        'acceptance_receipt_sha256':receipt_hash,'archive_sha256':receipt['zip_sha256'],
        'official_checksum_verified':True,'policy_hash':POLICY_HASH,'risk':plan['risk'],'costs':plan['costs'],
        'receipt_utc':utc(obs.received),'start_utc':utc(START),'development_end_utc':utc(split),'evaluation_end_utc':utc(END),
        'development_bars':sum(b.time<split for b in obs.bars),'evaluation_bars':sum(b.time>=split for b in obs.bars),
        'trust':'EXPLORATORY_NOT_SEALED','live_execution':False,'live_signals':False,'ml_training':False,
        'terms_url':PROFILE['dataset_terms_url'],'terms_version':PROFILE['dataset_terms_version'],
        'attribution':PROFILE['attribution'],'license':PROFILE['license'],'license_url':PROFILE['license_url'],
        'equity_curve_export':'AT_MOST_200_EVENLY_SPACED_MARKS; FULL_CURVES_IN_PRIVATE_PERFORMANCE_JSON'}
    result=score(obs,protocol);hashes=[sha(canonical(result))]
    for _ in range(19):hashes.append(sha(canonical(score(obs,protocol))))
    if len(set(hashes))!=1:raise Error('NONDETERMINISTIC_VISION_REPLAY')
    feed={'schema':'GenesisPaperFeed/2','mode':'REPLAY','broker_enabled':False,'data_class':'HISTORICAL_RECONSTRUCTION',
        'real_evaluation':'PERSONAL_NONPRODUCTION_HISTORICAL_EVALUATION','source':IDENTITY,
        'rights':{**REVIEW,'profile_id':PROFILE['profile_id'],'acceptance_receipt_sha256':receipt_hash},
        'receipt_utc':utc(obs.received),'source_cutoff_utc':utc(obs.bars[-1].time+300) if obs.bars else None,
        'feed_status':'HISTORICAL / STALE','quality':obs.quality,'protocol':protocol,
        'equity_curve':result['strategies']['genesis_wick'].get('equity_curve',[]),
        'determinism':{'runs':20,'unique_hashes':1,'output_sha256':hashes[0]},**result}
    return compact_feed(feed) if compact else feed


def main():
    from .__main__ import local_path
    parser=argparse.ArgumentParser(description=__doc__);sub=parser.add_subparsers(dest='operation',required=True)
    cap=sub.add_parser('fetch');cap.add_argument('--out',required=True);cap.add_argument('--assumed-spread-bps',default=None)
    run=sub.add_parser('evaluate');run.add_argument('--capture',required=True);run.add_argument('--out',required=True)
    for command in (cap,run):command.add_argument('--accept-vision-terms',action='store_true')
    args=parser.parse_args()
    try:
        require_acceptance(args.accept_vision_terms)
        dest=local_path(args.out)
        if args.operation=='fetch':
            obs=fetch(dest,accept=True,spread=args.assumed_spread_bps)
            print(f'OFFICIAL_CHECKSUM_VERIFIED; {len(obs.bars)} completed BTCUSDT SPOT bars; received {utc(obs.received)}; local-only {dest}')
        else:
            full=evaluate(local_path(args.capture),accept=True,compact=False);feed=compact_feed(full)
            payload=canonical(feed)
            if len(payload)>512*1024:raise Error('COMPACT_FEED_TOO_LARGE')
            dest.mkdir(parents=True,exist_ok=False,mode=0o700)
            write_new(dest/'performance.json',canonical(full));write_new(dest/'feed.json',payload)
            print('PERSONAL_NONPRODUCTION_BACKTEST_ONLY; 20/20 identical; local-only '+str(dest))
        return 0
    except (Error,OSError,ValueError,KeyError,TypeError) as exc:
        print(str(exc),file=sys.stderr);return 2

if __name__=='__main__':raise SystemExit(main())
