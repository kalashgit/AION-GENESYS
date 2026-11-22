"""Bounded personal Coinbase capture. No credentials, broker or AI source approvals."""
from __future__ import annotations
from dataclasses import dataclass
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation
from email.utils import parsedate_to_datetime
import hashlib
import json
from pathlib import Path
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen, build_opener, HTTPRedirectHandler

ENDPOINT = 'https://api.exchange.coinbase.com/products/BTC-USD/candles'
SOURCE = {'provider': 'COINBASE_EXCHANGE', 'venue': 'COINBASE_EXCHANGE', 'product': 'BTC-USD',
          'price_basis': 'SPOT_TRADE_OHLC', 'quote_currency': 'USD', 'volume_basis': 'BTC_BASE_UNITS',
          'broker': None, 'executable_quote': False, 'spread_supplied': False}
PARSER = 'CoinbaseHistoricalObservation/1'
MAX_BYTES = 256 * 1024
GRANULARITIES = (60, 300, 900, 3600, 21600, 86400)

class Error(ValueError):
    pass

def canonical(value):
    return json.dumps(value, sort_keys=True, separators=(',', ':'), allow_nan=False).encode()

def sha(raw):
    return hashlib.sha256(raw).hexdigest()

def utc(stamp):
    return datetime.fromtimestamp(stamp, timezone.utc).isoformat().replace('+00:00','Z')

def dec(value, *, positive=False):
    if isinstance(value, bool) or not isinstance(value, (str, int, Decimal)) or len(str(value)) > 48:
        raise Error('FINITE_DECIMAL_REQUIRED')
    try: result = Decimal(value)
    except InvalidOperation as exc: raise Error('FINITE_DECIMAL_REQUIRED') from exc
    if not result.is_finite() or result < 0 or (positive and result == 0) or result > Decimal('1e17'):
        raise Error('INVALID_PRICE_OR_VOLUME')
    if result.as_tuple().exponent < -18:
        raise Error('EXCESS_DECIMAL_PRECISION')
    return result

def text_decimal(value):
    return format(value, 'f').rstrip('0').rstrip('.') if '.' in format(value,'f') else str(value)

def strict_json(raw):
    def unique(pairs):
        out={}
        for key,value in pairs:
            if key in out: raise Error('DUPLICATE_JSON_KEY')
            out[key]=value
        return out
    try:
        return json.loads(raw,parse_float=Decimal,parse_constant=lambda _: (_ for _ in ()).throw(Error('NONFINITE_JSON')),
                          object_pairs_hook=unique)
    except (ValueError,UnicodeDecodeError) as exc: raise Error('INVALID_JSON') from exc

@dataclass(frozen=True)
class Bar:
    time: int
    low: Decimal
    high: Decimal
    open: Decimal
    close: Decimal
    volume: Decimal
    bar_id: str

@dataclass(frozen=True)
class Observation:
    schema: str
    source: dict
    data_class: str
    first_observed: int
    requested: int
    start: int
    end: int
    seconds: int
    raw_sha256: str
    bars: tuple[Bar, ...]
    quality: dict

