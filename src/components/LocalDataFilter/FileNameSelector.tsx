import { useCallback } from 'react';

interface FileNameSelectorProps {
  fileNames: string[];
  selectedFile: string | null;
  onChange: (selected: string | null) => void;
}

export default function FileNameSelector({
  fileNames,
  selectedFile,
  onChange
}: FileNameSelectorProps) {
  const handleSelect = useCallback((fileName: string) => {
    onChange(fileName);
  }, [onChange]);

  // Extract game/workload name from filename
  const getDisplayName = (fileName: string): string => {
    // Remove PTATMonitor suffix and extension
    const match = fileName.match(/^(.+?)_PTATMonitor/);
    if (match) {
      return match[1].replace(/_/g, ' ');
    }
    return fileName.replace('.csv', '');
  };

  return (
    <div className="space-y-2">
      <h3 className="font-semibold text-gray-800 text-sm">
        Select Trace ({fileNames.length})
      </h3>

      <div className="max-h-48 overflow-y-auto custom-scrollbar space-y-1">
        {fileNames.map(fileName => (
          <label
            key={fileName}
            className={`flex items-center gap-2 p-1.5 rounded cursor-pointer transition-colors ${
              selectedFile === fileName
                ? 'bg-blue-50 border border-blue-200'
                : 'hover:bg-gray-100'
            }`}
          >
            <input
              type="radio"
              name="fileSelector"
              checked={selectedFile === fileName}
              onChange={() => handleSelect(fileName)}
              className="h-4 w-4 border-gray-300 text-blue-600 focus:ring-blue-500"
            />
            <span
              className="text-sm text-gray-700 truncate flex-1"
              title={fileName}
            >
              {getDisplayName(fileName)}
            </span>
          </label>
        ))}
      </div>
    </div>
  );
}
