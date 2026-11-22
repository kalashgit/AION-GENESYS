"""Isolated arithmetic adapter. Equivalence tested against frozen PR9 ledger.

The original implementation is untouched. No live network or broker capability.
"""
from dataclasses import asdict
from decimal import Decimal,localcontext
from ..market_replay.portfolio import Costs,Config,POLICY_HASH
from ..market_replay import vision
from ..market_replay.observations import Error,dec,utc,canonical,sha,text_decimal as fmt
from .signals import Signal,IDS

def replay(obs,strategy,*,stress=1,warmup_bars=()):
    vision.require_acceptance(True)
    if (obs.identity!=vision.IDENTITY or obs.profile_sha256!=vision.PROFILE_HASH or obs.seconds!=300 or strategy not in IDS or type(stress) is not int or stress not in (1,2,5)):
        raise Error('UNREGISTERED_RULE_COST_OR_SOURCE_RIGHTS')
    if not obs.bars:raise Error('NO_COMPLETE_BARS')
    previous=None
    for b in (*warmup_bars,*obs.bars):
        expected=sha(canonical(['BinanceVisionSpotBar/1',vision.IDENTITY,[b.time,*map(fmt,(b.low,b.high,b.open,b.close,b.volume))]]))
        if (b.source_identity_sha256!=sha(canonical(vision.IDENTITY)) or b.bar_id!=expected or b.time%300 or b.time+300>obs.received or (previous is not None and b.time<=previous) or b.low>min(b.open,b.close) or b.high<max(b.open,b.close,b.low)):
            raise Error('INVALID_COMPLETED_HISTORICAL_BAR')
        previous=b.time
    costs=Costs();config=Config()
    base={'schema':'StrategyIterationLedger/1','strategy':strategy,'rule_hash':sha(canonical([POLICY_HASH,strategy,obs.identity])),
          'market_identity':obs.identity,'configuration':asdict(config),'cost_assumptions':asdict(costs),'stress':stress,
          'mode':'REPLAY','broker_enabled':False,'position_status':'SIMULATED_NOT_ETORO','scope':vision.SCOPE}
    with localcontext() as ctx:
        ctx.prec=40
        return _simulate(obs,strategy,costs,config,stress=stress,base=base,source=obs.identity,warmup_bars=warmup_bars)

def _simulate(obs,strategy,costs,config,*,stress,base,source,warmup_bars):
    """Private shared arithmetic; callers must validate identity and rights first."""
    # Preserve the provider denial even if a future trusted caller misroutes here.
    if (obs.data_class!='SYNTHETIC_FIXTURE' and strategy in ('genesis_wick','sma_10_30') and
        any('COINBASE' in str(source.get(k,'')) for k in ('provider','venue'))):
        return {**base,'status':'BLOCKED_PROVIDER_AI_TERMS','reason':'COINBASE_AI_EVALUATION_DENIED'}
    agent=Signal(strategy)
    for b in warmup_bars:agent.step(b,False,0)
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
                realized+=proceeds-basis;cash+=proceeds;units=Decimal(0);basis=Decimal(0);exits+=1;held=0;agent.exited(bar.time)
            event.update(cash=fmt(cash),holdings=fmt(units))
            journal.append(event);pending=None
        # Liquidation marks include hypothetical sell-side costs, even for open positions.
        liquidation=units*bar.close*(1-friction)*(1-fee)
        equity=cash+liquidation;peak=max(peak,equity);dd=(peak-equity)/peak;maxdd=max(maxdd,dd)
        if units: held+=1;exposed_seconds+=obs.seconds
        curve.append({'utc':utc(bar.time+obs.seconds),'equity':fmt(equity),'cash':fmt(cash),
                      'units':fmt(units),'net_liquidation_holdings':fmt(liquidation),'drawdown_pct':fmt(dd*100)})
        action,last_reason=agent.step(bar,bool(units),held)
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
            'signal_ops':agent.ops,'signal_evaluations':agent.evaluations,'suppressed_signals':agent.skipped_signals,'skipped':skipped,'no_trade_count':no_trade,'equity_curve':curve,'journal':journal,
            'last_reason':last_reason,'advisory':'RESEARCH_ONLY' if entries else 'NO_TRADE'}
