import axios from 'axios';
import type { SpaceEvent, EventCategory } from '@shared/types';

const BASE_URL = 'https://api.nasa.gov/DONKI';
// Read lazily so dotenv.config() in index.ts runs first
const getApiKey = () => process.env.NASA_API_KEY ?? 'DEMO_KEY';

interface DateRange {
  startDate: string;
  endDate: string;
}

// --- Raw response shapes ---

interface RawGst {
  gstID: string;
  startTime: string;
  allKpIndex?: Array<{ kpIndex: number }>;
  linkedEvents?: Array<{ activityID: string }>;
}

interface RawFlr {
  flrID: string;
  beginTime: string;
  endTime?: string | null;
  classType?: string;
  peakTime?: string | null;
  sourceLocation?: string;
}

interface RawCme {
  activityID: string;
  startTime: string;
  note?: string;
  sourceLocation?: string;
}

// --- Severity helper ---

function kpToSeverity(kp: number): SpaceEvent['severity'] {
  if (kp >= 8) return 'high';
  if (kp >= 5) return 'medium';
  return 'low';
}

function flareClassToSeverity(cls: string | undefined): SpaceEvent['severity'] {
  if (!cls) return 'low';
  const c = cls.toUpperCase();
  if (c.startsWith('X')) return 'high';
  if (c.startsWith('M')) return 'medium';
  return 'low';
}

// --- Mapper functions ---

function mapGst(item: RawGst): SpaceEvent {
  const maxKp = item.allKpIndex?.reduce(
    (max, k) => (k.kpIndex > max ? k.kpIndex : max),
    0,
  ) ?? 0;
  const endDate = item.startTime; // GST events may last hours; use start as end fallback
  return {
    id: `gst-${item.gstID}`,
    title: `Geomagnetic Storm (Kp ${maxKp})`,
    category: 'aurora' as EventCategory,
    startDate: item.startTime,
    endDate,
    description: `Geomagnetic storm with peak Kp index of ${maxKp}. Aurora may be visible at high latitudes.`,
    sourceUrl: `https://kauai.ccmc.gsfc.nasa.gov/DONKI/view/GST/${item.gstID}`,
    severity: kpToSeverity(maxKp),
  };
}

function mapFlr(item: RawFlr): SpaceEvent {
  const end = item.endTime ?? item.peakTime ?? item.beginTime;
  return {
    id: `flr-${item.flrID}`,
    title: `Solar Flare${item.classType ? ` (Class ${item.classType})` : ''}`,
    category: 'solar_flare' as EventCategory,
    startDate: item.beginTime,
    endDate: end,
    description: `Solar flare${item.classType ? ` of class ${item.classType}` : ''} originating from ${item.sourceLocation ?? 'unknown location'}.`,
    sourceUrl: `https://kauai.ccmc.gsfc.nasa.gov/DONKI/view/FLR/${item.flrID}`,
    severity: flareClassToSeverity(item.classType),
  };
}

function mapCme(item: RawCme): SpaceEvent {
  return {
    id: `cme-${item.activityID}`,
    title: 'Coronal Mass Ejection',
    category: 'cme' as EventCategory,
    startDate: item.startTime,
    endDate: item.startTime,
    description: item.note?.trim() || `CME event detected at ${item.sourceLocation ?? 'unknown location'}.`,
    sourceUrl: `https://kauai.ccmc.gsfc.nasa.gov/DONKI/view/CME/${item.activityID}`,
  };
}

// --- Main adapter ---

export async function fetchDonkiEvents({ startDate, endDate }: DateRange): Promise<SpaceEvent[]> {
  const params = { startDate, endDate, api_key: getApiKey() };

  const [gstRes, flrRes, cmeRes] = await Promise.allSettled([
    axios.get<RawGst[]>(`${BASE_URL}/GST`, { params }),
    axios.get<RawFlr[]>(`${BASE_URL}/FLR`, { params }),
    axios.get<RawCme[]>(`${BASE_URL}/CME`, { params }),
  ]);

  const events: SpaceEvent[] = [];

  if (gstRes.status === 'fulfilled') events.push(...(gstRes.value.data ?? []).map(mapGst));
  else console.error('[DONKI] GST fetch failed:', gstRes.reason);

  if (flrRes.status === 'fulfilled') events.push(...(flrRes.value.data ?? []).map(mapFlr));
  else console.error('[DONKI] FLR fetch failed:', flrRes.reason);

  if (cmeRes.status === 'fulfilled') events.push(...(cmeRes.value.data ?? []).map(mapCme));
  else console.error('[DONKI] CME fetch failed:', cmeRes.reason);

  return events;
}
