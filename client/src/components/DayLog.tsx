import { useEffect, useState } from 'react';
import type { Destination } from './MapView';

interface DayLogProps {
    journeyDay: number;
    destination: Destination;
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

interface MissionInfo {
    key: string;
    name: string;
    spacecraft: string;
    startDate: string;
    stopDate: string;
    cruiseDays: number;
    targets: string[];
}

const SERVER_URL = 'http://localhost:3001';

// Maps each destination to the mission key the server understands
const DEST_TO_MISSION: Record<Destination, string> = {
    Mars:    'mars',
    Moon:    'moon',
    Jupiter: 'jupiter',
};

// How many cruise days each real mission had — used to clamp the slider
// so we never ask the API for a day beyond the real mission's end.
const MISSION_CRUISE_DAYS: Record<string, number> = {
    mars:    203,   // Mars 2020: 2020-07-30 → 2021-02-18
    moon:    25,    // Artemis I: 2022-11-16 → 2022-12-11
    jupiter: 1795,  // Juno:      2011-08-05 → 2016-07-04
};

const NAKED_EYE_MAGNITUDE_LIMIT = 4;

function visibilityLabel(magnitude: number): string {
    if (magnitude <= NAKED_EYE_MAGNITUDE_LIMIT) return 'visible to the naked eye';
    if (magnitude <= 15) return 'visible only with a telescope';
    return 'too faint to observe';
}

// Mission-specific intro copy shown below the card header
const MISSION_DESCRIPTION: Record<string, { missionName: string; detail: string }> = {
    mars: {
        missionName: 'Mars 2020 (Perseverance cruise stage, NAIF ID -168)',
        detail:
            'This is real "as seen from the spacecraft" data. The Perseverance rover launched ' +
            '30 Jul 2020 and landed on Mars 18 Feb 2021 (203-day cruise). Every number below ' +
            'is computed from NASA JPL\'s Horizons system using the mission\'s own archived ' +
            'trajectory (MARS2020_MERGED kernel) — not a simulation.',
    },
    moon: {
        missionName: 'Artemis I / Orion capsule (NAIF ID -55)',
        detail:
            'Artemis I was NASA\'s first uncrewed integrated test of the SLS rocket and Orion ' +
            'capsule. Launched 16 Nov 2022, it completed a Distant Retrograde Orbit of the Moon ' +
            'before splashing down 11 Dec 2022 (25 days 10 hours). Data is computed from ' +
            'NASA JPL\'s Horizons using the real Orion trajectory kernel.',
    },
    jupiter: {
        missionName: 'Juno spacecraft (NAIF ID -61)',
        detail:
            'Juno launched 5 Aug 2011 and arrived at Jupiter on 4 Jul 2016 — a ~5-year, ' +
            '1,795-day deep-space cruise. This is real "as seen from Juno" data computed from ' +
            'NASA JPL\'s Horizons using the confirmed Juno reconstructed-navigation kernel.',
    },
};

// Per-mission info cache so we only hit /info once per key
const missionInfoCache = new Map<string, MissionInfo>();

export default function DayLog({ journeyDay, destination }: DayLogProps) {
    const missionKey = DEST_TO_MISSION[destination];
    const maxDay = MISSION_CRUISE_DAYS[missionKey] ?? 203;

    const [missionInfo, setMissionInfo] = useState<MissionInfo | null>(
        missionInfoCache.get(missionKey) ?? null,
    );
    const [data, setData] = useState<DayResponse | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // Fetch mission metadata once per mission key
    useEffect(() => {
        if (missionInfoCache.has(missionKey)) {
            setMissionInfo(missionInfoCache.get(missionKey)!);
            return;
        }
        fetch(`${SERVER_URL}/api/real-mission/info?mission=${missionKey}`)
            .then((r) => r.json())
            .then((info: MissionInfo) => {
                missionInfoCache.set(missionKey, info);
                setMissionInfo(info);
            })
            .catch(() => {
                // Non-fatal — we fall back to the static descriptions
            });
    }, [missionKey]);

    // Clamp day to this mission's real cruise length, then fetch
    useEffect(() => {
        const missionDay = Math.min(Math.max(journeyDay, 1), maxDay);
        setLoading(true);
        setError(null);
        setData(null);
        fetch(`${SERVER_URL}/api/real-mission/day/${missionDay}?mission=${missionKey}`)
            .then((r) => {
                if (!r.ok) throw new Error(`status ${r.status}`);
                return r.json();
            })
            .then(setData)
            .catch(() => setError('Could not load real mission data for this day.'))
            .finally(() => setLoading(false));
    }, [journeyDay, missionKey, maxDay]);

    const desc = MISSION_DESCRIPTION[missionKey];
    const cruiseDays = missionInfo?.cruiseDays ?? maxDay;
    const missionName = missionInfo?.name ?? desc.missionName;

    return (
        <div style={styles.wrapper}>
            <p style={styles.header}>
                Day {Math.min(journeyDay, cruiseDays)} of {cruiseDays} real mission days
                {data && <span style={styles.datePill}>{data.date}</span>}
            </p>
            <p style={styles.subtitle}>
                As seen from <strong style={{ color: '#8fd6ac' }}>{missionName}</strong>.{' '}
                {desc.detail}
            </p>

            {loading && <p style={styles.muted}>Loading observations…</p>}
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
    wrapper: {
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
    },
    header: { margin: 0, fontSize: 14, fontWeight: 700, color: '#e8f0ea', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
    datePill: {
        fontSize: 11,
        color: '#828f88',
        background: 'rgba(150, 190, 165, 0.1)',
        border: '1px solid rgba(150, 190, 165, 0.18)',
        borderRadius: 999,
        padding: '2px 9px',
        fontStyle: 'italic',
        fontWeight: 400,
    },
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
