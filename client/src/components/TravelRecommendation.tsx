import { useState } from 'react';
import { useSpaceStore } from '../store/useSpaceStore';
import type { SpaceEvent } from '@shared/types';
import { DESTINATION_INFO, type Destination } from './MapView';

const SERVER_URL = 'http://localhost:3001';

// ─── Risk helpers ────────────────────────────────────────────────────────────

function computeWeatherRisk(events: SpaceEvent[]): {
  level: 'low' | 'moderate' | 'high' | 'extreme';
  score: number;
  highFlares: number;
  cmes: number;
  highStorms: number;
} {
  const highFlares = events.filter((e) => e.category === 'solar_flare' && e.severity === 'high').length;
  const medFlares = events.filter((e) => e.category === 'solar_flare' && e.severity === 'medium').length;
  const cmes = events.filter((e) => e.category === 'cme').length;
  const highStorms = events.filter((e) => e.category === 'aurora' && e.severity === 'high').length;
  const medStorms = events.filter((e) => e.category === 'aurora' && e.severity === 'medium').length;

  const score = highFlares * 3 + medFlares * 1.5 + cmes * 1 + highStorms * 2 + medStorms * 1;
  const level =
    score >= 12 ? 'extreme' : score >= 6 ? 'high' : score >= 2 ? 'moderate' : 'low';

  return { level, score, highFlares, cmes, highStorms };
}

const RISK_COLORS = {
  low: '#4ade80',
  moderate: '#facc15',
  high: '#fb923c',
  extreme: '#f87171',
};

const VERDICT_COLOR = {
  'GO': '#4ade80',
  'CAUTION': '#facc15',
  'DELAY': '#fb923c',
  'NO-GO': '#f87171',
};

type Verdict = 'GO' | 'CAUTION' | 'DELAY' | 'NO-GO';

interface DestinationAssessment {
  destination: Destination;
  verdict: Verdict;
  score: number; // 0–100 safety score
  reasons: string[];
  bestWindow: string;
}

function assessDestination(
  dest: Destination,
  weatherRisk: ReturnType<typeof computeWeatherRisk>,
  dateRange: { start: string; end: string },
  asteroidCount: number,
): DestinationAssessment {
  let score = 100;
  const reasons: string[] = [];

  // Space weather deductions
  if (weatherRisk.level === 'extreme') {
    score -= 50;
    reasons.push('Extreme solar activity detected — crew radiation exposure would be dangerously high.');
  } else if (weatherRisk.level === 'high') {
    score -= 30;
    reasons.push('High solar activity — significant radiation risk during the journey window.');
  } else if (weatherRisk.level === 'moderate') {
    score -= 15;
    reasons.push('Moderate space weather — some elevated radiation risk; manageable with precautions.');
  } else {
    reasons.push('Nominal space weather — low radiation risk for the journey window.');
  }

  if (weatherRisk.highFlares > 0) {
    score -= weatherRisk.highFlares * 5;
    reasons.push(`${weatherRisk.highFlares} X-class flare(s) — risk of communication blackouts en route.`);
  }

  if (weatherRisk.cmes > 0) {
    score -= Math.min(weatherRisk.cmes * 3, 15);
    reasons.push(`${weatherRisk.cmes} CME(s) recorded — potential geomagnetic shockwaves along the trajectory.`);
  }

  // Destination-specific factors
  if (dest === 'Jupiter') {
    score -= 10;
    reasons.push('Jupiter\'s radiation belts are 20,000× Earth\'s — requires maximum shielding even in calm weather.');
    if (weatherRisk.level !== 'low') score -= 10;
  }

  if (dest === 'Mars') {
    reasons.push('Mars has no global magnetic field — surface radiation is a continuous consideration.');
    if (weatherRisk.highFlares > 0) score -= 5;
  }

  if (dest === 'Moon') {
    score += 5; // Short journey = less exposure
    reasons.push('Short 3-day journey — total radiation exposure window is minimal compared to deep-space missions.');
  }

  if (asteroidCount > 20) {
    score -= 5;
    reasons.push(`${asteroidCount} near-Earth asteroids tracked in this window — standard navigation precautions apply.`);
  }

  score = Math.max(0, Math.min(100, Math.round(score)));

  const verdict: Verdict =
    score >= 75 ? 'GO' :
    score >= 55 ? 'CAUTION' :
    score >= 35 ? 'DELAY' :
    'NO-GO';

  // Best window advice
  const bestWindow =
    weatherRisk.level === 'low' || weatherRisk.level === 'moderate'
      ? `Current window (${dateRange.start} → ${dateRange.end}) is acceptable.`
      : `Consider rescheduling to a period with lower solar activity. Monitor NOAA Space Weather Center forecasts.`;

  return { destination: dest, verdict, score, reasons, bestWindow };
}

