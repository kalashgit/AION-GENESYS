import { XMLParser, XMLValidator } from 'fast-xml-parser';
import { decodeHTML } from 'entities';
import { NEWS_SOURCE } from './config.js';
import { appendRecord, hash, nowISO, rights, transaction } from './store.js';

const parser = new XMLParser({ ignoreAttributes: false, processEntities: true, trimValues: true });
const asArray = value => value == null ? [] : Array.isArray(value) ? value : [value];
const plainText = value => decodeHTML(String(value ?? '')).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

export function parseNews(xml, hostname = 'www.federalreserve.gov', normalizeLink = null, extractFacts = null) {
  if (typeof xml !== 'string' || /<!DOCTYPE|<!ENTITY/i.test(xml) || XMLValidator.validate(xml) !== true) {
    throw new Error('Invalid or unsafe RSS');
  }
  const root = parser.parse(xml);
  if (!root.rss?.channel) throw new Error('Expected RSS channel');
  return asArray(root.rss.channel.item).flatMap(item => {
    const title = plainText(item.title);
    const description = plainText(item.description);
    const link = normalizeLink ? normalizeLink(String(item.link ?? '')) : String(item.link);
    if (link === null) return [];
    const url = new URL(link);
    // Only publish links on the official feed's host; never accept script/foreign links.
    if (url.protocol !== 'https:' || url.hostname !== hostname || url.port || url.username || url.password) {
      throw new Error('Invalid official news URL');
    }
    const date = Date.parse(String(item.pubDate));
    if (!title || !Number.isFinite(date)) throw new Error('Missing title or publication timestamp');
    const guid = item.guid?.['#text'] ?? item.guid;
    const sourceItemId = typeof guid === 'string' && guid.trim() ? guid.trim() : url.href;
    const summary = (description && description !== title ? `${title} — ${description}` : title).slice(0, 2000);
    const tags = ['macro'];
    if (/\b(bitcoin|btc)\b/i.test(summary)) tags.push('BTC', 'crypto');
    else if (/\b(crypto\w*|digital assets?|stablecoins?)\b/i.test(summary)) tags.push('crypto');
    const publishedAt = new Date(date).toISOString();
    return [{ sourceItemId, title, summary, url: url.href, tags, publishedAt, facts: extractFacts?.(item, title) ?? [],
      contentHash: hash(JSON.stringify({ summary, url: url.href, tags, publishedAt })) }];
  });
}

export function ingestNews(db, xml, { nowMs = Date.now(), recordedAt = nowISO(), sourceId = NEWS_SOURCE, rightsTag = rights } = {}) {
  const items = parseNews(xml).filter(item => Date.parse(item.publishedAt) <= nowMs);
  return transaction(db, () => {
    let inserted = 0;
    for (const item of items) {
      const id = hash(`${sourceId}:${item.sourceItemId}`);
      const latest = db.prepare('SELECT * FROM current_events WHERE id = ?').get(id);
      if (db.prepare('SELECT 1 FROM events WHERE id = ? AND content_hash = ?').get(id, item.contentHash)) continue;
      const revision = (latest?.revision ?? 0) + 1;
      inserted += appendRecord(db, 'events', { row_id: `${id}:${revision}`, id, revision, recorded_at: recordedAt,
        published_at: item.publishedAt, status: 'unverified', source_id: sourceId,
        source_item_id: item.sourceItemId, rights_tag: JSON.stringify(rightsTag), summary: item.summary, url: item.url,
        instrument_tags: JSON.stringify(item.tags), content_hash: item.contentHash });
    }
    const dataAt = db.prepare('SELECT max(published_at) AS at FROM events WHERE source_id = ?').get(sourceId).at;
    return { inserted, dataAt };
  });
}
