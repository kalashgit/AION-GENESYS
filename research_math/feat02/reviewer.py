"""Independent local Decimal event ledger. NOT a Backtrader MCP invocation.

Consumes frozen bars/intents only, no strategy code/indicators or networks.
Reports close-marked exit-cost equity under PR84 conventions.
"""
from decimal import Decimal as D, localcontext
from research_math.metric_truths import compute_metric_truths
from research_math.synthetic_5pct import GateError


def audit_ledger(bars, intents, factor):
    with localcontext() as ctx:
        ctx.prec = 40
        fee = D(10)*factor/10000
        slip = D(5)*factor/10000
        spread = D(5)*factor/10000
        adverse = slip+spread
        events = {}
        previous_exit = -1
        for order in intents:
            enter, leave = order.entry_decision_bar+1, order.exit_decision_bar+1
            if not 0 < enter < leave < len(bars) or enter <= previous_exit or not 0 < D(order.notional) <= 100:
                raise GateError("REJECTED_REVIEW_INTENTS")
            events[enter] = ("BUY", D(order.notional))
            events[leave] = ("SELL", None)
            previous_exit = leave
        cash, qty = D(1000), D(0)
        equity, fills, pnls = [str(cash)], [], []
        fees = slippage = halfspread = D(0)
        budget = D(0)
        for i, bar in enumerate(bars):
            ref = D(bar.opening)
            if i in events:
                side, allocation = events[i]
                if side == "BUY":
                    budget = allocation
                    price = ref*(1+adverse)
                    qty = budget/(price*(1+fee))
                    cash -= budget
                    fill_qty = qty
                else:
                    price = ref*(1-adverse)
                    fill_qty = qty
                    proceeds = qty*price*(1-fee)
                    cash += proceeds
                    pnls.append(str(proceeds-budget))
                    qty = D(0)
                fills.append({"side": side, "quantity": str(fill_qty), "fill_price": str(price),
                              "reference_price": str(ref), "bar_index": i, "utc_ms": bar.utc_ms})
                fees += fill_qty*price*fee
                slippage += fill_qty*ref*slip
                halfspread += fill_qty*ref*spread
            equity.append(str(cash+qty*D(bar.closing)*(1-adverse)*(1-fee)))
        clean_fills = [{k:f[k] for k in ("side", "quantity", "fill_price", "reference_price")} for f in fills]
        truth = compute_metric_truths(starting_equity="1000", ending_equity=equity[-1],
                    equity_path=equity, closed_trade_pnls=pnls, fills=clean_fills)
        return {"engine": "LOCAL_INDEPENDENT_DECIMAL_REVIEWER_NOT_BACKTRADER",
                "equity_path": equity, "fills": fills, "closed_trade_pnls": pnls,
                "fee_dollars": str(fees), "slippage_dollars": str(slippage),
                "halfspread_dollars": str(halfspread), "canonical": truth,
                "time_in_market_fraction": str(D(sum(o.exit_decision_bar-o.entry_decision_bar for o in intents))/len(bars)),
                "no_entry_bar_ratio": str(1-D(len(intents))/len(bars))}
