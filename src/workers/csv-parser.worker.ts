import Papa from 'papaparse';

// Column name constants (duplicated since workers have separate context)
const TIME_COLUMN = 'Relative Time(mS)';
const CPU_CSTATE_COLUMNS = Array.from({ length: 24 }, (_, i) =>
  `CPU${i} CState Residency-C0(percent)`
);
const TEMPERATURE_COLUMNS = Array.from({ length: 24 }, (_, i) =>
  `CPU${i}-Temperature(Degree C)`
);
const FREQUENCY_COLUMNS = Array.from({ length: 24 }, (_, i) =>
  `CPU${i}-Frequency(MHz)`
);
const POWER_IA_COLUMN = 'Power-IA Power(Watts)';
const POWER_PACKAGE_COLUMN = 'Power-Package Power(Watts)';
const IA_CLIP_COLUMN = 'Turbo Parameters-IA Clip Reason';

// Types
interface PTATRow {
  fileName: string;
  time: number;
  cpuResidency: number;
  iaClipReason: string;
  temperatures: number[];
  frequencies: number[];
  powerIA: number;
  powerPackage: number;
  // Raw data for custom/dynamic columns - only populated when needed
  rawData: Record<string, number | string>;
}

interface AvailableColumn {
  id: string;
  name: string;
  type: 'numeric' | 'categorical' | 'unknown';
  sampleValues?: (string | number)[];
}

// Columns we already process (exclude from "available columns" for user selection)
const PROCESSED_COLUMNS = new Set([
  TIME_COLUMN,
  POWER_IA_COLUMN,
  POWER_PACKAGE_COLUMN,
  IA_CLIP_COLUMN,
  ...CPU_CSTATE_COLUMNS,
  ...TEMPERATURE_COLUMNS,
  ...FREQUENCY_COLUMNS
]);

