"""Local capture / frozen replay. All files restricted to ignored .market-replay/."""
import argparse
from datetime import datetime, timezone
from pathlib import Path
import sys
from .observations import collect,load_capture,Error,utc,canonical,write_new
from .portfolio import compare,make_feed,Config,Costs,POLICY_HASH

def local_path(value):
    root=Path(__file__).resolve().parents[2]/'.market-replay'
    path=Path(value).resolve()
    if path==root or not path.is_relative_to(root):
        raise Error('PERSONAL_OUTPUT_MUST_BE_UNDER_REPOSITORY_.market-replay/')
    return path

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    sub=parser.add_subparsers(dest='operation',required=True)
    cap=sub.add_parser('capture');cap.add_argument('--out',required=True)
    cap.add_argument('--bars',type=int,default=288);cap.add_argument('--seconds',type=int,default=300)
    run=sub.add_parser('replay');run.add_argument('--capture',required=True);run.add_argument('--out',required=True)
    run.add_argument('--cash',default='1000');run.add_argument('--entry-fraction',default='0.10')
    run.add_argument('--fee-bps',default='10');run.add_argument('--slippage-bps',default='5')
    run.add_argument('--assumed-spread-bps',default=None,help='Required positive assumption; not measured spread')
    args=parser.parse_args()
    try:
        dest=local_path(args.out)
        if args.operation=='capture':
            if args.seconds not in (60,300,900,3600,21600,86400) or not 1<=args.bars<=300:raise Error('INVALID_BOUNDED_WINDOW')
            end=int(datetime.now(timezone.utc).timestamp())//args.seconds*args.seconds
            obs=collect(dest,start=end-args.bars*args.seconds,end=end,seconds=args.seconds)
            print(f'CAPTURED {len(obs.bars)} completed bars; receipt {utc(obs.first_observed)}; local-only {dest}')
        else:
            obs=load_capture(local_path(args.capture))
            costs=Costs(args.fee_bps,args.slippage_bps,args.assumed_spread_bps)
            config=Config(args.cash,args.entry_fraction)
            performance=compare(obs,costs,config);feed=make_feed(obs,costs,config)
            dest.mkdir(parents=True,exist_ok=False,mode=0o700)
            write_new(dest/'performance.json',canonical(performance));write_new(dest/'feed.json',canonical(feed))
            print(f'REPLAY 20/20; policy {POLICY_HASH}; local-only {dest}/feed.json')
        return 0
    except (Error,OSError,KeyError,TypeError,ValueError) as exc:
        print(str(exc),file=sys.stderr);return 2

if __name__=='__main__':raise SystemExit(main())
