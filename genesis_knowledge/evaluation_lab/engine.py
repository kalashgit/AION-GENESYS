"""Trade-grounded audit of fixed strategies, without source-rights promotion."""
from __future__ import annotations
from collections import defaultdict
from dataclasses import replace
from decimal import Decimal,localcontext
from pathlib import Path
import hashlib,json,math,random,statistics,time
from ..market_replay import vision,portfolio
from ..market_replay.observations import Error,canonical,sha,utc,text_decimal,write_new
from ..market_replay.authorized import stamp
from .archives import spec

ROOT=Path(__file__).resolve().parents[2]
PROTOCOL=json.loads(Path(__file__).with_name('protocol.json').read_bytes())
PROTOCOL_HASH=sha(canonical(PROTOCOL))
ENGINE_HASH=sha(Path(__file__).read_bytes())
D=Decimal

def fmt(n):
    if n is None:return None
    if n==0:return '0'
    return format(n,'f') if isinstance(n,D) else str(n)

def validate_protocol():
    if PROTOCOL['schema']!='EvaluationLabProtocol/1' or PROTOCOL['policy_hash']!=portfolio.POLICY_HASH or PROTOCOL['frozen_rule']!=portfolio.RULE:
        raise Error('UNREGISTERED_RULE_MUTATION')
    for name,digest in PROTOCOL['source_hashes'].items():
        if sha((ROOT/name).read_bytes())!=digest:raise Error('FROZEN_CANDIDATE_OR_SIMULATOR_CHANGED')
    if sha((ROOT/'genesis_knowledge/market_replay/vision-profile.json').read_bytes())!=PROTOCOL['rights_profile_sha256']:raise Error('RIGHTS_PROFILE_CHANGED')
    if sha((ROOT/'genesis_knowledge/market_replay/rights-reviewed.json').read_bytes())!=PROTOCOL['control_plane_sha256']:raise Error('RIGHTS_CONTROL_PLANE_CHANGED')

def validate_partition(month,label):
    if month not in PROTOCOL['calendar'] or PROTOCOL['calendar'][month]!=label:raise Error('EXPOSED_OR_RESERVED_PERIOD_RECLASSIFICATION')

class Registry:
    def __init__(self,path):self.path=Path(path);self.events=[];self.trials=[]
    def log(self,kind,**data):
        event={'schema':'EvaluationLabEvent/1','sequence':len(self.events),'kind':kind,'recorded_utc':utc(int(time.time())),
               'previous_sha256':sha(canonical(self.events[-1])) if self.events else None,**data}
        self.path.parent.mkdir(parents=True,exist_ok=True,mode=0o700)
        with self.path.open('ab') as file:file.write(canonical(event)+b'\n')
        self.path.chmod(0o600);self.events.append(event)
    def read(self,month,label,digest):
        self.log('DATA_READ_ATTEMPT',month=month,label=label,digest=digest)
        validate_partition(month,label)
        self.log('DATA_READ',month=month,label=label,digest=digest,after_read='EXPOSED_DIAGNOSTIC' if month=='2026-10' else 'EXPOSED_RETROSPECTIVE')
    def trial(self,name,source):
        self.log('HYPOTHESIS_ATTEMPT',name=name,source=source);self.trials.append(name)
        if name not in PROTOCOL['registered_hypotheses'] or len(set(self.trials))>PROTOCOL['hypothesis_budget']:raise Error('UNREGISTERED_HYPOTHESIS_OR_BUDGET_EXHAUSTED')
    def propose(self,proposal,source):
        self.log('PROPOSAL_ATTEMPT',proposal=proposal,source=source)
        if source!='DEVELOPMENT':raise Error('EVALUATION_LABELS_CANNOT_WRITE_DEVELOPMENT_CURRICULUM')
        return {'status':'PROPOSAL_ONLY_NEW_PROTOCOL_REQUIRED','proposal':proposal,'source':source,'execution_authority':False}

