import { useState } from 'react';
import { useSpaceStore } from '../store/useSpaceStore';
import type { SpaceEvent } from '@shared/types';

const SERVER_URL = 'http://localhost:3001';

interface WeatherAdvisory {
  overallRisk: 'low' | 'moderate' | 'high' | 'extreme';
  summary: string;
  recommendations: string[];
  eventBreakdown: {
    solarFlares: number;
    highFlares: number;
    cmes: number;
    geomagneticStorms: number;
    highStorms: number;
  };
}

function computeAdvisory(events: SpaceEvent[]): WeatherAdvisory {
  const solarFlares = events.filter((e) => e.category === 'solar_flare');
  const cmes = events.filter((e) => e.category === 'cme');
  const storms = events.filter((e) => e.category === 'aurora');

  const highFlares = solarFlares.filter((e) => e.severity === 'high').length;
  const medFlares = solarFlares.filter((e) => e.severity === 'medium').length;
  const highStorms = storms.filter((e) => e.severity === 'high').length;
  const medStorms = storms.filter((e) => e.severity === 'medium').length;

  // Risk scoring
  let score = 0;
  score += highFlares * 3;
  score += medFlares * 1.5;
  score += cmes.length * 1;
  score += highStorms * 2;
  score += medStorms * 1;

  let overallRisk: WeatherAdvisory['overallRisk'];
  if (score >= 12) overallRisk = 'extreme';
  else if (score >= 6) overallRisk = 'high';
  else if (score >= 2) overallRisk = 'moderate';
  else overallRisk = 'low';

  const recommendations: string[] = [];

  if (overallRisk === 'extreme' || overallRisk === 'high') {
    recommendations.push('Postpone EVA (Extra-Vehicular Activity) — high radiation outside shielding is life-threatening.');
    recommendations.push('Activate spacecraft radiation storm shelter immediately for all crew.');
    recommendations.push('Switch critical electronics to safe-mode to prevent single-event upsets.');
    recommendations.push('Increase communication check-in frequency to every 2 hours.');
    recommendations.push('Verify onboard radiation dosimetry badges for all crew members.');
  }

  if (highFlares > 0) {
    recommendations.push(`${highFlares} X-class solar flare(s) detected — expect radio blackouts; switch to backup comms protocols.`);
    recommendations.push('Solar panels may experience temporary efficiency degradation; switch to battery reserves.');
  }

  if (medFlares > 0) {
    recommendations.push(`${medFlares} M-class solar flare(s) active — monitor high-frequency radio communications for disruption.`);
  }

  if (cmes.length > 0) {
    recommendations.push(`${cmes.length} CME(s) recorded — anticipate potential geomagnetic shockwave impact within 1–3 days.`);
    recommendations.push('Pre-position crew in the most shielded section of the spacecraft before CME arrival.');
  }

  if (highStorms > 0) {
    recommendations.push('Severe geomagnetic storm in progress — GPS/navigation accuracy is compromised; use inertial navigation backup.');
    recommendations.push('Protect attitude control thrusters — geomagnetic drag effect may alter orbit.');
  }

  if (overallRisk === 'low') {
    recommendations.push('Space weather conditions are nominal — routine operations approved.');
    recommendations.push('Standard radiation monitoring protocols in effect.');
    recommendations.push('EVA operations are cleared, subject to mission commander approval.');
  }

  if (overallRisk === 'moderate') {
    recommendations.push('Mild solar activity detected — limit EVA duration to under 2 hours.');
    recommendations.push('Continue standard radiation monitoring; report any anomalies immediately.');
  }

  const summary =
    overallRisk === 'extreme'
      ? 'CRITICAL: Multiple high-severity solar events detected. Immediate protective measures required for all spacecraft and crew.'
      : overallRisk === 'high'
      ? 'WARNING: Elevated solar activity with significant flare and/or CME events. Active protective protocols recommended.'
      : overallRisk === 'moderate'
      ? 'CAUTION: Moderate space weather activity. Routine precautions advised and EVA operations should be limited.'
      : 'NOMINAL: Space weather conditions are within safe parameters. Standard operations may continue.';

  return {
    overallRisk,
    summary,
    recommendations,
    eventBreakdown: {
      solarFlares: solarFlares.length,
      highFlares,
      cmes: cmes.length,
      geomagneticStorms: storms.length,
      highStorms,
    },
  };
}

