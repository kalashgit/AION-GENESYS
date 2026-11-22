"""Deterministic long/flat arithmetic; never an order path or measured execution.

Coinbase observations cannot evaluate Genesis/AI strategies under current terms.
Synthetic fixtures exercise the full strategy interface without rights promotion.
"""
from __future__ import annotations
from dataclasses import dataclass, asdict
from decimal import Decimal, localcontext
from pathlib import Path
import json
from .observations import Error, Observation, SOURCE, PARSER, dec, utc, canonical, sha, text_decimal

POLICY_BYTES=Path(__file__).with_name('policy.json').read_bytes()
POLICY=json.loads(POLICY_BYTES)
POLICY_HASH=sha(POLICY_BYTES)
SIMULATOR='HistoricalPaperLedger/1'
SIMULATOR_HASH=sha(Path(__file__).read_bytes())
RULE=POLICY['genesis_geometry']
fmt=text_decimal
STRATEGIES=('genesis_wick','buy_hold','cash','sma_10_30')

@dataclass(frozen=True)
class Costs:
    fee_bps: str = POLICY['fee_bps_per_side']
    slippage_bps: str = POLICY['slippage_bps_per_side']
    spread_bps: str | None = POLICY['assumed_spread_bps']

@dataclass(frozen=True)
class Config:
    initial_cash: str = POLICY['initial_cash']
    entry_fraction: str = POLICY['entry_fraction']

def validate(obs):
    if (not isinstance(obs,Observation) or obs.schema!=PARSER or obs.source!=SOURCE or
        obs.data_class not in ('HISTORICAL_RECONSTRUCTION','SYNTHETIC_FIXTURE')):
        raise Error('READ_ONLY_OBSERVATION_IDENTITY_REQUIRED')
    if obs.seconds not in (60,300,900,3600,21600,86400) or obs.first_observed<obs.requested:
        raise Error('INVALID_INTERVAL_OR_RECEIPT')
    prev=None
    for b in obs.bars:
        if (type(b.time) is not int or b.time%obs.seconds or not obs.start<=b.time<obs.end or
            b.time+obs.seconds>obs.first_observed or (prev is not None and b.time<=prev)):
            raise Error('NONCANONICAL_OR_INCOMPLETE_BAR')
        low,high,op,cl=(dec(v,positive=True) for v in (b.low,b.high,b.open,b.close));dec(b.volume)
        if low>min(op,cl) or high<max(op,cl,low): raise Error('OHLC_CONTRADICTION')
        expected=sha(canonical([SOURCE,obs.seconds,[b.time,*map(text_decimal,(low,high,op,cl,b.volume))]]))
        if b.bar_id!=expected: raise Error('BAR_HASH_MISMATCH')
        prev=b.time

def signal(history, strategy, holding, held_bars, seconds):
    """Feature-prefix only: future fill bar and outcomes are not arguments."""
    if strategy=='cash': return 'FLAT','ALWAYS_CASH'
    if strategy=='buy_hold': return ('HOLD' if holding else 'BUY'),'BUY_HOLD_AFTER_FIRST_CLOSE'
    if strategy=='sma_10_30':
        if len(history)<30: return 'HOLD','INSUFFICIENT_SMA_WARMUP'
        if any(b.time-a.time!=seconds for a,b in zip(history[-30:],history[-29:])):
            return 'HOLD','GAPPED_SMA_WINDOW'
        fast=sum(b.close for b in history[-10:])/10
        slow=sum(b.close for b in history[-30:])/30
        return ('HOLD' if holding else 'BUY','SMA_FAST_ABOVE_SLOW') if fast>slow else ('SELL' if holding else 'FLAT','SMA_FAST_NOT_ABOVE_SLOW')
    if holding: return ('SELL' if held_bars>=RULE['exit_after_bars'] else 'HOLD'),'FIXED_THREE_BAR_EXIT'
    n=RULE['lookback']
    if len(history)<n+1: return 'HOLD','INSUFFICIENT_WICK_WARMUP'
    window=history[-n-1:];last=window[-1]
    if any(b.time-a.time!=seconds for a,b in zip(window,window[1:])):
        return 'HOLD','GAPPED_WICK_WINDOW'
    if any(b.volume is None or b.volume<Decimal(RULE['minimum_volume']) for b in window): return 'HOLD','LOW_VOLUME'
    level=min(b.low for b in window[:-1]);wick=min(last.open,last.close)-last.low
    body=max(abs(last.close-last.open),Decimal(RULE['minimum_body']))
    matched=last.low<level<last.close and wick>=body*Decimal(RULE['wick_body_ratio'])
    return ('BUY' if matched else 'FLAT'),'WICK_SWEEP_MATCH' if matched else 'SEQUENCE_NOT_CONFIRMED'

