"""PR84 generator mechanics, separate preregistered FEAT02 development seeds."""
from random import Random
from .protocol import REGISTRY
from research_math.backend_economic_comparison import BASE_MS, REGIMES, WORLD_MINUTES
from genesis_knowledge.market_replay.upstream_indicators import ClosedMinute, MINUTE_MS
from research_math.synthetic_5pct import GateError


def generate_minute_world(regime, seed):
    """Synthetic paths have no claimed financial/market statistical calibration."""
    if regime not in REGIMES or seed not in REGISTRY["seeds"]:
        raise GateError("REJECTED_UNREGISTERED_DEVELOPMENT_WORLD")
    prng=Random(seed*1009+REGIMES.index(regime)*367)
    price=100.0
    out=[]
    for index in range(WORLD_MINUTES):
        if regime == "trend_up":
            drift, sigma = .16, 8.0
        elif regime == "trend_down":
            drift, sigma = -.16, 8.0
        elif regime == "mean_revert":
            drift, sigma = max(-2.0,min(2.0,(100.0-price)*.17)), 8.0
        elif regime == "high_vol":
            drift, sigma = 0, 20.0
        else:
            drift, sigma = (.28 if index < WORLD_MINUTES//2 else -.28), 11.0
        # bps increments. A deterministic scheduled impulse is known only to
        # the WORLD GENERATOR, never passed as a prediction-time feature.
        scheduled_impulse = (35 if index%613==0 and regime=="high_vol" else 0)
        sampled = max(-95.0,min(95.0,drift+prng.gauss(0,sigma)+scheduled_impulse))
        opening=price
        closing=price*(1.0+sampled/10000.0)
        wick=abs(prng.gauss(0,1))*opening*.0001
        hi=max(opening,closing)+wick
        lo=min(opening,closing)-wick
        if lo<=0:
            raise GateError("REJECTED_SYNTHETIC_NONPOSITIVE_PRICE")
        fmt=lambda v:format(v,".10f")
        out.append(ClosedMinute(
            open_ms=BASE_MS+index*MINUTE_MS,
            opening=fmt(opening), high=fmt(hi), low=fmt(lo),
            close=fmt(closing), volume=fmt(10+prng.random()*10),
            observed_ms=BASE_MS+(index+1)*MINUTE_MS,
        ))
        price=closing
    return tuple(out)

