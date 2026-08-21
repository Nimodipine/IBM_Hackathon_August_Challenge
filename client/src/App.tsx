import { useEffect, useState } from 'react';
import { useSpaceStore } from './store/useSpaceStore';
import MapView, { type Destination, DESTINATION_INFO } from './components/MapView';
import FilterPanel from './components/FilterPanel';
import EventDetailCard from './components/EventDetailCard';
import PlanningChat from './components/PlanningChat';
import SpaceWeatherWarning from './components/SpaceWeatherWarning';
import TravelRecommendation from './components/TravelRecommendation';
import { fetchDigest } from './api/digestClient';
import SpaceBackground from './components/SpaceBackground';

function getRealToday(): string {
  return new Date().toISOString().slice(0, 10);
}

function addMonthsStr(base: string, months: number): string {
  const d = new Date(base);
  d.setMonth(d.getMonth() + months);
  return d.toISOString().slice(0, 10);
}

function isValidRange(start: string, end: string): boolean {
  const diff = Date.parse(end) - Date.parse(start);
  return diff > 0 && diff <= 184 * 24 * 60 * 60 * 1000;
}

type ActiveTab = 'journey' | 'weather' | 'recommendation';

const DESTINATIONS: Destination[] = ['Moon', 'Mars', 'Jupiter'];

