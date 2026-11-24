#!/usr/bin/env node
// Synthetic/offline replay only. Does not fetch, subscribe, trade or invoke AI.
import fs from 'node:fs';
import path from 'node:path';
import { createSentinelState, ingestSentinelReceipt, sentinelSnapshot } from '../terminal/sentinel-core.js';

const [inputPath, outputPath] = process.argv.slice(2);
if (!inputPath || !outputPath || path.resolve(inputPath) === path.resolve(outputPath)) {
  console.error('Usage: node scripts/sentinel_replay.mjs synthetic-input.json exclusive-output.json');
  process.exit(2);
}
const info=fs.statSync(inputPath);
if (!info.isFile() || info.size > 10_000_000) throw new Error('REJECTED_INPUT_SIZE');
const input=JSON.parse(fs.readFileSync(inputPath,'utf8'));
if (input.syntheticOnly !== true || !Array.isArray(input.receipts) ||
    input.receipts.length > 100000 || !Number.isSafeInteger(input.asOfMs)) {
  throw new Error('REJECTED_NON_SYNTHETIC_OR_UNBOUNDED_INPUT');
}
const state=createSentinelState();
for (const receipt of input.receipts) {
  if (typeof receipt?.rights?.profileId !== 'string' ||
      !receipt.rights.profileId.startsWith('SYNTHETIC_')) {
    throw new Error('REJECTED_NON_SYNTHETIC_RIGHTS_PROFILE');
  }
  ingestSentinelReceipt(state,receipt);
}
const output={ syntheticOnly:true, isLiveMarketEvidence:false, isProfitabilityEvidence:false,
  ...sentinelSnapshot(state,input.asOfMs) };
fs.writeFileSync(outputPath,JSON.stringify(output,null,2)+'\n',{flag:'wx',mode:0o600});
console.log('SENTINEL_SYNTHETIC_REPLAY_OK receipts='+input.receipts.length);
