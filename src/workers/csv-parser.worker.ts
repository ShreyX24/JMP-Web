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
}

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
  let totalRows = 0;
  let processedRows = 0;

  return new Promise((resolve, reject) => {
    Papa.parse(file, {
      header: true,
      dynamicTyping: true,
      skipEmptyLines: true,

      step: (results) => {
        totalRows++;
        const row = results.data as Record<string, unknown>;

        try {
          const ptaTRow = parseRow(row, fileName);
          if (ptaTRow) {
            rows.push(ptaTRow);
          }
        } catch {
          // Skip malformed rows
        }

        processedRows++;

        // Send progress updates every 100 rows
        if (processedRows % 100 === 0) {
          self.postMessage({
            type: 'progress',
            fileName,
            percent: Math.round((processedRows / Math.max(totalRows, 1)) * 100)
          });
        }
      },

      complete: () => {
        self.postMessage({
          type: 'result',
          fileName,
          rows,
          rowCount: rows.length
        });
        resolve();
      },

      error: (error) => {
        reject(new Error(`CSV parsing error: ${error.message}`));
      }
    });
  });
}

function parseRow(row: Record<string, unknown>, fileName: string): PTATRow | null {
  // Get time value
  const time = row[TIME_COLUMN];
  if (typeof time !== 'number' || isNaN(time)) {
    return null;
  }

  // Calculate CPU Residency from C-State columns
  let cpuResidencySum = 0;
  for (const col of CPU_CSTATE_COLUMNS) {
    const value = row[col];
    if (typeof value === 'number' && !isNaN(value)) {
      cpuResidencySum += value;
    }
  }
  const cpuResidency = cpuResidencySum / 100;

  // Get IA Clip Reason
  const iaClipReason = String(row[IA_CLIP_COLUMN] || '');

  // Get temperatures for all 24 CPUs
  const temperatures: number[] = [];
  for (const col of TEMPERATURE_COLUMNS) {
    const value = row[col];
    temperatures.push(typeof value === 'number' && !isNaN(value) ? value : 0);
  }

  // Get frequencies for all 24 CPUs
  const frequencies: number[] = [];
  for (const col of FREQUENCY_COLUMNS) {
    const value = row[col];
    frequencies.push(typeof value === 'number' && !isNaN(value) ? value : 0);
  }

  // Get power values
  const powerIA = typeof row[POWER_IA_COLUMN] === 'number' ? row[POWER_IA_COLUMN] : 0;
  const powerPackage = typeof row[POWER_PACKAGE_COLUMN] === 'number' ? row[POWER_PACKAGE_COLUMN] : 0;

  return {
    fileName,
    time,
    cpuResidency,
    iaClipReason,
    temperatures,
    frequencies,
    powerIA,
    powerPackage
  };
}

export {};
