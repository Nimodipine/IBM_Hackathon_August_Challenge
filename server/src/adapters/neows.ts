import axios from 'axios';
import type { SpaceEvent } from '@shared/types';

const BASE_URL = 'https://api.nasa.gov/neo/rest/v1/feed';
// Read lazily so dotenv.config() in index.ts runs first
const getApiKey = () => process.env.NASA_API_KEY ?? 'DEMO_KEY';

/** NeoWs supports a maximum 7-day window per request */
const MAX_WINDOW_DAYS = 7;

interface DateRange {
  startDate: string;
  endDate: string;
}

// --- Raw response shapes ---

interface RawDiameter {
  estimated_diameter_min: number;
  estimated_diameter_max: number;
}

interface RawAsteroid {
  id: string;
  name: string;
  nasa_jpl_url: string;
  is_potentially_hazardous_asteroid: boolean;
  estimated_diameter: {
    meters: RawDiameter;
  };
  close_approach_data: Array<{
    close_approach_date: string;
    relative_velocity: { kilometers_per_second: string };
    miss_distance: { kilometers: string };
  }>;
}

interface RawNeoFeedResponse {
  near_earth_objects: Record<string, RawAsteroid[]>;
}

// --- Helpers ---

function addDays(dateStr: string, days: number): string {
  const d = new Date(dateStr);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// --- Mapper ---

function mapAsteroid(asteroid: RawAsteroid): SpaceEvent {
  const approach = asteroid.close_approach_data[0];
  const approachDate = approach?.close_approach_date ?? '';
  const diameterAvg =
    (asteroid.estimated_diameter.meters.estimated_diameter_min +
      asteroid.estimated_diameter.meters.estimated_diameter_max) /
    2;

  const hazardLabel = asteroid.is_potentially_hazardous_asteroid ? ' (Potentially Hazardous)' : '';
  const kmps = approach ? ` at ${Number(approach.relative_velocity.kilometers_per_second).toFixed(1)} km/s` : '';
  const missDist = approach
    ? `, miss distance ${Number(approach.miss_distance.kilometers).toLocaleString()} km`
    : '';

  return {
    id: `neo-${asteroid.id}`,
    title: `Asteroid ${asteroid.name.replace(/[()]/g, '')}${hazardLabel}`,
    category: 'asteroid',
    startDate: approachDate,
    endDate: approachDate,
    description: `Near-Earth asteroid with estimated diameter ~${Math.round(diameterAvg)} m passes Earth${kmps}${missDist}.`,
    sourceUrl: asteroid.nasa_jpl_url,
  };
}

// --- Main adapter ---

/** Fetch one 7-day chunk from NeoWs */
async function fetchChunk(start: string, end: string): Promise<RawNeoFeedResponse> {
  const res = await axios.get<RawNeoFeedResponse>(BASE_URL, {
    params: { start_date: start, end_date: end, api_key: getApiKey() },
  });
  return res.data;
}

/** Process chunks in sequential batches to avoid rate-limiting */
async function fetchInBatches(
  chunks: Array<{ start: string; end: string }>,
  batchSize = 4,
  delayMs = 500,
): Promise<Array<PromiseSettledResult<RawNeoFeedResponse>>> {
  const all: Array<PromiseSettledResult<RawNeoFeedResponse>> = [];
  for (let i = 0; i < chunks.length; i += batchSize) {
    const batch = chunks.slice(i, i + batchSize);
    const batchResults = await Promise.allSettled(
      batch.map(({ start, end }) => fetchChunk(start, end)),
    );
    all.push(...batchResults);
    if (i + batchSize < chunks.length) {
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
  return all;
}

export async function fetchNeowsEvents({ startDate, endDate }: DateRange): Promise<SpaceEvent[]> {
  const chunks: Array<{ start: string; end: string }> = [];
  let cursor = startDate;

  while (cursor <= endDate) {
    const chunkEnd = addDays(cursor, MAX_WINDOW_DAYS - 1);
    chunks.push({ start: cursor, end: chunkEnd > endDate ? endDate : chunkEnd });
    cursor = addDays(cursor, MAX_WINDOW_DAYS);
  }

  // Process in batches of 4 with 500ms between batches to avoid NASA rate limits
  const results = await fetchInBatches(chunks, 4, 500);

  const events: SpaceEvent[] = [];

  for (const result of results) {
    if (result.status === 'rejected') {
      console.error('[NeoWs] Chunk fetch failed:', result.reason);
      continue;
    }

    const neoByDate = result.value.near_earth_objects;
    for (const dailyList of Object.values(neoByDate)) {
      for (const asteroid of dailyList) {
        const diameterAvg =
          (asteroid.estimated_diameter.meters.estimated_diameter_min +
            asteroid.estimated_diameter.meters.estimated_diameter_max) /
          2;

        const isSignificant =
          asteroid.is_potentially_hazardous_asteroid || diameterAvg > 100;

        if (isSignificant) {
          events.push(mapAsteroid(asteroid));
        }
      }
    }
  }

  // de-duplicate by id (same asteroid can appear across chunk boundaries)
  const seen = new Set<string>();
  return events.filter((e) => {
    if (seen.has(e.id)) return false;
    seen.add(e.id);
    return true;
  });
}

