// Worker message types - duplicated here since workers have separate context
interface PTATRow {
  fileName: string;
  time: number;
  cpuResidency: number;
  iaClipReason: string;
  temperatures: number[];
  frequencies: number[];
  powerIA: number;
  powerPackage: number;
}

interface Column {
  id: string;
  label: string;
  panel: 1 | 2 | 3 | 4 | 5;
  visible: boolean;
  columnName: string;
}

interface ChartData {
  cpuResidency: Array<[number, number, string]>;
  iaClip: Array<[number, number, string]>;
  temperatures: Array<Array<[number, number, string]>>;
  frequencies: Array<Array<[number, number, string]>>;
  powerIA: Array<[number, number, string]>;
  powerPackage: Array<[number, number, string]>;
}

interface ProcessMessage {
  type: 'process';
  rows: PTATRow[];
  selectedFiles: string[];
  visibleColumns: Column[] | null; // null means process all columns
  downsampleThreshold: number;
}

self.onmessage = (event: MessageEvent<ProcessMessage>) => {
  const { type, rows, selectedFiles, visibleColumns, downsampleThreshold } = event.data;

  if (type === 'process') {
    try {
      const result = processData(rows, selectedFiles, visibleColumns, downsampleThreshold);
      self.postMessage({ type: 'result', data: result });
    } catch (error) {
      self.postMessage({
        type: 'error',
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }
};

function processData(
  rows: PTATRow[],
  selectedFiles: string[],
  visibleColumns: Column[] | null,
  downsampleThreshold: number
): ChartData {
  // Filter rows by selected files
  const selectedFileSet = new Set(selectedFiles);
  const filteredRows = rows.filter(row => selectedFileSet.has(row.fileName));

  // Sort by time
  filteredRows.sort((a, b) => a.time - b.time);

  // Initialize chart data arrays
  const cpuResidency: Array<[number, number, string]> = [];
  const iaClip: Array<[number, number, string]> = [];
  const temperatures: Array<Array<[number, number, string]>> = Array.from({ length: 24 }, () => []);
  const frequencies: Array<Array<[number, number, string]>> = Array.from({ length: 24 }, () => []);
  const powerIA: Array<[number, number, string]> = [];
  const powerPackage: Array<[number, number, string]> = [];

  // If visibleColumns is null, process ALL columns (visibility handled in UI)
  const processAll = visibleColumns === null;
  const visibleIds = processAll
    ? null
    : new Set(visibleColumns.filter(c => c.visible).map(c => c.id));

  // Process each row - when processAll is true, include everything
  for (const row of filteredRows) {
    // CPU Residency (Panel 1)
    if (processAll || visibleIds?.has('cpu_residency')) {
      cpuResidency.push([row.time, row.cpuResidency, row.fileName]);
    }

    // IA Clip Reason (Panel 2) - convert to numeric for chart
    if (processAll || visibleIds?.has('ia_clip')) {
      const clipValue = parseClipReason(row.iaClipReason);
      iaClip.push([row.time, clipValue, row.fileName]);
    }

    // Temperatures (Panel 3) - always process all 24
    for (let i = 0; i < 24; i++) {
      if (processAll || visibleIds?.has(`cpu${i}_temp`)) {
        temperatures[i].push([row.time, row.temperatures[i], row.fileName]);
      }
    }

    // Frequencies (Panel 4) - always process all 24
    for (let i = 0; i < 24; i++) {
      if (processAll || visibleIds?.has(`cpu${i}_freq`)) {
        frequencies[i].push([row.time, row.frequencies[i], row.fileName]);
      }
    }

    // Power (Panel 5)
    if (processAll || visibleIds?.has('power_ia')) {
      powerIA.push([row.time, row.powerIA, row.fileName]);
    }
    if (processAll || visibleIds?.has('power_package')) {
      powerPackage.push([row.time, row.powerPackage, row.fileName]);
    }
  }

  // Apply LTTB downsampling if needed
  const shouldDownsample = downsampleThreshold > 0;

  return {
    cpuResidency: shouldDownsample ? lttbChartData(cpuResidency, downsampleThreshold) : cpuResidency,
    iaClip: shouldDownsample ? lttbChartData(iaClip, downsampleThreshold) : iaClip,
    temperatures: temperatures.map(t =>
      shouldDownsample && t.length > downsampleThreshold ? lttbChartData(t, downsampleThreshold) : t
    ),
    frequencies: frequencies.map(f =>
      shouldDownsample && f.length > downsampleThreshold ? lttbChartData(f, downsampleThreshold) : f
    ),
    powerIA: shouldDownsample ? lttbChartData(powerIA, downsampleThreshold) : powerIA,
    powerPackage: shouldDownsample ? lttbChartData(powerPackage, downsampleThreshold) : powerPackage
  };
}

// Convert IA Clip Reason string to numeric value for visualization
function parseClipReason(reason: string): number {
  if (!reason || reason === 'Not Clipped') {
    return 0;
  }

  const reasons = reason.split(';').filter(r => r.trim());
  let value = 0;

  for (const r of reasons) {
    const trimmed = r.trim();
    if (trimmed.includes('MAX_TURBO_LIMIT')) value += 1;
    else if (trimmed.includes('THERMAL')) value += 2;
    else if (trimmed.includes('POWER')) value += 3;
    else if (trimmed.includes('CURRENT')) value += 4;
    else if (trimmed.includes('VOLTAGE')) value += 5;
    else if (trimmed) value += 0.5;
  }

  return value;
}

// LTTB downsampling (inline implementation)
interface Point {
  x: number;
  y: number;
  meta?: string;
}

function lttb(data: Point[], threshold: number): Point[] {
  if (threshold >= data.length || threshold <= 2) {
    return data;
  }

  const sampled: Point[] = [];
  sampled.push(data[0]);

  const bucketSize = (data.length - 2) / (threshold - 2);

  let a = 0;

  for (let i = 0; i < threshold - 2; i++) {
    const avgRangeStart = Math.floor((i + 1) * bucketSize) + 1;
    const avgRangeEnd = Math.min(Math.floor((i + 2) * bucketSize) + 1, data.length);
    const avgRangeLength = avgRangeEnd - avgRangeStart;

    let avgX = 0;
    let avgY = 0;

    for (let j = avgRangeStart; j < avgRangeEnd; j++) {
      avgX += data[j].x;
      avgY += data[j].y;
    }
    avgX /= avgRangeLength;
    avgY /= avgRangeLength;

    const rangeStart = Math.floor(i * bucketSize) + 1;
    const rangeEnd = Math.floor((i + 1) * bucketSize) + 1;

    const pointA = data[a];
    let maxArea = -1;
    let maxAreaIndex = rangeStart;

    for (let j = rangeStart; j < rangeEnd; j++) {
      const area = Math.abs(
        (pointA.x - avgX) * (data[j].y - pointA.y) -
        (pointA.x - data[j].x) * (avgY - pointA.y)
      ) * 0.5;

      if (area > maxArea) {
        maxArea = area;
        maxAreaIndex = j;
      }
    }

    sampled.push(data[maxAreaIndex]);
    a = maxAreaIndex;
  }

  sampled.push(data[data.length - 1]);

  return sampled;
}

function lttbChartData(
  data: Array<[number, number, string]>,
  threshold: number
): Array<[number, number, string]> {
  if (data.length <= threshold) {
    return data;
  }

  const points: Point[] = data.map(([x, y, meta]) => ({ x, y, meta }));
  const sampled = lttb(points, threshold);

  return sampled.map(p => [p.x, p.y, p.meta || ''] as [number, number, string]);
}

export {};
