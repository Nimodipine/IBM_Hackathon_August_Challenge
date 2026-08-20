import { useEffect, useState } from 'react';
import { useSpaceStore } from './store/useSpaceStore';
import MapView from './components/MapView';
import FilterPanel from './components/FilterPanel';
import EventDetailCard from './components/EventDetailCard';
import PlanningChat from './components/PlanningChat';
import RealMissionLog from './components/RealMissionLog';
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

function App() {
  const { loading, error, events, dateRange, digest, loadEvents, setDateRange, setDigest } =
    useSpaceStore();

  const [customStart, setCustomStart] = useState(dateRange.start);
  const [customEnd, setCustomEnd] = useState(dateRange.end);
  const [rangeError, setRangeError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'journey' | 'real-mission'>('journey');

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
      <div style={{ display: 'flex', gap: 8, justifyContent: 'center', margin: '16px 0' }}>
        <button
          onClick={() => setActiveTab('journey')}
          style={{
            padding: '8px 20px',
            borderRadius: 8,
            border: '1px solid #1e3a5f',
            background: activeTab === 'journey' ? '#1d4ed8' : '#0d1b2a',
            color: '#e6edf3',
            cursor: 'pointer',
          }}
        >
          Your Journey
        </button>
        <button
          onClick={() => setActiveTab('real-mission')}
          style={{
            padding: '8px 20px',
            borderRadius: 8,
            border: '1px solid #1e3a5f',
            background: activeTab === 'real-mission' ? '#1d4ed8' : '#0d1b2a',
            color: '#e6edf3',
            cursor: 'pointer',
          }}
        >
          Real Mission
        </button>
      </div>

      {loading && <div className="status-banner loading">Loading space events…</div>}
      {error && <div className="status-banner error">{error}</div>}

      {activeTab === 'journey' && (
        <>
          {/* ── Date Range Picker (centered) ────────────────────── */}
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

          {/* ── Filter Bar (between date picker and map) ────────── */}
          <FilterPanel />

          {/* ── Solar system map (replaces the timeline) ────────── */}
          <section className="panel-timeline">
            <div className="section-heading">
              <h2>Your journey</h2>
            </div>
            <MapView />
          </section>
        </>
      )}

      {activeTab === 'real-mission' && (
        <section style={{ padding: '20px 0' }}>
          <RealMissionLog />
        </section>
      )}

      {/* ── Floating AI Chatbot (right side) ────────────────── */}
      <PlanningChat />

      <EventDetailCard />
    </div>
  );
}

export default App;