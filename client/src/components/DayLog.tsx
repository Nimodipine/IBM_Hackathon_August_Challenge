import { useEffect, useState } from 'react';

interface DayLogProps {
    journeyDay: number;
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
const MISSION_CRUISE_DAYS = 203;

const NAKED_EYE_MAGNITUDE_LIMIT = 4;

function visibilityLabel(magnitude: number): string {
    if (magnitude <= NAKED_EYE_MAGNITUDE_LIMIT) return 'visible to the naked eye';
    if (magnitude <= 15) return 'visible only with a telescope';
    return 'too faint to observe';
}

export default function DayLog({ journeyDay }: DayLogProps) {
    const [data, setData] = useState<DayResponse | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const missionDay = Math.min(Math.max(journeyDay, 1), MISSION_CRUISE_DAYS);
        setLoading(true);
        setError(null);
        fetch(`${SERVER_URL}/api/real-mission/day/${missionDay}`)
            .then((r) => {
                if (!r.ok) throw new Error(`status ${r.status}`);
                return r.json();
            })
            .then(setData)
            .catch(() => setError('Could not load real mission data for this day.'))
            .finally(() => setLoading(false));
    }, [journeyDay]);

    return (
        <div style={styles.card}>
            <p style={styles.header}>Day {journeyDay} of your trip</p>
            <p style={styles.subtitle}>
                Here's what you'd see — based on real data from what the actual Mars 2020 spacecraft
                saw on its own Day {data ? data.day : journeyDay}
                {data && <> (real mission date: {data.date})</>}, computed from NASA JPL's Horizons
                system using the mission's own archived trajectory — not a simulation.
            </p>

            {loading && <p style={styles.muted}>Loading…</p>}
            {error && <p style={styles.error}>{error}</p>}

            {data && !loading && (
                <div style={styles.grid}>
                    {Object.entries(data.observations).map(([target, obs]) => (
                        <div key={target} style={styles.section}>
                            <p style={styles.label}>{target}</p>
                            {obs ? (
                                <>
                                    <p style={styles.value}>
                                        Magnitude {obs.magnitude.toFixed(2)} — {visibilityLabel(obs.magnitude)}
                                    </p>
                                    <p style={styles.value}>
                                        {(obs.distanceKm / 1_000_000).toFixed(1)} million km away
                                        ({obs.distanceAu.toFixed(3)} AU)
                                    </p>
                                    <p style={styles.muted}>
                                        {obs.approaching ? 'Getting closer' : 'Moving farther away'} that day
                                    </p>
                                </>
                            ) : (
                                <p style={styles.muted}>No reading recorded for this day.</p>
                            )}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

const styles: Record<string, React.CSSProperties> = {
    card: {
        background: 'rgba(38, 46, 42, 0.72)',
        border: '1px solid rgba(150, 190, 165, 0.25)',
        borderRadius: 12,
        padding: '18px 22px',
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
        backdropFilter: 'blur(6px)',
        boxShadow: '0 1px 3px rgba(0,0,0,0.2)',
    },
    header: { margin: 0, fontSize: 16, fontWeight: 700, color: '#e8f0ea' },
    subtitle: { margin: 0, fontSize: 12.5, color: '#a9b8ae', lineHeight: 1.6 },
    grid: {
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
        gap: '14px 20px',
        marginTop: 6,
    },
    section: {
        display: 'flex',
        flexDirection: 'column',
        gap: 3,
        padding: '10px 12px',
        background: 'rgba(60, 72, 65, 0.55)',
        border: '1px solid rgba(150, 190, 165, 0.18)',
        borderRadius: 8,
    },
    label: { margin: 0, fontSize: 13, fontWeight: 700, color: '#8fd6ac' },
    value: { margin: 0, fontSize: 12.5, color: '#d3ddd6' },
    muted: { margin: 0, fontSize: 12.5, color: '#828f88', fontStyle: 'italic' },
    error: { margin: 0, fontSize: 13, color: '#e08a76' },
};