def replay(obs, strategy, costs=Costs(), config=Config(), *, stress=1):
    with localcontext() as ctx:
        ctx.prec=40
        return _replay(obs,strategy,costs,config,stress=stress)

def _replay(obs,strategy,costs,config,*,stress):
    validate(obs)
    if strategy not in STRATEGIES or type(stress) is not int or stress not in (1,2,5): raise Error('UNKNOWN_RULE_OR_STRESS')
    initial=dec(config.initial_cash,positive=True);fraction=dec(config.entry_fraction,positive=True)
    if fraction>1: raise Error('INVALID_ENTRY_FRACTION')
    base={'schema':SIMULATOR,'strategy':strategy,'rule_hash':sha(canonical([POLICY_HASH,strategy])),
          'policy_hash':POLICY_HASH,'simulator_sha256':SIMULATOR_HASH,'configuration':asdict(config),'cost_assumptions':asdict(costs),
          'stress':stress,'mode':'REPLAY','broker_enabled':False,
          'position_status':'SIMULATED / NOT BROKER FILLED','net_return_pct':None,
          'first_observed_utc':utc(obs.first_observed),'execution_basis':'ASSUMED_SPREAD_FEES_SLIPPAGE; NOT_MEASURED',
          'status':'EXPLORATORY_HISTORICAL_RESEARCH','journal':[]}
    # Provider terms forbid AI evaluation as well as training. No source approval knob.
    if strategy in ('genesis_wick','sma_10_30') and obs.data_class!='SYNTHETIC_FIXTURE':
        return {**base,'status':'BLOCKED_PROVIDER_AI_TERMS','reason':'NO_SOURCE_LEDGER_ELEVATION_OR_AI_EVALUATION'}
    return _simulate(obs,strategy,costs,config,stress=stress,base=base,source=SOURCE)