// Worker message handlers
self.onmessage = async (event: MessageEvent) => {
  const { type, file } = event.data;

  if (type === 'parse') {
    try {
      await parseFile(file);
    } catch (error) {
      self.postMessage({
        type: 'error',
        fileName: file.name,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }
};

async function parseFile(file: File): Promise<void> {
  const fileName = file.name;
  const rows: PTATRow[] = [];

  // Track available columns and their sample values for type detection
  const columnSamples: Map<string, (string | number)[]> = new Map();
  let extraColumnNames: string[] = [];
  let headersProcessed = false;

  // Pre-calculate column indices for fast lookup
  let timeIdx = -1;
  let iaClipIdx = -1;
  let powerIAIdx = -1;
  let powerPackageIdx = -1;
  const cstateIndices: number[] = [];
  const tempIndices: number[] = [];
  const freqIndices: number[] = [];
  const extraColumnIndices: number[] = [];

  return new Promise((resolve, reject) => {
    Papa.parse(file, {
      // Use chunk mode for much better performance
      chunk: (results, parser) => {
        const data = results.data as string[][];

        // First chunk: process headers
        if (!headersProcessed && data.length > 0) {
          const headers = data[0];

          // Build column index map for O(1) lookup
          const headerMap = new Map<string, number>();
          headers.forEach((h, i) => headerMap.set(h, i));

          timeIdx = headerMap.get(TIME_COLUMN) ?? -1;
          iaClipIdx = headerMap.get(IA_CLIP_COLUMN) ?? -1;
          powerIAIdx = headerMap.get(POWER_IA_COLUMN) ?? -1;
          powerPackageIdx = headerMap.get(POWER_PACKAGE_COLUMN) ?? -1;

          // Get indices for C-state, temp, freq columns
          for (let i = 0; i < 24; i++) {
            cstateIndices.push(headerMap.get(CPU_CSTATE_COLUMNS[i]) ?? -1);
            tempIndices.push(headerMap.get(TEMPERATURE_COLUMNS[i]) ?? -1);
            freqIndices.push(headerMap.get(FREQUENCY_COLUMNS[i]) ?? -1);
          }

          // Find extra columns (not in PROCESSED_COLUMNS)
          headers.forEach((h, i) => {
            if (!PROCESSED_COLUMNS.has(h) && h.trim() !== '') {
              extraColumnNames.push(h);
              extraColumnIndices.push(i);
              columnSamples.set(h, []);
            }
          });

          headersProcessed = true;

          // Remove header row from data
          data.shift();
        }

        if (timeIdx === -1) {
          parser.abort();
          reject(new Error('Time column not found'));
          return;
        }

        // Process data rows in batch
        const batchSize = data.length;
        for (let rowIdx = 0; rowIdx < batchSize; rowIdx++) {
          const row = data[rowIdx];
          if (!row || row.length === 0) continue;

          // Parse time
          const timeStr = row[timeIdx];
          const time = parseFloat(timeStr);
          if (isNaN(time)) continue;

          // Calculate CPU Residency from C-State columns
          let cpuResidencySum = 0;
          for (let i = 0; i < 24; i++) {
            const idx = cstateIndices[i];
            if (idx >= 0) {
              const val = parseFloat(row[idx]);
              if (!isNaN(val)) cpuResidencySum += val;
            }
          }
          const cpuResidency = cpuResidencySum / 100;

          // Get IA Clip Reason
          const iaClipReason = iaClipIdx >= 0 ? (row[iaClipIdx] || '') : '';

          // Get temperatures - use typed array for speed
          const temperatures = new Array<number>(24);
          for (let i = 0; i < 24; i++) {
            const idx = tempIndices[i];
            if (idx >= 0) {
              const val = parseFloat(row[idx]);
              temperatures[i] = isNaN(val) ? 0 : val;
            } else {
              temperatures[i] = 0;
            }
          }

          // Get frequencies
          const frequencies = new Array<number>(24);
          for (let i = 0; i < 24; i++) {
            const idx = freqIndices[i];
            if (idx >= 0) {
              const val = parseFloat(row[idx]);
              frequencies[i] = isNaN(val) ? 0 : val;
            } else {
              frequencies[i] = 0;
            }
          }

          // Get power values
          const powerIA = powerIAIdx >= 0 ? (parseFloat(row[powerIAIdx]) || 0) : 0;
          const powerPackage = powerPackageIdx >= 0 ? (parseFloat(row[powerPackageIdx]) || 0) : 0;

          // Build rawData only for extra columns (lazy - only store non-empty)
          const rawData: Record<string, number | string> = {};
          for (let i = 0; i < extraColumnIndices.length; i++) {
            const idx = extraColumnIndices[i];
            const value = row[idx];
            if (value !== undefined && value !== null && value !== '') {
              const colName = extraColumnNames[i];
              // Try to parse as number
              const numVal = parseFloat(value);
              rawData[colName] = isNaN(numVal) ? value : numVal;

              // Collect samples (only first few rows)
              if (rows.length < 10) {
                const samples = columnSamples.get(colName);
                if (samples && samples.length < 5) {
                  samples.push(rawData[colName]);
                }
              }
            }
          }

          rows.push({
            fileName,
            time,
            cpuResidency,
            iaClipReason,
            temperatures,
            frequencies,
            powerIA,
            powerPackage,
            rawData
          });
        }

        // Send progress less frequently (every chunk)
        self.postMessage({
          type: 'progress',
          fileName,
          percent: Math.round((results.meta.cursor / file.size) * 100)
        });
      },

      complete: () => {
        // Build available columns list with type detection
        const availableColumns: AvailableColumn[] = [];

        for (const [colName, samples] of columnSamples) {
          // Determine column type based on samples
          const numericCount = samples.filter(v => typeof v === 'number').length;
          const columnType: 'numeric' | 'categorical' | 'unknown' =
            numericCount === samples.length ? 'numeric' :
            numericCount === 0 ? 'categorical' : 'unknown';

          availableColumns.push({
            id: sanitizeColumnId(colName),
            name: colName,
            type: columnType,
            sampleValues: samples.slice(0, 3)
          });
        }

        // Sort by name
        availableColumns.sort((a, b) => a.name.localeCompare(b.name));

        self.postMessage({
          type: 'result',
          fileName,
          rows,
          rowCount: rows.length,
          availableColumns
        });
        resolve();
      },

      error: (error) => {
        reject(new Error(`CSV parsing error: ${error.message}`));
      },

      // Performance optimizations
      skipEmptyLines: true,
      fastMode: false, // Need false for proper quoted field handling
      chunkSize: 1024 * 1024, // 1MB chunks for better throughput
    });
  });
}

// Convert column name to safe ID
function sanitizeColumnId(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

export {};
