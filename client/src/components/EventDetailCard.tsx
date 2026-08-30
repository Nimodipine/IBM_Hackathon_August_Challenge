import { useSpaceStore } from '../store/useSpaceStore';
import { CATEGORY_META } from '../constants/categories';

/** Format an ISO date string (YYYY-MM-DD or full ISO) as "MMM D, YYYY". */
function formatDate(iso: string): string {
  const d = new Date(iso);
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(d);
}

/** Convert a hex color string to an rgba() string at the given opacity. */
function hexToRgba(hex: string, alpha: number): string {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

const SEVERITY_COLOR: Record<'low' | 'medium' | 'high', string> = {
  low: '#facc15',    // yellow
  medium: '#fb923c', // orange
  high: '#f87171',   // red
};

export default function EventDetailCard() {
  const selectedEvent = useSpaceStore((s) => s.selectedEvent);
  const setSelectedEvent = useSpaceStore((s) => s.setSelectedEvent);

  const isOpen = selectedEvent !== null;

  function close() {
    setSelectedEvent(null);
  }

  return (
    <>
      {/* Dark overlay — clicking it closes the panel */}
      <div
        className="detail-overlay"
        style={{
          opacity: isOpen ? 1 : 0,
          pointerEvents: isOpen ? 'auto' : 'none',
          transition: 'opacity 0.3s ease',
        }}
        onClick={close}
        aria-hidden="true"
      />

      <aside
        className={`detail-panel${isOpen ? ' open' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label="Event details"
      >
        {selectedEvent && <CardContent event={selectedEvent} onClose={close} />}
      </aside>
    </>
  );
}

interface CardContentProps {
  event: NonNullable<ReturnType<typeof useSpaceStore.getState>['selectedEvent']>;
  onClose: () => void;
}

function CardContent({ event, onClose }: CardContentProps) {
  const meta = CATEGORY_META[event.category];

  const hasDates = event.startDate || event.endDate;
  const dateLabel = hasDates
    ? event.endDate && event.endDate !== event.startDate
      ? `${formatDate(event.startDate)} – ${formatDate(event.endDate)}`
      : formatDate(event.startDate)
    : null;

  return (
    <>
      <button className="detail-close" onClick={onClose} aria-label="Close panel">
        ×
      </button>

      {/* Category badge */}
      <span
        className="detail-badge"
        style={{ background: hexToRgba(meta.color, 0.16), color: meta.color }}
      >
        <span
          style={{
            width: 7,
            height: 7,
            borderRadius: '50%',
            background: meta.color,
          }}
        />
        {meta.label}
      </span>

      <h2 className="detail-title">{event.title}</h2>

      {dateLabel && <p className="detail-meta">{dateLabel}</p>}

      {event.severity && (
        <span
          className="detail-severity"
          style={{
            background: hexToRgba(SEVERITY_COLOR[event.severity], 0.16),
            color: SEVERITY_COLOR[event.severity],
          }}
        >
          {event.severity} severity
        </span>
      )}

      <p className="detail-description">{event.description}</p>

      {event.coordinates && (
        <p className="detail-coords">
          RA {event.coordinates.ra}° &nbsp;/&nbsp; Dec {event.coordinates.dec}°
        </p>
      )}

      {event.sourceUrl && !['solar_flare', 'cme', 'aurora'].includes(event.category) && (
        <a href={event.sourceUrl} target="_blank" rel="noopener noreferrer" style={{ color: '#3b82d4', fontSize: '14px', textDecoration: 'none' }}>
          View Source →
        </a>
      )}
    </>
  );
}