const RISK_COLORS: Record<WeatherAdvisory['overallRisk'], string> = {
  low: '#4ade80',
  moderate: '#facc15',
  high: '#fb923c',
  extreme: '#f87171',
};

const RISK_BG: Record<WeatherAdvisory['overallRisk'], string> = {
  low: 'rgba(74, 222, 128, 0.08)',
  moderate: 'rgba(250, 204, 21, 0.08)',
  high: 'rgba(251, 146, 60, 0.1)',
  extreme: 'rgba(248, 113, 113, 0.12)',
};

interface FlareTimeline {
  date: string;
  count: number;
  maxSeverity: 'low' | 'medium' | 'high';
}

function buildFlareTimeline(events: SpaceEvent[]): FlareTimeline[] {
  const flares = events.filter((e) => e.category === 'solar_flare' || e.category === 'cme');
  const map = new Map<string, FlareTimeline>();
  for (const ev of flares) {
    const d = ev.startDate.slice(0, 10);
    if (!map.has(d)) map.set(d, { date: d, count: 0, maxSeverity: 'low' });
    const entry = map.get(d)!;
    entry.count += 1;
    if (ev.severity === 'high') entry.maxSeverity = 'high';
    else if (ev.severity === 'medium' && entry.maxSeverity !== 'high') entry.maxSeverity = 'medium';
  }
  return [...map.values()].sort((a, b) => a.date.localeCompare(b.date));
}

interface AiAdvisoryProps {
  advisory: WeatherAdvisory;
  dateRange: { start: string; end: string };
}

function AiAdvisorySection({ advisory, dateRange }: AiAdvisoryProps) {
  const [aiText, setAiText] = useState('');
  const [loading, setLoading] = useState(false);
  const [fetched, setFetched] = useState(false);

  async function fetchAdvisory() {
    if (loading) return;
    setLoading(true);
    try {
      const res = await fetch(`${SERVER_URL}/api/space-weather-advisory`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ advisory, dateRange }),
      });
      const data = await res.json();
      setAiText(data.advisory ?? 'No advisory generated.');
      setFetched(true);
    } catch {
      setAiText('Failed to generate AI advisory. Please try again.');
      setFetched(true);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={aiStyles.wrapper}>
      <div style={aiStyles.header}>
        <span style={aiStyles.aiIcon}>⚡</span>
        <span style={aiStyles.aiTitle}>AI Space Weather Advisory</span>
        <span style={aiStyles.aiPowered}>Powered by IBM watsonx.ai</span>
      </div>
      {!fetched && !loading && (
        <button style={aiStyles.btn} onClick={fetchAdvisory}>
          Generate Detailed Advisory
        </button>
      )}
      {loading && <p style={aiStyles.loading}>Analysing space weather data…</p>}
      {fetched && aiText && (
        <div style={aiStyles.text}>{aiText}</div>
      )}
    </div>
  );
}

