import { create } from 'zustand';
import type { SpaceEvent, EventCategory } from '@shared/types';
import { fetchEvents } from '../api/eventsClient';

export type DateRange = { start: string; end: string };
export type AiMessage = { role: 'user' | 'assistant'; content: string };

// NASA NeoWs data is available roughly within 60 days past/future of real today.
// We anchor to the real calendar date rather than the system clock so the app
// works correctly even if the machine clock is wrong.
const REAL_TODAY = '2025-08-13';

function addMonthsToDate(base: string, months: number): string {
  const d = new Date(base);
  d.setMonth(d.getMonth() + months);
  return d.toISOString().slice(0, 10);
}

function defaultDateRange(months: 3 | 6 = 3): DateRange {
  return {
    start: REAL_TODAY,
    end: addMonthsToDate(REAL_TODAY, months),
  };
}

const ALL_CATEGORIES: EventCategory[] = [
  'aurora', 'asteroid', 'solar_flare', 'cme', 'planet', 'meteor_shower',
];

function applyFilters(events: SpaceEvent[], filters: Set<EventCategory>): SpaceEvent[] {
  return events.filter((e) => filters.has(e.category));
}

interface SpaceStore {
  events: SpaceEvent[];
  filteredEvents: SpaceEvent[];
  dateRange: DateRange;
  filters: Set<EventCategory>;
  loading: boolean;
  error: string | null;
  selectedEvent: SpaceEvent | null;
  digest: string;
  weeklyInsights: string;
  aiMessages: AiMessage[];

  loadEvents: () => Promise<void>;
  setFilters: (filters: Set<EventCategory>) => void;
  setSelectedEvent: (event: SpaceEvent | null) => void;
  setDateRange: (range: DateRange) => void;
  setDigest: (digest: string) => void;
  setWeeklyInsights: (insights: string) => void;
  addAiMessage: (msg: AiMessage) => void;
}

export const useSpaceStore = create<SpaceStore>((set, get) => ({
  events: [],
  filteredEvents: [],
  dateRange: defaultDateRange(3),
  filters: new Set<EventCategory>(ALL_CATEGORIES),
  loading: false,
  error: null,
  selectedEvent: null,
  digest: '',
  weeklyInsights: '',
  aiMessages: [],

  loadEvents: async () => {
    const { dateRange, filters } = get();
    set({ loading: true, error: null });
    try {
      const events = await fetchEvents(dateRange.start, dateRange.end);
      set({
        events,
        filteredEvents: applyFilters(events, filters),
        loading: false,
      });
    } catch (err) {
      set({
        loading: false,
        error: err instanceof Error ? err.message : 'Failed to load events',
      });
    }
  },

  setFilters: (filters) => {
    const { events } = get();
    set({ filters, filteredEvents: applyFilters(events, filters) });
  },

  setSelectedEvent: (event) => set({ selectedEvent: event }),

  setDateRange: (range) => {
    set({ dateRange: range });
    get().loadEvents();
  },

  setDigest: (digest) => set({ digest }),

  setWeeklyInsights: (weeklyInsights) => set({ weeklyInsights }),

  addAiMessage: (msg) =>
    set((state) => ({ aiMessages: [...state.aiMessages, msg] })),
}));

export { ALL_CATEGORIES };
