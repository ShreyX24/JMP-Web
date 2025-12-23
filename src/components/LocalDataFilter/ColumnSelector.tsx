import { useState, useCallback, useMemo } from 'react';
import type { Column, AvailableColumn, CustomPanel, PanelConfigWithSettings, PanelSettings } from '../../types/ptat.types';
import DraggablePanelList from './DraggablePanelList';
import PanelSettingsModal from '../PanelSettingsModal';

interface ColumnSelectorProps {
  columns: Column[];
  onChange: (columns: Column[]) => void;
  availableColumns?: AvailableColumn[];
  customPanels?: CustomPanel[];
  onAddCustomPanel?: (column: AvailableColumn) => void;
  onRemoveCustomPanel?: (panelId: string) => void;
  // Panel configuration props
  panelConfigs?: PanelConfigWithSettings[];
  onPanelReorder?: (reorderedIds: string[]) => void;
  onPanelSettingsChange?: (panelId: string, settings: Partial<PanelSettings>) => void;
}

// P-Cores: 0, 1, 10, 11, 12, 13, 22, 23
// E-Cores: 2, 3, 4, 5, 6, 7, 8, 9, 14, 15, 16, 17, 18, 19, 20, 21
const P_CORES = [0, 1, 10, 11, 12, 13, 22, 23];
const E_CORES = [2, 3, 4, 5, 6, 7, 8, 9, 14, 15, 16, 17, 18, 19, 20, 21];

type CoreFilter = 'all' | 'p-cores' | 'e-cores';

