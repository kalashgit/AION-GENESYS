"""Executable, provenance-labeled decomposition of the canonical Notion metrics.

This module computes financial descriptions from **provided** synthetic source
data. It does not make predictions, teach a model, verify market rights, seal
a holdout, or independently attest the supplied fills/equity.
Source: AION GENESIS TRACKING METRICS EQUATIONS FOR CHATGPT (Notion,
2026-11-22 measurement clarification).
"""
from __future__ import annotations

from decimal import Decimal, InvalidOperation, localcontext
from math import isfinite

from research_math.synthetic_5pct import GateError, number

D = Decimal
YES, NO, UNKNOWN = "YES", "NO", "UNKNOWN"
MIN_DAILY_RETURNS = 30    # Proposed reliability filter; NOT part of Notion equation.
YEAR_DAYS = D(365)       # Notion: daily synthetic-crypto, 365 annualization.
EPSILON = D("0.00000001")


def _value(v, positive=False):
    return number(v, positive=positive)


def _money(v):
    return format(v, "f") if v is not None else None


def _truth(value, reason, *, polarity, depends):
    return {"value": YES if value is True else NO if value is False else UNKNOWN,
            "reason": reason, "polarity": polarity, "depends_on": list(depends)}


def _mean(xs):
    return sum(xs, D(0))/D(len(xs))


def _sample_std(xs):
    if len(xs) < 2:
        return None
    avg = _mean(xs)
    return (sum(((x-avg)**2 for x in xs), D(0))/D(len(xs)-1)).sqrt()


