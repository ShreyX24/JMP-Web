# PTAT Web Analyzer

A high-performance web application for analyzing Intel CPU thermal and performance data from PTAT (Power Thermal Analysis Tool) CSV trace files. Built with React, TypeScript, and Apache ECharts.

![PTAT Analyzer Screenshot](docs/screenshot.png)

## Features

- **Multi-Panel Chart Visualization**: CPU Residency, IA Clip Reason, Temperature (24 cores), Frequency (24 cores), and Power metrics
- **Multi-Source Comparison**: Compare up to 6 datasets side-by-side
  - Viewport-aware limits (2 sources on laptop, 3-6 on larger screens)
  - Horizontal, vertical, and grid layouts
  - Synchronized zoom across all sources
- **Pop-out Control Panel**: Detach controls to a separate window for multi-monitor setups
- **Web Worker Processing**: Non-blocking CSV parsing and data processing
- **Interactive Charts**: Zoom, pan, and hover tooltips with ECharts
- **Instant Column Visibility Toggle**: Show/hide data series without re-rendering

## Tech Stack

- **React 18** + **TypeScript** + **Vite**
- **Apache ECharts** for high-performance charting
- **Tailwind CSS** for styling
- **Web Workers** for background processing
- **BroadcastChannel API** for cross-window communication
- **IndexedDB** (via Dexie) for local data caching

## Getting Started

### Prerequisites

- Node.js 18+
- npm or yarn

### Installation

```bash
# Clone the repository
git clone https://github.com/ShreyX24/JMP-Web.git
cd JMP-Web

# Install dependencies
npm install

# Start development server
npm run dev
```

The app will be available at `http://localhost:5173`

### Building for Production

```bash
npm run build
```

Output will be in the `dist/` folder.

## Usage

1. **Load Data**: Click the folder icon to select a folder containing PTAT CSV files
2. **Compare Sources**: Click the comparison button (⊟) to enter comparison mode
3. **Add Sources**: Use A, B, C... buttons to load different datasets
4. **Toggle Columns**: Use the sidebar to show/hide specific metrics
5. **Pop-out Controls**: Click ⧉ to detach controls to a separate window

## Integration Guide

### Embedding in Another Web App

#### Option 1: iframe Embed

```html
<iframe
  src="https://your-domain.com/ptat-analyzer/"
  width="100%"
  height="800px"
  frameborder="0">
</iframe>
```

#### Option 2: As a React Component

1. Copy the `src/components/` folder to your project
2. Install required dependencies:

```bash
npm install echarts react-router-dom
```

3. Import and use the GraphBuilder component:

```tsx
import GraphBuilder from './components/GraphBuilder';
import type { ChartData, Column } from './types/ptat.types';

function MyApp() {
  const [chartData, setChartData] = useState<ChartData | null>(null);
  const [columns, setColumns] = useState<Column[]>([...]);

  return (
    <GraphBuilder
      data={chartData}
      visibleColumns={columns}
      smoothingEnabled={true}
      isLoading={false}
    />
  );
}
```

#### Option 3: Using the Data Processing Pipeline

Extract the data processing logic for use with your own visualization:

```tsx
import { parseCSV } from './utils/csvParser';
import { processData } from './workers/data-processor.worker';

// Parse CSV files
const rows = await parseCSV(file);

// Process for charting
const chartData = processData(rows, selectedFiles, downsampleThreshold);
```

### Data Format

PTAT CSV files should contain columns:
- `Relative Time (mS)` - Timestamp
- `CPU Residency` - CPU residency percentage
- `IA Clip Reason` - Clip reason code
- `Core 0-23 Temperature` - Per-core temperatures
- `Core 0-23 Frequency` - Per-core frequencies
- `Power IA`, `Power Package` - Power metrics

### API Reference

#### GraphBuilder Props

| Prop | Type | Description |
|------|------|-------------|
| `data` | `ChartData \| null` | Processed chart data |
| `visibleColumns` | `Column[]` | Which columns to display |
| `smoothingEnabled` | `boolean` | Enable line smoothing |
| `isLoading` | `boolean` | Show loading state |
| `onZoomChange` | `(zoom: ZoomState) => void` | Zoom change callback |
| `externalZoom` | `ZoomState` | External zoom control |
| `chartId` | `string` | Unique chart identifier |
| `compact` | `boolean` | Compact mode for smaller displays |

#### MultiSourceView Props

| Prop | Type | Description |
|------|------|-------------|
| `sources` | `DataSource[]` | Array of data sources |
| `layout` | `'horizontal' \| 'vertical' \| 'grid'` | Layout mode |
| `syncZoom` | `boolean` | Synchronize zoom across sources |
| `visibleColumns` | `Column[]` | Shared visible columns |
| `independentControls` | `boolean` | Per-source column control |

### Custom Hooks

#### useViewportComparison

Detects screen size and determines max comparison sources:

```tsx
const { maxComparisons, isWideScreen } = useViewportComparison(unlimitedMode);
```

#### usePopoutSync

Enables cross-window state synchronization:

```tsx
const { openPopout, isPoppedOut, sendStateUpdate } = usePopoutSync({
  onFilterChange: (sourceId, filterState) => { ... },
  onComparisonChange: (comparison) => { ... },
});
```

#### useMultiScreenDetection

Detects multiple monitors for pop-out recommendations:

```tsx
const { hasMultipleScreens, screenCount } = useMultiScreenDetection();
```

## Project Structure

```
src/
├── components/
│   ├── GraphBuilder.tsx      # Main chart component
│   ├── MultiSourceView.tsx   # Multi-source comparison view
│   ├── ControlPanel.tsx      # Sidebar controls
│   ├── ComparisonControls.tsx # Bottom comparison bar
│   ├── FileUploadZone.tsx    # File/folder upload
│   └── LocalDataFilter.tsx   # Column selectors
├── hooks/
│   ├── useViewportComparison.ts  # Viewport detection
│   ├── usePopoutSync.ts          # Cross-window sync
│   └── useMultiScreenDetection.ts # Multi-monitor detection
├── pages/
│   └── PopoutControls.tsx    # Standalone controls page
├── types/
│   └── ptat.types.ts         # TypeScript interfaces
├── utils/
│   ├── columnDefinitions.ts  # Default column config
│   └── db.ts                 # IndexedDB utilities
├── workers/
│   ├── csv-parser.worker.ts  # CSV parsing worker
│   └── data-processor.worker.ts # Data processing worker
├── App.tsx                   # Main application
└── main.tsx                  # Entry point with routing
```

## Performance Considerations

- **Downsampling**: Large datasets are automatically downsampled to 2000 points per series
- **Web Workers**: CSV parsing and data processing run in background threads
- **ECharts Optimization**: Uses `legend.selected` for instant visibility toggles
- **Lazy Loading**: Charts render only visible data ranges

## License

MIT License - see LICENSE file for details.

## Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request
