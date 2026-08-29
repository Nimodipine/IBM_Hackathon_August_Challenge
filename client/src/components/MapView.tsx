import { useMemo, useState } from 'react';
import type { SpaceEvent } from '@shared/types';
import { useSpaceStore } from '../store/useSpaceStore';
import { CATEGORY_META } from '../constants/categories';
import DayLog from './DayLog';

const CX = 220;
const CY = 220;
const SUN_R = 14;
const SHIP_SCALE = 2.5;

// Narrative cutoff: aurora is an Earth-magnetosphere/atmosphere phenomenon.
export const AURORA_RELEVANT_DAYS = 20;

export type Destination = 'Mars' | 'Jupiter' | 'Moon';

// Journey duration estimates (in days) — now matching real mission data
export const DESTINATION_INFO: Record<Destination, {
  label: string;
  journeyDays: number;
  distanceKm: string;
  description: string;
  highlights: string[];
  color: string;
}> = {
  Moon: {
    label: 'The Moon',
    journeyDays: 25,
    distanceKm: '~384,400 km',
    description: 'Earth\'s natural satellite — the only extraterrestrial body ever visited by humans. Real Artemis I mission data: 25 days, including lunar flybys and orbit.',
    highlights: ['Low gravity (1/6 of Earth)', 'Extreme temperature swings', 'Stunning earthrise views', 'Historic Apollo landing sites'],
    color: '#c7cbd1',
  },
  Mars: {
    label: 'Mars',
    journeyDays: 203,
    distanceKm: '~225 million km (avg)',
    description: 'The Red Planet — humanity\'s next frontier. Real Mars 2020 mission data: a 203-day cruise from Earth to Mars.',
    highlights: ['Olympus Mons, tallest volcano', 'Valles Marineris canyon system', '38% of Earth\'s gravity', 'Two tiny moons: Phobos & Deimos'],
    color: '#e08a5c',
  },
  Jupiter: {
    label: 'Jupiter',
    journeyDays: 1795,
    distanceKm: '~628 million km (avg)',
    description: 'The Solar System\'s giant. Real Juno mission data: a 1,795-day (~5-year) cruise to Jupiter orbit insertion.',
    highlights: ['Great Red Spot storm', 'Europa\'s subsurface ocean', '95 known moons', 'Radiation belts 20,000× Earth'],
    color: '#e8d8b0',
  },
};

const ORBITS: Record<string, { px: number; auPeriodDays: number }> = {
  Mercury: { px: 35, auPeriodDays: 88 },
  Venus: { px: 60, auPeriodDays: 225 },
  Earth: { px: 90, auPeriodDays: 365 },
  Mars: { px: 120, auPeriodDays: 687 },
  Jupiter: { px: 155, auPeriodDays: 4333 },
  Saturn: { px: 175, auPeriodDays: 10759 },
  Uranus: { px: 188, auPeriodDays: 30687 },
  Neptune: { px: 198, auPeriodDays: 60190 },
};

const MOON_ORBIT_PX = 93; // just slightly outside Earth orbit ring for Moon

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

const DESTINATION_ORBIT: Record<Destination, number> = {
  Moon: MOON_ORBIT_PX,
  Mars: ORBITS.Mars.px,
  Jupiter: ORBITS.Jupiter.px,
};

const REAL_MISSION_DAYS: Record<Destination, number> = {
  Moon: 25,      // Artemis I full round trip (launch to splashdown)
  Mars: 203,     // Mars 2020 cruise
  Jupiter: 1795, // Juno cruise
};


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

interface MapViewProps {
  destination: Destination;
}