def fold(month):
    s=spec(month);split=s['start']+int((s['end']-s['start'])//300*D('0.60'))*300
    return {'month':month,'month_start':s['start'],'month_end':s['end'],'split':split,'train_end':split-900,
            'evaluation_start':split+900,'evaluation_end':s['end']-900,'purged_train_bars':3,'embargo_bars':3,
            'right_guard_bars':3,'warmup':'fresh within evaluation, strategy-specific (3/30); no training outcomes'}

def quantile(xs,q):
    if not xs:return None
    xs=sorted(xs);return xs[round((len(xs)-1)*q)]

def regime(bars,cutoff):
    past=[b for b in bars if b.time+300<=cutoff][-81:]
    if len(past)<31:return {'trend':'INSUFFICIENT_PAST','volatility':'INSUFFICIENT_PAST','liquidity':'INSUFFICIENT_PAST'}
    change=float(past[-1].close/past[-30].close-1)*10000
    trend='UP' if change>20 else 'DOWN' if change< -20 else 'RANGE'
    returns=[math.log(float(b.close/a.close)) for a,b in zip(past,past[1:])]
    vol=lambda values:math.sqrt(sum(x*x for x in values)/len(values))
    vols=[vol(returns[i-20:i]) for i in range(20,len(returns)+1)]
    current=vols[-1];volume=float(past[-1].volume or 0);volumes=[float(b.volume or 0) for b in past[-60:]]
    band=lambda value,values:'LOW' if value<=quantile(values,1/3) else 'HIGH' if value>quantile(values,2/3) else 'MID'
    return {'trend':trend,'volatility':band(current,vols),'liquidity':band(volume,volumes)}

def drawdown(curve,initial=D('1000')):
    peak=initial;worst=D(0)
    for row in curve:
        equity=D(row['equity']);peak=max(peak,equity);worst=max(worst,(peak-equity)/peak*100)
    return worst

def locked_gross_curve(obs,result):
    events=defaultdict(list)
    for e in result['journal']:
        if e['event'] in ('BUY','SELL'):events[stamp(e['execution_utc'])].append(e)
    cash=D('1000');units=D(0);curve=[]
    for b in obs.bars:
        for e in events[b.time]:
            u=D(e['units']);p=D(e['reference_price'])
            if e['event']=='BUY':cash-=u*p;units=u
            else:cash+=u*p;units=D(0)
        if cash<D('-1e-25') or units<0:raise Error('ZERO_COUNTERFACTUAL_CANNOT_BORROW')
        curve.append({'utc':utc(b.time+300),'equity':fmt(cash+units*b.close)})
    return curve

def audit_strategy(obs,result):
    with localcontext() as ctx:
        ctx.prec=80
        return _audit(obs,result)

def _audit(obs,r):
    if obs.identity!=vision.IDENTITY or r.get('market_identity')!=vision.IDENTITY:raise Error('SOURCE_RIGHTS_OR_IDENTITY_DENIED')
    costs=r['cost_assumptions']
    try:
        fee=D(costs['fee_bps'])*r['stress']/10000;slip=D(costs['slippage_bps'])*r['stress']/10000;half=D(costs['spread_bps'])*r['stress']/20000
        if not all(x.is_finite() for x in (fee,slip,half)) or half<=0 or fee<0 or slip<0:raise Error('MISSING_COST_ASSUMPTIONS')
    except (TypeError,ValueError):raise Error('MISSING_COST_ASSUMPTIONS')
    if r['configuration']!=PROTOCOL['risk']:raise Error('UNREGISTERED_RISK')
    by_id={b.bar_id:b for b in obs.bars};trades=[];opening=None;totals=defaultdict(lambda:D(0));last_cash=D('1000');units=D(0)
    for e in r['journal']:
        if e['event']=='REJECT':continue
        if e['event'] not in ('BUY','SELL'):raise Error('UNRECOGNIZED_LEDGER_EVENT')
        signal_bar=by_id[e['signal_bar_id']];fill_bar=by_id[e['fill_bar_id']]
        if (stamp(e['decision_utc'])!=signal_bar.time+300 or stamp(e['execution_utc'])!=fill_bar.time or
            fill_bar.time!=signal_bar.time+300 or D(e['reference_price'])!=fill_bar.open):raise Error('NONCAUSAL_OR_FABRICATED_FILL')
        u=D(e['units']);raw=fill_bar.open;modeled=D(e['modeled_price']);side=e['event']
        if u<=0 or r['configuration']!=PROTOCOL['risk']:raise Error('INVALID_UNITS_OR_UNREGISTERED_RISK')
        expected=raw*(1+slip+half) if side=='BUY' else raw*(1-slip-half)
        if abs(modeled-expected)>D('1e-25'):raise Error('MODELED_EXECUTION_MISMATCH')
        entry_fee=u*modeled*fee;spread=u*raw*half;slippage=u*raw*slip;charge=entry_fee+spread+slippage
        if abs(charge-D(e['costs']))>D('1e-24'):raise Error('EVENT_COSTS_DO_NOT_RECONCILE')
        totals['fee']+=entry_fee;totals['half_spread']+=spread;totals['slippage']+=slippage
        if side=='BUY':
            debit=D(e['gross_cash_debit'])
            if opening or debit<=0 or debit>last_cash or debit>D('100.000000000000000000000001') or abs(debit-u*modeled*(1+fee))>D('1e-24'):raise Error('ENTRY_ACCOUNTING_OR_RISK_VIOLATION')
            last_cash-=debit;units=u;opening=(e,raw,u,charge,{'entry_fee':fmt(entry_fee),'entry_half_spread':fmt(spread),'entry_slippage':fmt(slippage)})
        else:
            if not opening or abs(units-u)>D('1e-24'):raise Error('POSITION_ACCOUNTING_MISMATCH')
            credit=D(e['cash_credit'])
            if abs(credit-u*modeled*(1-fee))>D('1e-24'):raise Error('EXIT_ACCOUNTING_MISMATCH')
            last_cash+=credit;units=D(0);buy,entry,u,entry_charge,parts=opening
            gross=u*(raw-entry);net=credit-D(buy['gross_cash_debit']);residual=net-(gross-entry_charge-charge)
            if abs(residual)>D('1e-23'):raise Error('TRADE_GROSS_NET_IDENTITY_FAILED')
            cut=stamp(buy['decision_utc']);tags=regime(obs.bars,cut);hour=int(buy['decision_utc'][11:13]);tags.update(hour_utc=f'{hour:02d}',session=('ASIA' if hour<8 else 'EUROPE' if hour<16 else 'AMERICAS'))
            trades.append({'entry_decision_utc':buy['decision_utc'],'entry_fill_utc':buy['execution_utc'],'exit_fill_utc':e['execution_utc'],
                'observation_utc':buy['observation_utc'],'entry_reference_price':fmt(entry),'exit_reference_price':fmt(raw),
                'entry_modeled_price':buy['modeled_price'],'exit_modeled_price':e['modeled_price'],
                'equity_after_exit':fmt(last_cash),'cumulative_net_pnl_after_exit':fmt(last_cash-1000),
                'signal_bar_id':buy['signal_bar_id'],'entry_bar_id':buy['fill_bar_id'],'exit_bar_id':e['fill_bar_id'],
                'rule_hash':buy['rule_hash'],'reason':buy['reason'],'hold_seconds':stamp(e['execution_utc'])-stamp(buy['execution_utc']),
                'units':fmt(u),'gross_pnl_fixed_units':fmt(gross),'net_pnl':fmt(net),'costs':fmt(entry_charge+charge),
                'entry_reference_notional':fmt(u*entry),'net_return_on_debit_bps':fmt(net/D(buy['gross_cash_debit'])*10000),
                'components':{**parts,'exit_fee':fmt(entry_fee),'exit_half_spread':fmt(spread),'exit_slippage':fmt(slippage)},
                'regime':tags,'intrabar_mfe':None,'intrabar_mae':None,'intrabar_cause':'OHLC_NO_PATH_OR_STOP_FILL_ORDER'})
            opening=None
        if abs(last_cash-D(e['cash']))>D('1e-23') or last_cash<0:raise Error('CASH_CONSERVATION_FAILED')
    if abs(last_cash-D(r['cash']))>D('1e-23') or abs(units-D(r['units']))>D('1e-23'):raise Error('FINAL_ACCOUNTING_FAILED')
    curve=r['equity_curve'];eval_start=stamp(curve[0]['utc'])-300;eval_obs=replace(obs,bars=tuple(b for b in obs.bars if b.time>=eval_start))
    gross_curve=locked_gross_curve(eval_obs,r);gross_profit=D(gross_curve[-1]['equity'])-1000;net_profit=D(r['equity'])-1000
    charged=sum(totals.values());liquidation=D(r['liquidation_costs_assumed']);residual=net_profit-(gross_profit-charged-liquidation)
    if abs(residual)>D('1e-22') or abs(drawdown(curve)-D(r['max_drawdown_pct']))>D('1e-22'):raise Error('AGGREGATE_RECONCILIATION_FAILED')
    pnls=[D(t['net_pnl']) for t in trades];gains=[x for x in pnls if x>0];losses=[x for x in pnls if x<=0];n=len(pnls)
    gross_total=sum((D(t['gross_pnl_fixed_units']) for t in trades),D(0));entry_total=sum((D(t['entry_reference_notional']) for t in trades),D(0))
    streak=worst=0
    for p in pnls:streak=streak+1 if p<=0 else 0;worst=max(worst,streak)
    stats={'closed_trades':n,'gross_positive_trades':sum(D(t['gross_pnl_fixed_units'])>0 for t in trades),'wins':len(gains),'nonpositive':len(losses),'win_pct':fmt(D(len(gains))/n*100) if n else None,
           'mean_net_pnl':fmt(sum(pnls)/n) if n else None,'median_net_pnl':fmt(statistics.median(pnls)) if n else None,
           'mean_net_return_on_debit_bps':fmt(sum(D(t['net_return_on_debit_bps']) for t in trades)/n) if n else None,
           'median_net_return_on_debit_bps':fmt(statistics.median([D(t['net_return_on_debit_bps']) for t in trades])) if n else None,
           'mean_gross_pnl_fixed_units':fmt(gross_total/n) if n else None,
           'mean_gain':fmt(sum(gains)/len(gains)) if gains else None,'mean_loss':fmt(sum(losses)/len(losses)) if losses else None,
           'profit_factor':fmt(sum(gains)/abs(sum(losses))) if sum(losses)<0 else None,
           'payoff_ratio':fmt((sum(gains)/len(gains))/abs(sum(losses)/len(losses))) if gains and sum(losses)<0 else None,
           'expectancy_usdt':fmt(sum(pnls)/n) if n else None,'cost_per_round_trip':fmt(sum(D(t['costs']) for t in trades)/n) if n else None,
           'break_even_total_cost_bps_on_entry_notional':fmt(gross_total/entry_total*10000) if entry_total else None,
           'max_nonpositive_streak':worst,'median_hold_seconds':statistics.median([t['hold_seconds'] for t in trades]) if trades else None,
           'null_cause':'NO_CLOSED_TRADES_OR_NO_FINITE_DENOMINATOR; NO_INVENTED_SHARPE_OR_ANNUALIZATION'}
    realized=sum(pnls,D(0));unrealized=net_profit-realized
    if abs(realized-D(r['realized_pnl']))>D('1e-23') or abs(unrealized-D(r['unrealized_pnl']))>D('1e-23'):raise Error('REALIZED_UNREALIZED_RECONCILIATION_FAILED')
    open_tags=None
    if opening:
        buy=opening[0];cut=stamp(buy['decision_utc']);open_tags=regime(obs.bars,cut);hour=int(buy['decision_utc'][11:13])
        open_tags.update(hour_utc=f'{hour:02d}',session=('ASIA' if hour<8 else 'EUROPE' if hour<16 else 'AMERICAS'))
    segments={}
    for dimension in ('hour_utc','session','trend','volatility','liquidity'):
        bins=defaultdict(list)
        for t in trades:bins[t['regime'][dimension]].append(t)
        segments[dimension]={k:{'trades':len(ts),'net_pnl':fmt(sum(D(t['net_pnl']) for t in ts)),
                                'gross_pnl':fmt(sum(D(t['gross_pnl_fixed_units']) for t in ts)),
                                'mean_net_pnl':fmt(sum(D(t['net_pnl']) for t in ts)/len(ts)),
                                'small_sample':len(ts)<5,'unrealized_pnl':'0','total_pnl':fmt(sum(D(t['net_pnl']) for t in ts))} for k,ts in sorted(bins.items())}
        if open_tags:
            label=open_tags[dimension]
            bucket=segments[dimension].setdefault(label,{'trades':0,'net_pnl':'0','gross_pnl':'0','mean_net_pnl':None,'small_sample':True})
            bucket.update(unrealized_pnl=fmt(unrealized),total_pnl=fmt(D(bucket['net_pnl'])+unrealized))
        if abs(sum((D(b['total_pnl']) for b in segments[dimension].values()),D(0))-net_profit)>D('1e-23'):raise Error('SEGMENT_TOTALS_DO_NOT_RECONCILE')
    edges=[D(v) for v in PROTOCOL['histogram_net_pnl_usdt_edges']];hist=[0]*(len(edges)+1)
    for p in pnls:hist[next((i for i,b in enumerate(edges) if p<=b),len(edges))]+=1
    return {'schema':'StrategyFailureAudit/1','statistics':stats,'net_profit':fmt(net_profit),
            'cost_components':{k:fmt(v) for k,v in totals.items()},'charged_costs':fmt(charged),'hypothetical_liquidation_costs':fmt(liquidation),
            'gross_counterfactual':{'mode':'DIAGNOSTIC_FIXED_SIGNALS_FIXED_QUANTITIES','executable':False,
                'profit':fmt(gross_profit),'return_pct':fmt(gross_profit/10),'curve':gross_curve},
            'reconciliation_residual':fmt(residual),'realized_pnl':fmt(realized),'unrealized_pnl':fmt(unrealized),
            'open_position_regime':open_tags,'trades':trades,'segments':segments,
            'histogram':{'net_pnl_usdt_edges':PROTOCOL['histogram_net_pnl_usdt_edges'],'counts':hist},
            'worst_trades':sorted(trades,key=lambda t:D(t['net_pnl']))[:3],
            'interpretation':'NET = IDENTICAL_QUANTITY_GROSS - MODELED_FEES - MODELED_HALF_SPREAD - MODELED_SLIPPAGE - OPEN_LIQUIDATION_COSTS; NOT_MEASURED_EXECUTION_CAUSALITY'}

def risk_match(obs,strategies):
    exposure={};by_close={utc(b.time+300):b for b in obs.bars}
    for s,r in strategies.items():
        curve=r['equity_curve'];exposure[s]=sum((D(row['units'])*by_close[row['utc']].close/1000 for row in curve),D(0))/len(curve)
    positive=[v for v in exposure.values() if v>0];common=min(positive) if positive else D(0);out={}
    for s,r in strategies.items():
        scale=common/exposure[s] if exposure[s]>0 else D(0);scale=min(D(1),scale)
        curve=[{'utc':row['utc'],'equity':fmt(D(1000)+(D(row['equity'])-1000)*scale)} for row in r['equity_curve']]
        out[s]={'scale':fmt(scale),'average_capital_exposure_fraction':fmt(exposure[s]),'common_fraction':fmt(common),
                'net_return_pct':fmt(D(r['net_return_pct'])*scale),'max_drawdown_pct':fmt(drawdown(curve)),
                'method':'EX_POST_DOWNSCALE_TO_MINIMUM_POSITIVE_TIME_WEIGHTED_CAPITAL; NO_LEVERAGE; NOT_VOLATILITY_RISK_PARITY',
                'curve':curve}
    return out

def daily(curve):
    ends={}
    for row in curve:ends[utc(stamp(row['utc'])-1)[:10]]=D(row['equity'])
    previous=D(1000);out={}
    for date,equity in sorted(ends.items()):out[date]=fmt((equity-previous)/10);previous=equity
    return out

def bootstrap(days):
    cfg=PROTOCOL['bootstrap'];values=[D(v) for _,v in sorted(days.items())];n=len(values)
    base={'method':cfg['method'],'seed':cfg['seed'],'resamples':cfg['resamples'],'blocks':n,
          'limitations':'DESCRIPTIVE_ONLY; WITHIN_DAY_DEPENDENCE_RETAINED; CROSS_DAY_DEPENDENCE_NOT_RESOLVED; EXPOSED_RETROSPECTIVE_DATA'}
    if n<cfg['minimum_blocks']:return {**base,'interval':None,'cause':'INSUFFICIENT_DAY_BLOCKS'}
    rng=random.Random(cfg['seed']);sums=sorted(sum((values[rng.randrange(n)] for _ in range(n)),D(0)) for _ in range(cfg['resamples']))
    return {**base,'interval':[fmt(sums[int((len(sums)-1)*.025)]),fmt(sums[int((len(sums)-1)*.975)])],'confidence_level':'95_PERCENTILE_DESCRIPTIVE','cause':None}

def promotion(*,net1,net2,classification,blocks,trades,consistent,drawdown,relative,unseen_folds=0):
    reasons=[]
    if D(net1)<=0 or D(net2)<=0:status='FAILED_AFTER_COSTS';reasons.append('NONPOSITIVE_1X_OR_2X')
    else:status='INSUFFICIENT_EVIDENCE'
    if classification not in ('UNSEEN_FORWARD','RESERVED_HOLDOUT'):reasons.append('NO_GENUINELY_UNEXPOSED_PROSPECTIVE_EVIDENCE')
    if unseen_folds<3:reasons.append('FEWER_THAN_THREE_REGISTERED_UNSEEN_FOLDS')
    if blocks<30 or trades<100:reasons.append('INSUFFICIENT_SAMPLE_OR_POWER')
    if not consistent:reasons.append('DETERMINISM_FAILED')
    if D(drawdown)>10 or D(relative)<=0:reasons.append('DRAWDOWN_OR_RISK_MATCHED_COMPARATOR_GATE_FAILED')
    reasons.append('VISION_NONPRODUCTION_DERIVED_LIVE_SHADOW_NOT_AUTHORIZED')
    return {'status':status,'reasons':reasons,'scope':vision.SCOPE,'live_execution':False,'live_signals':False,'ml_training':False,
            'promotion_authority':'INDEPENDENT_REVIEW_REQUIRED; CANDIDATE_CANNOT_PROMOTE_ITSELF'}

def _analysis(obs,results,classification):
    audits={s:audit_strategy(obs,r) for s,r in results['strategies'].items()};matched=risk_match(obs,results['strategies']);reports={}
    for s,r in results['strategies'].items():
        g=audits[s];own=daily(matched[s]['curve']);paired={}
        for baseline in ('cash','buy_hold','sma_10_30'):
            other=daily(matched[baseline]['curve']);paired[baseline]=bootstrap({d:fmt(D(v)-D(other[d])) for d,v in own.items()})
        sig=lambda r:sha(canonical([(e['event'],e.get('signal_bar_id'),e.get('decision_utc'),e.get('execution_utc')) for e in r['journal'] if e['event']!='REJECT']))
        invariant=all(sig(r)==sig(results['sensitivity'][m][s]) for m in ('2','5'))
        reports[s]={'schema':'GenesisStrategyEvaluation/2','strategy':s,'rule_hash':r['rule_hash'],
            'classification':classification,'after_costs':{m:{k:rr.get(k) for k in ('net_return_pct','cash','equity','units','max_drawdown_pct','entries','exits','time_in_market_pct','turnover','total_costs','no_trade_count')}
              for m,rr in [('1',r),('2',results['sensitivity']['2'][s]),('5',results['sensitivity']['5'][s])]},
            'audit':g,'net_equity_curve':r['equity_curve'],'risk_matched':matched[s],'paired_block_bootstrap':paired,
            'signal_invariance_across_recomputed_costs':invariant,
            'zero_vs_recomputed':'0X_FIXED_SIGNALS_AND_QUANTITIES; 1_2_5_RECOMPUTE_RULE_AND_ALLOCATION; NO_COST_GATES_CHANGE_HERE',
            'promotion':promotion(net1=r['net_return_pct'],net2=results['sensitivity']['2'][s]['net_return_pct'],classification=classification,
                blocks=len(own),trades=g['statistics']['closed_trades'],consistent=invariant,drawdown=r['max_drawdown_pct'],
                relative=fmt(D(matched[s]['net_return_pct'])-D(matched['buy_hold']['net_return_pct'])))}
        if s=='cash':reports[s]['promotion'].update(status='DIAGNOSTIC_ONLY',reasons=['NO_TRADE_CONTROL; NOT_AN_ALPHA_CANDIDATE'])
    return reports

def compact_report(report):
    import copy
    out=copy.deepcopy(report)
    for r in out['strategies'].values():
        r['audit'].pop('trades',None);r['audit'].pop('worst_trades',None)
        r['audit']['gross_counterfactual'].pop('curve',[])
        curve=r.pop('net_equity_curve',[])
        r['risk_matched'].pop('curve',None)
        r['equity_curve']=[curve[round(i*(len(curve)-1)/99)] for i in range(100)] if len(curve)>100 else curve
    return out

def run_analysis(obs,*,start,end,classification,registry,repeats=20):
    validate_protocol()
    selected=replace(obs,bars=tuple(b for b in obs.bars if b.time<end))
    p={'development_end_utc':utc(start),'costs':PROTOCOL['costs'],'risk':PROTOCOL['risk']}
    hashes=[];results=None
    for _ in range(repeats):
        results=vision.score(selected,p);hashes.append(sha(canonical(results)))
    if len(set(hashes))!=1:raise Error('NONDETERMINISTIC_CANDIDATE_REPLAY')
    registry.log('OUTCOME_READ',classification=classification,output_sha256=hashes[0],known_outcome=True)
    reports=_analysis(selected,results,classification)
    return {'schema':'GenesisEvaluationFeed/1','mode':'RESEARCH_DIAGNOSTIC','broker_enabled':False,'live_execution':False,'ml_training':False,
        'scope':vision.SCOPE,'source':vision.IDENTITY,'rights_profile_sha256':vision.PROFILE_HASH,'classification':classification,
        'protocol_sha256':PROTOCOL_HASH,'analysis_engine_sha256':ENGINE_HASH,'period_start_utc':utc(start),'period_end_utc':utc(end),
        'receipt_utc':utc(obs.received),'feed_status':'HISTORICAL / STALE','quality':obs.quality,
        'determinism':{'runs':repeats,'unique_hashes':len(set(hashes)),'output_sha256':hashes[0]},
        'hypotheses':{'registered':PROTOCOL['registered_hypotheses'],'executed':4,'budget':4,'parameter_search':False},
        'strategies':reports,'attribution':vision.PROFILE['attribution'],'license':vision.PROFILE['license'],
        'limitations':PROTOCOL['limits']}

def diagnose(capture,directory,*,accept,as_of=None,contract_fixture=False):
    validate_protocol();vision.require_acceptance(accept,as_of=as_of)
    out=Path(directory);out.mkdir(parents=True,exist_ok=False,mode=0o700);registry=Registry(out/'events.jsonl')
    registry.log('PROTOCOL_REGISTERED',protocol_sha256=PROTOCOL_HASH,engine_sha256=ENGINE_HASH)
    registry.log('DATA_READ_ATTEMPT',path=str(capture),label='EXPOSED_DIAGNOSTIC')
    obs,plan,receipt=vision.frozen_input(capture,accept=accept,as_of=int(time.time()) if as_of is None else as_of)
    if not contract_fixture and receipt['zip_sha256']!=PROTOCOL['known_outcomes']['2026-10']['archive_sha256']:raise Error('OCTOBER_DATASET_DOES_NOT_MATCH_REGISTRATION')
    registry.read('2026-10','EXPOSED_DIAGNOSTIC',receipt['zip_sha256'])
    for s in PROTOCOL['registered_hypotheses']:registry.trial(s,source='FROZEN_BASELINE_AUDIT')
    report=run_analysis(obs,start=stamp(plan['development_end_utc']),end=obs.end,classification='EXPOSED_DIAGNOSTIC',registry=registry)
    report['evidence_class']='SYNTHETIC_CONTRACT_FIXTURE' if contract_fixture else 'REAL_HISTORICAL_RESEARCH'
    write_new(out/'report.json',canonical(report));feed=compact_report(report);write_new(out/'feed.json',canonical(feed))
    return feed
