"""Bounded local licensed-file import. No fetches or rights from market metadata.

The checked-in review catalog is the independent control plane. No real provider
is approved today. Human review must separately register the exact profile hash;
passing a file saying 'verified' cannot grant rights. Same-user custody is not sealed.
"""
from __future__ import annotations
import argparse
from dataclasses import dataclass, asdict
from datetime import datetime, timezone
from decimal import Decimal, localcontext
import json
from pathlib import Path
import re
import sys
import time
from .observations import Error,canonical,sha,strict_json,dec,utc,text_decimal,write_new,bounds
from .portfolio import POLICY_HASH,Costs,Config,STRATEGIES,SIMULATOR_HASH,_simulate
from ..grd1.contracts import timestamp

CATALOG_PATH=Path(__file__).with_name('rights-reviewed.json')
CATALOG=json.loads(CATALOG_PATH.read_bytes())
MAX_BYTES=512*1024
IDENTITY_KEYS={'provider','venue','symbol','base','quote','instrument_type','price_basis','interval_seconds','volume_basis'}
PROFILE_KEYS={'schema','profile_id','identity','origin_uri','account_scope','checked_utc','valid_until_utc',
              'personal_backtesting','internal_ai_evaluation','ml_training','raw_redistribution','restriction','evidence'}
DATA_KEYS={'schema','profile_id','identity','origin_uri','start_utc','end_utc','bars'}
BAR_KEYS=IDENTITY_KEYS|{'start_utc','end_utc','completed','open','high','low','close','volume'}
REQUIRED_EVIDENCE={'provider_terms','upstream_terms','account_scope','backtest_permission','internal_ai_evaluation'}
PARSER='AuthorizedHistoricalObservation/1'
ENGINE_HASH=sha(Path(__file__).read_bytes())


def stamp(value):
    try:
        dt=timestamp(value)
        if dt.microsecond:raise Error('WHOLE_UTC_SECONDS_REQUIRED')
        return int(dt.timestamp())
    except (ValueError,TypeError) as exc:raise Error('INVALID_UTC') from exc


def exact(value,fields):
    if type(value) is not dict or set(value)!=fields:raise Error('SCHEMA_OR_UNKNOWN_FIELDS')


def validate_identity(identity):
    exact(identity,IDENTITY_KEYS)
    for key in ('provider','venue'):
        if not isinstance(identity[key],str) or not re.fullmatch(r'[A-Z][A-Z0-9_]{1,48}',identity[key]):
            raise Error('INVALID_SOURCE_IDENTITY')
        if any(word in identity[key] for word in ('COINBASE','ETORO')):raise Error('BLOCKED_DATA_RIGHTS: PERMANENT_PROVIDER_DENIAL')
    if (identity['base']!='BTC' or identity['quote'] not in ('USD','USDT') or
        identity['symbol']!='BTC-'+identity['quote'] or identity['instrument_type']!='SPOT' or
        identity['price_basis']!='TRADE_LAST' or type(identity['interval_seconds']) is not int or
        identity['interval_seconds'] not in (60,300,900,3600,21600,86400) or identity['volume_basis']!='BTC_BASE_UNITS'):
        raise Error('UNSUPPORTED_OR_MISMATCHED_SPOT_IDENTITY')


