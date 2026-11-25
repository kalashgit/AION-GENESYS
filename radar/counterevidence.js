// S07.12 / I03.03: evidence against each opportunity's current direction, from recorded closed-bar structure,
// the multi-timeframe pressure matrix and the attention record itself. Listing counterevidence is not a forecast;
// an absent check is reported as not assessed, never as "no counterevidence".
import { analyzeStructure } from './market-structure.js';

export const COUNTER_MODEL = Object.freeze({ version: 'attention-counterevidence/1', nearAtr: 0.5, higherFrames: [300, 900, 3600, 14400] });
const FRAME = { 300: '5m', 900: '15m', 3600: '1h', 14400: '4h' };
const fmt = value => Number(value).toPrecision(8);

export function counterevidence(item, bars, pressureRow) {
  const up = item.direction === 'UP', down = item.direction === 'DOWN';
  if (!item.eligible || (!up && !down)) return { model: COUNTER_MODEL.version, items: [], notAssessed: ['NO_DIRECTION'] };
  const items = [], notAssessed = [];
  const add = (code, detail) => items.push({ code, detail });
  // Higher timeframes pointing the other way.
  if (pressureRow?.cells) {
    const opposing = pressureRow.cells.filter(cell => COUNTER_MODEL.higherFrames.includes(cell.frame) && (up ? cell.state.endsWith('DOWN') : cell.state.endsWith('UP')));
    if (opposing.length) add('HIGHER_FRAME_OPPOSES', `${opposing.map(cell => FRAME[cell.frame]).join(', ')} pressure ${up ? 'down' : 'up'}`);
  } else notAssessed.push('PRESSURE_MATRIX');
  // Structure in the way, an extended location or a recently failed setup in the same direction.
  const structure = analyzeStructure(bars ?? []);
  if (structure.status === 'OK') {
    const close = bars.at(-1).close, near = COUNTER_MODEL.nearAtr * structure.atr;
    const ahead = price => (up ? price > close && price - close <= near : price < close && close - price <= near);
    for (const level of structure.levels.levels) if (ahead(level.price)) add(up ? 'OVERHEAD_RESISTANCE' : 'SUPPORT_BELOW', `${level.touches}-touch level ${fmt(level.price)} within ${COUNTER_MODEL.nearAtr} ATR`);
    for (const zone of structure.zones.filter(z => z.status !== 'BROKEN' && z.kind === (up ? 'SUPPLY' : 'DEMAND'))) {
      if (ahead(up ? zone.low : zone.high)) add(up ? 'SUPPLY_ZONE_AHEAD' : 'DEMAND_ZONE_AHEAD', `${zone.status.toLowerCase()} ${zone.kind.toLowerCase()} zone ${fmt(zone.low)}–${fmt(zone.high)}`);
    }
    const profile = structure.profile;
    if (profile.status === 'OK' && profile.lastCloseLocation === (up ? 'ABOVE_VALUE' : 'BELOW_VALUE')) {
      add(up ? 'EXTENDED_ABOVE_VALUE' : 'EXTENDED_BELOW_VALUE', `close outside the ${fmt(profile.valueAreaLow)}–${fmt(profile.valueAreaHigh)} value area`);
    }
  } else notAssessed.push(`STRUCTURE_${structure.status}`);
  // The attention record's own weaknesses.
  if (!item.invalidation || item.invalidation.state !== 'CONFIRMED') add('INVALIDATION_UNCONFIRMED', 'no confirmed opposing swing defines invalidation yet');
  if (item.phase === 'POTENTIAL_REVERSAL') add('COUNTER_TREND_PHASE', 'the phase is a potential reversal against the prior move');
  if (item.coverage !== undefined && item.coverage < 1) add('PARTIAL_COVERAGE', `bar coverage ${item.coverage}`);
  return { model: COUNTER_MODEL.version, items, notAssessed };
}