// ─── Component ───────────────────────────────────────────────────────────────

export default function TravelRecommendation() {
  const { events, dateRange, digest } = useSpaceStore();
  const [aiRecommendation, setAiRecommendation] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiFetched, setAiFetched] = useState(false);
  const [selectedDest, setSelectedDest] = useState<Destination | null>(null);

  const weatherRisk = computeWeatherRisk(events);
  const asteroidCount = events.filter((e) => e.category === 'asteroid').length;

  const assessments: DestinationAssessment[] = (
    ['Moon', 'Mars', 'Jupiter'] as Destination[]
  ).map((d) => assessDestination(d, weatherRisk, dateRange, asteroidCount));

  const overallAdvice =
    weatherRisk.level === 'extreme'
      ? 'Space weather conditions are DANGEROUS. No crewed space travel is advisable in this window.'
      : weatherRisk.level === 'high'
      ? 'Elevated solar activity makes this a HIGH-RISK window for space travel. Short missions may proceed with extreme caution.'
      : weatherRisk.level === 'moderate'
      ? 'Moderate space weather activity. Short-duration missions (e.g. Moon) are feasible with standard precautions.'
      : 'Conditions are nominal. This is a favourable window for space travel planning.';

  async function fetchAiRecommendation() {
    if (aiLoading) return;
    setAiLoading(true);
    try {
      const weatherSummary = {
        riskLevel: weatherRisk.level,
        highFlares: weatherRisk.highFlares,
        cmes: weatherRisk.cmes,
        highStorms: weatherRisk.highStorms,
        asteroids: asteroidCount,
      };
      const res = await fetch(`${SERVER_URL}/api/travel-recommendation`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ digest, weatherSummary, assessments, dateRange }),
      });
      const data = await res.json();
      setAiRecommendation(data.recommendation ?? 'Unable to generate recommendation.');
      setAiFetched(true);
    } catch {
      setAiRecommendation('Failed to fetch AI recommendation. Please try again.');
      setAiFetched(true);
    } finally {
      setAiLoading(false);
    }
  }

  const detail = selectedDest ? assessments.find((a) => a.destination === selectedDest) : null;

  return (
    <div style={styles.wrapper}>
      {/* Header */}
      <div style={styles.pageHeader}>
        <h2 style={styles.pageTitle}>Space Travel Recommendation</h2>
        <p style={styles.pageSubtitle}>
          Personalised go/no-go advice based on space weather forecasts, solar activity, and
          destination-specific risk factors — synthesising data from your journey planning and
          the early-warning system.
        </p>
      </div>

      {/* Contextual data summary */}
      <div style={styles.contextRow}>
        <div style={styles.contextCard}>
          <span style={styles.contextLabel}>Analysis Window</span>
          <span style={styles.contextValue}>{dateRange.start} → {dateRange.end}</span>
        </div>
        <div style={styles.contextCard}>
          <span style={styles.contextLabel}>Space Weather</span>
          <span style={{ ...styles.contextValue, color: RISK_COLORS[weatherRisk.level] }}>
            {weatherRisk.level.toUpperCase()}
          </span>
        </div>
        <div style={styles.contextCard}>
          <span style={styles.contextLabel}>X-Class Flares</span>
          <span style={{ ...styles.contextValue, color: weatherRisk.highFlares > 0 ? '#f87171' : '#4ade80' }}>
            {weatherRisk.highFlares}
          </span>
        </div>
        <div style={styles.contextCard}>
          <span style={styles.contextLabel}>CMEs</span>
          <span style={{ ...styles.contextValue, color: weatherRisk.cmes > 0 ? '#facc15' : '#4ade80' }}>
            {weatherRisk.cmes}
          </span>
        </div>
        <div style={styles.contextCard}>
          <span style={styles.contextLabel}>Near-Earth Asteroids</span>
          <span style={styles.contextValue}>{asteroidCount}</span>
        </div>
      </div>

      {/* Overall advice banner */}
      <div style={{
        ...styles.overallBanner,
        background: RISK_COLORS[weatherRisk.level] + '12',
        borderColor: RISK_COLORS[weatherRisk.level] + '55',
      }}>
        <span style={{ fontSize: 20 }}>
          {weatherRisk.level === 'extreme' ? '🚫' : weatherRisk.level === 'high' ? '⚠️' : weatherRisk.level === 'moderate' ? '🟡' : '✅'}
        </span>
        <p style={styles.overallText}>{overallAdvice}</p>
      </div>

      {/* Destination cards */}
      <div style={styles.section}>
        <h3 style={styles.sectionTitle}>Destination Assessment</h3>
        <div style={styles.destGrid}>
          {assessments.map((a) => {
            const info = DESTINATION_INFO[a.destination];
            const vColor = VERDICT_COLOR[a.verdict];
            const isSelected = selectedDest === a.destination;
            return (
              <button
                key={a.destination}
                style={{
                  ...styles.destCard,
                  borderColor: isSelected ? info.color : `${vColor}33`,
                  background: isSelected ? `${info.color}0d` : 'rgba(255,255,255,0.025)',
                }}
                onClick={() => setSelectedDest(isSelected ? null : a.destination)}
              >
                <div style={styles.destCardTop}>
                  <span style={{ ...styles.destName, color: info.color }}>{info.label}</span>
                  <span style={{
                    ...styles.verdictBadge,
                    background: `${vColor}22`,
                    color: vColor,
                    borderColor: `${vColor}44`,
                  }}>
                    {a.verdict}
                  </span>
                </div>

                {/* Score bar */}
                <div style={styles.scoreBarRow}>
                  <span style={styles.scoreLabel}>Safety Score</span>
                  <div style={styles.scoreBarTrack}>
                    <div style={{
                      ...styles.scoreBarFill,
                      width: `${a.score}%`,
                      background: vColor,
                    }} />
                  </div>
                  <span style={{ ...styles.scoreNum, color: vColor }}>{a.score}/100</span>
                </div>

                <p style={styles.destJourney}>Journey: <strong style={{ color: info.color }}>{info.journeyDays} days</strong></p>
                <p style={styles.destExpand}>{isSelected ? 'Click to collapse ↑' : 'Click for details ↓'}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Expanded detail */}
      {detail && (
        <div style={{
          ...styles.detailCard,
          borderColor: VERDICT_COLOR[detail.verdict] + '44',
          background: VERDICT_COLOR[detail.verdict] + '08',
        }}>
          <h4 style={{ ...styles.detailTitle, color: DESTINATION_INFO[detail.destination].color }}>
            {DESTINATION_INFO[detail.destination].label} — Detailed Assessment
          </h4>

          <div style={styles.detailReasons}>
            {detail.reasons.map((r, i) => (
              <div key={i} style={styles.reasonRow}>
                <span style={{ color: VERDICT_COLOR[detail.verdict], fontSize: 14 }}>
                  {detail.verdict === 'GO' ? '✓' : detail.verdict === 'CAUTION' ? '!' : '✗'}
                </span>
                <p style={styles.reasonText}>{r}</p>
              </div>
            ))}
          </div>

          <div style={styles.bestWindowBox}>
            <span style={styles.bestWindowLabel}>📅 Best Window:</span>
            <span style={styles.bestWindowText}>{detail.bestWindow}</span>
          </div>
        </div>
      )}

      {/* AI Recommendation */}
      <div style={styles.aiSection}>
        <div style={styles.aiHeader}>
          <span style={styles.aiTitle}>🤖 AI Travel Advisor</span>
          <span style={styles.aiPowered}>Powered by IBM watsonx.ai</span>
        </div>
        <p style={styles.aiDesc}>
          Get a comprehensive personalised recommendation that weighs space weather, your chosen
          destinations, asteroid activity, and journey risk — all in one narrative.
        </p>
        {!aiFetched && !aiLoading && (
          <button style={styles.aiBtn} onClick={fetchAiRecommendation}>
            Generate AI Travel Recommendation
          </button>
        )}
        {aiLoading && <p style={styles.aiLoading}>Analysing all space data and generating recommendation…</p>}
        {aiFetched && (
          <>
            <div style={styles.aiText}>{aiRecommendation}</div>
            <button
              style={{ ...styles.aiBtn, marginTop: 8, background: 'rgba(110,168,255,0.1)', color: '#6ea8ff', border: '1px solid rgba(110,168,255,0.3)' }}
              onClick={() => { setAiFetched(false); setAiRecommendation(''); fetchAiRecommendation(); }}
            >
              Regenerate
            </button>
          </>
        )}
      </div>

      {/* Important notice */}
      <div style={styles.disclaimer}>
        <p style={styles.disclaimerText}>
          ⚠️ This tool uses real NASA DONKI space weather data and AI-generated analysis for informational and planning purposes. 
          It is not a substitute for official mission planning, medical advice, or authoritative space agency guidance.
        </p>
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  wrapper: { display: 'flex', flexDirection: 'column', gap: 24, padding: '4px 0' },
  pageHeader: { display: 'flex', flexDirection: 'column', gap: 8 },
  pageTitle: { margin: 0, fontSize: 22, fontWeight: 700, color: '#e6edf3', letterSpacing: '-0.02em' },
  pageSubtitle: { margin: 0, fontSize: 13, color: '#8b949e', lineHeight: 1.6, maxWidth: 680 },
  contextRow: { display: 'flex', gap: 10, flexWrap: 'wrap' },
  contextCard: {
    flex: '1 1 140px',
    background: 'rgba(255,255,255,0.03)',
    border: '1px solid rgba(255,255,255,0.08)',
    borderRadius: 10,
    padding: '12px 16px',
    display: 'flex',
    flexDirection: 'column',
    gap: 4,
  },
  contextLabel: { fontSize: 11, color: '#6a7589', textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 600 },
  contextValue: { fontSize: 15, fontWeight: 700, color: '#e6edf3' },
  overallBanner: {
    display: 'flex',
    alignItems: 'center',
    gap: 14,
    border: '1px solid',
    borderRadius: 12,
    padding: '16px 20px',
  },
  overallText: { margin: 0, fontSize: 14, color: '#d1d9e6', lineHeight: 1.6 },
  section: { display: 'flex', flexDirection: 'column', gap: 14 },
  sectionTitle: { margin: 0, fontSize: 15, fontWeight: 700, color: '#e6edf3' },
  destGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(270px, 1fr))', gap: 14 },
  destCard: {
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
    background: 'rgba(255,255,255,0.025)',
    border: '1px solid',
    borderRadius: 12,
    padding: '16px 18px',
    cursor: 'pointer',
    textAlign: 'left',
    transition: 'border-color 0.18s, background 0.18s',
  },
  destCardTop: { display: 'flex', alignItems: 'center', justifyContent: 'space-between' },
  destName: { fontSize: 15, fontWeight: 700, letterSpacing: '0.02em' },
  verdictBadge: {
    fontSize: 11,
    fontWeight: 800,
    padding: '3px 12px',
    borderRadius: 999,
    border: '1px solid',
    letterSpacing: '0.08em',
  },
  scoreBarRow: { display: 'flex', alignItems: 'center', gap: 8 },
  scoreLabel: { fontSize: 11, color: '#6a7589', flexShrink: 0 },
  scoreBarTrack: { flex: 1, height: 6, background: 'rgba(255,255,255,0.08)', borderRadius: 999, overflow: 'hidden' },
  scoreBarFill: { height: '100%', borderRadius: 999, transition: 'width 0.4s ease' },
  scoreNum: { fontSize: 13, fontWeight: 700, flexShrink: 0, minWidth: 48, textAlign: 'right' },
  destJourney: { margin: 0, fontSize: 12.5, color: '#8b949e' },
  destExpand: { margin: 0, fontSize: 11, color: '#5a6578', fontStyle: 'italic' },
  detailCard: {
    border: '1px solid',
    borderRadius: 12,
    padding: '18px 22px',
    display: 'flex',
    flexDirection: 'column',
    gap: 14,
  },
  detailTitle: { margin: 0, fontSize: 16, fontWeight: 700 },
  detailReasons: { display: 'flex', flexDirection: 'column', gap: 8 },
  reasonRow: { display: 'flex', alignItems: 'flex-start', gap: 10 },
  reasonText: { margin: 0, fontSize: 13.5, color: '#c3ccdd', lineHeight: 1.6 },
  bestWindowBox: {
    background: 'rgba(255,255,255,0.04)',
    border: '1px solid rgba(255,255,255,0.08)',
    borderRadius: 8,
    padding: '10px 14px',
    display: 'flex',
    gap: 10,
    flexWrap: 'wrap',
    alignItems: 'center',
  },
  bestWindowLabel: { fontSize: 12.5, fontWeight: 600, color: '#8b949e', flexShrink: 0 },
  bestWindowText: { fontSize: 13, color: '#c3ccdd' },
  aiSection: {
    background: 'rgba(110, 168, 255, 0.06)',
    border: '1px solid rgba(110, 168, 255, 0.18)',
    borderRadius: 14,
    padding: '20px 22px',
    display: 'flex',
    flexDirection: 'column',
    gap: 12,
  },
  aiHeader: { display: 'flex', alignItems: 'center', gap: 10 },
  aiTitle: { fontSize: 15, fontWeight: 700, color: '#6ea8ff' },
  aiPowered: { fontSize: 11, color: '#5a6578', marginLeft: 'auto' },
  aiDesc: { margin: 0, fontSize: 13, color: '#8b949e', lineHeight: 1.6 },
  aiBtn: {
    background: 'linear-gradient(135deg, #6ea8ff, #b98bff)',
    border: 'none',
    borderRadius: 8,
    color: '#06080f',
    fontSize: 13,
    fontWeight: 600,
    padding: '10px 22px',
    cursor: 'pointer',
    alignSelf: 'flex-start',
  },
  aiLoading: { fontSize: 13, color: '#8b949e', fontStyle: 'italic' },
  aiText: {
    fontSize: 13.5,
    color: '#c3ccdd',
    lineHeight: 1.75,
    whiteSpace: 'pre-wrap',
    background: 'rgba(0,0,0,0.2)',
    border: '1px solid rgba(255,255,255,0.07)',
    borderRadius: 8,
    padding: '14px 16px',
  },
  disclaimer: {
    borderTop: '1px solid rgba(255,255,255,0.07)',
    paddingTop: 16,
  },
  disclaimerText: { margin: 0, fontSize: 12, color: '#6a7589', lineHeight: 1.6 },
};
