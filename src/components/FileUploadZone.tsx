import { useState, useRef, useCallback } from 'react';

// Type declarations for File System Access API
declare global {
  interface Window {
    showDirectoryPicker?: () => Promise<FileSystemDirectoryHandle>;
  }
  interface FileSystemDirectoryHandle {
    values(): AsyncIterableIterator<FileSystemHandle>;
  }
  interface FileSystemFileHandle {
    getFile(): Promise<File>;
  }
}

interface FileUploadZoneProps {
  onFilesSelected: (files: File[]) => void;
  isLoading: boolean;
  progress: { fileName: string; percent: number } | null;
  compact?: boolean;
  label?: string;  // Optional label for comparison mode (e.g., "A" or "B")
}

export default function FileUploadZone({ onFilesSelected, isLoading, progress, compact = false, label }: FileUploadZoneProps) {
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Check if File System Access API is supported
  const supportsDirectoryPicker = 'showDirectoryPicker' in window;

  const handleFolderSelect = useCallback(async () => {
    if (isLoading) return;

    try {
      if (supportsDirectoryPicker && window.showDirectoryPicker) {
        // Use modern File System Access API
        const dirHandle = await window.showDirectoryPicker();
        const csvFiles: File[] = [];

        for await (const entry of dirHandle.values()) {
          if (entry.kind === 'file' && entry.name.endsWith('.csv')) {
            const fileHandle = entry as FileSystemFileHandle;
            const file = await fileHandle.getFile();
            csvFiles.push(file);
          }
        }

        if (csvFiles.length > 0) {
          onFilesSelected(csvFiles);
        } else {
          alert('No CSV files found in the selected folder.');
        }
      } else {
        // Fallback to input element
        fileInputRef.current?.click();
      }
    } catch (error) {
      if (error instanceof Error && error.name !== 'AbortError') {
        console.error('Error selecting folder:', error);
        alert('Error selecting folder. Please try again.');
      }
    }
  }, [isLoading, onFilesSelected, supportsDirectoryPicker]);

  const handleInputChange = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (files && files.length > 0) {
      const csvFiles = Array.from(files).filter(f => f.name.endsWith('.csv'));
      if (csvFiles.length > 0) {
        onFilesSelected(csvFiles);
      } else {
        alert('No CSV files found in the selected folder.');
      }
    }
    // Reset input
    event.target.value = '';
  }, [onFilesSelected]);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    if (!isLoading) {
      setIsDragOver(true);
    }
  }, [isLoading]);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
  }, []);

  const handleDrop = useCallback(async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);

    if (isLoading) return;

    const items = e.dataTransfer.items;
    const csvFiles: File[] = [];

    for (const item of items) {
      if (item.kind === 'file') {
        const entry = item.webkitGetAsEntry?.();
        if (entry?.isDirectory) {
          // Handle directory
          await readDirectory(entry as FileSystemDirectoryEntry, csvFiles);
        } else {
          const file = item.getAsFile();
          if (file?.name.endsWith('.csv')) {
            csvFiles.push(file);
          }
        }
      }
    }

    if (csvFiles.length > 0) {
      onFilesSelected(csvFiles);
    } else {
      alert('No CSV files found. Please drop a folder containing PTAT CSV files.');
    }
  }, [isLoading, onFilesSelected]);

  // Compact mode for header integration
  if (compact) {
    return (
      <>
        <button
          onClick={handleFolderSelect}
          disabled={isLoading}
          className={`
            px-3 py-1.5 rounded text-sm font-medium transition-colors
            ${isLoading
              ? 'bg-blue-400 cursor-not-allowed'
              : 'bg-white text-blue-600 hover:bg-blue-50'}
          `}
        >
          {isLoading ? (
            <span className="flex items-center gap-1">
              <span className="animate-spin inline-block w-3 h-3 border-2 border-blue-500 border-t-transparent rounded-full" />
              Loading
            </span>
          ) : (
            <span className="flex items-center gap-1">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
              </svg>
              {label ? label : 'Open'}
            </span>
          )}
        </button>
        <input
          ref={fileInputRef}
          type="file"
          // @ts-expect-error - webkitdirectory is a non-standard attribute
          webkitdirectory="true"
          directory=""
          multiple
          accept=".csv"
          onChange={handleInputChange}
          className="hidden"
        />
      </>
    );
  }

  return (
    <div className="p-4 border-b border-gray-200">
      <div
        onClick={handleFolderSelect}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`
          border-2 border-dashed rounded-lg p-6 text-center cursor-pointer transition-colors
          ${isLoading ? 'opacity-50 cursor-not-allowed' : ''}
          ${isDragOver ? 'border-blue-500 bg-blue-50' : 'border-gray-300 hover:border-blue-400 hover:bg-gray-50'}
        `}
      >
        {isLoading ? (
          <div className="space-y-2">
            <div className="animate-spin inline-block w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full" />
            <p className="text-sm text-gray-600">
              {progress ? `Parsing ${progress.fileName}... ${progress.percent}%` : 'Loading...'}
            </p>
          </div>
        ) : (
          <>
            <svg
              className="mx-auto h-10 w-10 text-gray-400"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.5}
                d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z"
              />
            </svg>
            <p className="mt-2 text-sm font-medium text-gray-700">
              {supportsDirectoryPicker ? 'Click to select folder' : 'Click to browse'}
            </p>
            <p className="mt-1 text-xs text-gray-500">
              or drag and drop PTAT CSV folder here
            </p>
          </>
        )}
      </div>

      {/* Hidden file input fallback */}
      <input
        ref={fileInputRef}
        type="file"
        // @ts-expect-error - webkitdirectory is a non-standard attribute
        webkitdirectory="true"
        directory=""
        multiple
        accept=".csv"
        onChange={handleInputChange}
        className="hidden"
      />
    </div>
  );
}

// Helper to recursively read directory entries
async function readDirectory(
  dirEntry: FileSystemDirectoryEntry,
  files: File[]
): Promise<void> {
  return new Promise((resolve) => {
    const reader = dirEntry.createReader();
    reader.readEntries(async (entries) => {
      for (const entry of entries) {
        if (entry.isFile && entry.name.endsWith('.csv')) {
          const fileEntry = entry as FileSystemFileEntry;
          const file = await new Promise<File>((res) => {
            fileEntry.file(res);
          });
          files.push(file);
        } else if (entry.isDirectory) {
          await readDirectory(entry as FileSystemDirectoryEntry, files);
        }
      }
      resolve();
    });
  });
}
