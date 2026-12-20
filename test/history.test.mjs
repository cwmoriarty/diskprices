import test from 'node:test';
import assert from 'node:assert/strict';
import { updateCategoryPriceHistory } from '../src/history.mjs';

test('updateCategoryPriceHistory tracks daily lows, caps at 30 days, and prunes stale IDs', () => {
  const prev = {
    updatedAt: '2026-12-15T00:00:00Z',
    days: {
      'item:1': [
        ['2026-11-01', 350], // >30 days old, should be pruned
        ['2026-12-14', 250],
        ['2026-12-15', 220],
      ],
      'item:stale': [['2026-10-01', 99]], // completely stale, should be pruned
    },
  };

  // Same day higher price should keep daily low; new day appends
  const r1 = updateCategoryPriceHistory(
    prev,
    [{ id: 'item:1', total_price: 230 }],
    '2026-12-15T12:00:00Z'
  );
  assert.equal(r1.historyDoc.days['item:stale'], undefined);
  assert.deepEqual(r1.historyDoc.days['item:1'], [
    ['2026-12-14', 250],
    ['2026-12-15', 220],
  ]);
  assert.equal(r1.enrichedItems[0].low_30d, 220);
  assert.equal(r1.enrichedItems[0].high_30d, 250);
  assert.equal(r1.enrichedItems[0].days_tracked, 2);

  // Next day drop updates low_30d
  const r2 = updateCategoryPriceHistory(
    r1.historyDoc,
    [{ id: 'item:1', total_price: 199.99 }],
    '2026-12-16T08:00:00Z'
  );
  assert.equal(r2.historyDoc.days['item:1'].length, 3);
  assert.equal(r2.enrichedItems[0].low_30d, 199.99);
  assert.equal(r2.enrichedItems[0].high_30d, 250);
  assert.equal(r2.enrichedItems[0].days_tracked, 3);

  // Static snapshot items are skipped and cleared from history
  const r3 = updateCategoryPriceHistory(
    r2.historyDoc,
    [{ id: 'item:1', total_price: 199.99, is_snapshot: 1 }],
    '2026-12-17T08:00:00Z'
  );
  assert.equal(r3.historyDoc.days['item:1'], undefined);
  assert.equal(r3.enrichedItems[0].days_tracked, 0);
  assert.equal(r3.enrichedItems[0].low_30d, null);
});
