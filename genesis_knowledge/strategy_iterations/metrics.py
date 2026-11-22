"""Founder's exact A/B equations; engineering composite is separate and provisional."""
from decimal import Decimal as D
import math

def founder(new,old):
 r=D(new['net_return_pct']);previous=D(old['net_return_pct']);early=max(D(0),1000-D(old['equity']));late=max(D(0),1000-D(new['equity']))
 return {'net_return_pct':str(r),'net_return_change_pp':str(r-previous),'completed_round_trips':new['exits'],'entries':new['entries'],'exits':new['exits'],'trade_count_change':new['exits']-old['exits'],
         'learning_option_A_pp_per_iteration':str(r-previous),'learning_option_B_fraction':str(1-late/early) if early else None,'loss_definition':'max(0,1000-ending_equity); USDT','delta_iterations':1}

def efficiency(old_return,new_return,old_entries,new_entries,old,new,*,comparable=True):
 out={'composite_pct':None,'status':'NOT_MEASURED','components':None,'eligible_resource_metrics':[],'zero_over_zero_model_savings':'EXCLUDED; measured zero calls/tokens still reported'}
 if not comparable:return {**out,'status':'INCOMPARABLE'}
 if new_entries==0:return {**out,'status':'INELIGIBLE_NO_TRADING'}
 required=['p95_signal_ms','cpu_seconds_per_10000_bars','peak_rss_mb','hotpath_ops_per_10000_bars','model_calls_per_10000_bars','model_tokens_per_10000_bars','processed_bars']
 if any(k not in t or not isinstance(t[k],(float,int)) or not math.isfinite(t[k]) or t[k]<0 for t in (old,new) for k in required):return out
 if old_entries<=0 or min(old['processed_bars'],new['processed_bars'])<1000 or old['processed_bars']!=new['processed_bars']:return {**out,'status':'INCOMPARABLE'}
 if any(old[k]<=0 for k in ('p95_signal_ms','cpu_seconds_per_10000_bars','peak_rss_mb','hotpath_ops_per_10000_bars')):return out
 reduction=lambda k:(old[k]-new[k])/old[k]
 eligible=[k for k in ['cpu_seconds_per_10000_bars','peak_rss_mb','model_calls_per_10000_bars','model_tokens_per_10000_bars'] if old[k]>0]
 c={'return_progress':(float(new_return)-float(old_return))/max(abs(float(old_return)),.01),'entry_reduction':(old_entries-new_entries)/old_entries,'latency_reduction':reduction('p95_signal_ms'),'resource_savings':sum(reduction(k) for k in eligible)/len(eligible),'path_savings':reduction('hotpath_ops_per_10000_bars')}
 score=100*sum(c[k]*w for k,w in zip(c,(.50,.20,.15,.10,.05)))
 return {**out,'composite_pct':score,'status':'DIAGNOSTIC_EFFICIENCY_GAIN' if score>0 else 'DIAGNOSTIC_REGRESSION','components':c,'eligible_resource_metrics':eligible,'validated_trading_learning':False}