def compute_metric_truths(*, starting_equity, ending_equity, equity_path,
                          closed_trade_pnls, fills, open_positions_at_end=0,
                          daily_equity=None, elapsed_days="3",
                          risk_free_daily="0", downside_target_daily="0",
                          max_drawdown_limit_pct=None,
                          max_execution_deviation_bps=None,
                          max_turnover=None):
    """Construct values and tri-state predicates using a single unit convention.

    Inputs are evidence to be verified separately. equity_path MUST include
    the opening balance and last exit-adjusted liquidation equity. Fills have
    side BUY/SELL, quantity, fill_price and reference_price. Reference-price
    deviations include any spread **if** reference is mid; they are not
    automatically all 'slippage'. Realized trades are closed net PnL only.
    """
    with localcontext() as c:
        c.prec = 40
        start = _value(starting_equity, positive=True)
        end = _value(ending_equity, positive=True)
        days = _value(elapsed_days, positive=True)
        riskfree = _value(risk_free_daily)
        targetdaily = _value(downside_target_daily)
        if isinstance(open_positions_at_end, bool) or type(open_positions_at_end) is not int or open_positions_at_end not in (0,1):
            raise GateError("REJECTED_OPEN_POSITION_COUNT")
        if not isinstance(equity_path, (tuple,list)) or len(equity_path) < 2:
            raise GateError("REJECTED_MISSING_EQUITY_PATH")
        equity = [_value(x,positive=True) for x in equity_path]
        if abs(equity[0]-start)>EPSILON or abs(equity[-1]-end)>EPSILON:
            raise GateError("REJECTED_EQUITY_ENDPOINT_MISMATCH")
        if not isinstance(closed_trade_pnls,(tuple,list)) or not isinstance(fills,(tuple,list)):
            raise GateError("REJECTED_TRADE_OR_FILL_LIST")
        pnls = [_value(x) for x in closed_trade_pnls]
        net = end-start
        return_pct = (end/start-1)*100
        highwater, drawdown = start,D(0)
        peak_at_worst, trough_at_worst = start,start
        for item in equity:
            highwater = max(highwater,item)
            current=(highwater-item)/highwater
            if current>drawdown:
                drawdown=current
                peak_at_worst,trough_at_worst=highwater,item
        mdd_pct=drawdown*100
        winners=[x for x in pnls if x>0]
        losers=[x for x in pnls if x<0]
        wsum=sum(winners,D(0))
        lsum=sum(losers,D(0))
        n=len(pnls)
        winrate=D(len(winners))/n if n else None
        lossrate=D(len(losers))/n if n else None
        avg_win=wsum/D(len(winners)) if winners else None
        avg_loss=-lsum/D(len(losers)) if losers else None
        profit_factor=wsum/(-lsum) if lsum<0 else None
        expectancy=sum(pnls,D(0))/n if n else None
        total_notional, adverse_quote, weighted_deviation_numerator = D(0),D(0),D(0)
        each_deviation=[]
        for fill in fills:
            if type(fill) is not dict or set(fill)!={"side","quantity","fill_price","reference_price"}:
                raise GateError("REJECTED_FILL_FIELDS")
            if fill["side"] not in ("BUY","SELL"):
                raise GateError("REJECTED_FILL_SIDE")
            qty=_value(fill["quantity"],positive=True)
            px=_value(fill["fill_price"],positive=True)
            ref=_value(fill["reference_price"],positive=True)
            signed = D(1) if fill["side"]=="BUY" else D(-1)
            adverse_per_unit=signed*(px-ref)
            notional=qty*px
            total_notional += notional
            adverse_quote += qty*adverse_per_unit
            weighted_deviation_numerator += notional*(signed*(px/ref-1)*10000)
            each_deviation.append({"side":fill["side"],"signed_adverse_price":_money(adverse_per_unit),
                "signed_adverse_bps":_money(signed*(px/ref-1)*10000)})
        turnover=total_notional/((start+end)/2) if fills else D(0)
        weighted_dev_bps=weighted_deviation_numerator/total_notional if fills else None
        # Daily return convention is strictly the same for Sharpe and Sortino.
        daily_returns=None
        if daily_equity is not None:
            if type(daily_equity) not in (list,tuple) or len(daily_equity)<2:
                raise GateError("REJECTED_DAILY_SAMPLES")
            daily=[_value(x,positive=True) for x in daily_equity]
            if abs(daily[0]-start)>EPSILON or abs(daily[-1]-end)>EPSILON:
                raise GateError("REJECTED_DAILY_ENDPOINTS")
            daily_returns=[daily[i]/daily[i-1]-1 for i in range(1,len(daily))]
        sharpe=sortino=None
        sigma=downside_dev=None
        avg_excess=avg_target_excess=None
        if daily_returns and len(daily_returns)>=MIN_DAILY_RETURNS:
            excess=[x-riskfree for x in daily_returns]
            target_excess=[x-targetdaily for x in daily_returns]
            avg_excess=_mean(excess)
            avg_target_excess=_mean(target_excess)
            sigma=_sample_std(excess)
            downside_dev=(_mean([min(x,D(0))**2 for x in target_excess])).sqrt()
            if sigma:
                sharpe=avg_excess/sigma*YEAR_DAYS.sqrt()
            if downside_dev:
                sortino=avg_target_excess/downside_dev*YEAR_DAYS.sqrt()
        # CAGR is a mathematical transform, NOT evidence of 365-day repeatability.
        cagr_pct=((end/start)**(YEAR_DAYS/days)-1)*100
        # Proposed additional 30-day guard due 72h ratios being misleading.
        calmar=cagr_pct/mdd_pct if days>=30 and mdd_pct>0 else None
        is_reconciled = (abs(sum(pnls,D(0))-net)<=EPSILON) if open_positions_at_end==0 else None
        dd_limit = None if max_drawdown_limit_pct is None else _value(max_drawdown_limit_pct)
        slip_limit = None if max_execution_deviation_bps is None else _value(max_execution_deviation_bps)
        turnover_limit = None if max_turnover is None else _value(max_turnover)
        if any(v is not None and v<0 for v in (dd_limit,slip_limit,turnover_limit)):
            raise GateError("REJECTED_NEGATIVE_BUDGET")
        truths={
            "T01_equity_target": _truth(return_pct>=5,"portfolio net return >=5%","HIGHER",["V_start","V_end"]),
            "T02_closed_pnl_reconciles": _truth(is_reconciled,"closed trade net PnL sums to equity change only if no open position and no external flows","EXACT",["trade_net_pnl","V_start","V_end","open_positions"]),
            "T03_expectancy_positive": _truth(expectancy>0 if expectancy is not None else None,"mean net closed trade PnL >0; insufficient if no closed trades","HIGHER",["trade_net_pnl","N_trades"]),
            "T04_profit_factor_above_one": _truth(profit_factor>1 if profit_factor is not None else None,"winning PnL > absolute losing PnL; undefined if no losing trades","HIGHER_CONDITIONAL",["winning_pnl","losing_pnl"]),
            "T05_drawdown_within_budget": _truth(mdd_pct<=dd_limit if dd_limit is not None else None,"bound only if a risk budget was preregistered","LOWER",["V_t","drawdown_limit"]),
            "T06_execution_deviation_within_budget": _truth(weighted_dev_bps<=slip_limit if weighted_dev_bps is not None and slip_limit is not None else None,"signed fill-reference deviation can include spread; NOT measured separate slippage","LOWER",["P_fill","P_ref","side","quantity","execution_deviation_limit"]),
            "T07_turnover_within_budget": _truth(turnover<=turnover_limit if turnover_limit is not None else None,"turnover is not automatically harmful: evaluate marginal opportunity net of costs","CONDITIONAL",["quantity","P_fill","V_start","V_end","turnover_limit"]),
            "T08_sharpe_positive": _truth(sharpe>0 if sharpe is not None else None,"requires >=30 daily returns and nonzero excess-return sample sigma","HIGHER_CONDITIONAL",["daily_equity","R_f","sigma_excess"]),
            "T09_sortino_positive": _truth(sortino>0 if sortino is not None else None,"requires >=30 daily returns and nonzero downside deviation","HIGHER_CONDITIONAL",["daily_equity","R_target","downside_dev"]),
            "T10_no_future_leak": _truth(None,"requires separately verified as-of feature, model-fit and decision timestamps","STRICT",["feature_cutoff_ms","decision_ms","fit_cutoff_ms"]),
            "T11_independent_outcomes": _truth(None,"requires independently owned evaluator, source and holdout receipts","STRICT",["evaluator_signature","split_registry"]),
            "T12_genuine_model_learning": _truth(None,"requires real model inference and matched before/after outcomes, not metric changes alone","STRICT",["model_calls","memory_change","paired_outcomes"]),
        }
        return {
            "schema":"GenesisMetricTruthReceipt/1",
            "evidence_class":"USER_SUPPLIED_SYNTHETIC_VALUES_UNVERIFIED",
            "canonical_source":"NOTION_GENESIS_TRACKING_METRICS_2026_11_22",
            "periodic_return_convention":"DAILY_SIMPLE_RETURN_365_ANNUALIZATION",
            "min_daily_returns_for_risk_ratios":MIN_DAILY_RETURNS,
            "result":{"R_pct":_money(return_pct),
              "N_trades_completed_round_trips":n,
              "net_pnl":_money(net),"MDD_pct":_money(mdd_pct),
              "peak_value_at_max_drawdown":_money(peak_at_worst),
              "trough_value_at_max_drawdown":_money(trough_at_worst),
              "CAGR_pct_descriptive":_money(cagr_pct),
              "Calmar":_money(calmar),
              "Profit_Factor":_money(profit_factor),
              "Expectancy_quote_per_closed_trade":_money(expectancy),
              "p_win":_money(winrate),"p_loss":_money(lossrate),
              "avg_win_quote":_money(avg_win),"avg_loss_quote":_money(avg_loss),
              "Turnover_ratio":_money(turnover),
              "total_fill_notional":_money(total_notional),
              "signed_adverse_fill_reference_quote":_money(adverse_quote),
              "signed_adverse_fill_reference_bps_weighted":_money(weighted_dev_bps),
              "Sharpe":_money(sharpe),"Sortino":_money(sortino),
              "sigma_excess_daily":_money(sigma),
              "downside_dev_daily":_money(downside_dev),
              "mean_excess_daily":_money(avg_excess),
              "mean_target_excess_daily":_money(avg_target_excess)},
            "truths":truths,
            "per_fill_deviation":each_deviation,
            "limitations":[
              "Input fills/equity/trade outcomes are not independently verified here.",
              "A fill-reference difference is not automatically pure slippage; it may include spread.",
              "A 72-hour CAGR extrapolation is descriptive, not a reliable annual forecast.",
              "No trade stats, Sharpe, Sortino or Calmar should be fabricated where undefined.",
              "Ratio improvements do not imply +5% portfolio return.",
            ],
            "can_train_or_promote":False,"live_order_authorized":False,
        }


