import axios from 'axios';
import type { SpaceEvent } from '@shared/types';

const HORIZONS_URL = 'https://ssd.jpl.nasa.gov/api/horizons.api';

interface DateRange {
  startDate: string;
  endDate: string;
}

interface Planet {
  name: string;
  target: string;
}

const PLANETS: Planet[] = [
  { name: 'Mercury', target: '199' },
  { name: 'Venus', target: '299' },
  { name: 'Mars', target: '499' },
  { name: 'Jupiter', target: '599' },
  { name: 'Saturn', target: '699' },
  { name: 'Uranus', target: '799' },
  { name: 'Neptune', target: '899' },
];

interface RaDecRow {
  date: string;
  ra: number;
  dec: number;
}

function parseRaDecRows(text: string): RaDecRow[] {
  const soeIndex = text.indexOf('$$SOE');
  const eoeIndex = text.indexOf('$$EOE');
  if (soeIndex === -1 || eoeIndex === -1) return [];

  const dataSection = text.slice(soeIndex + 5, eoeIndex).trim();
  const lines = dataSection.split('\n').map((l) => l.trim()).filter(Boolean);

  const rows: RaDecRow[] = [];
  const monthMap: Record<string, string> = {
    Jan: '01', Feb: '02', Mar: '03', Apr: '04', May: '05', Jun: '06',
    Jul: '07', Aug: '08', Sep: '09', Oct: '10', Nov: '11', Dec: '12',
  };

  for (const line of lines) {
    const match = line.match(
      /^(\d{4})-(\w{3})-(\d{2})\s+\d{2}:\d{2}\s+(\d+)\s+(\d+)\s+([\d.]+)\s+([+-]?\d+)\s+(\d+)\s+([\d.]+)/,
    );
    if (!match) continue;

    const [, year, monStr, day, raH, raM, raS, decD, decM, decS] = match;
    const month = monthMap[monStr];
    if (!month) continue;

    const ra = (Number(raH) + Number(raM) / 60 + Number(raS) / 3600) * 15;
    const decSign = Number(decD) < 0 ? -1 : 1;
    const dec = decSign * (Math.abs(Number(decD)) + Number(decM) / 60 + Number(decS) / 3600);

    rows.push({ date: `${year}-${month}-${day}`, ra, dec });
  }

  return rows;
}

async function fetchPlanetEvents(
  planet: Planet,
  startDate: string,
  endDate: string,
): Promise<SpaceEvent[]> {
  const params = {
    format: 'text',
    COMMAND: `'${planet.target}'`,
    OBJ_DATA: "'NO'",
    MAKE_EPHEM: "'YES'",
    TABLE_TYPE: "'OBSERVER'",
    CENTER: "'500@399'",
    START_TIME: `'${startDate}'`,
    STOP_TIME: `'${endDate}'`,
    STEP_SIZE: "'7d'",
    QUANTITIES: "'1'",
  };

  const response = await axios.get<string>(HORIZONS_URL, { params, responseType: 'text' });
  const rows = parseRaDecRows(response.data);

  return rows.map((row) => ({
    id: `planet-${planet.target}-${row.date}`,
    title: `${planet.name} Position`,
    category: 'planet' as const,
    startDate: row.date,
    endDate: row.date,
    description: `${planet.name} is observable this week at RA ${row.ra.toFixed(2)}°, Dec ${row.dec.toFixed(2)}°.`,
    sourceUrl: `https://ssd.jpl.nasa.gov/horizons/app.html#/`,
    coordinates: { ra: row.ra, dec: row.dec },
  }));
}

// Retries once on a transient 503 after a short pause.
async function fetchWithRetry(
  planet: Planet,
  startDate: string,
  endDate: string,
  retriesLeft = 1,
): Promise<SpaceEvent[]> {
  try {
    return await fetchPlanetEvents(planet, startDate, endDate);
  } catch (err) {
    const status = axios.isAxiosError(err) ? err.response?.status : undefined;
    if (retriesLeft > 0 && status === 503) {
      await new Promise((r) => setTimeout(r, 1000));
      return fetchWithRetry(planet, startDate, endDate, retriesLeft - 1);
    }
    throw err;
  }
}

// FIX: firing all 7 planet requests at once was tripping Horizons' rate
// limiting (confirmed: multiple planets returning 503 in the same burst).
// Requests are now sent in small batches with a pause in between, and a
// single transient 503 gets one retry before that planet is given up on.
export async function fetchHorizonsEvents({ startDate, endDate }: DateRange): Promise<SpaceEvent[]> {
  const events: SpaceEvent[] = [];
  const batchSize = 3;
  const pauseMs = 500;

  for (let i = 0; i < PLANETS.length; i += batchSize) {
    const batch = PLANETS.slice(i, i + batchSize);
    const results = await Promise.allSettled(
      batch.map((planet) => fetchWithRetry(planet, startDate, endDate)),
    );

    for (const [j, result] of results.entries()) {
      if (result.status === 'fulfilled') {
        events.push(...result.value);
      } else {
        const reason = result.reason;
        const status = axios.isAxiosError(reason) ? reason.response?.status : undefined;
        const message = reason instanceof Error ? reason.message : String(reason);
        console.error(`[Horizons] Failed to fetch ${batch[j].name}: status=${status ?? 'n/a'} — ${message}`);
      }
    }

    if (i + batchSize < PLANETS.length) {
      await new Promise((r) => setTimeout(r, pauseMs));
    }
  }

  return events;
}