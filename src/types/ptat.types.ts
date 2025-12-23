export interface PTATFile {
  id?: number;
  name: string;
  size: number;
  rowCount: number;
  uploadedAt: Date;
}

export interface PTATRow {
  fileName: string;
  time: number;
  cpuResidency: number;
  iaClipReason: string;
  temperatures: number[];  // 24 values
  frequencies: number[];   // 24 values
  powerIA: number;
  powerPackage: number;
  rawData: Record<string, number | string>;  // Raw data for custom columns
}

// Custom panel for dynamic chart columns
export interface CustomPanel {
  id: string;
  columnName: string;  // Original CSV column name
  title: string;       // Display title
  type: 'numeric' | 'categorical';
  visible: boolean;
}

export interface ProcessedData {
  rows: PTATRow[];
  fileNames: string[];
  timeRange: [number, number];
}

export interface Column {
  id: string;
  label: string;
  panel: 1 | 2 | 3 | 4 | 5 | 6;  // 6 is for custom/dynamic columns
  visible: boolean;
  columnName: string;
}

export interface FilterState {
  selectedFile: string | null;
  visibleColumns: Column[];
}

export interface ChartData {
  cpuResidency: Array<[number, number, string]>;  // [time, value, fileName]
  iaClip: Array<[number, string, string]>;        // [time, category, fileName] - categorical
  iaClipCategories: string[];                     // Unique IA Clip reason categories
  temperatures: Array<Array<[number, number, string]>>;  // 24 arrays
  frequencies: Array<Array<[number, number, string]>>;   // 24 arrays
  powerIA: Array<[number, number, string]>;
  powerPackage: Array<[number, number, string]>;
  // Dynamic columns for extensible panels
  dynamicColumns: Record<string, Array<[number, number | string, string]>>;
}

// Panel configuration for extensible charts
export type PanelType = 'numeric' | 'categorical' | 'multi-line';

export interface PanelConfig {
  id: string;
  title: string;
  columnId: string;           // CSV column identifier
  type: PanelType;
  height: number;             // Panel height in pixels
  visible: boolean;
  yAxisLabel?: string;
  categories?: string[];      // For categorical panels
}

// Message types for workers
export interface ParseWorkerMessage {
  type: 'parse';
  file: File;
}

export interface ParseWorkerResult {
  type: 'result';
  rows: PTATRow[];
  fileName: string;
  rowCount: number;
}

export interface ParseWorkerProgress {
  type: 'progress';
  fileName: string;
  percent: number;
}

export interface ParseWorkerError {
  type: 'error';
  fileName: string;
  error: string;
}

// Comparison mode types
export type SourceId = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';

export interface DataSource {
  id: SourceId;              // Source identifier (A, B, C, D, E, F)
  fileNames: string[];
  allRows: PTATRow[];
  chartData: ChartData | null;
  filterState: FilterState;
  isLoading: boolean;        // Loading state per source
  isProcessing: boolean;     // Processing state per source
  availableColumns?: AvailableColumn[];  // Columns available from CSV
}

// Available column info from CSV parsing
export interface AvailableColumn {
  id: string;           // Unique identifier (sanitized column name)
  name: string;         // Original column name from CSV
  type: 'numeric' | 'categorical' | 'unknown';
  sampleValues?: (string | number)[];
}

export interface ComparisonState {
  enabled: boolean;
  layout: 'horizontal' | 'vertical' | 'grid';  // grid for future 2x2 layout
  syncZoom: boolean;
  independentControls: boolean;
  unlimitedMode: boolean;    // For wide screens (>=2560px) to allow up to 6 sources
}

// Source colors for visual distinction
export const SOURCE_COLORS: Record<SourceId, { bg: string; text: string; border: string }> = {
  A: { bg: 'bg-blue-500', text: 'text-blue-700', border: 'border-blue-500' },
  B: { bg: 'bg-green-500', text: 'text-green-700', border: 'border-green-500' },
  C: { bg: 'bg-purple-500', text: 'text-purple-700', border: 'border-purple-500' },
  D: { bg: 'bg-orange-500', text: 'text-orange-700', border: 'border-orange-500' },
  E: { bg: 'bg-pink-500', text: 'text-pink-700', border: 'border-pink-500' },
  F: { bg: 'bg-cyan-500', text: 'text-cyan-700', border: 'border-cyan-500' },
};

export interface ZoomState {
  start: number;
  end: number;
}

// Reference line for Y-axis
export interface ReferenceLine {
  id: string;
  value: number;
  label?: string;
  color: string;
  lineStyle: 'solid' | 'dashed' | 'dotted';
}

// Per-panel settings for customization
export interface PanelSettings {
  id: string;                     // Panel identifier (e.g., 'panel1', 'panel3', 'custom_xyz')
  order: number;                  // Display order (0-based)
  yAxisMin?: number;              // Custom Y-axis minimum (undefined = auto)
  yAxisMax?: number;              // Custom Y-axis maximum (undefined = auto)
  showMajorGrid: boolean;         // Show major grid lines
  showMinorGrid: boolean;         // Show minor grid lines
  referenceLines: ReferenceLine[];
}

// Panel configuration with settings
export interface PanelConfigWithSettings {
  id: string;
  title: string;
  type: 'fixed' | 'custom';
  panelNumber: number;            // Original panel number (1-5 for fixed, 6+ for custom)
  settings: PanelSettings;
}

// Default panel settings
export const DEFAULT_PANEL_SETTINGS: Omit<PanelSettings, 'id' | 'order'> = {
  showMajorGrid: false,
  showMinorGrid: false,
  referenceLines: []
};

// Default panel configurations
export const DEFAULT_PANEL_CONFIGS: PanelConfigWithSettings[] = [
  { id: 'panel1', title: 'CPU Residency', type: 'fixed', panelNumber: 1, settings: { id: 'panel1', order: 0, ...DEFAULT_PANEL_SETTINGS } },
  { id: 'panel2', title: 'IA Clip Reason', type: 'fixed', panelNumber: 2, settings: { id: 'panel2', order: 1, ...DEFAULT_PANEL_SETTINGS } },
  { id: 'panel3', title: 'Temperature', type: 'fixed', panelNumber: 3, settings: { id: 'panel3', order: 2, yAxisMin: 20, yAxisMax: 100, ...DEFAULT_PANEL_SETTINGS } },
  { id: 'panel4', title: 'Frequency', type: 'fixed', panelNumber: 4, settings: { id: 'panel4', order: 3, yAxisMin: 2000, yAxisMax: 5600, ...DEFAULT_PANEL_SETTINGS } },
  { id: 'panel5', title: 'Power', type: 'fixed', panelNumber: 5, settings: { id: 'panel5', order: 4, ...DEFAULT_PANEL_SETTINGS } },
];
