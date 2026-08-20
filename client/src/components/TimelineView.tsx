import { useMemo, useRef, useCallback, useState } from 'react';
import type { SpaceEvent } from '@shared/types';
import { useSpaceStore } from '../store/useSpaceStore';
import { CATEGORY_META } from '../constants/categories';

// ── Layout constants ──────────────────────────────────────────────────────────
const PIXELS_PER_DAY = 16;
const CHIP_WIDTH = 156;
const CHIP_HEIGHT = 30;
const CHIP_V_GAP = 8;
const MAX_ROWS = 14;
const MONTH_LABEL_HEIGHT = 26;
const HEADER_HEIGHT = MONTH_LABEL_HEIGHT + 14; // space above chips
const CANVAS_PADDING_LEFT = 12;
const CANVAS_PADDING_RIGHT = 40;
const CANVAS_PADDING_BOTTOM = 16;

// ── Helpers ───────────────────────────────────────────────────────────────────
function daysBetween(a: string, b: string): number {
  return Math.round(
    (new Date(b).getTime() - new Date(a).getTime()) / 86_400_000,
  );
}

function truncate(text: string, max: number): string {
  return text.length <= max ? text : text.slice(0, max - 1) + '…';
}

// ── Types ─────────────────────────────────────────────────────────────────────
interface ChipLayout {
  event: SpaceEvent;
  x: number;
  y: number;
  width: number;
}

interface MonthMark {
  label: string;
  x: number;
}

