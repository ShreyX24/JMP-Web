import { FileNameSelector, ColumnSelector } from './LocalDataFilter';
import type { Column, FilterState, AvailableColumn, CustomPanel, PanelConfigWithSettings, PanelSettings } from '../types/ptat.types';

interface ControlPanelProps {
  fileNames: string[];
  filterState: FilterState;
  onFilterChange: (state: FilterState) => void;
  onClearData: () => void;
  rowCount: number;
  hideFileSelector?: boolean;  // For comparison mode where file selectors are shown separately
  // Pop-out props
  onPopout?: () => void;
  isPoppedOut?: boolean;
  showPopoutButton?: boolean;
  showPopoutTooltip?: boolean;
  onDismissPopoutTooltip?: () => void;
  // Custom panels props
  availableColumns?: AvailableColumn[];
  customPanels?: CustomPanel[];
  onAddCustomPanel?: (column: AvailableColumn) => void;
  onRemoveCustomPanel?: (panelId: string) => void;
  // Panel configuration props (for drag-drop and settings)
  panelConfigs?: PanelConfigWithSettings[];
  onPanelReorder?: (reorderedIds: string[]) => void;
  onPanelSettingsChange?: (panelId: string, settings: Partial<PanelSettings>) => void;
}

export default function ControlPanel({
  fileNames,
  filterState,
  onFilterChange,
  onClearData,
  rowCount,
  hideFileSelector = false,
  onPopout,
  isPoppedOut = false,
  showPopoutButton = true,
  showPopoutTooltip = false,
  onDismissPopoutTooltip,
  availableColumns = [],
  customPanels = [],
  onAddCustomPanel,
  onRemoveCustomPanel,
  panelConfigs = [],
  onPanelReorder,
  onPanelSettingsChange
}: ControlPanelProps) {
  const handleFileSelectionChange = (selected: string | null) => {
    onFilterChange({
      ...filterState,
      selectedFile: selected
    });
  };

  const handleColumnsChange = (columns: Column[]) => {
    onFilterChange({
      ...filterState,
      visibleColumns: columns
    });
  };

  return (
    <div className="flex flex-col h-full">
      {/* Header with Pop-out button */}
      <div className="px-4 py-2 bg-gray-50 border-b border-gray-200">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-gray-700">
              {fileNames.length} traces
            </p>
            <p className="text-xs text-gray-500">
              {rowCount.toLocaleString()} rows
            </p>
          </div>
          <div className="flex items-center gap-2">
            {showPopoutButton && onPopout && !isPoppedOut && (
              <div className="relative">
                <button
                  onClick={onPopout}
                  className="px-2 py-1 text-xs text-gray-600 hover:text-blue-600 hover:bg-blue-50 rounded"
                  title="Pop out controls to separate window"
                >
                  ⧉
                </button>
                {showPopoutTooltip && (
                  <div className="absolute right-0 top-full mt-2 w-48 p-2 bg-blue-600 text-white text-xs rounded shadow-lg z-50">
                    <div className="flex justify-between items-start mb-1">
                      <span className="font-medium">Tip: Pop-out Controls</span>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onDismissPopoutTooltip?.();
                        }}
                        className="text-blue-200 hover:text-white"
                      >
                        ✕
                      </button>
                    </div>
                    <p>External monitor detected! Pop out controls for more graph space.</p>
                    <div className="absolute -top-1.5 right-3 w-3 h-3 bg-blue-600 transform rotate-45"></div>
                  </div>
                )}
              </div>
            )}
            <button
              onClick={onClearData}
              className="px-2 py-1 text-xs text-red-600 hover:text-red-800 hover:bg-red-50 rounded"
            >
              Clear
            </button>
          </div>
        </div>
      </div>

      {/* Local Data Filter */}
      <div className="flex-1 overflow-y-auto min-h-0">
        {!hideFileSelector && (
          <div className="p-3 border-b border-gray-200">
            <FileNameSelector
              fileNames={fileNames}
              selectedFile={filterState.selectedFile}
              onChange={handleFileSelectionChange}
            />
          </div>
        )}

        <div className="p-3">
          <ColumnSelector
            columns={filterState.visibleColumns}
            onChange={handleColumnsChange}
            availableColumns={availableColumns}
            customPanels={customPanels}
            onAddCustomPanel={onAddCustomPanel}
            onRemoveCustomPanel={onRemoveCustomPanel}
            panelConfigs={panelConfigs}
            onPanelReorder={onPanelReorder}
            onPanelSettingsChange={onPanelSettingsChange}
          />
        </div>
      </div>

      {/* Footer with tips */}
      <div className="p-3 bg-gray-50 border-t border-gray-200">
        <p className="text-xs text-gray-500">
          <strong>Tip:</strong> Mouse wheel to zoom, drag to pan
        </p>
      </div>
    </div>
  );
}