function App() {
  const { loading, error, events, dateRange, digest, loadEvents, setDateRange, setDigest } =
    useSpaceStore();

  const [customStart, setCustomStart] = useState(dateRange.start);
  const [customEnd, setCustomEnd] = useState(dateRange.end);
  const [rangeError, setRangeError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>('journey');
  const [destination, setDestination] = useState<Destination>('Mars');

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  useEffect(() => {
    if (events.length === 0 || loading || digest) return;
    (async () => {
      try {
        const d = await fetchDigest(dateRange.start, dateRange.end);
        setDigest(d);
      } catch (e) {
        console.error('Failed to fetch digest:', e);
      }
    })();
  }, [events, loading]);

  function applyRange(start: string, end: string) {
    if (!isValidRange(start, end)) {
      setRangeError('Date range must be between 1 day and 6 months (max 184 days).');
      return;
    }
    setRangeError(null);
    setCustomStart(start);
    setCustomEnd(end);
    setDateRange({ start, end });
  }

  function handleQuickRange(months: 3 | 6) {
    const today = getRealToday();
    const end = addMonthsStr(today, months);
    setCustomStart(today);
    setCustomEnd(end);
    applyRange(today, end);
  }

  function handleCustomApply() {
    applyRange(customStart, customEnd);
  }

  return (
    <div className="app">
      <SpaceBackground />
      {/* ── Hero header ────────────────────────────────────── */}
      <header className="hero">
        <h1 className="hero-title">Final Destination</h1>
        <p className="hero-subtitle">
          This chapter closes into starlight — the next one written in stars.
        </p>
      </header>

      {/* ── Tabs ─────────────────────────────────────────────── */}
      <div style={tabBarStyle}>
        {(
          [
            { id: 'journey', label: 'Your Journey' },
            { id: 'weather', label: 'Space Weather' },
            { id: 'recommendation', label: 'Travel Advisor' },
          ] as { id: ActiveTab; label: string }[]
        ).map(({ id, label }) => (
          <button
            key={id}
            onClick={() => setActiveTab(id)}
            style={{
              ...tabBtnStyle,
              background: activeTab === id ? '#1d4ed8' : '#0d1b2a',
              borderColor: activeTab === id ? '#3b82f6' : '#1e3a5f',
              color: activeTab === id ? '#e6edf3' : '#8b949e',
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {loading && <div className="status-banner loading">Loading space events…</div>}
      {error && <div className="status-banner error">{error}</div>}

      {/* ── Tab 1: Your Journey ─────────────────────────────── */}
      {activeTab === 'journey' && (
        <>
          {/* Date Range Picker */}
          <section className="date-picker-section">
            <div className="date-picker-card card">
              <p className="date-picker-label">Select a time window (up to 6 months)</p>

              <div className="date-picker-quick">
                <button
                  className={dateRange.end === addMonthsStr(getRealToday(), 3) ? 'active' : ''}
                  onClick={() => handleQuickRange(3)}
                >
                  Next 3 Months
                </button>
                <button
                  className={dateRange.end === addMonthsStr(getRealToday(), 6) ? 'active' : ''}
                  onClick={() => handleQuickRange(6)}
                >
                  Next 6 Months
                </button>
              </div>

              <div className="date-picker-inputs">
                <label>
                  From
                  <input
                    type="date"
                    value={customStart}
                    onChange={(e) => setCustomStart(e.target.value)}
                  />
                </label>
                <span className="date-picker-arrow">→</span>
                <label>
                  To
                  <input
                    type="date"
                    value={customEnd}
                    onChange={(e) => setCustomEnd(e.target.value)}
                  />
                </label>
                <button className="date-picker-apply" onClick={handleCustomApply}>
                  Apply
                </button>
              </div>

              {rangeError && <p className="date-picker-error">{rangeError}</p>}

              <p className="date-picker-current">
                Showing: <strong>{dateRange.start}</strong> → <strong>{dateRange.end}</strong>
              </p>
            </div>
          </section>

          {/* Destination Selector */}
          <section style={destSectionStyle}>
            <p style={destLabelStyle}>Choose Your Destination</p>
            <div style={destRowStyle}>
              {DESTINATIONS.map((d) => {
                const info = DESTINATION_INFO[d];
                const isActive = destination === d;
                return (
                  <button
                    key={d}
                    onClick={() => setDestination(d)}
                    style={{
                      ...destBtnStyle,
                      borderColor: isActive ? info.color : 'rgba(255,255,255,0.1)',
                      background: isActive ? `${info.color}14` : 'rgba(255,255,255,0.03)',
                      color: isActive ? info.color : '#8b949e',
                    }}
                  >
                    <span style={{ fontSize: 20 }}>
                      {d === 'Moon' ? '🌙' : d === 'Mars' ? '🔴' : '🪐'}
                    </span>
                    <span style={{ fontWeight: 700, fontSize: 14 }}>{info.label}</span>
                    <span style={{ fontSize: 12, opacity: 0.7 }}>{info.journeyDays} days</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Filter Bar */}
          <FilterPanel />

          {/* Solar system map */}
          <section className="panel-timeline">
            <div className="section-heading">
              <h2>Your Journey to {DESTINATION_INFO[destination].label}</h2>
            </div>
            <MapView destination={destination} />
          </section>
        </>
      )}

      {/* ── Tab 2: Space Weather ─────────────────────────────── */}
      {activeTab === 'weather' && (
        <section style={tabContentStyle}>
          <SpaceWeatherWarning />
        </section>
      )}

      {/* ── Tab 3: Travel Advisor ────────────────────────────── */}
      {activeTab === 'recommendation' && (
        <section style={tabContentStyle}>
          <TravelRecommendation />
        </section>
      )}

      {/* ── Floating AI Chatbot ──────────────────────────────── */}
      <PlanningChat />

      <EventDetailCard />
    </div>
  );
}

// ─── Inline styles for new elements ──────────────────────────────────────────

const tabBarStyle: React.CSSProperties = {
  display: 'flex',
  gap: 8,
  justifyContent: 'center',
  margin: '16px 0',
  flexWrap: 'wrap',
};

const tabBtnStyle: React.CSSProperties = {
  padding: '9px 24px',
  borderRadius: 8,
  border: '1px solid',
  cursor: 'pointer',
  fontSize: 13,
  fontWeight: 600,
  letterSpacing: '0.04em',
  transition: 'background 0.18s, border-color 0.18s, color 0.18s',
};

const destSectionStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: 14,
  padding: '8px 0 20px',
  width: '100%',
};

const destLabelStyle: React.CSSProperties = {
  fontSize: 11,
  fontWeight: 600,
  letterSpacing: '0.18em',
  textTransform: 'uppercase',
  color: '#8d98ad',
};

const destRowStyle: React.CSSProperties = {
  display: 'flex',
  gap: 12,
  justifyContent: 'center',
  flexWrap: 'wrap',
};

const destBtnStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: 6,
  padding: '14px 28px',
  borderRadius: 12,
  border: '1px solid',
  cursor: 'pointer',
  transition: 'border-color 0.18s, background 0.18s, color 0.18s',
  minWidth: 130,
};

const tabContentStyle: React.CSSProperties = {
  padding: '8px 0 20px',
  width: '100%',
  maxWidth: 1180,
};

export default App;
