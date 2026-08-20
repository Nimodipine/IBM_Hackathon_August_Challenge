import { Router, Request, Response } from 'express';
import type { SpaceEvent } from '@shared/types';
import { fetchAllEvents } from '../adapters';

const router = Router();

const SIX_MONTHS_MS = 184 * 24 * 60 * 60 * 1000; // 184 days — max possible 6-month span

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

  events.sort((a, b) => Date.parse(a.startDate) - Date.parse(b.startDate));

  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.json(events);
});

export default router;