export default function ColumnSelector({
  columns,
  onChange,
  availableColumns = [],
  customPanels = [],
  onAddCustomPanel,
  onRemoveCustomPanel,
  panelConfigs = [],
  onPanelReorder,
  onPanelSettingsChange
}: ColumnSelectorProps) {
  const [tempCoreFilter, setTempCoreFilter] = useState<CoreFilter>('all');
  const [freqCoreFilter, setFreqCoreFilter] = useState<CoreFilter>('all');
  const [expandedPanels, setExpandedPanels] = useState<Set<string>>(new Set(['panel3', 'panel4']));
  const [showAddColumn, setShowAddColumn] = useState(false);
  const [columnSearch, setColumnSearch] = useState('');

  // Settings modal state
  const [settingsModalPanel, setSettingsModalPanel] = useState<PanelConfigWithSettings | null>(null);

  // Get columns for each panel
  const panelColumns = useMemo(() => {
    return {
      panel1: columns.filter(c => c.panel === 1),
      panel2: columns.filter(c => c.panel === 2),
      panel3: columns.filter(c => c.panel === 3), // Temperature
      panel4: columns.filter(c => c.panel === 4), // Frequency
      panel5: columns.filter(c => c.panel === 5),
    };
  }, [columns]);

  const handleToggle = useCallback((columnId: string) => {
    const newColumns = columns.map(col =>
      col.id === columnId ? { ...col, visible: !col.visible } : col
    );
    onChange(newColumns);
  }, [columns, onChange]);

  const handleCoreFilter = useCallback((panel: 3 | 4, filter: CoreFilter) => {
    const coreIds = filter === 'all'
      ? Array.from({ length: 24 }, (_, i) => i)
      : filter === 'p-cores'
        ? P_CORES
        : E_CORES;

    const prefix = panel === 3 ? 'cpu' : 'cpu';
    const suffix = panel === 3 ? '_temp' : '_freq';

    const newColumns = columns.map(col => {
      if (col.panel === panel) {
        const coreNum = parseInt(col.id.replace(prefix, '').replace(suffix, ''));
        return { ...col, visible: coreIds.includes(coreNum) };
      }
      return col;
    });

    onChange(newColumns);

    if (panel === 3) {
      setTempCoreFilter(filter);
    } else {
      setFreqCoreFilter(filter);
    }
  }, [columns, onChange]);

  const togglePanel = useCallback((panelId: string) => {
    setExpandedPanels(prev => {
      const next = new Set(prev);
      if (next.has(panelId)) {
        next.delete(panelId);
      } else {
        next.add(panelId);
      }
      return next;
    });
  }, []);

  const togglePanelVisibility = useCallback((panelId: string, visible: boolean) => {
    // Map panelId to panel number
    const panelNum = parseInt(panelId.replace('panel', ''));
    const newColumns = columns.map(col =>
      col.panel === panelNum ? { ...col, visible } : col
    );
    onChange(newColumns);
  }, [columns, onChange]);

  // Count visible columns per panel
  const visibleCounts = useMemo(() => ({
    panel1: panelColumns.panel1.filter(c => c.visible).length,
    panel2: panelColumns.panel2.filter(c => c.visible).length,
    panel3: panelColumns.panel3.filter(c => c.visible).length,
    panel4: panelColumns.panel4.filter(c => c.visible).length,
    panel5: panelColumns.panel5.filter(c => c.visible).length,
  }), [panelColumns]);

  const totalCounts = useMemo(() => ({
    panel1: panelColumns.panel1.length,
    panel2: panelColumns.panel2.length,
    panel3: panelColumns.panel3.length,
    panel4: panelColumns.panel4.length,
    panel5: panelColumns.panel5.length,
  }), [panelColumns]);

  const getVisibleCount = useCallback((panelId: string) => {
    return visibleCounts[panelId as keyof typeof visibleCounts] || 0;
  }, [visibleCounts]);

  const getTotalCount = useCallback((panelId: string) => {
    return totalCounts[panelId as keyof typeof totalCounts] || 1;
  }, [totalCounts]);

  const renderCoreFilterButtons = (panel: 3 | 4, currentFilter: CoreFilter) => (
    <div className="flex gap-1 mt-2 mb-2">
      {(['all', 'p-cores', 'e-cores'] as CoreFilter[]).map(filter => (
        <button
          key={filter}
          onClick={() => handleCoreFilter(panel, filter)}
          className={`px-2 py-0.5 text-xs rounded ${
            currentFilter === filter
              ? 'bg-blue-500 text-white'
              : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
          }`}
        >
          {filter === 'all' ? 'All' : filter === 'p-cores' ? 'P-Cores' : 'E-Cores'}
        </button>
      ))}
    </div>
  );

  const renderCoreColumns = (cols: Column[], panel: 3 | 4) => {
    const pCoreColumns = cols.filter(c => {
      const num = parseInt(c.id.match(/\d+/)?.[0] || '0');
      return P_CORES.includes(num);
    });
    const eCoreColumns = cols.filter(c => {
      const num = parseInt(c.id.match(/\d+/)?.[0] || '0');
      return E_CORES.includes(num);
    });

    return (
      <div className="space-y-2">
        {renderCoreFilterButtons(panel, panel === 3 ? tempCoreFilter : freqCoreFilter)}

        {/* P-Cores */}
        <div className="space-y-0.5">
          <div className="text-xs font-medium text-blue-600 mb-1">P-Cores (8)</div>
          <div className="grid grid-cols-4 gap-1">
            {pCoreColumns.map(col => (
              <button
                key={col.id}
                onClick={() => handleToggle(col.id)}
                className={`px-1.5 py-0.5 text-xs rounded ${
                  col.visible
                    ? 'bg-blue-500 text-white'
                    : 'bg-gray-100 text-gray-500 hover:bg-gray-200'
                }`}
                title={col.label}
              >
                {col.id.match(/\d+/)?.[0]}
              </button>
            ))}
          </div>
        </div>

        {/* E-Cores */}
        <div className="space-y-0.5">
          <div className="text-xs font-medium text-green-600 mb-1">E-Cores (16)</div>
          <div className="grid grid-cols-4 gap-1">
            {eCoreColumns.map(col => (
              <button
                key={col.id}
                onClick={() => handleToggle(col.id)}
                className={`px-1.5 py-0.5 text-xs rounded ${
                  col.visible
                    ? 'bg-green-500 text-white'
                    : 'bg-gray-100 text-gray-500 hover:bg-gray-200'
                }`}
                title={col.label}
              >
                {col.id.match(/\d+/)?.[0]}
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  };

  const renderPanelContent = useCallback((panel: PanelConfigWithSettings) => {
    if (panel.panelNumber === 3) {
      return renderCoreColumns(panelColumns.panel3, 3);
    }
    if (panel.panelNumber === 4) {
      return renderCoreColumns(panelColumns.panel4, 4);
    }
    if (panel.panelNumber === 5) {
      return (
        <div className="flex gap-2">
          {panelColumns.panel5.map(col => (
            <label key={col.id} className="flex items-center gap-1 text-xs">
              <input
                type="checkbox"
                checked={col.visible}
                onChange={() => handleToggle(col.id)}
                className="h-3 w-3 rounded border-gray-300 text-blue-600"
              />
              {col.label}
            </label>
          ))}
        </div>
      );
    }
    return null;
  }, [panelColumns, handleToggle, tempCoreFilter, freqCoreFilter]);

  const handleOpenSettings = useCallback((panelId: string) => {
    const panel = panelConfigs.find(p => p.id === panelId);
    if (panel) {
      setSettingsModalPanel(panel);
    }
  }, [panelConfigs]);

  const handleSaveSettings = useCallback((panelId: string, settings: Partial<PanelSettings>) => {
    onPanelSettingsChange?.(panelId, settings);
  }, [onPanelSettingsChange]);

  // Use drag-drop if panelConfigs are provided
  const useDragDrop = panelConfigs.length > 0 && onPanelReorder;

  return (
    <div className="space-y-2">
      <h3 className="font-semibold text-gray-800 text-sm">Graph Panels</h3>

      {useDragDrop ? (
        // Drag-and-drop enabled mode
        <DraggablePanelList
          panels={panelConfigs}
          onReorder={onPanelReorder}
          getVisibleCount={getVisibleCount}
          getTotalCount={getTotalCount}
          expandedPanels={expandedPanels}
          onToggleExpand={togglePanel}
          onToggleVisibility={togglePanelVisibility}
          onOpenSettings={handleOpenSettings}
          renderPanelContent={renderPanelContent}
        />
      ) : (
        // Legacy mode (no drag-drop)
        <>
          {/* Panel 1: CPU Residency */}
          <div className="border rounded p-2">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={visibleCounts.panel1 > 0}
                onChange={(e) => togglePanelVisibility('panel1', e.target.checked)}
                className="h-4 w-4 rounded border-gray-300 text-blue-600"
              />
              <span className="text-sm font-medium">CPU Residency</span>
            </label>
          </div>

          {/* Panel 2: IA Clip */}
          <div className="border rounded p-2">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={visibleCounts.panel2 > 0}
                onChange={(e) => togglePanelVisibility('panel2', e.target.checked)}
                className="h-4 w-4 rounded border-gray-300 text-blue-600"
              />
              <span className="text-sm font-medium">IA Clip Reason</span>
            </label>
          </div>

          {/* Panel 3: Temperature */}
          <div className="border rounded p-2">
            <div
              className="flex items-center justify-between cursor-pointer"
              onClick={() => togglePanel('panel3')}
            >
              <label className="flex items-center gap-2 cursor-pointer" onClick={e => e.stopPropagation()}>
                <input
                  type="checkbox"
                  checked={visibleCounts.panel3 > 0}
                  onChange={(e) => togglePanelVisibility('panel3', e.target.checked)}
                  className="h-4 w-4 rounded border-gray-300 text-blue-600"
                />
                <span className="text-sm font-medium">Temperature ({visibleCounts.panel3}/24)</span>
              </label>
              <span className="text-gray-400 text-xs">{expandedPanels.has('panel3') ? '▼' : '▶'}</span>
            </div>
            {expandedPanels.has('panel3') && (
              <div className="mt-2 pt-2 border-t">
                {renderCoreColumns(panelColumns.panel3, 3)}
              </div>
            )}
          </div>

          {/* Panel 4: Frequency */}
          <div className="border rounded p-2">
            <div
              className="flex items-center justify-between cursor-pointer"
              onClick={() => togglePanel('panel4')}
            >
              <label className="flex items-center gap-2 cursor-pointer" onClick={e => e.stopPropagation()}>
                <input
                  type="checkbox"
                  checked={visibleCounts.panel4 > 0}
                  onChange={(e) => togglePanelVisibility('panel4', e.target.checked)}
                  className="h-4 w-4 rounded border-gray-300 text-blue-600"
                />
                <span className="text-sm font-medium">Frequency ({visibleCounts.panel4}/24)</span>
              </label>
              <span className="text-gray-400 text-xs">{expandedPanels.has('panel4') ? '▼' : '▶'}</span>
            </div>
            {expandedPanels.has('panel4') && (
              <div className="mt-2 pt-2 border-t">
                {renderCoreColumns(panelColumns.panel4, 4)}
              </div>
            )}
          </div>

          {/* Panel 5: Power */}
          <div className="border rounded p-2">
            <div className="flex items-center gap-2 mb-2">
              <input
                type="checkbox"
                checked={visibleCounts.panel5 > 0}
                onChange={(e) => togglePanelVisibility('panel5', e.target.checked)}
                className="h-4 w-4 rounded border-gray-300 text-blue-600"
              />
              <span className="text-sm font-medium">Power</span>
            </div>
            <div className="flex gap-2 ml-6">
              {panelColumns.panel5.map(col => (
                <label key={col.id} className="flex items-center gap-1 text-xs">
                  <input
                    type="checkbox"
                    checked={col.visible}
                    onChange={() => handleToggle(col.id)}
                    className="h-3 w-3 rounded border-gray-300 text-blue-600"
                  />
                  {col.label}
                </label>
              ))}
            </div>
          </div>
        </>
      )}

      {/* Custom Panels Section */}
      {customPanels.length > 0 && (
        <div className="mt-4">
          <h4 className="font-medium text-gray-700 text-sm mb-2">Custom Panels</h4>
          <div className="space-y-1">
            {customPanels.map(panel => (
              <div key={panel.id} className="flex items-center justify-between border rounded p-2">
                <span className="text-sm truncate flex-1" title={panel.columnName}>
                  {panel.title}
                </span>
                <button
                  onClick={() => onRemoveCustomPanel?.(panel.id)}
                  className="ml-2 text-red-500 hover:text-red-700 text-xs"
                  title="Remove panel"
                >
                  X
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Add Column Section */}
      {availableColumns.length > 0 && onAddCustomPanel && (
        <div className="mt-4 border-t pt-4">
          <button
            onClick={() => setShowAddColumn(!showAddColumn)}
            className="flex items-center justify-between w-full text-sm font-medium text-blue-600 hover:text-blue-800"
          >
            <span>+ Add Column</span>
            <span className="text-xs">{showAddColumn ? '▼' : '▶'}</span>
          </button>

          {showAddColumn && (
            <div className="mt-2 space-y-2">
              <input
                type="text"
                placeholder="Search columns..."
                value={columnSearch}
                onChange={(e) => setColumnSearch(e.target.value)}
                className="w-full px-2 py-1 text-sm border rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
              />

              <div className="max-h-48 overflow-y-auto space-y-1">
                {availableColumns
                  .filter(col =>
                    !customPanels.some(p => p.columnName === col.name) &&
                    col.name.toLowerCase().includes(columnSearch.toLowerCase())
                  )
                  .slice(0, 50)  // Limit to first 50 matches
                  .map(col => (
                    <button
                      key={col.id}
                      onClick={() => {
                        onAddCustomPanel(col);
                        setColumnSearch('');
                      }}
                      className="flex items-center justify-between w-full px-2 py-1 text-xs text-left hover:bg-gray-100 rounded border"
                    >
                      <span className="truncate flex-1" title={col.name}>
                        {col.name}
                      </span>
                      <span className="ml-2 text-gray-400">{col.type === 'numeric' ? '#' : 'A'}</span>
                    </button>
                  ))}

                {availableColumns.filter(col =>
                  !customPanels.some(p => p.columnName === col.name) &&
                  col.name.toLowerCase().includes(columnSearch.toLowerCase())
                ).length === 0 && (
                  <p className="text-xs text-gray-500 text-center py-2">
                    No columns match your search
                  </p>
                )}
              </div>

              <p className="text-xs text-gray-400">
                {availableColumns.length} columns available
              </p>
            </div>
          )}
        </div>
      )}

      {/* Settings Modal */}
      <PanelSettingsModal
        panel={settingsModalPanel}
        isOpen={settingsModalPanel !== null}
        onClose={() => setSettingsModalPanel(null)}
        onSave={handleSaveSettings}
      />
    </div>
  );
}
