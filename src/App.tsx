import { useState, useCallback, useEffect, useRef } from 'react';
import FileUploadZone from './components/FileUploadZone';
import ControlPanel from './components/ControlPanel';
import GraphBuilder from './components/GraphBuilder';
import MultiSourceView from './components/MultiSourceView';
import ComparisonControls from './components/ComparisonControls';
import { DEFAULT_COLUMNS } from './utils/columnDefinitions';
import { useViewportComparison } from './hooks/useViewportComparison';
import { usePopoutSync } from './hooks/usePopoutSync';
import { useMultiScreenDetection } from './hooks/useMultiScreenDetection';
import {
  clearAllData,
  saveFileMetadata,
  saveRows,
  getAllRows,
  hasData,
  getAllFileNames
} from './utils/db';
import type { FilterState, PTATRow, ComparisonState, DataSource, SourceId, CustomPanel, AvailableColumn, PanelConfigWithSettings, PanelSettings } from './types/ptat.types';
import { SOURCE_COLORS, DEFAULT_PANEL_CONFIGS } from './types/ptat.types';

// Default filter state
const DEFAULT_FILTER_STATE: FilterState = {
  selectedFile: null,
  visibleColumns: [...DEFAULT_COLUMNS]
};

// Default comparison state
const DEFAULT_COMPARISON_STATE: ComparisonState = {
  enabled: false,
  layout: 'horizontal',
  syncZoom: true,
  independentControls: false,
  unlimitedMode: false
};

// Downsampling threshold - balance between detail and performance
const DOWNSAMPLE_THRESHOLD = 3000;

// All possible source IDs
const ALL_SOURCE_IDS: SourceId[] = ['A', 'B', 'C', 'D', 'E', 'F'];

// Create empty data source
const createEmptyDataSource = (id: SourceId): DataSource => ({
  id,
  fileNames: [],
  allRows: [],
  chartData: null,
  filterState: { ...DEFAULT_FILTER_STATE, visibleColumns: [...DEFAULT_COLUMNS] },
  isLoading: false,
  isProcessing: false
});

