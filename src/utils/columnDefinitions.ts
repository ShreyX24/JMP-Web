import { Column } from '../types/ptat.types';

// Actual column names from PTAT CSV files
export const TIME_COLUMN = 'Relative Time(mS)';

// CPU C-State Residency columns for calculating CPU Residency
export const CPU_CSTATE_COLUMNS = Array.from({ length: 24 }, (_, i) =>
  `CPU${i} CState Residency-C0(percent)`
);

// Temperature columns
export const TEMPERATURE_COLUMNS = Array.from({ length: 24 }, (_, i) =>
  `CPU${i}-Temperature(Degree C)`
);

// Frequency columns
export const FREQUENCY_COLUMNS = Array.from({ length: 24 }, (_, i) =>
  `CPU${i}-Frequency(MHz)`
);

// Power columns
export const POWER_IA_COLUMN = 'Power-IA Power(Watts)';
export const POWER_PACKAGE_COLUMN = 'Power-Package Power(Watts)';

// IA Clip Reason column
export const IA_CLIP_COLUMN = 'Turbo Parameters-IA Clip Reason';

// Default columns for the graph panels
export const DEFAULT_COLUMNS: Column[] = [
  // Panel 1: CPU Residency (calculated)
  {
    id: 'cpu_residency',
    label: 'CPU Residency',
    panel: 1,
    visible: true,
    columnName: 'CPU Residency'
  },
  // Panel 2: IA Clip Reason
  {
    id: 'ia_clip',
    label: 'IA Clip Reason',
    panel: 2,
    visible: true,
    columnName: IA_CLIP_COLUMN
  },
  // Panel 3: CPU Temperature (24 cores)
  ...Array.from({ length: 24 }, (_, i) => ({
    id: `cpu${i}_temp`,
    label: `CPU${i} Temperature`,
    panel: 3 as const,
    visible: true,
    columnName: TEMPERATURE_COLUMNS[i]
  })),
  // Panel 4: CPU Frequency (24 cores)
  ...Array.from({ length: 24 }, (_, i) => ({
    id: `cpu${i}_freq`,
    label: `CPU${i} Frequency`,
    panel: 4 as const,
    visible: true,
    columnName: FREQUENCY_COLUMNS[i]
  })),
  // Panel 5: Power
  {
    id: 'power_ia',
    label: 'IA Power',
    panel: 5,
    visible: true,
    columnName: POWER_IA_COLUMN
  },
  {
    id: 'power_package',
    label: 'Package Power',
    panel: 5,
    visible: true,
    columnName: POWER_PACKAGE_COLUMN
  }
];

// Color palette for 24 CPU cores (matching JMP style)
export const CPU_COLORS = [
  '#5470c6', '#91cc75', '#fac858', '#ee6666', '#73c0de', '#3ba272',
  '#fc8452', '#9a60b4', '#ea7ccc', '#d14a61', '#675bba', '#c23531',
  '#2f4554', '#61a0a8', '#d48265', '#749f83', '#ca8622', '#bda29a',
  '#6e7074', '#546570', '#c4ccd3', '#e69d87', '#8dc1a9', '#759aa0'
];

// Power colors
export const POWER_COLORS = {
  ia: '#ff6b6b',
  package: '#4ecdc4'
};
