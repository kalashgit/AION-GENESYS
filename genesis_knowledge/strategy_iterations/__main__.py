import argparse,json,sys
from .engine import run
from ..market_replay.observations import Error

def main():
 p=argparse.ArgumentParser(description='Registered local historical Run 3. No live orders.')
 p.add_argument('--out',required=True);p.add_argument('--prior-archives',default='.market-replay/pr10-archives');p.add_argument('--october',default='.market-replay/pr9-binance-oct2026');p.add_argument('--challenge-archives',default='.market-replay/pr11-challenges');p.add_argument('--accept-vision-terms',action='store_true');p.add_argument('--fetch-challenges',action='store_true');a=p.parse_args()
 try:r=run(a.out,prior_root=a.prior_archives,october=a.october,challenge_root=a.challenge_archives,accept=a.accept_vision_terms,fetch_challenges=a.fetch_challenges);print(json.dumps(r));return 0 if all(x['status']=='EXECUTED' for x in r['results']) else 2
 except (Error,OSError,ValueError) as e:print('BLOCKED: '+str(e),file=sys.stderr);return 2
if __name__=='__main__':raise SystemExit(main())
