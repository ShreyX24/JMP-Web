import { useState, useEffect } from 'react';

interface ViewportComparisonResult {
  maxComparisons: number;
  isWideScreen: boolean;
  viewportWidth: number;
  minChartWidth: number;
  hardCap: number;
}

/**
 * Hook to detect screen size and determine max comparison sources.
 *
 * Breakpoints:
 * - < 2560px (laptop/1080p): max 2 sources
 * - >= 2560px (2K/ultrawide/4K/5K): 3 default, up to 6 with unlimited toggle
 *
 * @param unlimitedEnabled - When true and on wide screen, allows up to 6 sources
 */
export function useViewportComparison(unlimitedEnabled: boolean = false): ViewportComparisonResult {
  const [viewportWidth, setViewportWidth] = useState(
    typeof window !== 'undefined' ? window.innerWidth : 1920
  );

  useEffect(() => {
    const updateWidth = () => setViewportWidth(window.innerWidth);

    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, []);

  // 2K and above (2560px+) is considered "wide screen"
  const isWideScreen = viewportWidth >= 2560;

  // Default max: 2 for laptop, 3 for wide screens
  // With unlimited toggle: up to 6 on wide screens
  const maxComparisons = isWideScreen
    ? (unlimitedEnabled ? 6 : 3)
    : 2;

  return {
    maxComparisons,
    isWideScreen,           // Shows unlimited toggle when true
    viewportWidth,
    minChartWidth: 600,     // Minimum usable chart width
    hardCap: 6              // Absolute maximum sources
  };
}

export default useViewportComparison;
