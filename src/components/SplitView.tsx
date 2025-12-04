import { useState, useCallback } from 'react';
import GraphBuilder from './GraphBuilder';
import type { ChartData, Column, ZoomState } from '../types/ptat.types';

interface SplitViewProps {
  layout: 'horizontal' | 'vertical';
  dataA: ChartData | null;
  dataB: ChartData | null;
  visibleColumnsA: Column[];
  visibleColumnsB: Column[];
  syncZoom: boolean;
  isLoadingA: boolean;
  isLoadingB: boolean;
  labelA?: string;
  labelB?: string;
}

export default function SplitView({
  layout,
  dataA,
  dataB,
  visibleColumnsA,
  visibleColumnsB,
  syncZoom,
  isLoadingA,
  isLoadingB,
  labelA = 'Source A',
  labelB = 'Source B'
}: SplitViewProps) {
  const [zoomState, setZoomState] = useState<ZoomState>({ start: 0, end: 100 });

  const handleZoomChangeA = useCallback((zoom: ZoomState) => {
    if (syncZoom) {
      setZoomState(zoom);
    }
  }, [syncZoom]);

  const handleZoomChangeB = useCallback((zoom: ZoomState) => {
    if (syncZoom) {
      setZoomState(zoom);
    }
  }, [syncZoom]);

  const containerClass = layout === 'horizontal'
    ? 'flex flex-row h-full'
    : 'flex flex-col h-full';

  const chartClass = layout === 'horizontal'
    ? 'w-1/2 h-full border-r border-gray-200 last:border-r-0'
    : 'w-full flex-1 min-h-0 border-b border-gray-200 last:border-b-0 overflow-hidden';

  return (
    <div className={containerClass}>
      {/* Chart A */}
      <div className={`${chartClass} relative`}>
        <div className="absolute top-2 left-2 z-10 px-2 py-1 bg-blue-500 text-white text-xs font-medium rounded">
          {labelA}
        </div>
        <GraphBuilder
          data={dataA}
          visibleColumns={visibleColumnsA}
          smoothingEnabled={true}
          isLoading={isLoadingA}
          onZoomChange={handleZoomChangeA}
          externalZoom={syncZoom ? zoomState : undefined}
          chartId="chartA"
          compact={layout === 'vertical'}
        />
      </div>

      {/* Chart B */}
      <div className={`${chartClass} relative`}>
        <div className="absolute top-2 left-2 z-10 px-2 py-1 bg-green-500 text-white text-xs font-medium rounded">
          {labelB}
        </div>
        <GraphBuilder
          data={dataB}
          visibleColumns={visibleColumnsB}
          smoothingEnabled={true}
          isLoading={isLoadingB}
          onZoomChange={handleZoomChangeB}
          externalZoom={syncZoom ? zoomState : undefined}
          chartId="chartB"
          compact={layout === 'vertical'}
        />
      </div>
    </div>
  );
}
