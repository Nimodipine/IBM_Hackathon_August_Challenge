import type { SpaceEvent } from '@shared/types';
import { fetchDonkiEvents } from './donki';
import { fetchNeowsEvents } from './neows';
import { fetchHorizonsEvents } from './horizons';

export { fetchDonkiEvents } from './donki';
export { fetchNeowsEvents } from './neows';
export { fetchHorizonsEvents } from './horizons';

export async function fetchAllEvents(
  startDate: string,
  endDate: string,
): Promise<SpaceEvent[]> {
  const [donki, neows, horizons] = await Promise.allSettled([
    fetchDonkiEvents({ startDate, endDate }),
    fetchNeowsEvents({ startDate, endDate }),
    fetchHorizonsEvents({ startDate, endDate }),
  ]);

  const events: SpaceEvent[] = [];

  if (donki.status === 'fulfilled') events.push(...donki.value);
  else console.error('[Adapters] DONKI adapter failed:', donki.reason);

  if (neows.status === 'fulfilled') events.push(...neows.value);
  else console.error('[Adapters] NeoWs adapter failed:', neows.reason);

  if (horizons.status === 'fulfilled') events.push(...horizons.value);
  else console.error('[Adapters] Horizons adapter failed:', horizons.reason);

  return events;
}