def proposed_correction(*, truth_id, predicted, actual, partition,
                         feature_cutoff_ms, decision_ms, outcome_observed_ms,
                         model_sha, evidence_hash):
    """Translate ONE verified development mistake into a non-executing proposal.

    The label cannot be supplied by a protected holdout to the model. Actual
    approved learning requires separate I04 / S01 / evaluator permissions.
    """
    if partition not in ("train","validation"):
        raise GateError("REJECTED_PROTECTED_OUTCOME_FEEDBACK")
    if predicted not in (YES,NO,"ABSTAIN") or actual not in (YES,NO,UNKNOWN):
        raise GateError("REJECTED_TRUTH_POLARITY")
    if not isinstance(truth_id,str) or not truth_id.startswith("T"):
        raise GateError("REJECTED_TRUTH_ID")
    if not isinstance(feature_cutoff_ms,int) or not isinstance(decision_ms,int) or not isinstance(outcome_observed_ms,int):
        raise GateError("REJECTED_TIMELINE")
    if feature_cutoff_ms>decision_ms or outcome_observed_ms<=decision_ms:
        raise GateError("REJECTED_LOOKAHEAD_OR_OUTCOME_TIME")
    if any(not isinstance(x,str) or not x or len(x)>128 for x in (model_sha,evidence_hash)):
        raise GateError("REJECTED_PROVENANCE")
    outcome = ("UNKNOWN" if actual==UNKNOWN else
               "CORRECT" if predicted==actual else
               "MISCLASSIFIED" if predicted in (YES,NO) else "ABSTAINED")
    return {"schema":"GenesisTruthCorrectionProposal/1","truth_id":truth_id,
        "predicted":predicted,"actual":actual,"outcome":outcome,
        "partition":partition,"model_sha":model_sha,"evidence_hash":evidence_hash,
        "feature_cutoff_ms":feature_cutoff_ms,"decision_ms":decision_ms,
        "outcome_observed_ms":outcome_observed_ms,
        "next_action":"REVIEW_ONE_CAUSAL_VARIABLE_AND_NEW_DEV_CASES" if outcome=="MISCLASSIFIED" else "NO_AUTOMATIC_UPDATE",
        "memory_write_approved":False,"model_weights_updated":False,
        "holdout_label_access":False,"trading_authority":False}
