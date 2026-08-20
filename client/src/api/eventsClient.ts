import type { SpaceEvent } from '@shared/types';

export async function fetchEvents(start: string, end: string): Promise<SpaceEvent[]> {
  const url = `http://localhost:3001/api/events?start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`;
  const res = await fetch(url);
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Failed to fetch events: ${res.status} ${body}`);
  }
  return res.json() as Promise<SpaceEvent[]>;
}
