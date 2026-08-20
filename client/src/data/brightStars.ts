export interface BrightStar {
  name: string;
  /** Right ascension in degrees (0–360) */
  ra: number;
  /** Declination in degrees (-90 to +90) */
  dec: number;
  /** Apparent magnitude (lower = brighter) */
  magnitude: number;
}

/** ~50 well-known bright stars with approximate real coordinates. */
export const BRIGHT_STARS: BrightStar[] = [
  { name: 'Sirius',      ra: 101.3,  dec: -16.7,  magnitude: -1.46 },
  { name: 'Canopus',     ra: 95.9,   dec: -52.7,  magnitude: -0.74 },
  { name: 'Arcturus',    ra: 213.9,  dec:  19.2,  magnitude: -0.05 },
  { name: 'Rigel Kentaurus', ra: 219.9, dec: -60.8, magnitude: -0.27 },
  { name: 'Vega',        ra: 279.2,  dec:  38.8,  magnitude:  0.03 },
  { name: 'Capella',     ra:  79.2,  dec:  46.0,  magnitude:  0.08 },
  { name: 'Rigel',       ra:  78.6,  dec:  -8.2,  magnitude:  0.13 },
  { name: 'Procyon',     ra: 114.8,  dec:   5.2,  magnitude:  0.34 },
  { name: 'Achernar',    ra:  24.4,  dec: -57.2,  magnitude:  0.46 },
  { name: 'Betelgeuse',  ra:  88.8,  dec:   7.4,  magnitude:  0.50 },
  { name: 'Hadar',       ra: 210.9,  dec: -60.4,  magnitude:  0.61 },
  { name: 'Altair',      ra: 297.7,  dec:   8.9,  magnitude:  0.77 },
  { name: 'Aldebaran',   ra:  68.9,  dec:  16.5,  magnitude:  0.85 },
  { name: 'Spica',       ra: 201.3,  dec: -11.2,  magnitude:  0.97 },
  { name: 'Antares',     ra: 247.4,  dec: -26.4,  magnitude:  1.06 },
  { name: 'Pollux',      ra: 116.3,  dec:  28.0,  magnitude:  1.14 },
  { name: 'Fomalhaut',   ra: 344.4,  dec: -29.6,  magnitude:  1.16 },
  { name: 'Deneb',       ra: 310.4,  dec:  45.3,  magnitude:  1.25 },
  { name: 'Mimosa',      ra: 191.9,  dec: -59.7,  magnitude:  1.25 },
  { name: 'Regulus',     ra: 152.1,  dec:  11.97, magnitude:  1.35 },
  { name: 'Adhara',      ra: 104.7,  dec: -28.97, magnitude:  1.50 },
  { name: 'Shaula',      ra: 263.4,  dec: -37.1,  magnitude:  1.62 },
  { name: 'Castor',      ra: 113.6,  dec:  31.9,  magnitude:  1.58 },
  { name: 'Gacrux',      ra: 187.8,  dec: -57.1,  magnitude:  1.59 },
  { name: 'Bellatrix',   ra:  81.3,  dec:   6.3,  magnitude:  1.64 },
  { name: 'Elnath',      ra:  81.6,  dec:  28.6,  magnitude:  1.65 },
  { name: 'Miaplacidus', ra: 138.3,  dec: -69.7,  magnitude:  1.67 },
  { name: 'Alnilam',     ra:  84.1,  dec:  -1.2,  magnitude:  1.69 },
  { name: 'Gamma Vel',   ra: 122.4,  dec: -47.3,  magnitude:  1.73 },
  { name: 'Alioth',      ra: 193.5,  dec:  55.96, magnitude:  1.76 },
  { name: 'Kaus Australis', ra: 276.0, dec: -34.4, magnitude: 1.79 },
  { name: 'Mirfak',      ra:  51.1,  dec:  49.9,  magnitude:  1.79 },
  { name: 'Dubhe',       ra: 165.9,  dec:  61.8,  magnitude:  1.81 },
  { name: 'Wezen',       ra: 107.1,  dec: -26.4,  magnitude:  1.83 },
  { name: 'Alkaid',      ra: 206.9,  dec:  49.3,  magnitude:  1.85 },
  { name: 'Avior',       ra: 125.6,  dec: -59.5,  magnitude:  1.86 },
  { name: 'Sargas',      ra: 265.6,  dec: -43.0,  magnitude:  1.86 },
  { name: 'Menkalinan',  ra:  89.9,  dec:  44.9,  magnitude:  1.90 },
  { name: 'Atria',       ra: 247.3,  dec: -69.0,  magnitude:  1.91 },
  { name: 'Alhena',      ra:  99.4,  dec:  16.4,  magnitude:  1.93 },
  { name: 'Peacock',     ra: 306.4,  dec: -56.7,  magnitude:  1.94 },
  { name: 'Mirzam',      ra:  95.7,  dec: -17.96, magnitude:  1.98 },
  { name: 'Alsephina',   ra: 131.2,  dec: -54.7,  magnitude:  1.99 },
  { name: 'Alphard',     ra: 141.9,  dec:  -8.7,  magnitude:  1.99 },
  { name: 'Hamal',       ra:  31.8,  dec:  23.5,  magnitude:  2.00 },
  { name: 'Algieba',     ra: 154.9,  dec:  19.8,  magnitude:  2.01 },
  { name: 'Diphda',      ra:  10.9,  dec: -18.0,  magnitude:  2.02 },
  { name: 'Nunki',       ra: 283.8,  dec: -26.3,  magnitude:  2.05 },
  { name: 'Menkent',     ra: 211.7,  dec: -36.4,  magnitude:  2.06 },
  { name: 'Alpheratz',   ra:   2.1,  dec:  29.1,  magnitude:  2.07 },
];
