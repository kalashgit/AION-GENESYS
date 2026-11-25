import test from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from '../migrate.js';
import { beaSource, ingestOfficialItems } from '../official-intelligence.js';
import { claimNotifications, recordNotificationDispatch } from '../notification-delivery.js';

const t0 = Date.parse('2026-11-24T13:30:00.000Z');
const at = minutes => new Date(t0 + minutes * 60_000).toISOString();
const gdp = { id: 'REAL_GDP:2026-Q3', metric: 'REAL_GDP', unit: 'ANNUAL_RATE_PERCENT', period: '2026-Q3', role: 'CURRENT', value: 2.4, estimate: 'second_estimate' };
const item = (slug, title, minutes, facts = [gdp]) => ({ key: `https://www.bea.gov/news/2026/${slug}`, url: `https://www.bea.gov/news/2026/${slug}`, title,
  publishedAt: at(minutes), facts, instruments: ['BTC-USD', 'ETH-USD', 'SOL-USD'], tags: ['macro', 'national release'] });
const config = { marketSource: 'market-off', intelligenceSources: [beaSource.id] };

test('related reports produce one summary alert; a later report in an alerted development is held; a correction always alerts', () => {
  const db = openDatabase(':memory:');
  try {
    ingestOfficialItems(db, beaSource, [item('gdp-second', 'GDP (Second Estimate), 3rd Quarter 2026', 0), item('gdp-industry', 'GDP by Industry, 3rd Quarter 2026', 1)], at(2));
    const alerts = claimNotifications(db, config, t0 + 2 * 60_000);
    assert.equal(alerts.length, 1, 'two reports sharing GDP 2026-Q3 form one development and one alert');
    assert.match(alerts[0].title, /OIB · 2 related reports \(confirmed\)/);
    assert.equal(recordNotificationDispatch(db, alerts[0], t0 + 2 * 60_000 + 1000), true);
    assert.equal(db.prepare("SELECT count(*) AS n FROM notification_deliveries WHERE kind='event' AND dispatched_at IS NOT NULL").get().n, 2, 'one receipt acknowledges the cluster');
    ingestOfficialItems(db, beaSource, [item('gdp-state', 'GDP by State, 3rd Quarter 2026', 3)], at(4));
    assert.deepEqual(claimNotifications(db, config, t0 + 4 * 60_000), [], 'a further report in an alerted development is not a new interruption');
    ingestOfficialItems(db, beaSource, [item('gdp-second', 'GDP (Second Estimate, corrected), 3rd Quarter 2026', 0)], at(5));
    const [correction] = claimNotifications(db, config, t0 + 5 * 60_000);
    assert.equal(correction.title, 'OIB · release metadata correction');
  } finally { db.close(); }
});

test('an unrelated release still alerts on its own', () => {
  const db = openDatabase(':memory:');
  try {
    ingestOfficialItems(db, beaSource, [item('gdp-second', 'GDP (Second Estimate), 3rd Quarter 2026', 0),
      item('trade', 'U.S. International Trade in Goods and Services, September 2026', 1, [])], at(2));
    const titles = claimNotifications(db, config, t0 + 2 * 60_000).map(a => a.title).sort();
    assert.deepEqual(titles, ['OIB · official release', 'OIB · official release']);
  } finally { db.close(); }
});
