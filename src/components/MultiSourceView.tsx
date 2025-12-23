import { useState, useCallback } from 'react';
import GraphBuilder from './GraphBuilder';
import type { DataSource, Column, ZoomState, CustomPanel, PanelConfigWithSettings } from '../types/ptat.types';
import { SOURCE_COLORS } from '../types/ptat.types';

interface MultiSourceViewProps {
  sources: DataSource[];
  layout: 'horizontal' | 'vertical' | 'grid';
  syncZoom: boolean;
  visibleColumns: Column[];  // Shared columns (when not independent)
  independentControls: boolean;
  customPanels?: CustomPanel[];  // Dynamic panels for additional columns
  panelConfigs?: PanelConfigWithSettings[];  // Panel configuration with order and settings
}

export default function MultiSourceView({
  sources,
  layout,
  syncZoom,
  visibleColumns,
  independentControls,
  customPanels = [],
  panelConfigs = []
}: MultiSourceViewProps) {
  const [zoomState, setZoomState] = useState<ZoomState>({ start: 0, end: 100 });

  const handleZoomChange = useCallback((zoom: ZoomState) => {
    if (syncZoom) {
      setZoomState(zoom);
    }
  }, [syncZoom]);

  // Filter sources that have data
  const activeSources = sources.filter(s => s.fileNames.length > 0 || s.isLoading);

  if (activeSources.length === 0) {
    return (
      <div className="flex items-center justify-center h-full bg-gray-100">
        <div className="text-center">
          <svg
            className="mx-auto h-16 w-16 text-gray-300"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={1}
              d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
            />
          </svg>
          <p className="mt-4 text-lg text-gray-500">
            Load data into sources to view graphs
          </p>
          <p className="mt-2 text-sm text-gray-400">
            Use the source buttons (A, B, C...) to load datasets
          </p>
        </div>
      </div>
    );
  }

  // Calculate container and chart classes based on layout and source count
  const getLayoutClasses = () => {
    const count = activeSources.length;

    if (layout === 'horizontal') {
      return {
        container: 'flex flex-row h-full gap-4 p-2 bg-gray-200',
        chart: `h-full bg-white rounded shadow-sm overflow-hidden flex-shrink-0`,
        style: { width: `calc((100% - ${(count - 1) * 16}px) / ${count})` }
      };
    } else if (layout === 'vertical') {
      return {
        container: 'flex flex-col h-full gap-4 p-2 bg-gray-200',
        chart: 'w-full flex-1 min-h-0 bg-white rounded shadow-sm overflow-hidden',
        style: {}
      };
    } else {
      // Grid layout (2x2) - for future
      return {
        container: 'grid grid-cols-2 grid-rows-2 h-full gap-4 p-2 bg-gray-200',
        chart: 'bg-white rounded shadow-sm overflow-hidden',
        style: {}
      };
    }
  };

  const layoutClasses = getLayoutClasses();

  return (
    <div className={layoutClasses.container}>
      {activeSources.map((source) => {
        const colors = SOURCE_COLORS[source.id];
        const columns = independentControls ? source.filterState.visibleColumns : visibleColumns;

        return (
          <div
            key={source.id}
            className={`${layoutClasses.chart} relative`}
            style={layoutClasses.style}
          >
            {/* Source label badge */}
            <div className={`absolute top-2 left-2 z-10 px-2 py-1 ${colors.bg} text-white text-xs font-medium rounded`}>
              {source.filterState.selectedFile || `Source ${source.id}`}
            </div>

            <GraphBuilder
              data={source.chartData}
              visibleColumns={columns}
              smoothingEnabled={true}
              isLoading={source.isLoading || source.isProcessing}
              onZoomChange={handleZoomChange}
              externalZoom={syncZoom ? zoomState : undefined}
              chartId={`chart${source.id}`}
              compact={layout === 'vertical' || activeSources.length > 2}
              customPanels={customPanels}
              panelConfigs={panelConfigs}
            />
          </div>
        );
      })}
    </div>
  );
}
