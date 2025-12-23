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
  rawData: Record<string, number | string>;  // Raw data for custom columns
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
  iaClip: Array<[number, string, string]>;  // [time, category, fileName] - categorical
  iaClipCategories: string[];               // Unique IA Clip reason categories
  temperatures: Array<Array<[number, number, string]>>;
  frequencies: Array<Array<[number, number, string]>>;
  powerIA: Array<[number, number, string]>;
  powerPackage: Array<[number, number, string]>;
  dynamicColumns: Record<string, Array<[number, number | string, string]>>;
}

interface ProcessMessage {
  type: 'process';
  rows: PTATRow[];
  selectedFiles: string[];
  visibleColumns: Column[] | null; // null means process all columns
  downsampleThreshold: number;
  customColumns?: string[];  // Additional CSV columns to extract for custom panels
}

self.onmessage = (event: MessageEvent<ProcessMessage>) => {
  const { type, rows, selectedFiles, visibleColumns, downsampleThreshold, customColumns } = event.data;

  if (type === 'process') {
    try {
      const result = processData(rows, selectedFiles, visibleColumns, downsampleThreshold, customColumns || []);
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
  downsampleThreshold: number,
  customColumns: string[]
): ChartData {
  // Filter rows by selected files using Set for O(1) lookup
  const selectedFileSet = new Set(selectedFiles);

  // Initialize chart data arrays
  const cpuResidency: Array<[number, number, string]> = [];
  const iaClip: Array<[number, string, string]> = [];
  const temperatures: Array<Array<[number, number, string]>> = Array.from({ length: 24 }, () => []);
  const frequencies: Array<Array<[number, number, string]>> = Array.from({ length: 24 }, () => []);
  const powerIA: Array<[number, number, string]> = [];
  const powerPackage: Array<[number, number, string]> = [];
  const dynamicColumns: Record<string, Array<[number, number | string, string]>> = {};

  // Pre-initialize dynamic column arrays
  for (const colName of customColumns) {
    dynamicColumns[colName] = [];
  }

  // Track IA Clip categories in a single pass
  const iaClipCategoriesSet = new Set<string>();
  iaClipCategoriesSet.add('Not Clipped');

  // If visibleColumns is null, process ALL columns (visibility handled in UI)
  const processAll = visibleColumns === null;
  const visibleIds = processAll
    ? null
    : new Set(visibleColumns.filter(c => c.visible).map(c => c.id));

  // Single pass through data - filter, extract categories, and build chart data
  const rowCount = rows.length;
  for (let i = 0; i < rowCount; i++) {
    const row = rows[i];

    // Filter by selected file
    if (!selectedFileSet.has(row.fileName)) continue;

    const time = row.time;
    const fileName = row.fileName;

    // CPU Residency (Panel 1)
    if (processAll || visibleIds?.has('cpu_residency')) {
      cpuResidency.push([time, row.cpuResidency, fileName]);
    }

    // IA Clip Reason (Panel 2) - extract categories and build data
    if (processAll || visibleIds?.has('ia_clip')) {
      const clipReason = row.iaClipReason;
      if (!clipReason || clipReason === 'Not Clipped') {
        iaClip.push([time, 'Not Clipped', fileName]);
      } else {
        // Split and process semicolon-separated reasons
        const reasons = clipReason.split(';');
        for (let j = 0; j < reasons.length; j++) {
          const trimmed = reasons[j].trim();
          if (trimmed) {
            iaClipCategoriesSet.add(trimmed);
            iaClip.push([time, trimmed, fileName]);
          }
        }
      }
    }

    // Temperatures (Panel 3) - unroll loop for better performance
    const temps = row.temperatures;
    for (let j = 0; j < 24; j++) {
      if (processAll || visibleIds?.has(`cpu${j}_temp`)) {
        temperatures[j].push([time, temps[j], fileName]);
      }
    }

    // Frequencies (Panel 4)
    const freqs = row.frequencies;
    for (let j = 0; j < 24; j++) {
      if (processAll || visibleIds?.has(`cpu${j}_freq`)) {
        frequencies[j].push([time, freqs[j], fileName]);
      }
    }

    // Power (Panel 5)
    if (processAll || visibleIds?.has('power_ia')) {
      powerIA.push([time, row.powerIA, fileName]);
    }
    if (processAll || visibleIds?.has('power_package')) {
      powerPackage.push([time, row.powerPackage, fileName]);
    }

    // Custom columns (dynamic panels)
    const rawData = row.rawData;
    if (rawData) {
      for (let j = 0; j < customColumns.length; j++) {
        const colName = customColumns[j];
        const value = rawData[colName];
        if (value !== undefined) {
          dynamicColumns[colName].push([time, value, fileName]);
        }
      }
    }
  }

  // Build sorted categories (Not Clipped first, then alphabetical)
  const otherCategories = Array.from(iaClipCategoriesSet)
    .filter(c => c !== 'Not Clipped')
    .sort();
  const iaClipCategories = ['Not Clipped', ...otherCategories];

  // Apply LTTB downsampling if needed
  const shouldDownsample = downsampleThreshold > 0;

  return {
    cpuResidency: shouldDownsample && cpuResidency.length > downsampleThreshold
      ? lttbDownsample(cpuResidency, downsampleThreshold)
      : cpuResidency,
    iaClip,  // Categorical data - no downsampling
    iaClipCategories,
    temperatures: temperatures.map(t =>
      shouldDownsample && t.length > downsampleThreshold
        ? lttbDownsample(t, downsampleThreshold)
        : t
    ),
    frequencies: frequencies.map(f =>
      shouldDownsample && f.length > downsampleThreshold
        ? lttbDownsample(f, downsampleThreshold)
        : f
    ),
    powerIA: shouldDownsample && powerIA.length > downsampleThreshold
      ? lttbDownsample(powerIA, downsampleThreshold)
      : powerIA,
    powerPackage: shouldDownsample && powerPackage.length > downsampleThreshold
      ? lttbDownsample(powerPackage, downsampleThreshold)
      : powerPackage,
    dynamicColumns
  };
}

// Optimized LTTB downsampling - directly works on chart data format
function lttbDownsample(
  data: Array<[number, number, string]>,
  threshold: number
): Array<[number, number, string]> {
  const dataLength = data.length;
  if (threshold >= dataLength || threshold <= 2) {
    return data;
  }

  const sampled: Array<[number, number, string]> = new Array(threshold);
  sampled[0] = data[0];  // Always keep first point

  const bucketSize = (dataLength - 2) / (threshold - 2);

  let a = 0;  // Index of last selected point
  let sampledIdx = 1;

  for (let i = 0; i < threshold - 2; i++) {
    // Calculate point of next bucket (average)
    const avgRangeStart = Math.floor((i + 1) * bucketSize) + 1;
    const avgRangeEnd = Math.min(Math.floor((i + 2) * bucketSize) + 1, dataLength);

    let avgX = 0;
    let avgY = 0;
    for (let j = avgRangeStart; j < avgRangeEnd; j++) {
      avgX += data[j][0];
      avgY += data[j][1];
    }
    const avgRangeLength = avgRangeEnd - avgRangeStart;
    avgX /= avgRangeLength;
    avgY /= avgRangeLength;

    // Get range for this bucket
    const rangeStart = Math.floor(i * bucketSize) + 1;
    const rangeEnd = Math.floor((i + 1) * bucketSize) + 1;

    // Point a
    const pointAX = data[a][0];
    const pointAY = data[a][1];

    let maxArea = -1;
    let maxAreaIdx = rangeStart;

    // Find point with max triangle area
    for (let j = rangeStart; j < rangeEnd; j++) {
      const area = Math.abs(
        (pointAX - avgX) * (data[j][1] - pointAY) -
        (pointAX - data[j][0]) * (avgY - pointAY)
      );
      if (area > maxArea) {
        maxArea = area;
        maxAreaIdx = j;
      }
    }

    sampled[sampledIdx++] = data[maxAreaIdx];
    a = maxAreaIdx;
  }

  sampled[threshold - 1] = data[dataLength - 1];  // Always keep last point

  return sampled;
}

export {};
