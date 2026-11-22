"""Invented contract fixtures. Not provider observations or real data rights."""
import json
from .observations import sha, canonical, utc

START=1795305600
IDENTITY={'provider':'SYNTHETIC_LAB','venue':'SYNTHETIC_SPOT','symbol':'BTC-USD',
          'base':'BTC','quote':'USD','instrument_type':'SPOT','price_basis':'TRADE_LAST',
          'interval_seconds':300,'volume_basis':'BTC_BASE_UNITS'}
PROFILE={'schema':'SourceRightsProfile/1','profile_id':'synthetic-spot-contract-1','identity':IDENTITY,
         'origin_uri':'fixture://invented-contract-only','account_scope':'SYNTHETIC_TEST_NO_PROVIDER_ACCOUNT',
         'checked_utc':'2026-11-22T00:00:00Z','valid_until_utc':'2099-01-01T00:00:00Z',
         'personal_backtesting':True,'internal_ai_evaluation':True,'ml_training':False,
         'raw_redistribution':False,'restriction':'NO_REAL_PROVIDER_RIGHTS; SYNTHETIC_CONTRACT_ONLY',
         'evidence':[{'kind':kind,'url':'fixture://'+kind,'version':'invented-1',
                      'sha256':sha(kind.encode())} for kind in
                     ('provider_terms','upstream_terms','account_scope','backtest_permission','internal_ai_evaluation')]}

def profile_bytes():
    return canonical(PROFILE)

def data_bytes(count=90):
    rows=[]
    for i in range(count):
        # Includes rising, adverse and recovering synthetic periods; never real prices.
        price=100+i if i<30 else 160-i if i<60 else 40+i
        row={**IDENTITY,'start_utc':utc(START+i*300),'end_utc':utc(START+(i+1)*300),
             'completed':True,'open':str(price),'high':str(price+5),
             'low':str(price-5),'close':str(price+1),'volume':'7'}
        if i in (39,69):row.update(open=str(price),low=str(price-15),close=str(price+3))
        rows.append(row)
    return canonical({'schema':'LicensedOHLCV/1','profile_id':PROFILE['profile_id'],'identity':IDENTITY,
                      'origin_uri':PROFILE['origin_uri'],'start_utc':utc(START),'end_utc':utc(START+count*300),'bars':rows})