function App() {
  // Comparison mode state
  const [comparison, setComparison] = useState<ComparisonState>(DEFAULT_COMPARISON_STATE);

  // Dynamic sources array
  const [sources, setSources] = useState<DataSource[]>([createEmptyDataSource('A')]);

  // Parse progress
  const [parseProgress, setParseProgress] = useState<{ fileName: string; percent: number } | null>(null);
  const [activeUploadId, setActiveUploadId] = useState<SourceId | null>(null);

  // Custom panels for dynamic columns
  const [customPanels, setCustomPanels] = useState<CustomPanel[]>([]);

  // Available columns discovered from CSV (for column picker UI)
  const [availableColumns, setAvailableColumns] = useState<AvailableColumn[]>([]);

  // Panel configurations (order, settings, reference lines)
  const [panelConfigs, setPanelConfigs] = useState<PanelConfigWithSettings[]>(() =>
    DEFAULT_PANEL_CONFIGS.map(config => ({ ...config, settings: { ...config.settings } }))
  );

  // Viewport detection
  const { maxComparisons, isWideScreen } = useViewportComparison(comparison.unlimitedMode);

  // Multi-screen detection and popout
  const { hasMultipleScreens } = useMultiScreenDetection();
  const [showPopoutTooltip, setShowPopoutTooltip] = useState(false);
  const [popoutTooltipDismissed, setPopoutTooltipDismissed] = useState(false);

  // Get current state for popout (needs to be a ref to avoid stale closures)
  const getPopoutState = useCallback(() => {
    const firstSource = sources.find(s => s.id === 'A') || sources[0];
    return {
      sources: sources.map(s => ({ id: s.id, filterState: s.filterState, fileNames: s.fileNames })),
      comparison,
      visibleColumns: firstSource?.filterState.visibleColumns || DEFAULT_COLUMNS
    };
  }, [sources, comparison]);

  // Popout sync
  const { openPopout, isPoppedOut, sendStateUpdate } = usePopoutSync({
    onFilterChange: (sourceId, filterState) => {
      setSources(prev => prev.map(s =>
        s.id === sourceId
          ? { ...s, filterState: { ...s.filterState, ...filterState } }
          : s
      ));
    },
    onComparisonChange: (comp) => {
      setComparison(prev => ({ ...prev, ...comp }));
    },
    onSourceSelect: (sourceId, fileName) => {
      setSources(prev => prev.map(s =>
        s.id === sourceId
          ? { ...s, filterState: { ...s.filterState, selectedFile: fileName } }
          : s
      ));
    },
    onVisibleColumnsChange: (columns) => {
      // Update shared columns
      setSources(prev => prev.map(s => ({
        ...s,
        filterState: { ...s.filterState, visibleColumns: columns }
      })));
    },
    onStateRequest: getPopoutState
  });

  // Show popout tooltip when external monitor detected (once)
  useEffect(() => {
    if (hasMultipleScreens && !popoutTooltipDismissed && sources.some(s => s.fileNames.length > 0)) {
      setShowPopoutTooltip(true);
      // Auto-dismiss after 10 seconds
      const timer = setTimeout(() => {
        setShowPopoutTooltip(false);
      }, 10000);
      return () => clearTimeout(timer);
    }
  }, [hasMultipleScreens, popoutTooltipDismissed, sources]);

  // Send state updates to popout window when state changes
  useEffect(() => {
    if (isPoppedOut) {
      sendStateUpdate(getPopoutState());
    }
  }, [isPoppedOut, sources, comparison, sendStateUpdate, getPopoutState]);

  const handleDismissPopoutTooltip = useCallback(() => {
    setShowPopoutTooltip(false);
    setPopoutTooltipDismissed(true);
  }, []);

  // Worker refs - pool of parsers for parallel parsing, multiple processors (one per source)
  const parserWorkerPool = useRef<Worker[]>([]);
  const processorWorkers = useRef<Map<SourceId, Worker>>(new Map());

  // Number of parser workers (use available cores, max 4)
  const PARSER_POOL_SIZE = Math.min(4, navigator.hardwareConcurrency || 2);

  // Initialize parser worker pool
  useEffect(() => {
    // Create pool of parser workers
    for (let i = 0; i < PARSER_POOL_SIZE; i++) {
      const worker = new Worker(
        new URL('./workers/csv-parser.worker.ts', import.meta.url),
        { type: 'module' }
      );
      parserWorkerPool.current.push(worker);
    }

    return () => {
      parserWorkerPool.current.forEach(w => w.terminate());
      parserWorkerPool.current = [];
      processorWorkers.current.forEach(worker => worker.terminate());
    };
  }, []);

  // Create/get processor worker for a source
  const getProcessorWorker = useCallback((sourceId: SourceId): Worker => {
    let worker = processorWorkers.current.get(sourceId);
    if (!worker) {
      worker = new Worker(
        new URL('./workers/data-processor.worker.ts', import.meta.url),
        { type: 'module' }
      );
      worker.onmessage = (event) => {
        if (event.data.type === 'result') {
          setSources(prev => prev.map(s =>
            s.id === sourceId
              ? { ...s, chartData: event.data.data, isProcessing: false }
              : s
          ));
        } else if (event.data.type === 'error') {
          console.error(`Processor ${sourceId} error:`, event.data.error);
          setSources(prev => prev.map(s =>
            s.id === sourceId ? { ...s, isProcessing: false } : s
          ));
        }
      };
      processorWorkers.current.set(sourceId, worker);
    }
    return worker;
  }, []);

  // Get custom column names from custom panels
  const customColumnNames = customPanels.filter(p => p.visible).map(p => p.columnName);

  // Process data for a specific source when its data or selected file changes
  useEffect(() => {
    sources.forEach(source => {
      if (source.allRows.length === 0 || !source.filterState.selectedFile) {
        if (source.chartData !== null) {
          setSources(prev => prev.map(s =>
            s.id === source.id ? { ...s, chartData: null } : s
          ));
        }
        return;
      }

      // Only process if not already processing
      if (!source.isProcessing) {
        setSources(prev => prev.map(s =>
          s.id === source.id ? { ...s, isProcessing: true } : s
        ));

        const worker = getProcessorWorker(source.id);
        worker.postMessage({
          type: 'process',
          rows: source.allRows,
          selectedFiles: [source.filterState.selectedFile],
          visibleColumns: null,
          downsampleThreshold: DOWNSAMPLE_THRESHOLD,
          customColumns: customColumnNames  // Pass custom column names for dynamic panels
        });
      }
    });
  }, [sources.map(s => `${s.id}-${s.allRows.length}-${s.filterState.selectedFile}`).join(','), getProcessorWorker, customColumnNames.join(',')]);

  // Load existing data from IndexedDB (into source A) - disabled to not auto-load on refresh
  const _loadExistingData = async () => {
    try {
      if (await hasData()) {
        const names = await getAllFileNames();
        const rows = await getAllRows();
        setSources(prev => prev.map(s =>
          s.id === 'A'
            ? {
                ...s,
                fileNames: names,
                allRows: rows,
                filterState: {
                  ...s.filterState,
                  selectedFile: names.length > 0 ? names[0] : null
                }
              }
            : s
        ));
      }
    } catch (error) {
      console.error('Error loading existing data:', error);
    }
  };
  void _loadExistingData; // Kept for potential future use

  // Handle file selection for a specific source - with parallel parsing
  const handleFilesSelected = useCallback(async (files: File[], sourceId: SourceId) => {
    if (files.length === 0) return;

    // Set loading state
    setSources(prev => prev.map(s =>
      s.id === sourceId ? { ...s, isLoading: true } : s
    ));
    setActiveUploadId(sourceId);
    setParseProgress({ fileName: `Parsing ${files.length} files...`, percent: 0 });

    // Clear IndexedDB only for source A
    if (sourceId === 'A') {
      await clearAllData();
    }

    // Parse files in parallel using worker pool
    const parsePromises: Promise<{ rows: PTATRow[]; fileName: string; availableColumns?: unknown[] } | null>[] = [];
    const completedCount = { value: 0 };

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const workerIdx = i % parserWorkerPool.current.length;
      const worker = parserWorkerPool.current[workerIdx];

      parsePromises.push(
        parseFileWithWorker(file, worker, () => {
          completedCount.value++;
          setParseProgress({
            fileName: `Parsed ${completedCount.value}/${files.length} files`,
            percent: Math.round((completedCount.value / files.length) * 100)
          });
        })
      );
    }

    // Wait for all files to be parsed
    const results = await Promise.all(parsePromises);

    // Collect results
    const newRows: PTATRow[] = [];
    const newFileNames: string[] = [];
    let availableColumnsSet = false;

    for (const result of results) {
      if (result) {
        newRows.push(...result.rows);
        newFileNames.push(result.fileName);

        // Store available columns from first file
        if (!availableColumnsSet && result.availableColumns && result.availableColumns.length > 0) {
          setAvailableColumns(result.availableColumns as AvailableColumn[]);
          availableColumnsSet = true;
        }
      }
    }

    // Sort rows by time to ensure proper ordering after parallel parse
    newRows.sort((a, b) => a.time - b.time);

    // Save to IndexedDB for source A (batch insert for speed)
    if (sourceId === 'A' && newRows.length > 0) {
      // Save file metadata
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const result = results[i];
        if (result) {
          await saveFileMetadata({
            name: result.fileName,
            size: file.size,
            rowCount: result.rows.length,
            uploadedAt: new Date()
          });
        }
      }
      // Batch save rows
      await saveRows(newRows);
    }

    // Update source with new data
    setSources(prev => prev.map(s =>
      s.id === sourceId
        ? {
            ...s,
            fileNames: newFileNames,
            allRows: newRows,
            chartData: null,
            filterState: {
              selectedFile: newFileNames.length > 0 ? newFileNames[0] : null,
              visibleColumns: [...DEFAULT_COLUMNS]
            },
            isLoading: false
          }
        : s
    ));

    setParseProgress(null);
    setActiveUploadId(null);
  }, []);

  // Parse a single file using a specific worker from the pool
  const parseFileWithWorker = (
    file: File,
    worker: Worker,
    onComplete?: () => void
  ): Promise<{ rows: PTATRow[]; fileName: string; availableColumns?: unknown[] } | null> => {
    return new Promise((resolve) => {
      const handleMessage = (event: MessageEvent) => {
        if (event.data.fileName !== file.name) return; // Ignore messages for other files

        if (event.data.type === 'result') {
          worker.removeEventListener('message', handleMessage);
          onComplete?.();
          resolve({
            rows: event.data.rows,
            fileName: event.data.fileName,
            availableColumns: event.data.availableColumns
          });
        } else if (event.data.type === 'error') {
          console.error('Parse error:', event.data.error);
          worker.removeEventListener('message', handleMessage);
          onComplete?.();
          resolve(null);
        }
        // Ignore progress messages for now (handled at batch level)
      };

      worker.addEventListener('message', handleMessage);
      worker.postMessage({ type: 'parse', file });
    });
  };

  // Add a new source
  const addSource = useCallback(() => {
    const existingIds = new Set(sources.map(s => s.id));
    const nextId = ALL_SOURCE_IDS.find(id => !existingIds.has(id));
    if (nextId && sources.length < maxComparisons) {
      setSources(prev => [...prev, createEmptyDataSource(nextId)]);
    }
  }, [sources, maxComparisons]);

  // Remove a source
  const removeSource = useCallback((sourceId: SourceId) => {
    if (sources.length <= 1) return; // Keep at least one source

    // Terminate the processor worker for this source
    const worker = processorWorkers.current.get(sourceId);
    if (worker) {
      worker.terminate();
      processorWorkers.current.delete(sourceId);
    }

    setSources(prev => prev.filter(s => s.id !== sourceId));
  }, [sources.length]);

  // Handle clear data for a source
  const handleClearData = useCallback(async (sourceId: SourceId) => {
    if (sourceId === 'A') {
      await clearAllData();
    }
    setSources(prev => prev.map(s =>
      s.id === sourceId ? createEmptyDataSource(sourceId) : s
    ));
  }, []);

  // Handle filter change
  const handleFilterChange = useCallback((newState: FilterState, sourceId: SourceId) => {
    if (comparison.independentControls) {
      // Independent - only update this source
      setSources(prev => prev.map(s =>
        s.id === sourceId ? { ...s, filterState: newState } : s
      ));
    } else {
      // Shared controls - update all sources but keep their selected files
      setSources(prev => prev.map(s =>
        s.id === sourceId
          ? { ...s, filterState: newState }
          : { ...s, filterState: { ...newState, selectedFile: s.filterState.selectedFile } }
      ));
    }
  }, [comparison.independentControls]);

  // Handle file selection change for a source
  const handleFileSelectionChange = useCallback((sourceId: SourceId, selectedFile: string | null) => {
    setSources(prev => prev.map(s =>
      s.id === sourceId
        ? { ...s, filterState: { ...s.filterState, selectedFile } }
        : s
    ));
  }, []);

  // Add a custom panel for a column
  const handleAddCustomPanel = useCallback((column: AvailableColumn) => {
    // Check if already added
    if (customPanels.some(p => p.columnName === column.name)) return;

    const newPanel: CustomPanel = {
      id: column.id,
      columnName: column.name,
      title: column.name.split('-').pop() || column.name,  // Use last part as title
      type: column.type === 'categorical' ? 'categorical' : 'numeric',
      visible: true
    };

    setCustomPanels(prev => [...prev, newPanel]);
  }, [customPanels]);

  // Remove a custom panel
  const handleRemoveCustomPanel = useCallback((panelId: string) => {
    setCustomPanels(prev => prev.filter(p => p.id !== panelId));
  }, []);

  // Handle panel reordering (from drag-and-drop)
  const handlePanelReorder = useCallback((reorderedPanelIds: string[]) => {
    setPanelConfigs(prev => {
      // Create a map for quick lookup
      const configMap = new Map(prev.map(c => [c.id, c]));

      // Build new array in the specified order with updated order values
      return reorderedPanelIds.map((id, index) => {
        const config = configMap.get(id);
        if (config) {
          return {
            ...config,
            settings: { ...config.settings, order: index }
          };
        }
        return null;
      }).filter((c): c is PanelConfigWithSettings => c !== null);
    });
  }, []);

  // Handle panel settings change
  const handlePanelSettingsChange = useCallback((panelId: string, newSettings: Partial<PanelSettings>) => {
    setPanelConfigs(prev => prev.map(config =>
      config.id === panelId
        ? { ...config, settings: { ...config.settings, ...newSettings } }
        : config
    ));
  }, []);

  // Toggle comparison mode
  const toggleComparison = useCallback(() => {
    setComparison(prev => {
      if (!prev.enabled) {
        // Entering comparison mode - ensure we have at least 2 sources
        setSources(current => {
          if (current.length < 2) {
            // Find first available ID that's not already in use
            const existingIds = new Set(current.map(s => s.id));
            const nextId = ALL_SOURCE_IDS.find(id => !existingIds.has(id));
            if (nextId) {
              return [...current, createEmptyDataSource(nextId)];
            }
          }
          return current;
        });
      }
      return { ...prev, enabled: !prev.enabled };
    });
  }, []);

  // Get source A (primary)
  const sourceA = sources.find(s => s.id === 'A') || createEmptyDataSource('A');
  const hasAnyData = sources.some(s => s.fileNames.length > 0);

  // Can add more sources?
  const canAddSource = sources.length < maxComparisons;

  // Hide sidebar when controls are popped out
  const showSidebar = !isPoppedOut;

  return (
    <div className="flex h-screen bg-gray-50">
      {/* Left Sidebar - hidden when popped out */}
      {showSidebar && (
      <div className="w-72 bg-white border-r border-gray-200 flex flex-col">
        {/* Compact Header with Upload */}
        <div className="p-3 border-b border-gray-200 bg-gradient-to-r from-blue-600 to-blue-700">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-lg font-bold text-white">PTAT Analyzer</h1>
              <p className="text-xs text-blue-100">Intel CPU Analysis</p>
            </div>
            <div className="flex items-center gap-1">
              {comparison.enabled ? (
                <>
                  {/* Source buttons */}
                  {sources.map(source => (
                      <FileUploadZone
                        key={source.id}
                        onFilesSelected={(files) => handleFilesSelected(files, source.id)}
                        isLoading={source.isLoading}
                        progress={activeUploadId === source.id ? parseProgress : null}
                        compact={true}
                        label={source.id}
                      />
                  ))}
                  {/* Add source button */}
                  {canAddSource && (
                    <button
                      onClick={addSource}
                      className="px-2 py-1.5 rounded text-xs font-medium bg-white text-blue-600 hover:bg-blue-50 transition-colors"
                      title={`Add source (${sources.length}/${maxComparisons})`}
                    >
                      +
                    </button>
                  )}
                </>
              ) : (
                <FileUploadZone
                  onFilesSelected={(files) => handleFilesSelected(files, 'A')}
                  isLoading={sourceA.isLoading}
                  progress={parseProgress}
                  compact={true}
                />
              )}
              <button
                onClick={toggleComparison}
                className={`px-2 py-1.5 rounded text-xs font-medium transition-colors ${
                  comparison.enabled
                    ? 'bg-orange-500 text-white'
                    : 'bg-white text-blue-600 hover:bg-blue-50'
                }`}
                title={comparison.enabled ? 'Exit comparison mode' : 'Enter comparison mode'}
              >
                {comparison.enabled ? '×' : '⊟'}
              </button>
            </div>
          </div>
        </div>

        {/* Control Panel */}
        {hasAnyData ? (
          <div className="flex-1 overflow-hidden">
            {comparison.enabled && comparison.independentControls ? (
              // Independent controls - show controls for each source
              <div className="flex flex-col h-full overflow-auto">
                {sources.map(source => {
                  const colors = SOURCE_COLORS[source.id];
                  const hasData = source.fileNames.length > 0;
                  return (
                    <div key={source.id} className="border-b border-gray-200">
                      <div className={`p-2 ${colors.bg.replace('bg-', 'bg-').replace('-500', '-50')}`}>
                        <div className="flex items-center justify-between">
                          <span className={`text-xs font-medium ${colors.text}`}>
                            Source {source.id}
                          </span>
                          {sources.length > 1 && (
                            <button
                              onClick={() => removeSource(source.id)}
                              className="text-xs text-gray-400 hover:text-red-500"
                              title={`Remove source ${source.id}`}
                            >
                              ×
                            </button>
                          )}
                        </div>
                      </div>
                      {hasData && (
                        <div className="p-2">
                          <ControlPanel
                            fileNames={source.fileNames}
                            filterState={source.filterState}
                            onFilterChange={(state) => handleFilterChange(state, source.id)}
                            onClearData={() => handleClearData(source.id)}
                            rowCount={source.allRows.length}
                            availableColumns={availableColumns}
                            customPanels={customPanels}
                            onAddCustomPanel={handleAddCustomPanel}
                            onRemoveCustomPanel={handleRemoveCustomPanel}
                            panelConfigs={panelConfigs}
                            onPanelReorder={handlePanelReorder}
                            onPanelSettingsChange={handlePanelSettingsChange}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : comparison.enabled ? (
              // Shared controls with separate file selectors
              <div className="flex flex-col h-full">
                {/* File selectors for each source */}
                {sources.map(source => {
                  const colors = SOURCE_COLORS[source.id];
                  const hasData = source.fileNames.length > 0;
                  return (
                    <div key={source.id}>
                      <div className={`border-b border-gray-200 p-2 ${colors.bg.replace('-500', '-50')}`}>
                        <div className="flex items-center justify-between">
                          <span className={`text-xs font-medium ${colors.text}`}>
                            Source {source.id}
                          </span>
                          {sources.length > 1 && (
                            <button
                              onClick={() => removeSource(source.id)}
                              className="text-xs text-gray-400 hover:text-red-500"
                            >
                              ×
                            </button>
                          )}
                        </div>
                      </div>
                      {hasData && (
                        <div className="p-3 border-b border-gray-200">
                          <select
                            value={source.filterState.selectedFile || ''}
                            onChange={(e) => handleFileSelectionChange(source.id, e.target.value || null)}
                            className={`w-full px-2 py-1 text-sm border rounded focus:ring-2 ${colors.border} focus:ring-opacity-50`}
                          >
                            {source.fileNames.map(name => (
                              <option key={name} value={name}>{name}</option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* Shared column controls */}
                <div className="flex-1 min-h-0 overflow-hidden">
                  <ControlPanel
                    fileNames={sourceA.fileNames}
                    filterState={sourceA.filterState}
                    onFilterChange={(state) => handleFilterChange(state, 'A')}
                    onClearData={() => handleClearData('A')}
                    rowCount={sources.reduce((sum, s) => sum + s.allRows.length, 0)}
                    hideFileSelector={true}
                    onPopout={openPopout}
                    isPoppedOut={isPoppedOut}
                    showPopoutTooltip={showPopoutTooltip}
                    onDismissPopoutTooltip={handleDismissPopoutTooltip}
                    availableColumns={availableColumns}
                    customPanels={customPanels}
                    onAddCustomPanel={handleAddCustomPanel}
                    onRemoveCustomPanel={handleRemoveCustomPanel}
                    panelConfigs={panelConfigs}
                    onPanelReorder={handlePanelReorder}
                    onPanelSettingsChange={handlePanelSettingsChange}
                  />
                </div>
              </div>
            ) : (
              // Single source controls
              <ControlPanel
                fileNames={sourceA.fileNames}
                filterState={sourceA.filterState}
                onFilterChange={(state) => handleFilterChange(state, 'A')}
                onClearData={() => handleClearData('A')}
                rowCount={sourceA.allRows.length}
                onPopout={openPopout}
                isPoppedOut={isPoppedOut}
                showPopoutTooltip={showPopoutTooltip}
                onDismissPopoutTooltip={handleDismissPopoutTooltip}
                availableColumns={availableColumns}
                customPanels={customPanels}
                onAddCustomPanel={handleAddCustomPanel}
                onRemoveCustomPanel={handleRemoveCustomPanel}
                panelConfigs={panelConfigs}
                onPanelReorder={handlePanelReorder}
                onPanelSettingsChange={handlePanelSettingsChange}
              />
            )}
          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center p-4">
            <p className="text-sm text-gray-500 text-center">
              Upload a folder containing PTAT CSV trace files to begin analysis
            </p>
          </div>
        )}
      </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Chart Area */}
        <div className="flex-1 overflow-hidden">
          {!hasAnyData ? (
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
                  Upload PTAT trace files to view graphs
                </p>
                <p className="mt-2 text-sm text-gray-400">
                  {comparison.enabled
                    ? `Use source buttons to load datasets (${sources.length}/${maxComparisons} sources)`
                    : 'Supports folder selection with multiple CSV files'}
                </p>
              </div>
            </div>
          ) : comparison.enabled ? (
            <MultiSourceView
              sources={sources}
              layout={comparison.layout}
              syncZoom={comparison.syncZoom}
              visibleColumns={sourceA.filterState.visibleColumns}
              independentControls={comparison.independentControls}
              customPanels={customPanels}
              panelConfigs={panelConfigs}
            />
          ) : (
            <GraphBuilder
              data={sourceA.chartData}
              visibleColumns={sourceA.filterState.visibleColumns}
              smoothingEnabled={true}
              isLoading={sourceA.isProcessing}
              customPanels={customPanels}
              panelConfigs={panelConfigs}
            />
          )}
        </div>

        {/* Comparison Controls Bar */}
        {comparison.enabled && (
          <ComparisonControls
            layout={comparison.layout}
            syncZoom={comparison.syncZoom}
            independentControls={comparison.independentControls}
            onLayoutChange={(layout) => setComparison(prev => ({ ...prev, layout }))}
            onSyncZoomChange={(syncZoom) => setComparison(prev => ({ ...prev, syncZoom }))}
            onIndependentControlsChange={(independentControls) =>
              setComparison(prev => ({ ...prev, independentControls }))
            }
            // Multi-source props
            sourceCount={sources.length}
            maxSources={maxComparisons}
            isWideScreen={isWideScreen}
            unlimitedMode={comparison.unlimitedMode}
            onUnlimitedModeChange={(unlimitedMode) =>
              setComparison(prev => ({ ...prev, unlimitedMode }))
            }
          />
        )}
      </div>
    </div>
  );
}

export default App;
