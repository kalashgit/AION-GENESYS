"""Bounded retrospective calendar archives; PR9's October importer is untouched."""
from __future__ import annotations
import calendar,csv,io,stat,time,zipfile,re
from datetime import datetime,timezone
from pathlib import Path
from urllib.request import Request,build_opener
from . import __doc__
from ..market_replay import vision
from ..market_replay.authorized import AuthorizedObservation,ResearchBar
from ..market_replay.observations import Error,canonical,sha,dec,utc,write_new,strict_json,NoRedirect,text_decimal

MONTHS=('2026-07','2026-08','2026-09','2026-10')

def spec(month):
    if month not in MONTHS:raise Error('UNREGISTERED_OR_RESERVED_PERIOD')
    year,m=map(int,month.split('-'));start=int(datetime(year,m,1,tzinfo=timezone.utc).timestamp())
    end=start+calendar.monthrange(year,m)[1]*86400
    name=f'BTCUSDT-5m-{month}.zip'
    return {'month':month,'start':start,'end':end,'zip_name':name,'csv_name':name[:-4]+'.csv',
            'url':'https://data.binance.vision/data/spot/monthly/klines/BTCUSDT/5m/'+name}

def unpack(data,checksum,s):
    if len(data)>vision.MAX_ZIP or len(checksum)>1024:raise Error('ARCHIVE_SIZE_LIMIT')
    try:match=re.fullmatch(r'([a-fA-F0-9]{64})[ \t]+\*?'+re.escape(s['zip_name'])+r'\r?\n?',checksum.decode('ascii'))
    except UnicodeDecodeError as exc:raise Error('INVALID_CHECKSUM') from exc
    if not match or match[1].lower()!=sha(data):raise Error('OFFICIAL_CHECKSUM_MISMATCH')
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            members=z.infolist()
            if len(members)!=1:raise Error('ONE_CSV_REQUIRED')
            m=members[0]
            if (m.filename!=s['csv_name'] or m.is_dir() or m.flag_bits&1 or stat.S_ISLNK(m.external_attr>>16) or
                m.file_size>vision.MAX_CSV or m.file_size>max(m.compress_size,1)*200):raise Error('UNSAFE_ARCHIVE')
            with z.open(m) as file:raw=file.read(vision.MAX_CSV+1)
            if len(raw)!=m.file_size or len(raw)>vision.MAX_CSV:raise Error('INFLATED_SIZE_LIMIT')
            return raw
    except (zipfile.BadZipFile,RuntimeError,NotImplementedError,EOFError,OSError) as exc:raise Error('INVALID_ZIP_OR_CRC') from exc

