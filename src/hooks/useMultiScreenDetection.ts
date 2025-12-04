import { useEffect, useState, useCallback } from 'react';

interface MultiScreenResult {
  hasMultipleScreens: boolean;
  screenCount: number;
  isQuerying: boolean;
  permissionGranted: boolean;
  requestPermission: () => Promise<boolean>;
}

/**
 * Hook to detect multiple screens using the Window Management API.
 * Falls back to basic detection if the API is not available.
 */
export function useMultiScreenDetection(): MultiScreenResult {
  const [hasMultipleScreens, setHasMultipleScreens] = useState(false);
  const [screenCount, setScreenCount] = useState(1);
  const [isQuerying, setIsQuerying] = useState(false);
  const [permissionGranted, setPermissionGranted] = useState(false);

  // Check for Window Management API support
  const isSupported = typeof window !== 'undefined' && 'getScreenDetails' in window;

  const requestPermission = useCallback(async (): Promise<boolean> => {
    if (!isSupported) {
      // Fallback: check if screen dimensions suggest external monitor
      const screenWidth = window.screen.width;
      const innerWidth = window.innerWidth;

      // Heuristic: if window is much smaller than screen, might have multiple monitors
      // This is not reliable but provides some hint
      if (screenWidth > 2560 || (screenWidth > innerWidth * 1.5)) {
        setHasMultipleScreens(true);
        setScreenCount(2); // Guess
      }
      return false;
    }

    try {
      setIsQuerying(true);

      // Request screen details permission
      // @ts-expect-error - Window Management API not in TypeScript types yet
      const screenDetails = await window.getScreenDetails();

      const screens = screenDetails.screens;
      setScreenCount(screens.length);
      setHasMultipleScreens(screens.length > 1);
      setPermissionGranted(true);

      // Listen for screen changes
      screenDetails.addEventListener('screenschange', () => {
        setScreenCount(screenDetails.screens.length);
        setHasMultipleScreens(screenDetails.screens.length > 1);
      });

      return true;
    } catch (error) {
      console.warn('Window Management API not available or permission denied:', error);
      setPermissionGranted(false);
      return false;
    } finally {
      setIsQuerying(false);
    }
  }, [isSupported]);

  // Try to detect on mount with a simple heuristic
  useEffect(() => {
    // Simple heuristic check without requiring permission
    const checkBasic = () => {
      // Check if screen.availWidth differs significantly from screen.width
      // This can indicate multi-monitor setup on some systems
      const totalWidth = window.screen.width;
      // availLeft is non-standard but works in some browsers
      const availLeft = (window.screen as unknown as { availLeft?: number }).availLeft || 0;

      // If availLeft is negative or very positive, likely multi-monitor
      if (availLeft !== 0 || totalWidth >= 3840) {
        setHasMultipleScreens(true);
        setScreenCount(Math.max(2, Math.ceil(totalWidth / 1920)));
      }
    };

    checkBasic();
  }, []);

  return {
    hasMultipleScreens,
    screenCount,
    isQuerying,
    permissionGranted,
    requestPermission
  };
}

export default useMultiScreenDetection;
