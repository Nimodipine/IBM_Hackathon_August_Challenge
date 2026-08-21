import axios from 'axios';

/**
 * Real historical spacecraft-centred ephemeris from NASA JPL Horizons.
 *
 * Three missions, one per destination:
 *
 *  Mars  → Mars 2020 / Perseverance cruise stage  (NAIF -168)
 *            Launch: 2020-07-30  Landing: 2021-02-18  (203 days)
 *
 *  Moon  → Artemis I / Orion capsule  (NAIF -55)
 *            Launch: 2022-11-16  Splashdown: 2022-12-11  (25 days, uncrewed)
 *
 *  Jupiter → Juno  (NAIF -61)
 *            Launch: 2011-08-05  JOI: 2016-07-04  (~1795 days, 5-year cruise)
 *
 * All CENTER IDs are confirmed NAIF spacecraft codes that Horizons accepts
 * with CENTER='@<id>'.  Only dates inside each mission's actual ephemeris
 * window are requested — Horizons rejects the whole call if you ask for a
 * date before the spacecraft kernel starts.
 */

const HORIZONS_URL = 'https://ssd.jpl.nasa.gov/api/horizons.api';

// ── Mission catalogue ──────────────────────────────────────────────────────

export interface MissionConfig {
  key: string;          // used as the ?mission= query param
  name: string;         // human-readable mission name
  spacecraft: string;   // e.g. "Mars 2020 (Perseverance)"
  centerId: string;     // Horizons CENTER value, e.g. '@-168'
  startTime: string;    // ISO date + optional time for START_TIME
  stopTime: string;     // ISO date for STOP_TIME
  cruiseDays: number;   // inclusive day count from startTime to stopTime
  targets: Array<{ name: string; command: string }>;
}

// Mars 2020 confirmed working: CENTER='@-168', kernel MARS2020_MERGED
// Time tweaked past the confirmed kernel start (exactly 2020-Jul-30 12:51)
const MARS2020: MissionConfig = {
  key: 'mars',
  name: 'Mars 2020 Mission',
  spacecraft: 'Perseverance rover (cruise stage)',
  centerId: "'@-168'",
  startTime: "'2020-07-30 13:00'",
  stopTime:  "'2021-02-18'",
  cruiseDays: Math.round(
    (Date.parse('2021-02-18') - Date.parse('2020-07-30')) / 86_400_000,
  ),
  // All 8 planets — outer ones are mostly static but are real data
  targets: [
    { name: 'Mercury', command: '199' },
    { name: 'Venus',   command: '299' },
    { name: 'Earth',   command: '399' },
    { name: 'Mars',    command: '499' },
    { name: 'Jupiter', command: '599' },
    { name: 'Saturn',  command: '699' },
    { name: 'Uranus',  command: '799' },
    { name: 'Neptune', command: '899' },
  ],
};

// Artemis I / Orion  (NAIF -55)
// Launched 2022-11-16, splashdown 2022-12-11 (25 days 10 h round trip)
// Kernel: ORION_ARTEMIS1_MERGED (or similar — Horizons will reject dates
// outside the kernel; we request 2022-11-16 13:00 → 2022-12-11 to be safe)
const ARTEMIS1: MissionConfig = {
  key: 'moon',
  name: 'Artemis I Mission',
  spacecraft: 'Orion capsule (uncrewed)',
  centerId: "'@-55'",
  startTime: "'2022-11-16 13:00'",
  stopTime:  "'2022-12-11'",
  cruiseDays: Math.round(
    (Date.parse('2022-12-11') - Date.parse('2022-11-16')) / 86_400_000,
  ),
  // Focus on bodies that produce interesting magnitude/distance changes
  // over a 25-day near-Earth / lunar orbit mission
  targets: [
    { name: 'Mercury', command: '199' },
    { name: 'Venus',   command: '299' },
    { name: 'Earth',   command: '399' },
    { name: 'Moon',    command: '301' },
    { name: 'Mars',    command: '499' },
    { name: 'Jupiter', command: '599' },
    { name: 'Saturn',  command: '699' },
  ],
};

// Juno  (NAIF -61)
// Launched 2011-08-05, Jupiter Orbit Insertion 2016-07-04 (~1795-day cruise)
// Kernel: JUNO_MERGED_RECNAV / similar
const JUNO: MissionConfig = {
  key: 'jupiter',
  name: 'Juno Mission',
  spacecraft: 'Juno orbiter',
  centerId: "'@-61'",
  startTime: "'2011-08-05 18:00'",
  stopTime:  "'2016-07-04'",
  cruiseDays: Math.round(
    (Date.parse('2016-07-04') - Date.parse('2011-08-05')) / 86_400_000,
  ),
  targets: [
    { name: 'Mercury', command: '199' },
    { name: 'Venus',   command: '299' },
    { name: 'Earth',   command: '399' },
    { name: 'Mars',    command: '499' },
    { name: 'Jupiter', command: '599' },
    { name: 'Saturn',  command: '699' },
    { name: 'Uranus',  command: '799' },
  ],
};