export default function MapView({ destination }: MapViewProps) {
  const { filteredEvents, dateRange, setSelectedEvent } = useSpaceStore();
  const destInfo = DESTINATION_INFO[destination];

  const totalDays = REAL_MISSION_DAYS[destination];
  const [day, setDay] = useState(1);
  const selectedDate = useMemo(() => addDays(dateRange.start, day - 1), [dateRange.start, day]);

  const eventsToday = useMemo(
    () => filteredEvents.filter((e) => e.startDate === selectedDate),
    [filteredEvents, selectedDate],
  );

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

  const destOrbitPx = DESTINATION_ORBIT[destination];
  const progress = Math.min(day / totalDays, 1);

  // Ship travels from Earth orbit to destination orbit
  const shipRadius = ORBITS.Earth.px + (destOrbitPx - ORBITS.Earth.px) * progress;
  const shipAngleDeg = progress * 70;
  const shipPos = {
    x: CX + shipRadius * Math.cos((shipAngleDeg * Math.PI) / 180),
    y: CY + shipRadius * Math.sin((shipAngleDeg * Math.PI) / 180),
  };
  const shipRotation = shipAngleDeg + 90;

  const trailPoints: { x: number; y: number }[] = [];
  const trailStep = Math.max(1, Math.floor(totalDays / 60));
  for (let d = 1; d <= day; d += trailStep) {
    const p = Math.min(d / totalDays, 1);
    const r = ORBITS.Earth.px + (destOrbitPx - ORBITS.Earth.px) * p;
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

      {/* ── Unified destination + mission card ──────────────────── */}
      <div style={{ ...styles.journeyCard, borderColor: `${destInfo.color}33` }}>
        {/* Top row: destination facts */}
        <div style={styles.journeyTop}>
          <div style={styles.journeyLeft}>
            <div style={styles.journeyTitleRow}>
              <span style={{ ...styles.destBadge, borderColor: destInfo.color, color: destInfo.color }}>
                {destInfo.label}
              </span>
              <span style={styles.journeyStat}>
                Est. journey: <strong style={{ color: destInfo.color }}>{destInfo.journeyDays} days</strong>
              </span>
              <span style={styles.journeyStat}>
                Distance: <strong style={{ color: '#e6edf3' }}>{destInfo.distanceKm}</strong>
              </span>
            </div>
            <p style={styles.journeyDesc}>{destInfo.description}</p>
            <div style={styles.highlightRow}>
              {destInfo.highlights.map((h) => (
                <span key={h} style={styles.highlightChip}>{h}</span>
              ))}
            </div>
          </div>
        </div>

        {/* Divider */}
        <div style={{ ...styles.divider, borderColor: `${destInfo.color}22` }} />

        {/* Bottom: NASA/JPL Horizons real-mission observations */}
        <DayLog journeyDay={day} destination={destination} />
      </div>

      <div style={styles.body}>
        <svg viewBox="0 0 440 440" style={styles.svg} role="img" aria-label={`Solar system map for day ${day} heading to ${destination}`}>
          <defs>
            {Object.entries(PLANET_LOOK).map(([name, look]) => (
              <radialGradient key={name} id={`grad-${name}`} cx="35%" cy="35%" r="70%">
                <stop offset="0%" stopColor={look.lit} />
                <stop offset="100%" stopColor={look.base} />
              </radialGradient>
            ))}
            <radialGradient id="grad-Moon" cx="35%" cy="35%" r="70%">
              <stop offset="0%" stopColor="#e8eaed" />
              <stop offset="100%" stopColor="#9aa0a6" />
            </radialGradient>
          </defs>

          {Object.values(ORBITS).map((o) => (
            <circle key={o.px} cx={CX} cy={CY} r={o.px} fill="none" stroke="#2a3350" strokeWidth={1} />
          ))}
          <circle cx={CX} cy={CY} r={SUN_R} fill="#f5a623" />

          {/* Earth */}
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

          {/* Moon — shown when destination is Moon */}
          {destination === 'Moon' && (
            <circle
              cx={CX + MOON_ORBIT_PX}
              cy={CY}
              r={5}
              fill="url(#grad-Moon)"
              stroke="#0d1117"
              strokeWidth={1}
            >
              <title>Moon (destination)</title>
            </circle>
          )}

          {/* Destination highlight ring */}
          <circle
            cx={CX}
            cy={CY}
            r={destOrbitPx}
            fill="none"
            stroke={destInfo.color}
            strokeWidth={destination === 'Moon' ? 1.5 : 2}
            strokeDasharray="6,4"
            opacity={0.5}
          />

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
          <p style={styles.sidebarHeader}>Events Today</p>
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
  journeyCard: {
    background: 'rgba(13, 27, 42, 0.88)',
    border: '1px solid',
    borderRadius: 14,
    padding: '18px 22px',
    display: 'flex',
    flexDirection: 'column',
    gap: 14,
    backdropFilter: 'blur(8px)',
  },
  journeyTop: { display: 'flex', flexDirection: 'column', gap: 10 },
  journeyLeft: { display: 'flex', flexDirection: 'column', gap: 8 },
  journeyTitleRow: { display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' },
  destBadge: {
    fontSize: 12,
    fontWeight: 700,
    padding: '3px 13px',
    borderRadius: 999,
    border: '1px solid',
    letterSpacing: '0.07em',
    textTransform: 'uppercase',
    flexShrink: 0,
  },
  journeyStat: { fontSize: 13, color: '#8b949e' },
  journeyDesc: { margin: 0, fontSize: 13, color: '#a9b8ae', lineHeight: 1.6 },
  highlightRow: { display: 'flex', gap: 7, flexWrap: 'wrap' },
  highlightChip: {
    fontSize: 11.5,
    color: '#8b949e',
    background: 'rgba(255,255,255,0.05)',
    border: '1px solid rgba(255,255,255,0.1)',
    borderRadius: 6,
    padding: '3px 10px',
  },
  divider: {
    borderTop: '1px solid',
    margin: '0 -4px',
  },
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