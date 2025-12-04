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
}

export interface ProcessedData {
  rows: PTATRow[];
  fileNames: string[];
  timeRange: [number, number];
}

export interface Column {
  id: string;
  label: string;
  panel: 1 | 2 | 3 | 4 | 5;
  visible: boolean;
  columnName: string;
}

export interface FilterState {
  selectedFile: string | null;
  visibleColumns: Column[];
}

export interface ChartData {
  cpuResidency: Array<[number, number, string]>;  // [time, value, fileName]
  iaClip: Array<[number, number, string]>;
  temperatures: Array<Array<[number, number, string]>>;  // 24 arrays
  frequencies: Array<Array<[number, number, string]>>;   // 24 arrays
  powerIA: Array<[number, number, string]>;
  powerPackage: Array<[number, number, string]>;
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