export const MISSIONS: Record<string, MissionConfig> = {
  mars:    MARS2020,
  moon:    ARTEMIS1,
  jupiter: JUNO,
};

// ── Backwards-compat re-exports (used by the route for the /meta endpoint) ──

export const MISSION_START    = MARS2020.startTime.replace(/'/g, '').slice(0, 10);
export const MISSION_LANDING  = MARS2020.stopTime.replace(/'/g, '');
export const MISSION_CRUISE_DAYS = MARS2020.cruiseDays;

// ── Parsing ───────────────────────────────────────────────────────────────

export interface MissionDayObservation {
  date: string;       // YYYY-MM-DD
  target: string;
  magnitude: number;
  distanceAu: number;
  distanceKm: number;
  approaching: boolean;
}

const MONTH_MAP: Record<string, string> = {
  Jan: '01', Feb: '02', Mar: '03', Apr: '04', May: '05', Jun: '06',
  Jul: '07', Aug: '08', Sep: '09', Oct: '10', Nov: '11', Dec: '12',
};

const AU_TO_KM = 149_597_870.7;

/**
 * Parses Horizons observer-table rows (QUANTITIES='1,9,20'):
 *   YYYY-Mon-DD HH:MM  RA-H RA-M RA-S  DEC-D DEC-M DEC-S  APmag  S-brt  delta  deldot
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

    rows.push({
      date: `${year}-${month}-${day}`,
      target,
      magnitude: Number(apmagStr),
      distanceAu: Number(deltaStr),
      distanceKm: Number(deltaStr) * AU_TO_KM,
      approaching: Number(deldotStr) < 0,
    });
  }
  return rows;
}

// ── Fetching ──────────────────────────────────────────────────────────────

async function fetchTargetSeries(
  mission: MissionConfig,
  target: { name: string; command: string },
): Promise<MissionDayObservation[]> {
  const params = {
    format:     'text',
    COMMAND:    `'${target.command}'`,
    OBJ_DATA:   "'NO'",
    MAKE_EPHEM: "'YES'",
    TABLE_TYPE: "'OBSERVER'",
    CENTER:     mission.centerId,
    START_TIME: mission.startTime,
    STOP_TIME:  mission.stopTime,
    STEP_SIZE:  "'1d'",
    QUANTITIES: "'1,9,20'",
  };

  const response = await axios.get<string>(HORIZONS_URL, { params, responseType: 'text' });
  return parseMissionRows(response.data, target.name);
}

async function fetchWithRetry(
  mission: MissionConfig,
  target: { name: string; command: string },
  retriesLeft = 1,
): Promise<MissionDayObservation[]> {
  try {
    return await fetchTargetSeries(mission, target);
  } catch (err) {
    const status = axios.isAxiosError(err) ? err.response?.status : undefined;
    if (retriesLeft > 0 && status === 503) {
      await new Promise((r) => setTimeout(r, 1000));
      return fetchWithRetry(mission, target, retriesLeft - 1);
    }
    throw err;
  }
}

export async function fetchMissionSeries(
  mission: MissionConfig,
): Promise<Record<string, MissionDayObservation[]>> {
  const byTarget: Record<string, MissionDayObservation[]> = {};
  const batchSize = 3;
  const pauseMs   = 500;

  for (let i = 0; i < mission.targets.length; i += batchSize) {
    const batch = mission.targets.slice(i, i + batchSize);
    const results = await Promise.allSettled(
      batch.map((t) => fetchWithRetry(mission, t)),
    );

    for (const [j, result] of results.entries()) {
      const target = batch[j];
      if (result.status === 'fulfilled') {
        if (result.value.length === 0) {
          console.warn(
            `[RealMission:${mission.key}] ${target.name}: 0 rows parsed — ` +
            `check parseMissionRows() against the Horizons response format.`,
          );
        }
        byTarget[target.name] = result.value;
      } else {
        const reason = result.reason;
        const status = axios.isAxiosError(reason) ? reason.response?.status : undefined;
        const message = reason instanceof Error ? reason.message : String(reason);
        console.error(
          `[RealMission:${mission.key}] Failed to fetch ${target.name}: ` +
          `status=${status ?? 'n/a'} — ${message}`,
        );
        byTarget[target.name] = [];
      }
    }

    if (i + batchSize < mission.targets.length) {
      await new Promise((r) => setTimeout(r, pauseMs));
    }
  }

  return byTarget;
}

// ── Legacy wrapper kept for backwards compat (route still uses it for /meta) ─

/** @deprecated Use fetchMissionSeries(MISSIONS.mars) instead */
export async function fetchRealMissionSeries(): Promise<Record<string, MissionDayObservation[]>> {
  return fetchMissionSeries(MARS2020);
}
