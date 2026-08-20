import { useMemo, useState } from 'react';
import type { SpaceEvent, EventCategory } from '@shared/types';
import { useSpaceStore } from '../store/useSpaceStore';
import { CATEGORY_META } from '../constants/categories';
import DayLog from './DayLog';

const CX = 220;
const CY = 220;
const SUN_R = 14;
const SHIP_SCALE = 2.5;

// Narrative cutoff: aurora is an Earth-magnetosphere/atmosphere phenomenon.
// Once the journey is this many days in, "is aurora visible" stops being a
// sensible question, so DayLog stops mentioning it past this point (the
// real DONKI data itself isn't filtered — this only affects the narrative).
export const AURORA_RELEVANT_DAYS = 20;

const ORBITS: Record<string, { px: number; auPeriodDays: number }> = {
  Mercury: { px: 35, auPeriodDays: 88 },
  Venus: { px: 60, auPeriodDays: 225 },
  Earth: { px: 90, auPeriodDays: 365 },
  Mars: { px: 120, auPeriodDays: 687 },
  Jupiter: { px: 150, auPeriodDays: 4333 },
  Saturn: { px: 170, auPeriodDays: 10759 },
  Uranus: { px: 185, auPeriodDays: 30687 },
  Neptune: { px: 195, auPeriodDays: 60190 },
};

const PLANET_LOOK: Record<string, { base: string; lit: string; radius: number; ring?: boolean }> = {
  Mercury: { base: '#8b8f96', lit: '#c7cbd1', radius: 7 },
  Venus: { base: '#c9a66b', lit: '#f0dfb8', radius: 9 },
  Earth: { base: '#2f6fb0', lit: '#7fc4e8', radius: 9 },
  Mars: { base: '#b1451f', lit: '#e08a5c', radius: 7.5 },
  Jupiter: { base: '#b89a6b', lit: '#e8d8b0', radius: 12.5 },
  Saturn: { base: '#cbb27a', lit: '#f0e2b8', radius: 11, ring: true },
  Uranus: { base: '#7fd3d8', lit: '#c9f0f0', radius: 9.5 },
  Neptune: { base: '#3a52a3', lit: '#7d94d6', radius: 9.5 },
};

const PLOTTABLE_CATEGORIES: EventCategory[] = ['planet', 'asteroid'];

function daysBetween(a: string, b: string): number {
  return Math.round((new Date(b).getTime() - new Date(a).getTime()) / 86_400_000);
}

