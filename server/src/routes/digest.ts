import { Router, Request, Response } from 'express';
import type { SpaceEvent } from '@shared/types';
import { fetchAllEvents } from '../adapters';

const router = Router();

const SIX_MONTHS_MS = 184 * 24 * 60 * 60 * 1000; // 184 days — max possible 6-month span

// FIX: 6000 chars was truncating mid-list after only ~40-60 events out of
// several hundred, silently dropping most asteroids (and any later weeks
// entirely) from what the AI actually sees. Raised the cap and, more
// importantly, changed truncation to drop whole trailing weeks instead of
// cutting mid-line, and added an upfront category-count summary so even a
// truncated digest tells the AI the true totals rather than implying only
// the first ~50 events exist.
const DIGEST_CAP = 20000;

/** Returns the Monday of the ISO week containing `date`. */
function getWeekMonday(date: Date): Date {
  const d = new Date(date);
  d.setUTCHours(0, 0, 0, 0);
  // (getUTCDay() + 6) % 7 → 0 = Mon … 6 = Sun
  const offset = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - offset);
  return d;
}

const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

/** Formats a week label: "Week of Jun 2 – Jun 8, 2025" */
function weekLabel(monday: Date): string {
  const sunday = new Date(monday);
  sunday.setUTCDate(monday.getUTCDate() + 6);

  const m1 = MONTH_NAMES[monday.getUTCMonth()];
  const d1 = monday.getUTCDate();
  const m2 = MONTH_NAMES[sunday.getUTCMonth()];
  const d2 = sunday.getUTCDate();
  const yr = sunday.getUTCFullYear();

  if (m1 === m2) {
    return `Week of ${m1} ${d1} – ${d2}, ${yr}`;
  }
  return `Week of ${m1} ${d1} – ${m2} ${d2}, ${yr}`;
}

function categoryCountsLine(events: SpaceEvent[]): string {
  const counts = events.reduce<Record<string, number>>((acc, e) => {
    acc[e.category] = (acc[e.category] ?? 0) + 1;
    return acc;
  }, {});
  const parts = Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .map(([category, count]) => `${category}: ${count}`);
  return `Totals across the full range — ${parts.join(', ')} (${events.length} events total)`;
}

router.get('/', async (req: Request, res: Response) => {
  const { start, end } = req.query;

  if (typeof start !== 'string' || typeof end !== 'string') {
    res.status(400).json({ error: 'Missing required query params: start and end (YYYY-MM-DD)' });
    return;
  }

  const startMs = Date.parse(start);
  const endMs = Date.parse(end);

  if (isNaN(startMs)) {
    res.status(400).json({ error: `Invalid start date: "${start}". Expected YYYY-MM-DD.` });
    return;
  }
  if (isNaN(endMs)) {
    res.status(400).json({ error: `Invalid end date: "${end}". Expected YYYY-MM-DD.` });
    return;
  }
  if (endMs - startMs > SIX_MONTHS_MS) {
    res.status(400).json({ error: 'Date range must not exceed 6 months.' });
    return;
  }

  const events: SpaceEvent[] = await fetchAllEvents(start, end);

  // Group by ISO week (keyed by monday's ISO date string for stable sorting)
  const weekMap = new Map<string, { label: string; events: SpaceEvent[] }>();
  for (const event of events) {
    const monday = getWeekMonday(new Date(event.startDate));
    const key = monday.toISOString().slice(0, 10); // "YYYY-MM-DD"
    if (!weekMap.has(key)) {
      weekMap.set(key, { label: weekLabel(monday), events: [] });
    }
    weekMap.get(key)!.events.push(event);
  }

  // Sort weeks chronologically
  const sortedKeys = [...weekMap.keys()].sort();

  // FIX: put the category totals FIRST, so the true counts survive even if
  // we have to truncate the week-by-week detail below.
  const headerLines = [categoryCountsLine(events), ''];

  // FIX: build the digest week-by-week, and stop adding whole weeks once
  // we'd exceed the cap — never cut off in the middle of a week's list.
  const weekBlocks: string[] = [];
  for (const key of sortedKeys) {
    const week = weekMap.get(key)!;
    const blockLines = [`## ${week.label}`];
    for (const ev of week.events) {
      const coords =
        ev.coordinates != null
          ? ` at RA ${ev.coordinates.ra.toFixed(1)}°, Dec ${ev.coordinates.dec.toFixed(1)}°`
          : '';
      blockLines.push(`- [${ev.category}] ${ev.title}${coords} on ${ev.startDate}`);
    }
    weekBlocks.push(blockLines.join('\n'));
  }

  const headerText = headerLines.join('\n');
  let digest = headerText;
  let weeksIncluded = 0;

  for (const block of weekBlocks) {
    const candidate = digest + '\n\n' + block;
    if (candidate.length > DIGEST_CAP) {
      break;
    }
    digest = candidate;
    weeksIncluded += 1;
  }

  if (weeksIncluded < weekBlocks.length) {
    digest += `\n\n... (${weekBlocks.length - weeksIncluded} more week(s) omitted for length — see totals above for full counts)`;
  }

  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.json({ digest });
});

export default router;