def _simulate(obs,strategy,costs,config,*,stress,base,source):
    """Private shared arithmetic; callers must validate identity and rights first."""
    # Preserve the provider denial even if a future trusted caller misroutes here.
    if (obs.data_class!='SYNTHETIC_FIXTURE' and strategy in ('genesis_wick','sma_10_30') and
        any('COINBASE' in str(source.get(k,'')) for k in ('provider','venue'))):
        return {**base,'status':'BLOCKED_PROVIDER_AI_TERMS','reason':'COINBASE_AI_EVALUATION_DENIED'}
    initial=dec(config.initial_cash,positive=True);fraction=dec(config.entry_fraction,positive=True)
    if len(obs.bars)<2: return {**base,'status':'INSUFFICIENT_MARKET_DATA'}
    try:
        fee=dec(costs.fee_bps)*stress/10000
        slip=dec(costs.slippage_bps)*stress/10000
        halfspread=dec(costs.spread_bps,positive=True)*stress/20000
        if fee+slip+halfspread>=Decimal('0.5'): raise Error('EXCESSIVE_COSTS')
    except Error:
        return {**base,'status':'INSUFFICIENT_EXECUTION_DATA'}
    friction=slip+halfspread
    cash=initial;units=Decimal(0);basis=Decimal(0);realized=Decimal(0);total_costs=Decimal(0)
    turnover=Decimal(0);peak=initial;maxdd=Decimal(0);entries=0;exits=0;held=0;exposed_seconds=0
    skipped=0;no_trade=0;curve=[];journal=[];pending=None
    last_reason='NO_TRADE'
    for i,bar in enumerate(obs.bars):
        if pending:
            action,reason,decision_bar=pending
            decision=decision_bar.time+obs.seconds
            event={'event':action,'reason':reason,'rule_hash':base['rule_hash'],'source':source,
                   'signal_bar_id':decision_bar.bar_id,'fill_bar_id':bar.bar_id,
                   'observation_utc':utc(obs.first_observed),'decision_utc':utc(decision),
                   'execution_utc':utc(bar.time),'reference_price':fmt(bar.open),
                   'status':'SIMULATED / NOT BROKER FILLED'}
            if bar.time!=decision:
                skipped+=1;event.update(event='REJECT',reason='GAP_NO_CAUSAL_FILL')
            elif action=='BUY':
                budget=min(initial*fraction,cash)
                if units or budget<=0:
                    skipped+=1;event.update(event='REJECT',reason='CASH_OR_POSITION_GUARD')
                else:
                    price=bar.open*(1+friction);notional=budget/(1+fee);units=notional/price
                    cash-=budget;basis=budget;entries+=1;held=0
                    cost=notional*fee+units*(price-bar.open);total_costs+=cost;turnover+=units*bar.open
                    event.update(units=fmt(units),modeled_price=fmt(price),costs=fmt(cost),gross_cash_debit=fmt(budget))
            elif action=='SELL':
                price=bar.open*(1-friction);notional=units*price;proceeds=notional*(1-fee)
                cost=notional*fee+units*(bar.open-price);total_costs+=cost;turnover+=units*bar.open
                event.update(units=fmt(units),modeled_price=fmt(price),costs=fmt(cost),cash_credit=fmt(proceeds))
                realized+=proceeds-basis;cash+=proceeds;units=Decimal(0);basis=Decimal(0);exits+=1;held=0
            event.update(cash=fmt(cash),holdings=fmt(units))
            journal.append(event);pending=None
        # Liquidation marks include hypothetical sell-side costs, even for open positions.
        liquidation=units*bar.close*(1-friction)*(1-fee)
        equity=cash+liquidation;peak=max(peak,equity);dd=(peak-equity)/peak;maxdd=max(maxdd,dd)
        if units: held+=1;exposed_seconds+=obs.seconds
        curve.append({'utc':utc(bar.time+obs.seconds),'equity':fmt(equity),'cash':fmt(cash),
                      'units':fmt(units),'net_liquidation_holdings':fmt(liquidation),'drawdown_pct':fmt(dd*100)})
        action,last_reason=signal(obs.bars[:i+1],strategy,bool(units),held,obs.seconds)
        if (action=='BUY' and not units) or (action=='SELL' and units):
            if i+1==len(obs.bars):
                skipped+=1;journal.append({'event':'REJECT','reason':'NO_NEXT_OPEN','signal_bar_id':bar.bar_id,
                                          'decision_utc':utc(bar.time+obs.seconds),'observation_utc':utc(obs.first_observed)})
            else: pending=(action,last_reason,bar)
        else: no_trade+=1
    duration=obs.bars[-1].time+obs.seconds-obs.bars[0].time
    return {**base,'cash':fmt(cash),'units':fmt(units),'equity':fmt(equity),
            'net_return_pct':fmt((equity/initial-1)*100),'max_drawdown_pct':fmt(maxdd*100),
            'realized_pnl':fmt(realized),'unrealized_pnl':fmt(liquidation-basis),
            'open_exposure_pct':fmt(units*obs.bars[-1].close/equity*100),
            'time_in_market_pct':fmt(Decimal(exposed_seconds)/duration*100),
            'entries':entries,'exits':exits,'turnover':fmt(turnover),'total_costs':fmt(total_costs),
            'liquidation_costs_assumed':fmt(units*obs.bars[-1].close-liquidation),
            'skipped':skipped,'no_trade_count':no_trade,'equity_curve':curve,'journal':journal,
            'last_reason':last_reason,'advisory':'RESEARCH_ONLY' if entries else 'NO_TRADE'}

