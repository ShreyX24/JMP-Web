interface ComparisonControlsProps {
  layout: 'horizontal' | 'vertical' | 'grid';
  syncZoom: boolean;
  independentControls: boolean;
  onLayoutChange: (layout: 'horizontal' | 'vertical' | 'grid') => void;
  onSyncZoomChange: (sync: boolean) => void;
  onIndependentControlsChange: (independent: boolean) => void;
  // Multi-source props
  sourceCount?: number;
  maxSources?: number;
  isWideScreen?: boolean;
  unlimitedMode?: boolean;
  onUnlimitedModeChange?: (unlimited: boolean) => void;
}

export default function ComparisonControls({
  layout,
  syncZoom,
  independentControls,
  onLayoutChange,
  onSyncZoomChange,
  onIndependentControlsChange,
  sourceCount = 2,
  maxSources = 2,
  isWideScreen = false,
  unlimitedMode = false,
  onUnlimitedModeChange
}: ComparisonControlsProps) {
  return (
    <div className="flex items-center justify-between px-4 py-2 bg-gray-100 border-t border-gray-200 text-sm">
      <div className="flex items-center gap-4">
        {/* Source Count Display */}
        <div className="flex items-center gap-2">
          <span className="text-gray-500">Sources:</span>
          <span className="font-medium text-gray-700">
            {sourceCount}/{maxSources}
          </span>
        </div>

        {/* Layout Toggle */}
        <div className="flex items-center gap-2">
          <span className="text-gray-600">Layout:</span>
          <div className="flex rounded overflow-hidden border border-gray-300">
            <button
              onClick={() => onLayoutChange('horizontal')}
              className={`px-2 py-1 text-xs ${
                layout === 'horizontal'
                  ? 'bg-blue-500 text-white'
                  : 'bg-white text-gray-600 hover:bg-gray-50'
              }`}
              title="Side by side"
            >
              ▤
            </button>
            <button
              onClick={() => onLayoutChange('vertical')}
              className={`px-2 py-1 text-xs border-l border-gray-300 ${
                layout === 'vertical'
                  ? 'bg-blue-500 text-white'
                  : 'bg-white text-gray-600 hover:bg-gray-50'
              }`}
              title="Stacked"
            >
              ▥
            </button>
          </div>
        </div>

        {/* Sync Zoom Toggle */}
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={syncZoom}
            onChange={(e) => onSyncZoomChange(e.target.checked)}
            className="h-4 w-4 rounded border-gray-300 text-blue-600"
          />
          <span className="text-gray-600">Sync Zoom</span>
        </label>

        {/* Independent Controls Toggle */}
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={independentControls}
            onChange={(e) => onIndependentControlsChange(e.target.checked)}
            className="h-4 w-4 rounded border-gray-300 text-blue-600"
          />
          <span className="text-gray-600">Independent Filters</span>
        </label>
      </div>

      {/* Right side - Unlimited mode toggle for wide screens */}
      <div className="flex items-center gap-4">
        {isWideScreen && onUnlimitedModeChange && (
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={unlimitedMode}
              onChange={(e) => onUnlimitedModeChange(e.target.checked)}
              className="h-4 w-4 rounded border-gray-300 text-purple-600"
            />
            <span className="text-gray-600">
              Unlimited Mode
              <span className="text-xs text-gray-400 ml-1">(up to 6)</span>
            </span>
          </label>
        )}

        {/* Available slots indicator */}
        {sourceCount < maxSources && (
          <span className="text-xs text-green-600">
            +{maxSources - sourceCount} available
          </span>
        )}
      </div>
    </div>
  );
}