const aiStyles: Record<string, React.CSSProperties> = {
  wrapper: {
    background: 'rgba(185, 139, 255, 0.06)',
    border: '1px solid rgba(185, 139, 255, 0.2)',
    borderRadius: 12,
    padding: '16px 20px',
    display: 'flex',
    flexDirection: 'column',
    gap: 12,
  },
  header: { display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  aiIcon: { fontSize: 18 },
  aiTitle: { fontSize: 14, fontWeight: 700, color: '#b98bff' },
  aiPowered: { fontSize: 11, color: '#7a6a9a', marginLeft: 'auto' },
  btn: {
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
  loading: { fontSize: 13, color: '#8b949e', fontStyle: 'italic' },
  text: { fontSize: 13.5, color: '#c3ccdd', lineHeight: 1.75, whiteSpace: 'pre-wrap' },
};

export default function SpaceWeatherWarning() {
  const { events, dateRange, loading } = useSpaceStore();
  const [selectedCategory, setSelectedCategory] = useState<'all' | 'solar_flare' | 'cme' | 'aurora'>('all');

  const weatherEvents = events.filter((e) =>
    ['solar_flare', 'cme', 'aurora'].includes(e.category),
  );

  const advisory = computeAdvisory(weatherEvents);
  const timeline = buildFlareTimeline(weatherEvents);

  const filteredEvents =
    selectedCategory === 'all'
      ? weatherEvents
      : weatherEvents.filter((e) => e.category === selectedCategory);

  const riskColor = RISK_COLORS[advisory.overallRisk];
  const riskBg = RISK_BG[advisory.overallRisk];

  return (
    <div style={styles.wrapper}>
      {/* Header */}
      <div style={styles.pageHeader}>
        <h2 style={styles.pageTitle}>Space Weather Early-Warning System</h2>
        <p style={styles.pageSubtitle}>
          Real-time monitoring of solar flares, coronal mass ejections, and geomagnetic storms —
          with auto-generated protective action recommendations for spacecraft and crew.
        </p>
      </div>

      {loading && (
        <div style={styles.loadingBanner}>Loading space weather data…</div>
      )}

      {/* Overall Risk Banner */}
      <div style={{ ...styles.riskBanner, background: riskBg, borderColor: riskColor }}>
        <div style={styles.riskLeft}>
          <span style={{ ...styles.riskBadge, background: riskColor, color: '#06080f' }}>
            {advisory.overallRisk.toUpperCase()} RISK
          </span>
          <p style={styles.riskSummary}>{advisory.summary}</p>
        </div>
        <div style={styles.riskStats}>
          <div style={styles.riskStat}>
            <span style={{ ...styles.riskStatNum, color: '#facc15' }}>{advisory.eventBreakdown.solarFlares}</span>
            <span style={styles.riskStatLabel}>Solar Flares</span>
          </div>
          <div style={styles.riskStat}>
            <span style={{ ...styles.riskStatNum, color: '#f87171' }}>{advisory.eventBreakdown.cmes}</span>
            <span style={styles.riskStatLabel}>CMEs</span>
          </div>
          <div style={styles.riskStat}>
            <span style={{ ...styles.riskStatNum, color: '#4ade80' }}>{advisory.eventBreakdown.geomagneticStorms}</span>
            <span style={styles.riskStatLabel}>Geo. Storms</span>
          </div>
          <div style={styles.riskStat}>
            <span style={{ ...styles.riskStatNum, color: '#f87171' }}>{advisory.eventBreakdown.highFlares}</span>
            <span style={styles.riskStatLabel}>X-Class Flares</span>
          </div>
        </div>
      </div>

      {/* Protective Action Recommendations */}
      <div style={styles.section}>
        <h3 style={styles.sectionTitle}>
          <span style={styles.sectionIcon}>🛡️</span>
          Protective Action Recommendations
        </h3>
        <div style={styles.recGrid}>
          {advisory.recommendations.map((rec, i) => (
            <div key={i} style={{ ...styles.recCard, borderLeftColor: riskColor }}>
              <span style={{ ...styles.recNum, color: riskColor }}>{String(i + 1).padStart(2, '0')}</span>
              <p style={styles.recText}>{rec}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Activity Timeline */}
      {timeline.length > 0 && (
        <div style={styles.section}>
          <h3 style={styles.sectionTitle}>
            <span style={styles.sectionIcon}>📈</span>
            Solar Activity Timeline
          </h3>
          <div style={styles.timelineBar}>
            {timeline.slice(0, 30).map((t) => (
              <div key={t.date} style={styles.timelineCell} title={`${t.date}: ${t.count} event(s), max severity: ${t.maxSeverity}`}>
                <div
                  style={{
                    ...styles.timelineBlock,
                    height: Math.min(t.count * 12 + 8, 48),
                    background: RISK_COLORS[t.maxSeverity === 'high' ? 'high' : t.maxSeverity === 'medium' ? 'moderate' : 'low'],
                  }}
                />
                <span style={styles.timelineDate}>{t.date.slice(5)}</span>
              </div>
            ))}
          </div>
          <p style={styles.timelineHint}>Bar height = event count · colour = max severity on that day</p>
        </div>
      )}

      {/* Event List */}
      <div style={styles.section}>
        <div style={styles.sectionTitleRow}>
          <h3 style={styles.sectionTitle}>
            <span style={styles.sectionIcon}>⚡</span>
            Space Weather Events
          </h3>
          <div style={styles.filterRow}>
            {(['all', 'solar_flare', 'cme', 'aurora'] as const).map((cat) => (
              <button
                key={cat}
                style={{
                  ...styles.filterBtn,
                  ...(selectedCategory === cat ? styles.filterBtnActive : {}),
                }}
                onClick={() => setSelectedCategory(cat)}
              >
                {cat === 'all' ? 'All' : cat === 'solar_flare' ? 'Solar Flares' : cat === 'cme' ? 'CMEs' : 'Geo. Storms'}
              </button>
            ))}
          </div>
        </div>

        {filteredEvents.length === 0 ? (
          <p style={styles.emptyText}>No space weather events in this date range.</p>
        ) : (
          <div style={styles.eventGrid}>
            {filteredEvents.map((ev) => {
              const sevColor = ev.severity === 'high' ? '#f87171' : ev.severity === 'medium' ? '#facc15' : '#4ade80';
              return (
                <div key={ev.id} style={{ ...styles.eventCard, borderColor: `${sevColor}33` }}>
                  <div style={styles.eventCardTop}>
                    <span style={{ ...styles.eventSev, background: `${sevColor}22`, color: sevColor }}>
                      {ev.severity ?? 'low'}
                    </span>
                    <span style={styles.eventCat}>
                      {ev.category === 'solar_flare' ? '☀️ Solar Flare' : ev.category === 'cme' ? '💥 CME' : '🌌 Geo. Storm'}
                    </span>
                    <span style={styles.eventDate}>{ev.startDate.slice(0, 10)}</span>
                  </div>
                  <p style={styles.eventTitle}>{ev.title}</p>
                  <p style={styles.eventDesc}>{ev.description}</p>
                  {ev.sourceUrl && (
                    <a href={ev.sourceUrl} target="_blank" rel="noopener noreferrer" style={styles.eventLink}>
                      View source ↗
                    </a>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* AI Advisory */}
      <AiAdvisorySection advisory={advisory} dateRange={dateRange} />
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  wrapper: { display: 'flex', flexDirection: 'column', gap: 24, padding: '4px 0' },
  pageHeader: { display: 'flex', flexDirection: 'column', gap: 8 },
  pageTitle: { margin: 0, fontSize: 22, fontWeight: 700, color: '#e6edf3', letterSpacing: '-0.02em' },
  pageSubtitle: { margin: 0, fontSize: 13, color: '#8b949e', lineHeight: 1.6, maxWidth: 680 },
  loadingBanner: {
    textAlign: 'center',
    fontSize: 13,
    color: '#6ea8ff',
    background: 'rgba(110, 168, 255, 0.08)',
    border: '1px solid rgba(110, 168, 255, 0.22)',
    borderRadius: 10,
    padding: '10px 16px',
  },
  riskBanner: {
    border: '1px solid',
    borderRadius: 14,
    padding: '18px 22px',
    display: 'flex',
    alignItems: 'flex-start',
    gap: 20,
    flexWrap: 'wrap',
  },
  riskLeft: { display: 'flex', flexDirection: 'column', gap: 10, flex: '1 1 300px' },
  riskBadge: {
    alignSelf: 'flex-start',
    fontSize: 12,
    fontWeight: 800,
    letterSpacing: '0.1em',
    padding: '5px 16px',
    borderRadius: 999,
  },
  riskSummary: { margin: 0, fontSize: 13.5, color: '#d1d9e6', lineHeight: 1.6 },
  riskStats: { display: 'flex', gap: 20, flexWrap: 'wrap', alignSelf: 'center' },
  riskStat: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3, minWidth: 60 },
  riskStatNum: { fontSize: 26, fontWeight: 800, lineHeight: 1 },
  riskStatLabel: { fontSize: 11, color: '#8b949e', textAlign: 'center', textTransform: 'uppercase', letterSpacing: '0.06em' },
  section: { display: 'flex', flexDirection: 'column', gap: 14 },
  sectionTitleRow: { display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' },
  sectionTitle: { margin: 0, fontSize: 15, fontWeight: 700, color: '#e6edf3', display: 'flex', alignItems: 'center', gap: 8 } as React.CSSProperties,
  sectionIcon: { fontSize: 16 },
  recGrid: { display: 'flex', flexDirection: 'column', gap: 8 },
  recCard: {
    display: 'flex',
    alignItems: 'flex-start',
    gap: 12,
    background: 'rgba(255,255,255,0.03)',
    border: '1px solid rgba(255,255,255,0.08)',
    borderLeft: '3px solid',
    borderRadius: 8,
    padding: '12px 16px',
  },
  recNum: { fontSize: 18, fontWeight: 800, lineHeight: 1, flexShrink: 0, minWidth: 30, fontVariantNumeric: 'tabular-nums' },
  recText: { margin: 0, fontSize: 13.5, color: '#c3ccdd', lineHeight: 1.6 },
  timelineBar: { display: 'flex', gap: 4, alignItems: 'flex-end', overflowX: 'auto', paddingBottom: 4 },
  timelineCell: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, flexShrink: 0 },
  timelineBlock: { width: 18, borderRadius: 4, minHeight: 4 },
  timelineDate: { fontSize: 9, color: '#6a7589', transform: 'rotate(-45deg)', transformOrigin: 'top left', width: 28, whiteSpace: 'nowrap' },
  timelineHint: { fontSize: 11, color: '#6a7589', fontStyle: 'italic', marginTop: 12 },
  filterRow: { display: 'flex', gap: 6, flexWrap: 'wrap', marginLeft: 'auto' },
  filterBtn: {
    background: 'transparent',
    border: '1px solid rgba(255,255,255,0.1)',
    borderRadius: 999,
    color: '#8b949e',
    fontSize: 12,
    padding: '5px 14px',
    cursor: 'pointer',
  },
  filterBtnActive: {
    background: 'rgba(110, 168, 255, 0.12)',
    borderColor: 'rgba(110, 168, 255, 0.5)',
    color: '#6ea8ff',
  },
  emptyText: { fontSize: 13, color: '#6a7589', fontStyle: 'italic' },
  eventGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))',
    gap: 12,
  },
  eventCard: {
    background: 'rgba(255,255,255,0.025)',
    border: '1px solid',
    borderRadius: 10,
    padding: '14px 16px',
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
  },
  eventCardTop: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  eventSev: {
    fontSize: 11,
    fontWeight: 700,
    padding: '2px 10px',
    borderRadius: 999,
    textTransform: 'capitalize',
  },
  eventCat: { fontSize: 12, color: '#8b949e' },
  eventDate: { fontSize: 11, color: '#6a7589', marginLeft: 'auto' },
  eventTitle: { margin: 0, fontSize: 13.5, fontWeight: 600, color: '#e6edf3' },
  eventDesc: { margin: 0, fontSize: 12.5, color: '#8b949e', lineHeight: 1.55 },
  eventLink: { fontSize: 12, color: '#6ea8ff', textDecoration: 'none', alignSelf: 'flex-start' },
};
