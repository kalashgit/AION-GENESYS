"""Single completed-bar interface. No evaluator outcomes or broker capabilities."""
from collections import deque
from dataclasses import replace
from decimal import Decimal as D
from ..market_replay import portfolio,vision
from ..market_replay.observations import Error,canonical,sha

CANDIDATES=('wick_sma_gate_v1','wick_cooldown_v1','sma_hysteresis_v1')
EXTERNAL=('ema20_50_4h_long_flat_control_v1','donchian20_10_4h_control_v1')
IDS=(*portfolio.STRATEGIES,*CANDIDATES,*EXTERNAL)

class Aggregator:
 def __init__(self):self.bucket=[];self.rejected=0
 def step(self,b):
  if b.source_identity_sha256!=sha(canonical(vision.IDENTITY)):raise Error('MIXED_VENUE_OR_QUOTE')
  if b.low>min(b.open,b.close) or b.high<max(b.open,b.close,b.low) or b.volume is None or b.volume<0:raise Error('CONFLICTING_FOUR_HOUR_INPUT')
  if self.bucket and b.time!=self.bucket[-1].time+300:self.rejected+=1;self.bucket=[]
  if b.time%14400==0:
   if self.bucket:self.rejected+=1
   self.bucket=[]
  if not self.bucket and b.time%14400:return None
  self.bucket.append(b)
  if len(self.bucket)!=48:return None
  xs=self.bucket;self.bucket=[]
  return replace(xs[-1],time=xs[0].time,open=xs[0].open,high=max(x.high for x in xs),low=min(x.low for x in xs),volume=sum(x.volume for x in xs),bar_id=sha(canonical(['ClosedUTC4h/1',[x.bar_id for x in xs]])))

def aggregate_4h(bars):
 a=Aggregator();out=[]
 for b in bars:
  x=a.step(b)
  if x is not None:out.append(x)
 return out

class Signal:
 def __init__(self,name):
  if name not in IDS:raise Error('UNREGISTERED_STRATEGY')
  self.name=name;self.history=[];self.ops=0;self.evaluations=0;self.skipped_signals=0;self.cooldown_until=0
  self.fast=D(0);self.slow=D(0);self.agg=Aggregator();self.four=deque(maxlen=51);self.emas={20:None,50:None};self.last_four=None
  self.model_calls=0;self.model_tokens=0
 def exited(self,time):self.cooldown_until=time+12*300
 def step(self,b,holding,held):
  self.evaluations+=1;self.ops+=2 # observed bar dispatch + timestamp comparison
  if self.history and b.time!=self.history[-1].time+300:
   self.history=[];self.fast=D(0);self.slow=D(0);self.four.clear();self.emas={20:None,50:None};self.last_four=None
  # Incremental sums do the same bounded work for every candidate, including controls.
  # Frozen controls use their unchanged function; no incremental indicator work is charged to them.
  incremental=self.name in ('wick_sma_gate_v1','sma_hysteresis_v1')
  if incremental:
   self.fast+=b.close;self.slow+=b.close;self.ops+=2
   if len(self.history)>=10:self.fast-=self.history[-10].close;self.ops+=1
   if len(self.history)>=30:self.slow-=self.history[-30].close;self.ops+=1
  self.history.append(b);self.history=self.history[-30:];self.ops+=1
  if self.name in EXTERNAL:
   four=self.agg.step(b);self.ops+=5 # OHLC/volume validation and bucket event
   if four is None:return 'HOLD','WAIT_COMPLETE_4H'
   if self.last_four is not None and four.time!=self.last_four+14400:self.four.clear();self.emas={20:None,50:None}
   self.last_four=four.time;self.four.append(four);self.ops+=48*3 # high/low/volume input visits at bucket close
   if self.name==EXTERNAL[0]:
    for n in (20,50):
     if self.emas[n] is None and len(self.four)>=n:self.emas[n]=sum(x.close for x in list(self.four)[-n:])/n;self.ops+=n
     elif self.emas[n] is not None:self.emas[n]+=(four.close-self.emas[n])*D(2)/(n+1);self.ops+=4
    if len(self.four)<50:return 'HOLD','EMA_WARMUP_50'
    fast,slow=self.emas[20],self.emas[50];self.ops+=3
    if holding:return ('SELL' if fast<=slow else 'HOLD'),'CLOSED_4H_EMA_EXIT'
    return ('BUY' if fast>slow and four.close>slow else 'FLAT'),'CLOSED_4H_EMA_ENTRY'
   if len(self.four)<21:return 'HOLD','DONCHIAN_PRIOR_20_WARMUP'
   prior=list(self.four)[:-1];self.ops+=30
   if holding:return ('SELL' if four.close<min(x.low for x in prior[-10:]) else 'HOLD'),'CLOSED_4H_PRIOR_LOW_EXIT'
   return ('BUY' if four.close>max(x.high for x in prior[-20:]) else 'FLAT'),'CLOSED_4H_PRIOR_HIGH_ENTRY'
  if self.name in portfolio.STRATEGIES:
   self.ops+=40 if self.name=='sma_10_30' and len(self.history)>=30 else 1
   if self.name=='genesis_wick' and not holding:self.ops+=min(4,len(self.history))*5
   return portfolio.signal(self.history,self.name,holding,held,300)
  if self.name=='sma_hysteresis_v1':
   if len(self.history)<30:return 'HOLD','SMA_WARMUP_30'
   fast=self.fast/10;slow=self.slow/30;self.ops+=6
   if holding:return ('SELL' if fast<=slow and b.close<slow*D('.999') else 'HOLD'),'SMA_HYSTERESIS_EXIT'
   return ('BUY' if fast>slow and b.close>slow*D('1.001') else 'FLAT'),'SMA_HYSTERESIS_ENTRY'
  action,reason=portfolio.signal(self.history,'genesis_wick',holding,held,300);self.ops+=min(4,len(self.history))*5 if not holding else 1
  if action!='BUY':return action,reason
  if self.name=='wick_cooldown_v1':
   self.ops+=1
   if b.time+300<self.cooldown_until:self.skipped_signals+=1;return 'FLAT','COOLDOWN_SUPPRESSED'
  if self.name=='wick_sma_gate_v1':
   self.ops+=4
   if len(self.history)<30 or not (self.fast/10>self.slow/30 and b.close>self.slow/30):self.skipped_signals+=1;return 'FLAT','SMA_GATE_SUPPRESSED'
  return action,reason
