"""Offline structural validation of planning artifacts, not a system acceptance test."""
from pathlib import Path
import json
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
data = json.loads((ROOT / 'campaign/engineering-backlog.json').read_text())
tasks = data['tasks']
by_id = {t['id']: t for t in tasks}
errors = []
required = ['id', 'campaign', 'phase', 'priority', 'objective', 'repository',
            'existing_source_files', 'proposed_files', 'dependencies', 'prerequisites',
            'implementation_instructions', 'interfaces_and_schemas', 'tests',
            'acceptance_criteria', 'performance_and_reliability', 'security_and_data_rights',
            'effort', 'evidence_artifacts', 'rollback_and_failure_handling']
if len(by_id) != len(tasks) or data['task_count'] != len(tasks):
    errors.append('duplicate IDs or task count mismatch')
for t in tasks:
    for field in required:
        if field not in t or (not t[field] and field not in ('dependencies', 'phase')):
            errors.append(f'{t["id"]}: missing {field}')
    for dep in t['dependencies']:
        if dep not in by_id:
            errors.append(f'{t["id"]}: unknown dependency {dep}')
    for test in ['unit', 'integration', 'adversarial', 'regression']:
        if not t['tests'].get(test):
            errors.append(f'{t["id"]}: missing {test} tests')
    if t['phase'] not in range(9) or t['campaign'] not in range(1, 5):
        errors.append(f'{t["id"]}: invalid grouping')
    low, high = t['effort']['engineer_days_range']
    if not 0 < low <= high:
        errors.append(f'{t["id"]}: invalid estimate')
    if '--require-issues' in sys.argv and not re.fullmatch(
            r'https://github.com/kalashgit/AION-(GENESYS|ORACLE-LAB)/issues/\d+',
            t.get('issue_url') or ''):
        errors.append(f'{t["id"]}: missing GitHub issue')
done = set()
while len(done) < len(tasks):
    ready = {t['id'] for t in tasks if t['id'] not in done
             and all(d in done for d in t['dependencies'])}
    if not ready:
        errors.append('dependency cycle')
        break
    done |= ready
requested = ['docs/MASTER-ENGINEERING-CAMPAIGN.md',
             'docs/GENESIS-INTELLIGENCE-ARCHITECTURE.md',
             'docs/ORACLE-TRADING-ARCHITECTURE.md',
             'docs/SCIENTIFIC-IMPROVEMENT-ARCHITECTURE.md',
             'docs/INFRASTRUCTURE-INTEGRATION-ARCHITECTURE.md',
             'docs/ENGINEERING-DEPENDENCY-GRAPH.md',
             'docs/END-TO-END-ACCEPTANCE-TESTS.md',
             'campaign/engineering-backlog.json', 'campaign/engineering-handoff.md']
for name in requested:
    if not (ROOT / name).is_file():
        errors.append('missing requested artifact ' + name)
for path in list((ROOT / 'docs').glob('*.md')) + list((ROOT / 'campaign').glob('*.md')):
    for target in re.findall(r'\]\(([^)]+)\)', path.read_text()):
        if target.startswith(('https:', 'http:', '#')):
            continue
        if not (path.parent / target.split('#')[0]).exists():
            errors.append(f'{path.name}: broken local link {target}')
print(json.dumps({'tasks':len(tasks), 'campaigns':{str(c):sum(t['campaign']==c for t in tasks)
       for c in range(1,5)}, 'acyclic':not any('cycle' in e for e in errors), 'errors':errors}, indent=2))
raise SystemExit(bool(errors))
