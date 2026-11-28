#!/usr/bin/env node
// Alert-quality evaluation against an independent reviewer's labels (S07.08, S09.05, S09.09, I07). Read-only on the database.
//   node scripts/evaluate_alerts.mjs --db <sqlite> --labels <labels.json> [--alerts-b <comparator-alerts.json>] [--protocol <protocol.json>]
// Prints a JSON report with denominators and intervals. It is never a pass: see docs/omega/EVALUATION-PROTOCOL.md.
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { PROTOCOL_DEFAULTS, alertsFromEvidence, compareArms, evaluate } from '../radar/alert-evaluation.js';

const args = Object.fromEntries(process.argv.slice(2).reduce((pairs, arg, i, all) => (arg.startsWith('--') ? [...pairs, [arg.slice(2), all[i + 1]]] : pairs), []));
if (!args.db || !args.labels) { console.error('usage: evaluate_alerts.mjs --db <sqlite> --labels <labels.json> [--alerts-b <json>] [--protocol <json>]'); process.exit(2); }
const labels = JSON.parse(readFileSync(args.labels, 'utf8'));
const protocol = args.protocol ? { ...PROTOCOL_DEFAULTS, ...JSON.parse(readFileSync(args.protocol, 'utf8')) } : PROTOCOL_DEFAULTS;
const db = new DatabaseSync(args.db, { readOnly: true });
const alerts = alertsFromEvidence(db, { fromMs: labels.window?.fromMs ?? 0, toMs: labels.window?.toMs ?? 0 });
db.close();
const report = args['alerts-b'] ? compareArms(labels, alerts, JSON.parse(readFileSync(args['alerts-b'], 'utf8')), protocol) : evaluate(labels, alerts, protocol);
console.log(JSON.stringify({ generatedBy: 'scripts/evaluate_alerts.mjs', alertsExtracted: alerts.length, ...report }, null, 1));
