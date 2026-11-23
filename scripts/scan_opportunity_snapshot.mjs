#!/usr/bin/env node
/**
 * Run the causal MARKETSCAN-01 observer on an APPROVED local JSON snapshot.
 * This command has no feed, broker, internet, training or backtest capabilities.
 * It refuses to overwrite an existing output and never alters its input.
 *
 * node scripts/scan_opportunity_snapshot.mjs \
 *   terminal/tests/fixtures/marketscan-synthetic.json /tmp/marketscan-out.json
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { scanClosedMoves, collectFirstObservations } from '../terminal/opportunity-scanner.js';

if (process.argv.length !== 4) {
  console.error('Usage: node scripts/scan_opportunity_snapshot.mjs INPUT.json NEW_OUTPUT.json');
  process.exitCode = 2;
} else {
  try {
    const document = JSON.parse(readFileSync(process.argv[2], 'utf8'));
    if (document.schema !== 'GenesisMarketScanInput/1' ||
        !Array.isArray(document.streams) || document.streams.length > 40) {
      throw new Error('REJECTED_SNAPSHOT_SCHEMA');
    }
    const scans = document.streams.map(s => scanClosedMoves(s));
    const alerts = collectFirstObservations(document.seen_registry ?? {}, scans);
    const report = {
      schema: 'GenesisMarketScanReview/1',
      dataSource: 'CALLER_SUPPLIED_NO_NETWORK_FETCH',
      execution: 'DISABLED',
      isHistoricalProfitabilityEvidence: false,
      scans, alerts
    };
    writeFileSync(process.argv[3], JSON.stringify(report, null, 2) + '\n', { flag:'wx', mode: 0o600 });
    console.log(JSON.stringify({ output:process.argv[3], streams:scans.length,
      observations:alerts.newObservations.length, status:'OBSERVATION_ONLY' }));
  } catch (error) {
    console.error(String(error?.message ?? error));
    process.exitCode = 1;
  }
}
