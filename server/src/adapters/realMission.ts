import axios from 'axios';

/**
 * Real historical spacecraft-centered ephemeris, using NASA's Mars 2020
 * (Perseverance cruise stage) mission — NAIF/Horizons ID -168.
 *
 * CONFIRMED WORKING against the live Horizons API — CENTER='@-168' returns
 * genuine "as seen from the Mars 2020 spacecraft" data (response header
 * literally reads "Center body name: Mars2020 (spacecraft) (-168)"). This
 * is real historical mission data (MARS2020_MERGED source kernel), not a
 * simulation.
 *
 * WHY THIS IS SEPARATE FROM THE MAIN "YOUR JOURNEY" VIEW: only dates the
 * real mission actually flew (2020-07-30 through 2021-02-18) have data —
 * it cannot be reindexed to "today" or "the next 6 months."
 */

const HORIZONS_URL = 'https://ssd.jpl.nasa.gov/api/horizons.api';
const MARS2020_CENTER = "'@-168'";

export const MISSION_START = '2020-07-30'; // launch
export const MISSION_LANDING = '2021-02-18'; // landing — cruise phase ends here
export const MISSION_CRUISE_DAYS = Math.round(
  (Date.parse(MISSION_LANDING) - Date.parse(MISSION_START)) / 86_400_000,
);

interface RealMissionTarget {
  name: string;
  command: string; // Horizons target body code
}

// All 7 other planets are now included. Note: several of these (Jupiter
// outward) will likely show up as faint, nearly-unchanging points across
// the whole 203-day inner-solar-system cruise — real data, just less
// narratively dynamic than Earth/Mars/Venus.
const TARGETS: RealMissionTarget[] = [
  { name: 'Mercury', command: '199' },
  { name: 'Venus', command: '299' },
  { name: 'Earth', command: '399' },
  { name: 'Mars', command: '499' },
  { name: 'Jupiter', command: '599' },
  { name: 'Saturn', command: '699' },
  { name: 'Uranus', command: '799' },
  { name: 'Neptune', command: '899' },
];

export interface MissionDayObservation {
  date: string; // YYYY-MM-DD
  target: string;
  magnitude: number;
  distanceAu: number;
  distanceKm: number;
  approaching: boolean; // true if deldot is negative (closing distance)
}

const MONTH_MAP: Record<string, string> = {
  Jan: '01', Feb: '02', Mar: '03', Apr: '04', May: '05', Jun: '06',
  Jul: '07', Aug: '08', Sep: '09', Oct: '10', Nov: '11', Dec: '12',
};

const AU_TO_KM = 149_597_870.7;

/**
 * Parses Horizons rows in the confirmed real format:
 *   2020-Jul-30 13:00     08 36 16.80 +01 44 14.6  -19.100   3.119  0.00008133559425   6.3466017
 * i.e. date, HH:MM, RA (H M S), DEC (sD M S), APmag, S-brt, delta (AU), deldot (km/s)
 */
function parseMissionRows(text: string, target: string): MissionDayObservation[] {
  const soeIndex = text.indexOf('$$SOE');
  const eoeIndex = text.indexOf('$$EOE');
  if (soeIndex === -1 || eoeIndex === -1) return [];

  const dataSection = text.slice(soeIndex + 5, eoeIndex).trim();
  const lines = dataSection.split('\n').map((l) => l.trim()).filter(Boolean);

  const rows: MissionDayObservation[] = [];
  for (const line of lines) {
    const match = line.match(
      /^(\d{4})-(\w{3})-(\d{2})\s+\d{2}:\d{2}\s+\d+\s+\d+\s+[\d.]+\s+[+-]?\d+\s+\d+\s+[\d.]+\s+(-?[\d.]+)\s+([\d.]+)\s+([\d.]+)\s+(-?[\d.]+)/,
    );
    if (!match) continue;

    const [, year, monStr, day, apmagStr, , deltaStr, deldotStr] = match;
    const month = MONTH_MAP[monStr];
    if (!month) continue;

    const magnitude = Number(apmagStr);
    const distanceAu = Number(deltaStr);
    const deldot = Number(deldotStr);

    rows.push({
      date: `${year}-${month}-${day}`,
      target,
      magnitude,
      distanceAu,
      distanceKm: distanceAu * AU_TO_KM,
      approaching: deldot < 0,
    });
  }
  return rows;
}

async function fetchTargetSeries(target: RealMissionTarget): Promise<MissionDayObservation[]> {
  const params = {
    format: 'text',
    COMMAND: `'${target.command}'`,
    OBJ_DATA: "'NO'",
    MAKE_EPHEM: "'YES'",
    TABLE_TYPE: "'OBSERVER'",
    CENTER: MARS2020_CENTER,
    // Safely past the spacecraft's real ephemeris start (confirmed via
    // live test: Horizons rejects the WHOLE request with "No ephemeris
    // for center ... prior to A.D. 2020-JUL-30 12:51:34.4600UT" if this
    // defaults to 00:00 on launch day).
    START_TIME: `'${MISSION_START} 13:00'`,
    STOP_TIME: `'${MISSION_LANDING}'`,
    STEP_SIZE: "'1d'",
    QUANTITIES: "'1,9,20'",
  };

  const response = await axios.get<string>(HORIZONS_URL, { params, responseType: 'text' });
  return parseMissionRows(response.data, target.name);
}

// Retries once on a transient 503 after a short pause — same pattern
// already proven necessary for the live 7-planet fetch in horizons.ts.
async function fetchWithRetry(target: RealMissionTarget, retriesLeft = 1): Promise<MissionDayObservation[]> {
  try {
    return await fetchTargetSeries(target);
  } catch (err) {
    const status = axios.isAxiosError(err) ? err.response?.status : undefined;
    if (retriesLeft > 0 && status === 503) {
      await new Promise((r) => setTimeout(r, 1000));
      return fetchWithRetry(target, retriesLeft - 1);
    }
    throw err;
  }
}

// FIX: firing all 8 target requests at once risks the same rate-limiting
// (503s) we hit fetching live planet data in horizons.ts. Batch in small
// groups with a pause between, same proven pattern.
export async function fetchRealMissionSeries(): Promise<Record<string, MissionDayObservation[]>> {
  const byTarget: Record<string, MissionDayObservation[]> = {};
  const batchSize = 3;
  const pauseMs = 500;

  for (let i = 0; i < TARGETS.length; i += batchSize) {
    const batch = TARGETS.slice(i, i + batchSize);
    const results = await Promise.allSettled(batch.map((t) => fetchWithRetry(t)));

    for (const [j, result] of results.entries()) {
      const target = batch[j];
      if (result.status === 'fulfilled') {
        if (result.value.length === 0) {
          console.warn(
            `[RealMission] ${target.name}: request succeeded but 0 rows parsed — ` +
            `check parseMissionRows() against the current API response format.`,
          );
        }
        byTarget[target.name] = result.value;
      } else {
        const reason = result.reason;
        const status = axios.isAxiosError(reason) ? reason.response?.status : undefined;
        const message = reason instanceof Error ? reason.message : String(reason);
        console.error(`[RealMission] Failed to fetch ${target.name}: status=${status ?? 'n/a'} — ${message}`);
        byTarget[target.name] = [];
      }
    }

    if (i + batchSize < TARGETS.length) {
      await new Promise((r) => setTimeout(r, pauseMs));
    }
  }

  return byTarget;
}