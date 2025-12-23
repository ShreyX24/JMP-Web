import { useState, useEffect } from 'react';
import type { PanelConfigWithSettings, PanelSettings, ReferenceLine } from '../types/ptat.types';

interface PanelSettingsModalProps {
  panel: PanelConfigWithSettings | null;
  isOpen: boolean;
  onClose: () => void;
  onSave: (panelId: string, settings: Partial<PanelSettings>) => void;
}

const REFERENCE_LINE_COLORS = [
  { value: '#ef4444', label: 'Red' },
  { value: '#f97316', label: 'Orange' },
  { value: '#eab308', label: 'Yellow' },
  { value: '#22c55e', label: 'Green' },
  { value: '#3b82f6', label: 'Blue' },
  { value: '#8b5cf6', label: 'Purple' },
  { value: '#6b7280', label: 'Gray' },
];

export default function PanelSettingsModal({
  panel,
  isOpen,
  onClose,
  onSave,
}: PanelSettingsModalProps) {
  // Local state for editing
  const [yAxisMin, setYAxisMin] = useState<string>('');
  const [yAxisMax, setYAxisMax] = useState<string>('');
  const [autoScale, setAutoScale] = useState(true);
  const [showMajorGrid, setShowMajorGrid] = useState(false);
  const [showMinorGrid, setShowMinorGrid] = useState(false);
  const [referenceLines, setReferenceLines] = useState<ReferenceLine[]>([]);

  // New reference line form
  const [newRefValue, setNewRefValue] = useState('');
  const [newRefLabel, setNewRefLabel] = useState('');
  const [newRefColor, setNewRefColor] = useState('#ef4444');
  const [newRefStyle, setNewRefStyle] = useState<'solid' | 'dashed' | 'dotted'>('dashed');

  // Reset form when panel changes
  useEffect(() => {
    if (panel) {
      const settings = panel.settings;
      setYAxisMin(settings.yAxisMin?.toString() ?? '');
      setYAxisMax(settings.yAxisMax?.toString() ?? '');
      setAutoScale(settings.yAxisMin === undefined && settings.yAxisMax === undefined);
      setShowMajorGrid(settings.showMajorGrid);
      setShowMinorGrid(settings.showMinorGrid);
      setReferenceLines([...settings.referenceLines]);
    }
  }, [panel]);

  if (!isOpen || !panel) return null;

  const handleSave = () => {
    const newSettings: Partial<PanelSettings> = {
      yAxisMin: autoScale ? undefined : (yAxisMin ? parseFloat(yAxisMin) : undefined),
      yAxisMax: autoScale ? undefined : (yAxisMax ? parseFloat(yAxisMax) : undefined),
      showMajorGrid,
      showMinorGrid,
      referenceLines,
    };
    onSave(panel.id, newSettings);
    onClose();
  };

  const handleAddReferenceLine = () => {
    if (!newRefValue) return;

    const newLine: ReferenceLine = {
      id: `ref_${Date.now()}`,
      value: parseFloat(newRefValue),
      label: newRefLabel || undefined,
      color: newRefColor,
      lineStyle: newRefStyle,
    };

    setReferenceLines([...referenceLines, newLine]);
    setNewRefValue('');
    setNewRefLabel('');
  };

  const handleRemoveReferenceLine = (id: string) => {
    setReferenceLines(referenceLines.filter((r) => r.id !== id));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-md mx-4">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b">
          <h3 className="text-lg font-medium">Panel Settings: {panel.title}</h3>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600"
          >
            ✕
          </button>
        </div>

        {/* Content */}
        <div className="p-4 space-y-4 max-h-[60vh] overflow-y-auto">
          {/* Y-Axis Scale */}
          <div>
            <h4 className="text-sm font-medium text-gray-700 mb-2">Y-Axis Scale</h4>
            <div className="space-y-2">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={autoScale}
                  onChange={(e) => setAutoScale(e.target.checked)}
                  className="h-4 w-4 rounded border-gray-300 text-blue-600"
                />
                <span className="text-sm text-gray-600">Auto-scale (use data range)</span>
              </label>

              {!autoScale && (
                <div className="flex gap-4 mt-2">
                  <div className="flex-1">
                    <label className="block text-xs text-gray-500 mb-1">Min</label>
                    <input
                      type="number"
                      value={yAxisMin}
                      onChange={(e) => setYAxisMin(e.target.value)}
                      placeholder="Auto"
                      className="w-full px-2 py-1 text-sm border rounded focus:ring-1 focus:ring-blue-500"
                    />
                  </div>
                  <div className="flex-1">
                    <label className="block text-xs text-gray-500 mb-1">Max</label>
                    <input
                      type="number"
                      value={yAxisMax}
                      onChange={(e) => setYAxisMax(e.target.value)}
                      placeholder="Auto"
                      className="w-full px-2 py-1 text-sm border rounded focus:ring-1 focus:ring-blue-500"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Grid Lines */}
          <div>
            <h4 className="text-sm font-medium text-gray-700 mb-2">Grid Lines</h4>
            <div className="space-y-2">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={showMajorGrid}
                  onChange={(e) => setShowMajorGrid(e.target.checked)}
                  className="h-4 w-4 rounded border-gray-300 text-blue-600"
                />
                <span className="text-sm text-gray-600">Show major grid lines</span>
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={showMinorGrid}
                  onChange={(e) => setShowMinorGrid(e.target.checked)}
                  className="h-4 w-4 rounded border-gray-300 text-blue-600"
                />
                <span className="text-sm text-gray-600">Show minor grid lines</span>
              </label>
            </div>
          </div>

          {/* Reference Lines */}
          <div>
            <h4 className="text-sm font-medium text-gray-700 mb-2">Reference Lines</h4>

            {/* Existing reference lines */}
            {referenceLines.length > 0 && (
              <div className="space-y-1 mb-3">
                {referenceLines.map((ref) => (
                  <div
                    key={ref.id}
                    className="flex items-center gap-2 px-2 py-1 bg-gray-50 rounded text-sm"
                  >
                    <span
                      className="w-3 h-3 rounded-full"
                      style={{ backgroundColor: ref.color }}
                    />
                    <span className="flex-1">
                      {ref.value}{ref.label && ` - ${ref.label}`}
                    </span>
                    <span className="text-xs text-gray-400">{ref.lineStyle}</span>
                    <button
                      onClick={() => handleRemoveReferenceLine(ref.id)}
                      className="text-red-500 hover:text-red-700"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Add new reference line */}
            <div className="border rounded p-2 space-y-2">
              <div className="flex gap-2">
                <input
                  type="number"
                  value={newRefValue}
                  onChange={(e) => setNewRefValue(e.target.value)}
                  placeholder="Value"
                  className="w-20 px-2 py-1 text-sm border rounded"
                />
                <input
                  type="text"
                  value={newRefLabel}
                  onChange={(e) => setNewRefLabel(e.target.value)}
                  placeholder="Label (optional)"
                  className="flex-1 px-2 py-1 text-sm border rounded"
                />
              </div>
              <div className="flex gap-2 items-center">
                <select
                  value={newRefColor}
                  onChange={(e) => setNewRefColor(e.target.value)}
                  className="px-2 py-1 text-sm border rounded"
                  style={{ backgroundColor: newRefColor, color: 'white' }}
                >
                  {REFERENCE_LINE_COLORS.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
                <select
                  value={newRefStyle}
                  onChange={(e) => setNewRefStyle(e.target.value as 'solid' | 'dashed' | 'dotted')}
                  className="px-2 py-1 text-sm border rounded"
                >
                  <option value="solid">Solid</option>
                  <option value="dashed">Dashed</option>
                  <option value="dotted">Dotted</option>
                </select>
                <button
                  onClick={handleAddReferenceLine}
                  disabled={!newRefValue}
                  className="px-3 py-1 text-sm bg-blue-500 text-white rounded hover:bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Add
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex justify-end gap-2 px-4 py-3 border-t bg-gray-50">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm text-gray-600 hover:text-gray-800"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            className="px-4 py-2 text-sm bg-blue-500 text-white rounded hover:bg-blue-600"
          >
            Apply
          </button>
        </div>
      </div>
    </div>
  );
}
