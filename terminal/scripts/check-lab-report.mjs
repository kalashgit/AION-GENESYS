// CI-only verification that existing Oracle terminal can read a real, pinned
// PUBLIC lab synthetic report. No market/broker access or execution authority.
import {readFileSync} from 'node:fs';
import {validateCampaignFeed} from '../campaign-feed.js';

const file=process.argv[2];
if(!file)throw new Error('Pass a local pinned synthetic campaign report path');
const raw=readFileSync(file);
if(raw.length>512*1024)throw new Error('Report exceeds private terminal import limit');
const report=await validateCampaignFeed(JSON.parse(raw.toString('utf8')));
console.log('PINNED_LAB_TO_ORACLE_CONTRACT_VERIFIED_SYNTHETIC_ONLY',
 report.experiment_id,report.trials.length,'trials');
