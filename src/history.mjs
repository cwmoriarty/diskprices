// Compact 30-day daily low-price history accumulator for Cloudflare KV & UI sparklines.
// Keeps up to 30 distinct UTC calendar days per item ID and prunes items unseen for >30 days.

export const MAX_HISTORY_DAYS = 30;

function cutoffDateStr(nowIso, maxDays = MAX_HISTORY_DAYS) {
  const base = new Date(nowIso);
  if (Number.isNaN(base.getTime())) return '1970-01-01';
  base.setUTCDate(base.getUTCDate() - maxDays);
  return base.toISOString().slice(0, 10);
}

function roundCents(n) {
  return Math.round(Number(n) * 100) / 100;
}

/**
 * Updates a category's 30-day price history document with the latest listings,
 * and returns `{ historyDoc, enrichedItems }` where each listing also gets
 * `low_30d`, `high_30d`, and `days_tracked` summary fields.
 */
export function updateCategoryPriceHistory(prevDoc, items, nowIso = new Date().toISOString()) {
  const today = String(nowIso).slice(0, 10);
  const cutoff = cutoffDateStr(nowIso, MAX_HISTORY_DAYS);
  const prevDays = prevDoc && typeof prevDoc.days === 'object' && prevDoc.days ? prevDoc.days : {};
  const nextDays = {};

  // Retain existing items that have at least one point within the 30-day window
  for (const [id, rawPts] of Object.entries(prevDays)) {
    if (!Array.isArray(rawPts)) continue;
    const pruned = rawPts
      .filter((pt) => Array.isArray(pt) && typeof pt[0] === 'string' && pt[0] >= cutoff && Number.isFinite(Number(pt[1])) && Number(pt[1]) > 0)
      .slice(-MAX_HISTORY_DAYS);
    if (pruned.length > 0) {
      nextDays[id] = pruned;
    }
  }

  const enrichedItems = (items || []).map((item) => {
    const id = item?.id;
    const price = Number(item?.total_price);
    if (!id || !Number.isFinite(price) || price <= 0) return item;
    // Static snapshots are not live prices; don't record fake daily stability
    if (item.is_snapshot) {
      delete nextDays[id];
      return {
        ...item,
        low_30d: null,
        high_30d: null,
        days_tracked: 0,
      };
    }
    const rounded = roundCents(price);
    const series = nextDays[id] ? [...nextDays[id]] : [];
    const last = series[series.length - 1];
    if (last && last[0] === today) {
      // Keep the lowest observed price for today
      series[series.length - 1] = [today, Math.min(Number(last[1]), rounded)];
    } else {
      series.push([today, rounded]);
    }
    const trimmed = series.slice(-MAX_HISTORY_DAYS);
    nextDays[id] = trimmed;

    let low = Infinity;
    let high = -Infinity;
    for (const [, p] of trimmed) {
      const v = Number(p);
      if (v < low) low = v;
      if (v > high) high = v;
    }

    return {
      ...item,
      low_30d: Number.isFinite(low) ? roundCents(low) : rounded,
      high_30d: Number.isFinite(high) ? roundCents(high) : rounded,
      days_tracked: trimmed.length,
    };
  });

  return {
    historyDoc: {
      updatedAt: nowIso,
      days: nextDays,
    },
    enrichedItems,
  };
}
