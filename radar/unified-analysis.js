// Fixture-only bridge; reuse existing MARKETSCAN instead of another detector.
import { scanClosedMoves } from '../terminal/opportunity-scanner.js';
const validTime = value => typeof value === 'string' && Number.isFinite(Date.parse(value));
export function buildFixtureIntelligence({ candles, episodes, events, asOfMs }) {
  if (!Number.isSafeInteger(asOfMs) || ![candles, episodes, events].every(Array.isArray)) throw new TypeError('FIXTURE_INPUT_REQUIRED');
  const provider='OWNED_SYNTHETIC', instrument='BTC-USD', priceBasis='SYNTHETIC_OHLC';
  const bars=candles.map(c=>({provider,instrument,priceBasis,t:c.start_ts*1000,o:c.open,h:c.high,l:c.low,c:c.close,v:c.volume,finalized:true,first_observed_ms:Date.parse(c.recorded_at),received_ms:Date.parse(c.recorded_at)}));
  let scan;
  try {
    const result=scanClosedMoves({provider,instrument,priceBasis,assetClass:'CRYPTO',timeframeSeconds:60,asOfMs,candles:bars});
    scan={status:result.sourceStatus,candidates:result.candidates};
  } catch (error) {scan={status:'BLOCKED',reason:String(error.message),candidates:[]};}
  const cases=episodes.filter(ep=>ep.instrument===instrument&&ep.rights_tag?.display===true&&validTime(ep.recorded_at)&&validTime(ep.observed_at)&&Date.parse(ep.recorded_at)<=asOfMs&&Date.parse(ep.observed_at)<=Date.parse(ep.recorded_at)).map(ep=>{
    const observed=Date.parse(ep.observed_at),receipt=Date.parse(ep.recorded_at);
    const relevant=events.filter(ev=>ev.rights_tag?.display===true&&Array.isArray(ev.instrument_tags)&&ev.instrument_tags.includes('BTC')&&validTime(ev.recorded_at)&&validTime(ev.published_at)&&Date.parse(ev.recorded_at)<=receipt&&Date.parse(ev.recorded_at)>=Date.parse(ev.published_at)&&Date.parse(ev.published_at)<=observed&&observed-Date.parse(ev.published_at)<=86400000).map(ev=>({eventId:ev.row_id,summary:ev.summary,publishedAt:ev.published_at,receivedAt:ev.recorded_at}));
    return {episodeId:ep.row_id,instrument:ep.instrument,observationAt:ep.observed_at,receiptAt:ep.recorded_at,matchingEvents:relevant,association:relevant.length?'CANDIDATE_ONLY':'NO_MATCH',attribution:'NOT_ESTABLISHED'};
  });
  return {schema:'OracleFixtureIntelligence/1',mode:'FIXTURE',asOfMs,scan,cases,eventAssociations:events.filter(ev=>ev.rights_tag?.display===true&&validTime(ev.recorded_at)&&Date.parse(ev.recorded_at)<=asOfMs).map(ev=>({eventId:ev.row_id,episodeIds:cases.filter(c=>c.matchingEvents.some(e=>e.eventId===ev.row_id)).map(c=>c.episodeId)})),tradingEnabled:false,predictiveUtility:'NOT_MEASURED'};
}