def parse(raw,s,*,received):
    if len(raw)>vision.MAX_CSV or type(received) is not int or received<s['start']:raise Error('CSV_SIZE_OR_RECEIPT')
    try:rows=list(csv.reader(io.StringIO(raw.decode()),strict=True))
    except (UnicodeDecodeError,csv.Error) as exc:raise Error('INVALID_CSV') from exc
    if not rows or len(rows)>10000 or any(len(r)!=12 for r in rows):raise Error('TWELVE_COLUMN_MICROSECOND_SPOT_REQUIRED')
    valid={};bad=set();previous=None;quarantine=[];duplicates=0
    for i,r in enumerate(rows):
        t=None
        try:
            if not re.fullmatch(r'\d{16}',r[0]) or not re.fullmatch(r'\d{16}',r[6]):raise Error('MICROSECONDS_REQUIRED')
            opened=int(r[0]);t,rem=divmod(opened,1000000)
            if rem or t%300 or int(r[6])!=opened+300000000-1 or not s['start']<=t<s['end']:raise Error('UTC_ALIGNMENT_OR_PERIOD')
            if previous is not None and t<previous:raise Error('OUT_OF_ORDER')
            previous=t
            if t+300>received:raise Error('INCOMPLETE_BAR')
            op,hi,lo,cl=(dec(v,positive=True) for v in r[1:5]);vol=dec(r[5]);quote=dec(r[7]);tb,tq=dec(r[9]),dec(r[10]);dec(r[11])
            if not re.fullmatch(r'\d{1,12}',r[8]) or tb>vol or tq>quote or lo>min(op,cl) or hi<max(op,cl,lo):raise Error('CONTRADICTORY_OHLC_OR_VOLUME')
            payload=[t,*map(text_decimal,(lo,hi,op,cl,vol))]
            b=ResearchBar(t,lo,hi,op,cl,vol,sha(canonical(['BinanceVisionSpotBar/1',vision.IDENTITY,payload])),sha(canonical(vision.IDENTITY)))
            if t in valid:
                if valid[t]!=b:bad.add(t);quarantine.append({'row':i,'reason':'CONFLICTING_DUPLICATE; BOTH_EXCLUDED'})
                else:duplicates+=1
            else:valid[t]=b
        except (Error,ValueError,TypeError) as exc:
            if str(exc)=='OUT_OF_ORDER':raise Error('OUT_OF_ORDER') from exc
            if t is not None:bad.add(t)
            quarantine.append({'row':i,'reason':str(exc)})
    bars=tuple(b for t,b in sorted(valid.items()) if t not in bad)
    expected=max(0,(min(s['end'],received//300*300)-s['start'])//300)
    quality={'sample_bars':len(bars),'raw_rows':len(rows),'duplicates':duplicates,'conflicts':sum(t in valid for t in bad),
             'quarantine':quarantine,'missing_intervals':expected-len(bars),'executable_broker_quote':False,
             'availability':'HISTORICAL_RECONSTRUCTION; ACTUAL_RECEIPT_NOT_BACKDATED','timestamp_unit':'MICROSECONDS'}
    return AuthorizedObservation('BinanceVisionObservation/1',dict(vision.IDENTITY),vision.PROFILE_HASH,'HISTORICAL_RECONSTRUCTION',
                                 received,received,s['start'],s['end'],300,sha(raw),bars,quality)

def collect(month,directory,*,accept,protocol_hash,opener=None,clock=time.time):
    vision.require_acceptance(accept,as_of=int(clock()));s=spec(month)
    if month=='2026-10':raise Error('REUSE_FROZEN_OCTOBER_NO_REDOWNLOAD')
    dest=Path(directory);dest.mkdir(parents=True,exist_ok=False,mode=0o700)
    opener=opener or build_opener(NoRedirect).open
    attempts=[]
    receipt={'schema':'LabArchiveReceipt/1','month':month,'source':vision.IDENTITY,'scope':vision.SCOPE,
             'owner_accepted':True,'accepted_utc':utc(int(clock())),'terms_version':vision.PROFILE['dataset_terms_version'],
             'terms_url':vision.PROFILE['dataset_terms_url'],'profile_sha256':vision.PROFILE_HASH,'protocol_sha256':protocol_hash}
    write_new(dest/'opt-in.json',canonical(receipt))
    def get(url,limit):
        start=int(clock())
        with opener(Request(url,headers={'User-Agent':'AION-Personal-Evaluation-Lab/1'}),timeout=20) as response:
            if response.status!=200 or response.geturl()!=url:raise Error('OFFICIAL_URL_OR_STATUS_REJECTED')
            raw=response.read(limit+1)
        if len(raw)>limit:raise Error('DOWNLOAD_SIZE_LIMIT')
        attempts.append({'url':url,'request_utc':utc(start),'receipt_utc':utc(int(clock())),'sha256':sha(raw),'bytes':len(raw)})
        return raw
    try:
        checksum=get(s['url']+'.CHECKSUM',1024);write_new(dest/(s['zip_name']+'.CHECKSUM'),checksum)
        zipped=get(s['url'],vision.MAX_ZIP);write_new(dest/s['zip_name'],zipped)
        raw=unpack(zipped,checksum,s);write_new(dest/s['csv_name'],raw);received=int(clock());obs=parse(raw,s,received=received)
        receipt.update(received_utc=utc(received),requests=attempts,zip_sha256=sha(zipped),csv_sha256=sha(raw),official_checksum_verified=True)
        write_new(dest/'receipt.json',canonical(receipt));write_new(dest/'quality.json',canonical(obs.quality))
        return obs,receipt
    except Exception as exc:
        write_new(dest/'blocked.json',canonical({'status':'BLOCKED','error':type(exc).__name__+':'+str(exc)[:180],'requests':attempts}))
        raise Error('MONTH_UNAVAILABLE_OR_INVALID:'+month+':'+str(exc)[:180]) from exc

def load(month,directory,*,accept,protocol_hash):
    vision.require_acceptance(accept);s=spec(month);p=Path(directory)
    receipt=strict_json(vision.read(p/'receipt.json',16384))
    if not vision.stamp(receipt['accepted_utc'])<=vision.stamp(receipt['received_utc'])<=int(time.time()):raise Error('INVALID_ARCHIVE_RECEIPT_CHRONOLOGY')
    if (receipt.get('month')!=month or receipt.get('source')!=vision.IDENTITY or receipt.get('scope')!=vision.SCOPE or
        receipt.get('owner_accepted') is not True or receipt.get('profile_sha256')!=vision.PROFILE_HASH or
        receipt.get('protocol_sha256')!=protocol_hash or receipt.get('official_checksum_verified') is not True):raise Error('ARCHIVE_PROVENANCE_MISMATCH')
    zipped=vision.read(p/s['zip_name'],vision.MAX_ZIP);checksum=vision.read(p/(s['zip_name']+'.CHECKSUM'),1024)
    raw=unpack(zipped,checksum,s)
    requests=receipt.get('requests',[])
    if (len(requests)!=2 or requests[0].get('url')!=s['url']+'.CHECKSUM' or requests[1].get('url')!=s['url'] or
        requests[0].get('sha256')!=sha(checksum) or requests[1].get('sha256')!=sha(zipped) or
        any(not vision.stamp(r['request_utc'])<=vision.stamp(r['receipt_utc'])<=vision.stamp(receipt['received_utc']) for r in requests)):
        raise Error('OFFICIAL_REQUEST_RECEIPTS_MISMATCH')
    if receipt['zip_sha256']!=sha(zipped) or receipt['csv_sha256']!=sha(raw) or raw!=vision.read(p/s['csv_name'],vision.MAX_CSV):raise Error('FROZEN_ARCHIVE_CHANGED')
    return parse(raw,s,received=vision.stamp(receipt['received_utc'])),receipt
