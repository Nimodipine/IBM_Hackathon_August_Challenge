import { useEffect, useState } from 'react';

interface MissionMeta {
  missionStart: string;
  missionLanding: string;
  cruiseDays: number;
}

interface DayObservation {
  date: string;
  target: string;
  magnitude: number;
  distanceAu: number;
  distanceKm: number;
  approaching: boolean;
}

interface DayResponse {
  day: number;
  date: string;
  observations: Record<string, DayObservation | null>;
}

const SERVER_URL = 'http://localhost:3001';

// Naked-eye threshold — lower magnitude numbers are brighter. ~4 is a
// reasonable "reliably visible without a telescope" cutoff.
const NAKED_EYE_MAGNITUDE_LIMIT = 4;

function visibilityLabel(magnitude: number): string {
  if (magnitude <= NAKED_EYE_MAGNITUDE_LIMIT) return 'visible to the naked eye';
  if (magnitude <= 15) return 'visible only with a telescope';
  return 'too faint to observe from here';
}

export default function RealMissionLog() {
  const [meta, setMeta] = useState<MissionMeta | null>(null);
  const [day, setDay] = useState(1);
  const [dayData, setDayData] = useState<DayResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`${SERVER_URL}/api/real-mission/meta`)
      .then((r) => r.json())
      .then(setMeta)
      .catch(() => setError('Failed to load mission info'));
  }, []);

  useEffect(() => {
    if (!meta) return;
    setLoading(true);
    setError(null);
    fetch(`${SERVER_URL}/api/real-mission/day/${day}`)
      .then((r) => {
        if (!r.ok) throw new Error(`status ${r.status}`);
        return r.json();
      })
      .then((data) => setDayData(data))
      .catch(() => setError('Failed to load this day — Horizons may be temporarily unavailable.'))
      .finally(() => setLoading(false));
  }, [day, meta]);

  if (!meta) {
    return <div style={styles.wrapper}><p style={styles.muted}>Loading mission info…</p></div>;
  }

  return (
    <div style={styles.wrapper}>
      <div style={styles.header}>
        <h2 style={styles.title}>Real Mission: Mars 2020's Actual Journey</h2>
        <p style={styles.subtitle}>
          This isn't a simulation — it's NASA's own archived trajectory data for the real
          Perseverance cruise stage (spacecraft ID -168), from launch on {meta.missionStart} to
          landing on {meta.missionLanding} ({meta.cruiseDays} days). Every number below is what
          that actual spacecraft's instruments would have seen, computed from NASA JPL's Horizons
          system.
        </p>
      </div>

      <div style={styles.sliderRow}>
        <label style={styles.sliderLabel}>
          Cruise Day <strong>{day}</strong> of {meta.cruiseDays}
          {dayData && <span style={styles.dateHint}> ({dayData.date})</span>}
        </label>
        <input
          type="range"
          min={1}
          max={meta.cruiseDays}
          step={1}
          value={day}
          onChange={(e) => setDay(Number(e.target.value))}
          style={styles.slider}
        />
      </div>

      {loading && <p style={styles.muted}>Loading…</p>}
      {error && <p style={styles.error}>{error}</p>}

      {dayData && !loading && (
        <div style={styles.cardGrid}>
          {Object.entries(dayData.observations).map(([target, obs]) => (
            <div key={target} style={styles.card}>
              <p style={styles.cardTitle}>{target}</p>
              {obs ? (
                <>
                  <p style={styles.cardLine}>
                    Magnitude {obs.magnitude.toFixed(2)} — {visibilityLabel(obs.magnitude)}
                  </p>
                  <p style={styles.cardLine}>
                    Distance: {(obs.distanceKm / 1_000_000).toFixed(1)} million km
                    ({obs.distanceAu.toFixed(3)} AU)
                  </p>
                  <p style={styles.cardLine}>
                    {obs.approaching ? 'Getting closer' : 'Moving farther away'} on this day
                  </p>
                </>
              ) : (
                <p style={styles.muted}>No data for this day.</p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  wrapper: { display: 'flex', flexDirection: 'column', gap: 16 },
  header: { display: 'flex', flexDirection: 'column', gap: 6 },
  title: { margin: 0, fontSize: 20, color: '#e6edf3' },
  subtitle: { margin: 0, fontSize: 13, color: '#8b949e', lineHeight: 1.6, maxWidth: 640 },
  sliderRow: { display: 'flex', alignItems: 'center', gap: 12 },
  sliderLabel: { fontSize: 14, color: '#e6edf3', minWidth: 220, flexShrink: 0 },
  dateHint: { color: '#8b949e', fontSize: 12 },
  slider: { flex: 1 },
  muted: { fontSize: 13, color: '#64748b', fontStyle: 'italic' },
  error: { fontSize: 13, color: '#f0997b' },
  cardGrid: { display: 'flex', gap: 16, flexWrap: 'wrap' },
  card: {
    flex: '1 1 240px',
    background: '#0d1b2a',
    border: '1px solid #1e3a5f',
    borderRadius: 8,
    padding: '14px 18px',
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
  },
  cardTitle: { margin: 0, fontSize: 15, fontWeight: 600, color: '#38bdf8' },
  cardLine: { margin: 0, fontSize: 13, color: '#cbd5e1' },
};