def verify_profile(profile,*,as_of,synthetic=False):
    """Only catalog-registered hashes confer scope; imported rows have no authority."""
    try:
        exact(profile,PROFILE_KEYS);validate_identity(profile['identity'])
        review=CATALOG['reviewed_profiles'].get(profile['profile_id'])
        if not review or profile['schema']!='SourceRightsProfile/1' or review['profile_sha256']!=sha(canonical(profile)):
            raise Error('UNREGISTERED_OR_CHANGED_PROFILE')
        expected='VERIFIED_SYNTHETIC_ONLY' if synthetic else 'VERIFIED_INTERNAL_RESEARCH'
        if (review['status']!=expected or review['identity']!=profile['identity'] or
            review.get('valid_until_utc')!=profile['valid_until_utc'] or
            not isinstance(review['reviewer'],str) or not review['reviewer'].strip() or
            not stamp(profile['checked_utc'])<=stamp(review['verified_utc'])<=as_of<stamp(profile['valid_until_utc'])):
            raise Error('UNVERIFIED_EXPIRED_OR_WRONG_SCOPE')
        if (profile['personal_backtesting'] is not True or profile['internal_ai_evaluation'] is not True or
            profile['ml_training'] is not False or profile['raw_redistribution'] is not False):
            raise Error('INSUFFICIENT_OR_UNSUPPORTED_PERMISSIONS')
        if not all(isinstance(profile[k],str) and 1<=len(profile[k])<=500 for k in ('origin_uri','account_scope','restriction')):
            raise Error('MISSING_ACCOUNT_OR_ORIGIN_SCOPE')
        if any(word in profile['origin_uri'].lower() for word in ('coinbase','etoro')):raise Error('DENIED_ORIGIN')
        if synthetic != profile['origin_uri'].startswith('fixture://'):raise Error('FIXTURE_SCOPE_MISMATCH')
        if not synthetic and not profile['origin_uri'].startswith('https://'):raise Error('VERIFIED_ORIGIN_REQUIRED')
        evidence=profile['evidence']
        if type(evidence) is not list or len(evidence)!=5 or {e['kind'] for e in evidence}!=REQUIRED_EVIDENCE:
            raise Error('MISSING_RIGHTS_EVIDENCE')
        for e in evidence:
            exact(e,{'kind','url','version','sha256'})
            if (not isinstance(e['url'],str) or not e['url'].startswith('fixture://' if synthetic else 'https://') or
                not isinstance(e['version'],str) or not e['version'] or not re.fullmatch('[a-f0-9]{64}',e['sha256'])):
                raise Error('INVALID_EVIDENCE_REFERENCE')
        return dict(review)
    except (Error,KeyError,TypeError,ValueError) as exc:
        raise Error('BLOCKED_DATA_RIGHTS: '+str(exc)) from exc


@dataclass(frozen=True)
class ResearchBar:
    time:int
    low:Decimal
    high:Decimal
    open:Decimal
    close:Decimal
    volume:Decimal | None
    bar_id:str
    source_identity_sha256:str


@dataclass(frozen=True)
class AuthorizedObservation:
    schema:str
    identity:dict
    profile_sha256:str
    data_class:str
    received:int
    first_observed:int
    start:int
    end:int
    seconds:int
    raw_sha256:str
    bars:tuple[ResearchBar,...]
    quality:dict


