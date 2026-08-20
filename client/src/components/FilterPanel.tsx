import type { EventCategory } from '@shared/types';
import { useSpaceStore, ALL_CATEGORIES } from '../store/useSpaceStore';
import { CATEGORY_META } from '../constants/categories';

export default function FilterPanel() {
  const filters = useSpaceStore((s) => s.filters);
  const setFilters = useSpaceStore((s) => s.setFilters);

  function toggle(cat: EventCategory) {
    const next = new Set(filters);
    if (next.has(cat)) next.delete(cat);
    else next.add(cat);
    setFilters(next);
  }

  function selectAll() { setFilters(new Set<EventCategory>(ALL_CATEGORIES)); }
  function clearAll()  { setFilters(new Set<EventCategory>()); }

  return (
    <div className="filter-bar">
      {/* shortcut buttons */}
      <button className="filter-shortcut" onClick={selectAll}>Select All</button>
      <button className="filter-shortcut" onClick={clearAll}>Clear All</button>

      <div className="filter-bar-divider" />

      {/* category toggles */}
      {ALL_CATEGORIES.map((cat) => {
        const meta = CATEGORY_META[cat];
        const active = filters.has(cat);
        return (
          <button
            key={cat}
            className={`filter-btn${active ? ' filter-btn--active' : ''}`}
            style={active ? { borderColor: meta.color, color: meta.color } : undefined}
            onClick={() => toggle(cat)}
            aria-pressed={active}
          >
            <span className="filter-dot" style={{ background: meta.color }} />
            <span>{meta.label}</span>
          </button>
        );
      })}
    </div>
  );
}