def compare(obs, costs=Costs(), config=Config()):
    """Evaluate later 40% only; development prefix is recorded, never optimized.

    Rules/policy precommitted. Evaluation starts flat; warmup is within eval only.
    No outcome labels/metrics enter signal(). Same window/risk for all comparators.
    """
    from dataclasses import replace
    split=int(len(obs.bars)*Decimal(POLICY['development_fraction']))
    evaluation=replace(obs,bars=obs.bars[split:])
    strategies={name:replay(evaluation,name,costs,config) for name in STRATEGIES}
    sensitivity={fmt(m):{name:replay(evaluation,name,costs,config,stress=m) for name in STRATEGIES} for m in (2,5)}
    return {'schema':'PaperComparison/1','strategies':strategies,'sensitivity':sensitivity,
            'protocol':{'policy_hash':POLICY_HASH,'development_bars':split,'evaluation_bars':len(obs.bars)-split,
                'development_end_utc':utc(obs.bars[split-1].time+obs.seconds) if split else None,
                'evaluation_start_utc':utc(evaluation.bars[0].time) if evaluation.bars else None,
                'evaluation_end_utc':utc(evaluation.bars[-1].time+obs.seconds) if evaluation.bars else None,
                'trust':'EXPLORATORY_NOT_SEALED','tuning':'NONE; FIXED_POLICY_BEFORE_FETCH',
                'allocation':'SAME_ENTRY_CAP_FOR_ALL; BUY_HOLD_IS_CAPPED_NOT_FULLY_INVESTED',
                'availability_assumption':'HISTORICAL_BAR_CLOSE; FIRST_OBSERVED_IS_ACTUAL_RECEIPT'}}

def make_feed(obs,costs=Costs(),config=Config()):
    output=compare(obs,costs,config);normalized=canonical(output);hashes=[sha(normalized)]
    for _ in range(19): hashes.append(sha(canonical(compare(obs,costs,config))))
    if len(set(hashes))!=1: raise Error('NONDETERMINISTIC_REPLAY')
    # Compact feed omits journals and stress curves (available in performance.json).
    compact=lambda r:{k:v for k,v in r.items() if k not in ('journal','equity_curve')}
    strategies={k:compact(v) for k,v in output['strategies'].items()}
    return {'schema':'GenesisPaperFeed/1','mode':'REPLAY','broker_enabled':False,
            'data_class':obs.data_class,'source':SOURCE,'receipt_utc':utc(obs.first_observed),
            'source_cutoff_utc':utc(obs.bars[-1].time+obs.seconds) if obs.bars else None,
            'feed_status':'HISTORICAL / STALE','timeframe_seconds':obs.seconds,
            'raw_sha256':obs.raw_sha256,'quality':obs.quality,'protocol':output['protocol'],
            'strategy_state':'NO_TRADE / PROVIDER_AI_EVALUATION_BLOCKED' if obs.data_class!='SYNTHETIC_FIXTURE' else 'SYNTHETIC_RESEARCH_ONLY',
            'strategies':strategies,'paper':strategies['buy_hold'],
            'equity_curve':output['strategies']['buy_hold'].get('equity_curve',[]),
            'sensitivity':{m:{k:compact(v) for k,v in group.items()} for m,group in output['sensitivity'].items()},
            'determinism':{'runs':20,'unique_hashes':len(set(hashes)),'output_sha256':hashes[0]}}
