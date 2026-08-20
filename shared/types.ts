export type EventCategory =
  | 'aurora'
  | 'asteroid'
  | 'solar_flare'
  | 'cme'
  | 'planet'
  | 'meteor_shower';

export interface SpaceEvent {
  id: string;
  title: string;
  category: EventCategory;
  startDate: string;
  endDate: string;
  description: string;
  sourceUrl: string;
  /** Right ascension and declination in degrees (optional — planets only) */
  coordinates?: {
    ra: number;
    dec: number;
  };
  /** Optional severity level for aurora/solar events */
  severity?: 'low' | 'medium' | 'high';
}
