import type { EventCategory } from '@shared/types';

export interface CategoryMeta {
  label: string;
  color: string;
  icon: string;
}

export const CATEGORY_META: Record<EventCategory, CategoryMeta> = {
  aurora: { label: 'Aurora', color: '#4ade80', icon: '🌌' },
  asteroid: { label: 'Asteroid', color: '#fb923c', icon: '☄️' },
  solar_flare: { label: 'Solar Flare', color: '#facc15', icon: '☀️' },
  cme: { label: 'CME', color: '#f87171', icon: '💥' },
  planet: { label: 'Planet', color: '#38bdf8', icon: '🪐' },
  meteor_shower: { label: 'Meteor Shower', color: '#c084fc', icon: '✨' },
};