def parse_import(raw,profile,*,received,synthetic=False):
    verify_profile(profile,as_of=received,synthetic=synthetic)
    if type(received) is not int or received<0:raise Error('INVALID_RECEIPT')
    if len(raw)>MAX_BYTES:raise Error('INPUT_TOO_LARGE')
    doc=strict_json(raw);exact(doc,DATA_KEYS)
    identity=profile['identity']
    if (doc['schema']!='LicensedOHLCV/1' or doc['identity']!=identity or doc['profile_id']!=profile['profile_id'] or
        doc['origin_uri']!=profile['origin_uri']):raise Error('MIXED_OR_UNREGISTERED_SOURCE')
    start,end=stamp(doc['start_utc']),stamp(doc['end_utc']);seconds=identity['interval_seconds'];bounds(start,end,seconds)
    if type(doc['bars']) is not list or len(doc['bars'])>300:raise Error('BOUNDED_BAR_ARRAY_REQUIRED')
    valid={};bad=set();quarantine=[];duplicates=0;previous=None
    for index,row in enumerate(doc['bars']):
        if type(row) is not dict:raise Error('BAR_OBJECT_REQUIRED')
        if any(row.get(k)!=v for k,v in identity.items()):raise Error('MIXED_MARKET_IDENTITY')
        t=None
        try:
            exact(row,BAR_KEYS);t=stamp(row['start_utc']);finish=stamp(row['end_utc'])
            if previous is not None and t<previous:raise Error('OUT_OF_ORDER')
            previous=t
            if t%seconds or finish!=t+seconds or not start<=t<end:raise Error('MISALIGNED_OR_OUTSIDE_BAR')
            if row['completed'] is not True or finish>received:raise Error('INCOMPLETE_BAR')
            op,high,low,cl=(dec(row[k],positive=True) for k in ('open','high','low','close'))
            volume=None if row['volume'] is None else dec(row['volume'])
            if low>min(op,cl) or high<max(op,cl,low):raise Error('OHLC_CONTRADICTION')
            payload=[t,*map(text_decimal,(low,high,op,cl)),None if volume is None else text_decimal(volume)]
            bar=ResearchBar(t,low,high,op,cl,volume,sha(canonical([PARSER,identity,payload])),sha(canonical(identity)))
            if t in valid:
                if bar!=valid[t]:
                    bad.add(t);quarantine.append({'row':index,'time':t,'reason':'CONFLICTING_DUPLICATE; BOTH_EXCLUDED'})
                else:duplicates+=1
            else:valid[t]=bar
        except (Error,ValueError,TypeError) as exc:
            if str(exc)=='OUT_OF_ORDER':raise Error('OUT_OF_ORDER') from exc
            if t is not None:bad.add(t)
            quarantine.append({'row':index,'reason':str(exc)})
    conflicts=sum(t in valid for t in bad)
    bars=tuple(b for t,b in sorted(valid.items()) if t not in bad)
    expected=max(0,(min(end,received//seconds*seconds)-start)//seconds)
    quality={'sample_bars':len(bars),'raw_rows':len(doc['bars']),'duplicates':duplicates,'conflicts':conflicts,
             'quarantine':quarantine,'missing_intervals':expected-len(bars),'expected_completed_intervals':expected,
             'coverage_pct':text_decimal(Decimal(len(bars))*100/expected) if expected else None,
             'availability':'HISTORICAL_RECONSTRUCTION / BAR_CLOSE_AVAILABILITY_ASSUMPTION',
             'spread':'NOT_SUPPLIED','executable_broker_quote':False}
    return AuthorizedObservation(PARSER,dict(identity),sha(canonical(profile)),
        'SYNTHETIC_FIXTURE' if synthetic else 'HISTORICAL_RECONSTRUCTION',received,received,start,end,seconds,sha(raw),bars,quality)


def prepare(raw,profile,directory,*,received,synthetic=False,spread=None):
    """Validate/import and lock policy/window/costs; never score in this operation."""
    obs=parse_import(raw,profile,received=received,synthetic=synthetic)
    split=obs.start+((obs.end-obs.start)//obs.seconds*60//100)*obs.seconds
    costs=asdict(Costs(spread_bps=spread))
    protocol={'schema':'AuthorizedReplayProtocol/1','profile_sha256':obs.profile_sha256,'raw_sha256':obs.raw_sha256,
        'identity':obs.identity,'policy_hash':POLICY_HASH,'simulator_hash':SIMULATOR_HASH,'adapter_hash':ENGINE_HASH,
        'costs':costs,'risk':asdict(Config()),'receipt_utc':utc(received),'start_utc':utc(obs.start),
        'development_end_utc':utc(split),'evaluation_end_utc':utc(obs.end),
        'development_bars':sum(b.time<split for b in obs.bars),'evaluation_bars':sum(b.time>=split for b in obs.bars),
        'scope':'SYNTHETIC_FIXTURE' if synthetic else 'HISTORICAL_RECONSTRUCTION',
        'trust':'EXPLORATORY_NOT_SEALED','tuning':'NONE; PREPARE_BEFORE_SCORE',
        'allocation':'1000 QUOTE PAPER; ONE LONG; 10% STARTING CASH PER ENTRY; NO_LEVERAGE',
        'outcome_target':'CLOSED_TRADE_NET_HYPOTHETICAL_PNL; NOT_PATTERN_TRUTH'}
    dest=Path(directory);dest.mkdir(parents=True,exist_ok=False,mode=0o700)
    for name,payload in [('input.json',raw),('profile.json',canonical(profile)),('protocol.json',canonical(protocol)),
                         ('lock.json',canonical({'schema':'AuthorizedReplayLock/1','protocol_sha256':sha(canonical(protocol))})),
                         ('quality.json',canonical(obs.quality))]:write_new(dest/name,payload)
    return protocol


def read_local(path):
    path=Path(path)
    if path.is_symlink() or not path.is_file() or path.stat().st_size>MAX_BYTES:raise Error('BOUNDED_REGULAR_LOCAL_FILE_REQUIRED')
    return path.read_bytes()


def _score(obs,protocol):
    from dataclasses import replace
    split=stamp(protocol['development_end_utc']);evaluation=replace(obs,bars=tuple(b for b in obs.bars if b.time>=split))
    costs=Costs(**protocol['costs']);config=Config(**protocol['risk'])
    def run(strategy,stress):
        base={'schema':'AuthorizedPaperLedger/1','strategy':strategy,'rule_hash':sha(canonical([POLICY_HASH,strategy,obs.identity])),
              'policy_hash':POLICY_HASH,'market_identity':obs.identity,'configuration':asdict(config),
              'cost_assumptions':{**asdict(costs),'market_identity':obs.identity,'quote_currency':obs.identity['quote']},'stress':stress,
              'mode':'REPLAY','broker_enabled':False,'position_status':'SIMULATED / NOT BROKER FILLED',
              'net_return_pct':None,'first_observed_utc':utc(obs.received),
              'execution_basis':'ASSUMED_SPREAD_FEES_SLIPPAGE; NOT_MEASURED',
              'status':'EXPLORATORY_HISTORICAL_RESEARCH','journal':[]}
        with localcontext() as ctx:
            ctx.prec=40
            result=_simulate(evaluation,strategy,costs,config,stress=stress,base=base,source=obs.identity)
        closed=[Decimal(e['cash_credit']) for e in result.get('journal',[]) if e['event']=='SELL']
        # Net trade outcome uses corresponding BUY debit, not geometric pattern labels.
        buys=[Decimal(e['gross_cash_debit']) for e in result.get('journal',[]) if e['event']=='BUY']
        with localcontext() as ctx:
            ctx.prec=80
            result['net_hypothetical_profit']=text_decimal(Decimal(result['equity'])-Decimal(config.initial_cash)) if 'equity' in result else None
        result['outcomes']={'closed_trades':len(closed),'nonpositive_net_trades':sum(v<=b for v,b in zip(closed,buys)),
                            'target':'CLOSED_TRADE_NET_PNL; NO_PATTERN_FALSE_POSITIVE_CLAIM',
                            'confidence':'INSUFFICIENT_SMALL_EXPLORATORY_SAMPLE; NO_SIGNIFICANCE_CLAIM'}
        return result
    return {'strategies':{s:run(s,1) for s in STRATEGIES},
            'sensitivity':{str(m):{s:run(s,m) for s in STRATEGIES} for m in (2,5)}}


def evaluate_prepared(directory,*,synthetic=False,as_of=None,compact=True):
    as_of=int(time.time()) if as_of is None else as_of
    root=Path(directory);protocol=strict_json(read_local(root/'protocol.json'));lock=strict_json(read_local(root/'lock.json'))
    if lock!={'schema':'AuthorizedReplayLock/1','protocol_sha256':sha(canonical(protocol))}:raise Error('PROTOCOL_LOCK_MISMATCH')
    profile=strict_json(read_local(root/'profile.json'));review=verify_profile(profile,as_of=as_of,synthetic=synthetic)
    raw=read_local(root/'input.json')
    obs=parse_import(raw,profile,received=stamp(protocol['receipt_utc']),synthetic=synthetic)
    if (protocol['schema']!='AuthorizedReplayProtocol/1' or protocol['raw_sha256']!=sha(raw) or
        protocol['profile_sha256']!=obs.profile_sha256 or protocol['identity']!=obs.identity or
        protocol['policy_hash']!=POLICY_HASH or protocol['simulator_hash']!=SIMULATOR_HASH or
        protocol['adapter_hash']!=ENGINE_HASH or protocol['risk']!=asdict(Config()) or
        protocol['scope']!=obs.data_class):raise Error('FROZEN_INPUT_CODE_OR_PROFILE_MISMATCH')
    expected_split=obs.start+((obs.end-obs.start)//obs.seconds*60//100)*obs.seconds
    if (stamp(protocol['start_utc'])!=obs.start or stamp(protocol['evaluation_end_utc'])!=obs.end or
        stamp(protocol['development_end_utc'])!=expected_split or
        protocol['development_bars']!=sum(b.time<expected_split for b in obs.bars) or
        protocol['evaluation_bars']!=sum(b.time>=expected_split for b in obs.bars)):
        raise Error('INVALID_OR_CHANGED_EVALUATION_WINDOW')
    result=_score(obs,protocol);hashes=[sha(canonical(result))]
    for _ in range(19):hashes.append(sha(canonical(_score(obs,protocol))))
    if len(set(hashes))!=1:raise Error('NONDETERMINISTIC_REPLAY')
    compact_result=lambda r:{k:v for k,v in r.items() if k not in ('journal','equity_curve')}
    curve=result['strategies']['genesis_wick'].get('equity_curve',[])
    if compact:
        result={'strategies':{s:compact_result(r) for s,r in result['strategies'].items()},
                'sensitivity':{m:{s:compact_result(r) for s,r in group.items()} for m,group in result['sensitivity'].items()}}
    return {'schema':'GenesisPaperFeed/2','mode':'REPLAY','broker_enabled':False,'data_class':obs.data_class,
        'real_evaluation':'REAL_EVALUATION_NOT_EXECUTED' if synthetic else 'AUTHORIZED_HISTORICAL_EVALUATION',
        'source':obs.identity,'rights':{**review,'profile_id':profile['profile_id']},
        'receipt_utc':utc(obs.received),'source_cutoff_utc':utc(obs.bars[-1].time+obs.seconds) if obs.bars else None,
        'feed_status':'HISTORICAL / STALE','quality':obs.quality,'protocol':protocol,'equity_curve':curve,
        'determinism':{'runs':20,'unique_hashes':1,'output_sha256':hashes[0]},**result}


def demo(directory,*,received=None):
    from .authorized_fixture import PROFILE,data_bytes
    received=int(time.time()) if received is None else received
    root=Path(directory);root.mkdir(parents=True,exist_ok=False,mode=0o700)
    prepare(data_bytes(),PROFILE,root/'prepared',received=received,synthetic=True,spread='10')
    feed=evaluate_prepared(root/'prepared',synthetic=True,as_of=received)
    write_new(root/'feed.json',canonical(feed))
    write_new(root/'performance.json',canonical(evaluate_prepared(root/'prepared',synthetic=True,as_of=received,compact=False)))
    return feed


def main():
    from .__main__ import local_path
    parser=argparse.ArgumentParser(description=__doc__);sub=parser.add_subparsers(dest='command',required=True)
    prep=sub.add_parser('prepare');prep.add_argument('--input',required=True);prep.add_argument('--profile',required=True)
    prep.add_argument('--out',required=True);prep.add_argument('--assumed-spread-bps',default=None)
    run=sub.add_parser('evaluate');run.add_argument('--prepared',required=True);run.add_argument('--out',required=True)
    dem=sub.add_parser('demo');dem.add_argument('--out',required=True)
    args=parser.parse_args()
    try:
        dest=local_path(args.out)
        if args.command=='demo':
            feed=demo(dest);print('SYNTHETIC_FIXTURE; REAL_EVALUATION_NOT_EXECUTED; 20/20 replay; local feed: '+str(dest/'feed.json'))
        elif args.command=='prepare':
            profile=strict_json(read_local(local_path(args.profile)))
            now=int(time.time());verify_profile(profile,as_of=now)  # gate BEFORE reading market data
            raw=read_local(local_path(args.input))
            prepare(raw,profile,dest,received=int(time.time()),spread=args.assumed_spread_bps)
            print('PREPARED_LOCAL_ONLY; no scoring performed')
        else:
            feed=evaluate_prepared(local_path(args.prepared))
            full=evaluate_prepared(local_path(args.prepared),compact=False)
            dest.mkdir(parents=True,exist_ok=False,mode=0o700)
            write_new(dest/'feed.json',canonical(feed));write_new(dest/'performance.json',canonical(full))
            print('AUTHORIZED_HISTORICAL_EVALUATION; results local-only')
        return 0
    except (Error,OSError,KeyError,TypeError,ValueError):
        print('BLOCKED_DATA_RIGHTS_OR_INVALID_INPUT; REAL_EVALUATION_NOT_EXECUTED. See local rights profile/catalog and schema.',file=sys.stderr)
        return 2

if __name__=='__main__':raise SystemExit(main())
