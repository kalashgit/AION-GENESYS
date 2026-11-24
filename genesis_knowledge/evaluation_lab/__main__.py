"""Frozen personal evaluation lab. Data/results remain in ignored local storage."""
import argparse,json,time
from pathlib import Path
from .engine import (PROTOCOL,PROTOCOL_HASH,ENGINE_HASH,Registry,validate_protocol,diagnose,
                     run_analysis,compact_report,fold)
from .archives import collect,load
from ..market_replay import vision
from ..market_replay.__main__ import local_path
from ..market_replay.observations import Error,canonical,write_new,utc


def walk_forward(archives,directory,*,accept,fetch_missing=False):
    validate_protocol();vision.require_acceptance(accept)
    root=Path(directory);root.mkdir(parents=True,exist_ok=False,mode=0o700)
    data=Path(archives);data.mkdir(parents=True,exist_ok=True,mode=0o700)
    registry=Registry(root/'events.jsonl');registry.log('PROTOCOL_REGISTERED',protocol_sha256=PROTOCOL_HASH,engine_sha256=ENGINE_HASH)
    for strategy in PROTOCOL['registered_hypotheses']:registry.trial(strategy,source='PREREGISTERED_BASELINE_AUDIT')
    outputs=[];blocked=[];downloads=0
    for month in ('2026-07','2026-08','2026-09'):
        label=PROTOCOL['calendar'][month];capture=data/month
        registry.log('DATA_READ_ATTEMPT',month=month,label=label)
        try:
            if capture.exists():obs,receipt=load(month,capture,accept=accept,protocol_hash=PROTOCOL_HASH)
            else:
                if not fetch_missing:raise Error('NO_LOCAL_ARCHIVE; FETCH_NOT_ENABLED')
                if downloads>=PROTOCOL['max_new_archives']:raise Error('NEW_ARCHIVE_BUDGET_EXHAUSTED')
                downloads+=1
                obs,receipt=collect(month,capture,accept=accept,protocol_hash=PROTOCOL_HASH)
            registry.read(month,label,receipt['zip_sha256']);f=fold(month)
            report=run_analysis(obs,start=f['evaluation_start'],end=f['evaluation_end'],classification=label,registry=registry)
            report.update(evidence_class='REAL_HISTORICAL_RESEARCH',fold=f,archive_sha256=receipt['zip_sha256'])
            out=root/month;out.mkdir(mode=0o700);write_new(out/'report.json',canonical(report));write_new(out/'feed.json',canonical(compact_report(report)))
            outputs.append({'month':month,'classification':label,'fold':f,'archive_sha256':receipt['zip_sha256'],
                'bars':len(obs.bars),'receipt_utc':utc(obs.received),'determinism':report['determinism'],
                'strategies':{s:{'after_costs':r['after_costs'],'promotion':r['promotion'],'risk_matched':{k:v for k,v in r['risk_matched'].items() if k!='curve'}} for s,r in report['strategies'].items()}})
        except (Error,OSError,KeyError,ValueError) as exc:
            blocked.append({'month':month,'reason':str(exc)[:250]});registry.log('MONTH_BLOCKED',month=month,reason=str(exc)[:250])
    summary={'schema':'EvaluationLabWalkForward/1','protocol_sha256':PROTOCOL_HASH,'scope':vision.SCOPE,
        'mode':'RETROSPECTIVE_FIXED_BASELINE_AUDIT','downloads_attempted':downloads,'folds':outputs,'blocked':blocked,
        'reserved':PROTOCOL['reserved'],'parameter_search':False,'live_execution':False,'ml_training':False,
        'limits':'Earlier months are retrospective, never an unseen forward holdout. Validation outcomes cannot tune the frozen rule.'}
    write_new(root/'summary.json',canonical(summary));return summary


def main():
    parser=argparse.ArgumentParser(description=__doc__);sub=parser.add_subparsers(dest='operation',required=True)
    diag=sub.add_parser('diagnose');diag.add_argument('--capture',required=True)
    walk=sub.add_parser('walk-forward');walk.add_argument('--archives',required=True);walk.add_argument('--fetch-planned-months',action='store_true')
    for p in (diag,walk):p.add_argument('--out',required=True);p.add_argument('--accept-vision-terms',action='store_true')
    args=parser.parse_args()
    try:
        vision.require_acceptance(args.accept_vision_terms)
        if args.operation=='diagnose':
            report=diagnose(local_path(args.capture),local_path(args.out),accept=True)
            print('EXPOSED_DIAGNOSTIC; 20/20; October remains KNOWN_OUTCOME; private feed '+str(local_path(args.out)/'feed.json'))
        else:
            report=walk_forward(local_path(args.archives),local_path(args.out),accept=True,fetch_missing=args.fetch_planned_months)
            print(f"RETROSPECTIVE_AUDIT; {len(report['folds'])} verified folds; {len(report['blocked'])} blocked; outputs private")
        return 0
    except (Error,OSError,KeyError,ValueError,TypeError) as exc:
        print(json.dumps({'status':'DATA_INVALID','error':str(exc)[:250],'promotion':False,'live_execution':False}),file=__import__('sys').stderr)
        return 2

if __name__=='__main__':raise SystemExit(main())
