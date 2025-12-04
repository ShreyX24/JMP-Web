import { useState, useEffect } from 'react';
import { usePopoutSync } from '../hooks/usePopoutSync';
import { FileNameSelector, ColumnSelector } from '../components/LocalDataFilter';
import type { SourceId, FilterState, ComparisonState, Column } from '../types/ptat.types';
import { SOURCE_COLORS } from '../types/ptat.types';

interface SourceData {
  id: SourceId;
  filterState: FilterState;
  fileNames: string[];
}

export default function PopoutControls() {
  const [isConnected, setIsConnected] = useState(false);
  const [sources, setSources] = useState<SourceData[]>([]);
  const [comparison, setComparison] = useState<ComparisonState>({
    enabled: true,
    layout: 'horizontal',
    syncZoom: true,
    independentControls: false,
    unlimitedMode: false
  });

  const { sendFilterChange, sendComparisonChange } = usePopoutSync({
    onFilterChange: (sourceId, filterState) => {
      setSources(prev => prev.map(s =>
        s.id === sourceId ? { ...s, filterState: { ...s.filterState, ...filterState } } : s
      ));
    },
    onComparisonChange: (comp) => {
      setComparison(prev => ({ ...prev, ...comp }));
    },
    onSourceSelect: (sourceId, fileName) => {
      setSources(prev => prev.map(s =>
        s.id === sourceId ? { ...s, filterState: { ...s.filterState, selectedFile: fileName } } : s
      ));
    },
    onVisibleColumnsChange: () => {
      setIsConnected(true);
    }
  });

  // Request state from main window on mount
  useEffect(() => {
    const channel = new BroadcastChannel('ptat-popout-sync');

    const handleMessage = (event: MessageEvent) => {
      const { type, payload } = event.data;

      if (type === 'state_update' && payload) {
        if (payload.sources) {
          setSources(payload.sources.map((s: SourceData) => ({
            id: s.id,
            filterState: s.filterState,
            fileNames: s.fileNames || []
          })));
        }
        if (payload.comparison) {
          setComparison(payload.comparison);
        }
        setIsConnected(true);
      } else if (type === 'pong') {
        setIsConnected(true);
      }
    };

    channel.addEventListener('message', handleMessage);

    // Request initial state - ping the main window
    channel.postMessage({ type: 'ping', timestamp: Date.now() });

    return () => {
      channel.removeEventListener('message', handleMessage);
      channel.close();
    };
  }, []);

  const handleFileSelect = (sourceId: SourceId, fileName: string | null) => {
    sendFilterChange(sourceId, { selectedFile: fileName });
    setSources(prev => prev.map(s =>
      s.id === sourceId ? { ...s, filterState: { ...s.filterState, selectedFile: fileName } } : s
    ));
  };

  const handleColumnsChange = (sourceId: SourceId, columns: Column[]) => {
    if (comparison.independentControls) {
      sendFilterChange(sourceId, { visibleColumns: columns });
      setSources(prev => prev.map(s =>
        s.id === sourceId ? { ...s, filterState: { ...s.filterState, visibleColumns: columns } } : s
      ));
    } else {
      // Shared columns - update all sources
      sendFilterChange(sourceId, { visibleColumns: columns });
      setSources(prev => prev.map(s => ({
        ...s,
        filterState: { ...s.filterState, visibleColumns: columns }
      })));
    }
  };

  // Get shared columns from first source
  const sharedColumns = sources[0]?.filterState.visibleColumns || [];

  return (
    <div className="h-screen flex flex-col bg-gray-100">
      {/* Header */}
      <header className="bg-gray-800 text-white px-4 py-2 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <span className="text-lg font-semibold">PTAT Controls</span>
          <span className={`text-xs px-2 py-0.5 rounded ${isConnected ? 'bg-green-500' : 'bg-red-500'}`}>
            {isConnected ? 'Connected' : 'Disconnected'}
          </span>
        </div>
        <button
          onClick={() => window.close()}
          className="text-gray-400 hover:text-white text-lg"
          title="Close"
        >
          ✕
        </button>
      </header>

      {/* Split view for sources */}
      <div className="flex-1 flex overflow-hidden">
        {sources.map(source => {
          const colors = SOURCE_COLORS[source.id];
          const hasData = source.fileNames.length > 0;

          return (
            <div
              key={source.id}
              className="flex-1 flex flex-col border-r border-gray-300 last:border-r-0 overflow-hidden"
            >
              {/* Source header */}
              <div className={`${colors.bg} text-white px-3 py-2 shrink-0`}>
                <span className="font-medium">Source {source.id}</span>
                {source.filterState.selectedFile && (
                  <span className="ml-2 text-xs opacity-75">
                    ({source.filterState.selectedFile})
                  </span>
                )}
              </div>

              {/* Source content */}
              <div className="flex-1 flex flex-col overflow-hidden bg-white">
                {hasData ? (
                  <>
                    {/* File selector */}
                    <div className="p-3 border-b border-gray-200 shrink-0">
                      <FileNameSelector
                        fileNames={source.fileNames}
                        selectedFile={source.filterState.selectedFile}
                        onChange={(fileName) => handleFileSelect(source.id, fileName)}
                      />
                    </div>

                    {/* Column selector - only show in independent mode or for first source */}
                    {(comparison.independentControls || source.id === sources[0]?.id) && (
                      <div className="flex-1 overflow-y-auto p-3">
                        <ColumnSelector
                          columns={comparison.independentControls ? source.filterState.visibleColumns : sharedColumns}
                          onChange={(columns) => handleColumnsChange(source.id, columns)}
                        />
                      </div>
                    )}

                    {/* Show message for non-first sources in shared mode */}
                    {!comparison.independentControls && source.id !== sources[0]?.id && (
                      <div className="flex-1 flex items-center justify-center p-4">
                        <p className="text-sm text-gray-400 text-center">
                          Column visibility is shared.<br />
                          Enable "Independent Filters" for per-source control.
                        </p>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="flex-1 flex items-center justify-center p-4">
                    <p className="text-sm text-gray-400 text-center">
                      No data loaded.<br />
                      Load data in main window.
                    </p>
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {/* Empty state when no sources */}
        {sources.length === 0 && (
          <div className="flex-1 flex items-center justify-center">
            <p className="text-gray-500">Waiting for connection to main window...</p>
          </div>
        )}
      </div>

      {/* Footer with comparison controls */}
      <div className="bg-gray-200 px-4 py-2 border-t border-gray-300 shrink-0">
        <div className="flex items-center gap-4 text-sm">
          <span className="text-gray-600 font-medium">Layout:</span>
          <div className="flex gap-1">
            {(['horizontal', 'vertical'] as const).map(layout => (
              <button
                key={layout}
                onClick={() => sendComparisonChange({ layout })}
                className={`px-2 py-1 rounded text-xs ${
                  comparison.layout === layout
                    ? 'bg-blue-500 text-white'
                    : 'bg-white text-gray-600 hover:bg-gray-100'
                }`}
              >
                {layout === 'horizontal' ? '▤' : '▥'}
              </button>
            ))}
          </div>

          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={comparison.syncZoom}
              onChange={(e) => sendComparisonChange({ syncZoom: e.target.checked })}
              className="h-4 w-4"
            />
            <span className="text-gray-600">Sync Zoom</span>
          </label>

          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={comparison.independentControls}
              onChange={(e) => sendComparisonChange({ independentControls: e.target.checked })}
              className="h-4 w-4"
            />
            <span className="text-gray-600">Independent Filters</span>
          </label>
        </div>
      </div>
    </div>
  );
}