// ── Component ─────────────────────────────────────────────────────────────────
export default function TimelineView() {
  const { filteredEvents, dateRange, setSelectedEvent } = useSpaceStore();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);

  // Drag state — kept in a ref so pointer handlers don't re-render per move
  const drag = useRef({ active: false, startX: 0, startScroll: 0, moved: 0 });

  // ── Month separator positions ───────────────────────────────────────────────
  const monthMarks = useMemo<MonthMark[]>(() => {
    const marks: MonthMark[] = [];
    const start = new Date(dateRange.start);
    const end = new Date(dateRange.end);

    // Walk to the first day of the next month after start
    const cursor = new Date(start.getFullYear(), start.getMonth() + 1, 1);
    while (cursor <= end) {
      const days = daysBetween(dateRange.start, cursor.toISOString().slice(0, 10));
      marks.push({
        label: cursor.toLocaleString('default', { month: 'short', year: 'numeric' }),
        x: CANVAS_PADDING_LEFT + days * PIXELS_PER_DAY,
      });
      cursor.setMonth(cursor.getMonth() + 1);
    }
    return marks;
  }, [dateRange]);

  // ── Chip positions ──────────────────────────────────────────────────────────
  const { chips, canvasHeight } = useMemo(() => {
    // Sort events by startDate for stable row assignment
    const sorted = [...filteredEvents].sort((a, b) =>
      a.startDate.localeCompare(b.startDate),
    );

    // Row occupancy: rightmost x used per row. Rows are added on demand so
    // chips never stack on top of each other.
    const rowRightEdge: number[] = [];

    const result: ChipLayout[] = sorted.map((event) => {
      const dayOffset = daysBetween(dateRange.start, event.startDate);
      const x = CANVAS_PADDING_LEFT + dayOffset * PIXELS_PER_DAY;

      let row = rowRightEdge.findIndex((edge) => edge <= x);
      if (row === -1) {
        if (rowRightEdge.length < MAX_ROWS) {
          row = rowRightEdge.length;
          rowRightEdge.push(0);
        } else {
          // Beyond the row cap, drop into the row that frees up first
          row = rowRightEdge.indexOf(Math.min(...rowRightEdge));
        }
      }
      rowRightEdge[row] = x + CHIP_WIDTH + 8;

      const y = HEADER_HEIGHT + row * (CHIP_HEIGHT + CHIP_V_GAP);
      return { event, x, y, width: CHIP_WIDTH };
    });

    const rows = Math.max(rowRightEdge.length, 3);
    const height =
      HEADER_HEIGHT + rows * (CHIP_HEIGHT + CHIP_V_GAP) + CANVAS_PADDING_BOTTOM;

    return { chips: result, canvasHeight: height };
  }, [filteredEvents, dateRange]);

  const totalDays = daysBetween(dateRange.start, dateRange.end);
  const svgWidth =
    CANVAS_PADDING_LEFT + totalDays * PIXELS_PER_DAY + CANVAS_PADDING_RIGHT;

  // ── Keyboard scroll ─────────────────────────────────────────────────────────
  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLDivElement>) => {
    const el = scrollRef.current;
    if (!el) return;
    if (e.key === 'ArrowRight')      { e.preventDefault(); el.scrollLeft += 160; }
    else if (e.key === 'ArrowLeft')  { e.preventDefault(); el.scrollLeft -= 160; }
    else if (e.key === 'Home')       { e.preventDefault(); el.scrollLeft = 0; }
    else if (e.key === 'End')        { e.preventDefault(); el.scrollLeft = el.scrollWidth; }
  }, []);

  // ── Wheel: vertical wheel gestures pan the timeline horizontally ────────────
  const handleWheel = useCallback((e: React.WheelEvent<HTMLDivElement>) => {
    const el = scrollRef.current;
    if (!el) return;
    // Trackpads send horizontal deltas natively — let the browser handle those.
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    const canScrollY = el.scrollHeight > el.clientHeight;
    if (canScrollY && !e.shiftKey) return; // let tall timelines scroll vertically
    el.scrollLeft += e.deltaY;
  }, []);

  // ── Drag to pan ─────────────────────────────────────────────────────────────
  const onPointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const el = scrollRef.current;
    if (!el || e.button !== 0) return;
    drag.current = { active: true, startX: e.clientX, startScroll: el.scrollLeft, moved: 0 };
    setDragging(true);
  }, []);

  const onPointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const el = scrollRef.current;
    if (!el || !drag.current.active) return;
    const dx = e.clientX - drag.current.startX;
    drag.current.moved = Math.max(drag.current.moved, Math.abs(dx));
    el.scrollLeft = drag.current.startScroll - dx;
  }, []);

  const endDrag = useCallback(() => {
    drag.current.active = false;
    setDragging(false);
  }, []);

  // Suppress the click that ends a pan so dragging never opens an event
  const openEvent = useCallback(
    (event: SpaceEvent) => {
      if (drag.current.moved > 4) return;
      setSelectedEvent(event);
    },
    [setSelectedEvent],
  );

  return (
    <div className="timeline-card card">
      <div
        ref={scrollRef}
        className={`timeline-scroll${dragging ? ' is-dragging' : ''}`}
        role="region"
        aria-label="Event timeline"
        tabIndex={0}
        onKeyDown={handleKeyDown}
        onWheel={handleWheel}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerLeave={endDrag}
        onPointerCancel={endDrag}
      >
        {filteredEvents.length === 0 ? (
          <p className="timeline-empty">
            No events in this window. Try a different date range or turn a filter back on.
          </p>
        ) : (
          <svg
            width={svgWidth}
            height={canvasHeight}
            style={{ display: 'block' }}
            aria-hidden="true"
          >
            {/* ── Month separators + labels ──────────────────────────────── */}
            {monthMarks.map((m) => (
              <g key={m.label}>
                <line
                  x1={m.x} y1={0}
                  x2={m.x} y2={canvasHeight}
                  stroke="rgba(255,255,255,0.08)"
                  strokeWidth={1}
                />
                <text
                  x={m.x + 8}
                  y={MONTH_LABEL_HEIGHT - 8}
                  fill="rgba(255,255,255,0.4)"
                  fontSize={11}
                  fontWeight="600"
                  letterSpacing="0.12em"
                  fontFamily="'Inter', system-ui, sans-serif"
                >
                  {m.label.toUpperCase()}
                </text>
              </g>
            ))}

            {/* ── Event chips ────────────────────────────────────────────── */}
            {chips.map(({ event, x, y, width }) => {
              const meta = CATEGORY_META[event.category];
              return (
                <g
                  key={event.id}
                  role="button"
                  aria-label={`${meta.label}: ${event.title}`}
                  tabIndex={0}
                  style={{ cursor: 'pointer' }}
                  onClick={() => openEvent(event)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedEvent(event);
                    }
                  }}
                >
                  <rect
                    x={x}
                    y={y}
                    width={width}
                    height={CHIP_HEIGHT}
                    rx={8}
                    ry={8}
                    fill={meta.color}
                    fillOpacity={0.14}
                    stroke={meta.color}
                    strokeOpacity={0.45}
                  />
                  <rect
                    x={x + 1}
                    y={y + 7}
                    width={3}
                    height={CHIP_HEIGHT - 14}
                    rx={1.5}
                    fill={meta.color}
                  />
                  <text
                    x={x + 12}
                    y={y + CHIP_HEIGHT / 2 + 4}
                    fill="#e9eef7"
                    fontSize={11.5}
                    fontWeight="500"
                    fontFamily="'Inter', system-ui, sans-serif"
                  >
                    {truncate(event.title, 21)}
                  </text>
                </g>
              );
            })}
          </svg>
        )}
      </div>

      {filteredEvents.length > 0 && (
        <p className="timeline-hint">Drag, scroll or use ← → to move through time</p>
      )}
    </div>
  );
}