function addDays(iso: string, days: number): string {
  const d = new Date(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function bodyNameFromTitle(title: string): string | null {
  for (const name of Object.keys(ORBITS)) {
    if (title.includes(name)) return name;
  }
  return null;
}

function angleFromEvent(event: SpaceEvent): number | null {
  if (!event.coordinates) return null;
  return (event.coordinates.ra * Math.PI) / 180;
}

export default function MapView() {
  const { filteredEvents, dateRange, setSelectedEvent } = useSpaceStore();

  const totalDays = Math.max(1, daysBetween(dateRange.start, dateRange.end));
  const [day, setDay] = useState(1); // 1-indexed journey day
  const selectedDate = useMemo(() => addDays(dateRange.start, day - 1), [dateRange.start, day]);

  // Events that fall on exactly this calendar day (asteroids, flares, CMEs,
  // aurora are all single-day-resolution already, so exact match is correct).
  const eventsToday = useMemo(
    () => filteredEvents.filter((e) => e.startDate === selectedDate),
    [filteredEvents, selectedDate],
  );

  // FIX: planet positions are only computed WEEKLY by horizons.ts
  // (STEP_SIZE='7d'), so most individual days have no exact-match planet
  // event. Rather than showing an empty map on 6 out of 7 days, carry
  // forward the most recent real weekly position for each planet — this
  // is labeled in the UI as "last computed position," not invented daily
  // data.
  const planetEvents = useMemo(
    () => filteredEvents.filter((e) => e.category === 'planet' && e.startDate <= selectedDate),
    [filteredEvents, selectedDate],
  );
  const latestPlanetPositions = useMemo(() => {
    const latest = new Map<string, SpaceEvent>();
    for (const event of planetEvents) {
      const name = bodyNameFromTitle(event.title);
      if (!name) continue;
      const existing = latest.get(name);
      if (!existing || event.startDate > existing.startDate) {
        latest.set(name, event);
      }
    }
    return latest;
  }, [planetEvents]);

  const asteroidsToday = eventsToday.filter((e) => e.category === 'asteroid');

  const progress = Math.min(day / totalDays, 1);
  const shipRadius = ORBITS.Earth.px + (ORBITS.Mars.px - ORBITS.Earth.px) * progress;
  const shipAngleDeg = progress * 70;
  const shipPos = {
    x: CX + shipRadius * Math.cos((shipAngleDeg * Math.PI) / 180),
    y: CY + shipRadius * Math.sin((shipAngleDeg * Math.PI) / 180),
  };
  const shipRotation = shipAngleDeg + 90;

  const trailPoints: { x: number; y: number }[] = [];
  const trailStep = Math.max(1, Math.floor(totalDays / 60)); // cap trail point count for very long journeys
  for (let d = 1; d <= day; d += trailStep) {
    const p = Math.min(d / totalDays, 1);
    const r = ORBITS.Earth.px + (ORBITS.Mars.px - ORBITS.Earth.px) * p;
    const a = p * 70;
    trailPoints.push({
      x: CX + r * Math.cos((a * Math.PI) / 180),
      y: CY + r * Math.sin((a * Math.PI) / 180),
    });
  }
  const trailPath = trailPoints.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

  return (
    <div style={styles.wrapper}>
      <div style={styles.sliderRow}>
        <label style={styles.sliderLabel}>
          Day <strong>{day}</strong> of {totalDays}
          <span style={styles.dateHint}> ({selectedDate})</span>
        </label>
        <input
          type="range"
          min={1}
          max={totalDays}
          step={1}
          value={day}
          onChange={(e) => setDay(Number(e.target.value))}
          style={styles.slider}
        />
      </div>

      <DayLog journeyDay={day} />

      <div style={styles.body}>
        <svg viewBox="0 0 440 440" style={styles.svg} role="img" aria-label={`Solar system map for day ${day}`}>
          <defs>
            {Object.entries(PLANET_LOOK).map(([name, look]) => (
              <radialGradient key={name} id={`grad-${name}`} cx="35%" cy="35%" r="70%">
                <stop offset="0%" stopColor={look.lit} />
                <stop offset="100%" stopColor={look.base} />
              </radialGradient>
            ))}
          </defs>

          {Object.values(ORBITS).map((o) => (
            <circle key={o.px} cx={CX} cy={CY} r={o.px} fill="none" stroke="#2a3350" strokeWidth={1} />
          ))}
          <circle cx={CX} cy={CY} r={SUN_R} fill="#f5a623" />

          {/* Earth — drawn statically; Horizons queries are geocentric, so
              Earth's own position relative to itself isn't meaningful data. */}
          <circle
            cx={CX + ORBITS.Earth.px}
            cy={CY}
            r={PLANET_LOOK.Earth.radius}
            fill="url(#grad-Earth)"
            stroke="#0d1117"
            strokeWidth={1}
          >
            <title>Earth</title>
          </circle>

          {Array.from(latestPlanetPositions.entries()).map(([name, event]) => {
            const angle = angleFromEvent(event);
            const orbit = ORBITS[name];
            const look = PLANET_LOOK[name];
            if (angle === null || !orbit || !look) return null;
            const x = CX + orbit.px * Math.cos(angle);
            const y = CY + orbit.px * Math.sin(angle);
            return (
              <g key={name} style={{ cursor: 'pointer' }} onClick={() => setSelectedEvent(event)}>
                {look.ring && (
                  <ellipse
                    cx={x}
                    cy={y}
                    rx={look.radius * 1.9}
                    ry={look.radius * 0.55}
                    fill="none"
                    stroke={look.lit}
                    strokeWidth={1.5}
                    opacity={0.8}
                    transform={`rotate(-20 ${x} ${y})`}
                  />
                )}
                <circle cx={x} cy={y} r={look.radius} fill={`url(#grad-${name})`} stroke="#0d1117" strokeWidth={1}>
                  <title>{`${name} — last computed position: ${event.startDate}`}</title>
                </circle>
              </g>
            );
          })}

          {asteroidsToday.map((event) => {
            const meta = CATEGORY_META[event.category];
            // No real position data for asteroids (NeoWs gives distance/
            // velocity, not RA/Dec) — placed at a stable, deterministic
            // angle near Earth's orbit rather than a fabricated precise spot.
            let hash = 0;
            for (let i = 0; i < event.id.length; i++) hash = (hash * 31 + event.id.charCodeAt(i)) >>> 0;
            const angle = (hash % 360) * (Math.PI / 180);
            const r = ORBITS.Earth.px + 14;
            const x = CX + r * Math.cos(angle);
            const y = CY + r * Math.sin(angle);
            return (
              <circle
                key={event.id}
                cx={x}
                cy={y}
                r={3}
                fill={meta.color}
                stroke="#0d1117"
                strokeWidth={1}
                style={{ cursor: 'pointer' }}
                onClick={() => setSelectedEvent(event)}
              >
                <title>{`${event.title} — approximate placement near Earth's orbit`}</title>
              </circle>
            );
          })}

          {trailPoints.length > 1 && (
            <path d={trailPath} fill="none" stroke="#1D9E75" strokeWidth={1.5} strokeDasharray="3,2" />
          )}

          <g transform={`translate(${shipPos.x} ${shipPos.y}) rotate(${shipRotation}) scale(${SHIP_SCALE})`}>
            <path
              d="M0,-9 C2.2,-6 3,-1 2.6,4 L1.4,6.5 L1.4,3 L-1.4,3 L-1.4,6.5 L-2.6,4 C-3,-1 -2.2,-6 0,-9 Z"
              fill="#5AD1E6"
              stroke="#0d1117"
              strokeWidth={0.8}
            />
            <circle cx={0} cy={-3} r={1.1} fill="#0d1117" />
            <path d="M-1.4,4.5 L-3.4,7.5 L-1.4,6.5 Z" fill="#e24b4a" />
            <path d="M1.4,4.5 L3.4,7.5 L1.4,6.5 Z" fill="#e24b4a" />
          </g>
        </svg>

        <aside style={styles.sidebar}>
          <p style={styles.sidebarHeader}>Today</p>
          {eventsToday.length === 0 ? (
            <p style={styles.emptyText}>No events on this exact day.</p>
          ) : (
            <ul style={styles.eventList}>
              {eventsToday.map((event) => {
                const meta = CATEGORY_META[event.category];
                return (
                  <li key={event.id}>
                    <button style={styles.eventRow} onClick={() => setSelectedEvent(event)}>
                      <span style={{ ...styles.eventDot, background: meta.color }} />
                      <span style={styles.eventTitle}>{event.title}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  wrapper: { display: 'flex', flexDirection: 'column', gap: 16 },
  sliderRow: { display: 'flex', alignItems: 'center', gap: 12 },
  sliderLabel: { fontSize: 14, color: '#e6edf3', minWidth: 220, flexShrink: 0 },
  dateHint: { color: '#8b949e', fontSize: 12 },
  slider: { flex: 1 },
  body: { display: 'flex', gap: 16, flexWrap: 'wrap' },
  svg: { width: '100%', maxWidth: 480, aspectRatio: '1 / 1', flex: '2 1 380px', background: '#0d1117', borderRadius: 12 },
  sidebar: {
    flex: '1 1 180px',
    background: 'rgba(38, 46, 42, 0.72)',
    border: '1px solid rgba(150, 190, 165, 0.25)',
    borderRadius: 12,
    padding: '16px 18px',
    maxHeight: 360,
    overflowY: 'auto',
    backdropFilter: 'blur(6px)',
    boxShadow: '0 1px 3px rgba(0,0,0,0.2)',
  },
  sidebarHeader: { margin: '0 0 10px', fontSize: 14, fontWeight: 700, color: '#e8f0ea' },
  emptyText: { fontSize: 12.5, color: '#a9b8ae', fontStyle: 'italic', margin: 0 },
  eventList: { listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 4 },
  eventRow: { display: 'flex', alignItems: 'center', gap: 10, width: '100%', background: 'none', border: 'none', textAlign: 'left', padding: '7px 8px', cursor: 'pointer', borderRadius: 8 },
  eventDot: { width: 8, height: 8, borderRadius: '50%', flexShrink: 0 },
  eventTitle: { fontSize: 12.5, color: '#d3ddd6' },
};