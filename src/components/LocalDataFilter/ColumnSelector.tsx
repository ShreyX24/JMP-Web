import { useState, useCallback, useMemo } from 'react';
import type { Column } from '../../types/ptat.types';

interface ColumnSelectorProps {
  columns: Column[];
  onChange: (columns: Column[]) => void;
}

// P-Cores: 0, 1, 10, 11, 12, 13, 22, 23
// E-Cores: 2, 3, 4, 5, 6, 7, 8, 9, 14, 15, 16, 17, 18, 19, 20, 21
const P_CORES = [0, 1, 10, 11, 12, 13, 22, 23];
const E_CORES = [2, 3, 4, 5, 6, 7, 8, 9, 14, 15, 16, 17, 18, 19, 20, 21];

type CoreFilter = 'all' | 'p-cores' | 'e-cores';

export default function ColumnSelector({ columns, onChange }: ColumnSelectorProps) {
  const [tempCoreFilter, setTempCoreFilter] = useState<CoreFilter>('all');
  const [freqCoreFilter, setFreqCoreFilter] = useState<CoreFilter>('all');
  const [expandedPanels, setExpandedPanels] = useState<Set<number>>(new Set([3, 4]));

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

  const togglePanel = useCallback((panel: number) => {
    setExpandedPanels(prev => {
      const next = new Set(prev);
      if (next.has(panel)) {
        next.delete(panel);
      } else {
        next.add(panel);
      }
      return next;
    });
  }, []);

  const togglePanelVisibility = useCallback((panel: number, visible: boolean) => {
    const newColumns = columns.map(col =>
      col.panel === panel ? { ...col, visible } : col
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

  return (
    <div className="space-y-2">
      <h3 className="font-semibold text-gray-800 text-sm">Graph Panels</h3>

      {/* Panel 1: CPU Residency */}
      <div className="border rounded p-2">
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={visibleCounts.panel1 > 0}
            onChange={(e) => togglePanelVisibility(1, e.target.checked)}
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
            onChange={(e) => togglePanelVisibility(2, e.target.checked)}
            className="h-4 w-4 rounded border-gray-300 text-blue-600"
          />
          <span className="text-sm font-medium">IA Clip Reason</span>
        </label>
      </div>

      {/* Panel 3: Temperature */}
      <div className="border rounded p-2">
        <div
          className="flex items-center justify-between cursor-pointer"
          onClick={() => togglePanel(3)}
        >
          <label className="flex items-center gap-2 cursor-pointer" onClick={e => e.stopPropagation()}>
            <input
              type="checkbox"
              checked={visibleCounts.panel3 > 0}
              onChange={(e) => togglePanelVisibility(3, e.target.checked)}
              className="h-4 w-4 rounded border-gray-300 text-blue-600"
            />
            <span className="text-sm font-medium">Temperature ({visibleCounts.panel3}/24)</span>
          </label>
          <span className="text-gray-400 text-xs">{expandedPanels.has(3) ? '▼' : '▶'}</span>
        </div>
        {expandedPanels.has(3) && (
          <div className="mt-2 pt-2 border-t">
            {renderCoreColumns(panelColumns.panel3, 3)}
          </div>
        )}
      </div>

      {/* Panel 4: Frequency */}
      <div className="border rounded p-2">
        <div
          className="flex items-center justify-between cursor-pointer"
          onClick={() => togglePanel(4)}
        >
          <label className="flex items-center gap-2 cursor-pointer" onClick={e => e.stopPropagation()}>
            <input
              type="checkbox"
              checked={visibleCounts.panel4 > 0}
              onChange={(e) => togglePanelVisibility(4, e.target.checked)}
              className="h-4 w-4 rounded border-gray-300 text-blue-600"
            />
            <span className="text-sm font-medium">Frequency ({visibleCounts.panel4}/24)</span>
          </label>
          <span className="text-gray-400 text-xs">{expandedPanels.has(4) ? '▼' : '▶'}</span>
        </div>
        {expandedPanels.has(4) && (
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
            onChange={(e) => togglePanelVisibility(5, e.target.checked)}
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
    </div>
  );
}
