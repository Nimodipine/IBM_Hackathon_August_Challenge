import { Router, Request, Response } from 'express';
import {
  fetchRealMissionSeries,
  MISSION_START,
  MISSION_LANDING,
  MISSION_CRUISE_DAYS,
  MissionDayObservation,
} from '../adapters/realMission';

const router = Router();

let cachedSeries: Record<string, MissionDayObservation[]> | null = null;
let fetchPromise: Promise<Record<string, MissionDayObservation[]>> | null = null;

async function getSeries(): Promise<Record<string, MissionDayObservation[]>> {
  if (cachedSeries) return cachedSeries;
  if (!fetchPromise) {
    fetchPromise = fetchRealMissionSeries().then((series) => {
      cachedSeries = series;
      return series;
    });
  }
  return fetchPromise;
}

/** GET /api/real-mission/meta — mission date range info */
router.get('/meta', (_req: Request, res: Response) => {
  res.json({
    missionStart: MISSION_START,
    missionLanding: MISSION_LANDING,
    cruiseDays: MISSION_CRUISE_DAYS,
  });
});

/** GET /api/real-mission/day/:day — observations for a specific cruise day (1-indexed) */
router.get('/day/:day', async (req: Request, res: Response) => {
  const day = Number(req.params.day);
  if (!Number.isInteger(day) || day < 1 || day > MISSION_CRUISE_DAYS) {
    res.status(400).json({
      error: `day must be an integer between 1 and ${MISSION_CRUISE_DAYS}`,
    });
    return;
  }

  try {
    const series = await getSeries();
    const targetDate = new Date(MISSION_START);
    targetDate.setUTCDate(targetDate.getUTCDate() + (day - 1));
    const dateStr = targetDate.toISOString().slice(0, 10);

    const observations: Record<string, MissionDayObservation | null> = {};
    for (const [name, rows] of Object.entries(series)) {
      observations[name] = rows.find((r) => r.date === dateStr) ?? null;
    }

    res.json({ day, date: dateStr, observations });
  } catch (err) {
    console.error('[RealMission] Failed to serve day:', err);
    res.status(502).json({ error: 'Failed to load real mission data' });
  }
});

export default router;