def bounds(start, end, seconds):
    if (type(start) is not int or type(end) is not int or type(seconds) is not int or
        seconds not in GRANULARITIES or start < 0 or start % seconds or end % seconds or
        not 1 <= (end-start)//seconds <= 300):
        raise Error('ALIGNED_1_TO_300_CANDLE_WINDOW_REQUIRED')

def parse_response(raw, *, start, end, seconds, received, requested):
    bounds(start,end,seconds)
    if type(received) is not int or type(requested) is not int or received < requested or requested < 0:
        raise Error('INVALID_RECEIPT_CHRONOLOGY')
    if len(raw)>MAX_BYTES: raise Error('RESPONSE_TOO_LARGE')
    values=strict_json(raw)
    if type(values) is not list or len(values)>300: raise Error('BOUNDED_CANDLE_ARRAY_REQUIRED')
    valid={}; conflicts=set(); excluded=[];duplicates=0
    for index,row in enumerate(values):
        try:
            if type(row) is not list or len(row)!=6: raise Error('SIX_FIELDS_REQUIRED')
            stamp=row[0]
            if type(stamp) is not int or stamp % seconds or stamp < 0: raise Error('UNALIGNED_UTC_BAR')
            low,high,op,cl=(dec(v,positive=True) for v in row[1:5]);vol=dec(row[5])
            if high < max(low,op,cl) or low > min(op,cl): raise Error('OHLC_CONTRADICTION')
            payload=[stamp,*map(text_decimal,(low,high,op,cl,vol))]
            bar=Bar(stamp,low,high,op,cl,vol,sha(canonical([SOURCE,seconds,payload])))
            if stamp in valid:
                if valid[stamp]!=bar: conflicts.add(stamp)
                else: duplicates+=1
            else: valid[stamp]=bar
        except Error as exc: excluded.append({'row':index,'reason':str(exc)})
    bars=[]
    for stamp,bar in sorted(valid.items()):
        reason=('CONFLICTING_DUPLICATE' if stamp in conflicts else 'OUTSIDE_REQUEST' if not start<=stamp<end
                else 'INCOMPLETE' if stamp+seconds>received else None)
        if reason: excluded.append({'time':stamp,'reason':reason})
        else: bars.append(bar)
    expected=max(0,(min(end,received//seconds*seconds)-start)//seconds)
    quality={'accepted':len(bars),'raw_rows':len(values),'duplicates':duplicates,'conflicts':sorted(conflicts),
             'excluded':excluded,'missing_intervals':expected-len(bars),
             'status':'GAPPED_OR_EXCLUDED' if excluded or expected!=len(bars) else 'COMPLETE_REQUEST_ONLY',
             'availability':'HISTORICAL_RECONSTRUCTION / BAR_CLOSE_AVAILABILITY_ASSUMED_NOT_OBSERVED',
             'execution':'NO_BID_ASK_SPREAD_OR_EXECUTABLE_FILLS'}
    return Observation(PARSER,dict(SOURCE),'HISTORICAL_RECONSTRUCTION',received,requested,start,end,seconds,
                       sha(raw),tuple(bars),quality)

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        raise Error('PROVIDER_REDIRECT_REJECTED')

def write_new(path,raw):
    with path.open('xb') as file: file.write(raw)
    path.chmod(0o400)

def collect(directory, *, start, end, seconds=300, opener=None, clock=time.time, sleep=time.sleep):
    """One page, timeout 10s; one 429 retry only, honoring <=5s Retry-After.

    Longer Retry-After fails closed without an early retry. No recurring polling.
    """
    bounds(start,end,seconds)
    dest=Path(directory);dest.mkdir(parents=True,exist_ok=False,mode=0o700)
    params={'start':utc(start),'end':utc(end),'granularity':str(seconds)}
    url=ENDPOINT+'?'+urlencode(params)
    opener=opener or build_opener(NoRedirect).open
    attempts=[];raw=None;obs=None;failure=None
    for attempt in range(2):
        requested=int(clock())
        try:
            req=Request(url,headers={'Accept':'application/json','User-Agent':'AION-Personal-Research/1'})
            with opener(req,timeout=10) as response:
                if response.status!=200: raise Error('UNEXPECTED_HTTP_STATUS')
                raw=response.read(MAX_BYTES+1)
            received=int(clock())
            if len(raw)>MAX_BYTES: raise Error('RESPONSE_TOO_LARGE')
            write_new(dest/'raw.json',raw)
            obs=parse_response(raw,start=start,end=end,seconds=seconds,requested=requested,received=received)
            attempts.append({'requested_utc':utc(requested),'received_utc':utc(received),'status':200})
            break
        except HTTPError as exc:
            receipt=int(clock());retry=exc.headers.get('Retry-After')
            attempts.append({'requested_utc':utc(requested),'received_utc':utc(receipt),
                             'status':exc.code,'retry_after':retry})
            write_new(dest/f'http-error-{attempt}.bin',exc.read(MAX_BYTES))
            failure=f'HTTP_{exc.code}'
            delay=1.0
            if retry:
                try: delay=float(retry)
                except ValueError:
                    try: delay=parsedate_to_datetime(retry).timestamp()-receipt
                    except (TypeError,ValueError,OverflowError): delay=6
            if exc.code==429 and attempt==0 and 0<=delay<=5:
                sleep(delay);continue
            break
        except (Error,URLError,TimeoutError,OSError) as exc:
            failure=type(exc).__name__+':'+str(exc)[:160]
            attempts.append({'requested_utc':utc(requested),'received_utc':utc(int(clock())),'status':'BLOCKED'})
            break
    manifest={'schema':'CoinbaseCapture/1','parser':PARSER,'source':SOURCE,'url':url,'parameters':params,
              'start':start,'end':end,'seconds':seconds,'attempts':attempts,
              'status':'CAPTURED' if obs else 'BLOCKED','error':None if obs else failure,
              'raw_sha256':sha(raw) if raw is not None else None,
              'quality':obs.quality if obs else None,
              'rights':'PERSONAL_READ_ONLY; NO_REDISTRIBUTION; NO_AI_EVALUATION_OR_TRAINING'}
    write_new(dest/'manifest.json',canonical(manifest))
    if obs is None: raise Error('PROVIDER_BLOCKED: '+str(failure))
    return obs

def load_capture(directory):
    dest=Path(directory)
    def read(name):
        path=dest/name
        if path.is_symlink() or path.stat().st_size>MAX_BYTES: raise Error('UNSAFE_CAPTURE_FILE')
        return path.read_bytes()
    manifest=strict_json(read('manifest.json'));raw=read('raw.json')
    if (manifest.get('schema')!='CoinbaseCapture/1' or manifest.get('parser')!=PARSER or
        manifest.get('source')!=SOURCE or manifest.get('status')!='CAPTURED' or manifest.get('raw_sha256')!=sha(raw)):
        raise Error('CAPTURE_IDENTITY_OR_HASH_MISMATCH')
    params={'start':utc(manifest['start']),'end':utc(manifest['end']),'granularity':str(manifest['seconds'])}
    if manifest['parameters']!=params or manifest['url']!=ENDPOINT+'?'+urlencode(params):
        raise Error('CAPTURE_REQUEST_MISMATCH')
    last=manifest['attempts'][-1]
    to_stamp=lambda s:int(datetime.fromisoformat(s.replace('Z','+00:00')).timestamp())
    obs=parse_response(raw,start=manifest['start'],end=manifest['end'],seconds=manifest['seconds'],
                       requested=to_stamp(last['requested_utc']),received=to_stamp(last['received_utc']))
    if obs.quality!=manifest['quality']: raise Error('QUALITY_REPORT_MISMATCH')
    return obs
