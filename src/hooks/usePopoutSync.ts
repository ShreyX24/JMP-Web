import { useEffect, useRef, useCallback, useState } from 'react';
import type { Column, SourceId, FilterState, ComparisonState } from '../types/ptat.types';

// Message types for popout synchronization
interface PopoutMessage {
  type: 'state_update' | 'filter_change' | 'comparison_change' | 'source_select' | 'ping' | 'pong';
  payload?: unknown;
  timestamp: number;
}

interface FilterChangePayload {
  sourceId: SourceId;
  filterState: Partial<FilterState>;
}

interface SourceSelectPayload {
  sourceId: SourceId;
  fileName: string | null;
}

interface StateUpdatePayload {
  sources: Array<{ id: SourceId; filterState: FilterState; fileNames?: string[] }>;
  comparison: ComparisonState;
  visibleColumns: Column[];
}

interface UsePopoutSyncOptions {
  onFilterChange?: (sourceId: SourceId, filterState: Partial<FilterState>) => void;
  onComparisonChange?: (comparison: Partial<ComparisonState>) => void;
  onSourceSelect?: (sourceId: SourceId, fileName: string | null) => void;
  onVisibleColumnsChange?: (columns: Column[]) => void;
  onStateRequest?: () => StateUpdatePayload | null;  // Called when popout requests state
}

interface UsePopoutSyncResult {
  isConnected: boolean;
  isPoppedOut: boolean;
  openPopout: () => void;
  closePopout: () => void;
  sendFilterChange: (sourceId: SourceId, filterState: Partial<FilterState>) => void;
  sendComparisonChange: (comparison: Partial<ComparisonState>) => void;
  sendSourceSelect: (sourceId: SourceId, fileName: string | null) => void;
  sendStateUpdate: (payload: StateUpdatePayload) => void;
}

const CHANNEL_NAME = 'ptat-popout-sync';

export function usePopoutSync(options: UsePopoutSyncOptions = {}): UsePopoutSyncResult {
  const { onFilterChange, onComparisonChange, onSourceSelect, onVisibleColumnsChange, onStateRequest } = options;

  const channelRef = useRef<BroadcastChannel | null>(null);
  const popoutWindowRef = useRef<Window | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [isPoppedOut, setIsPoppedOut] = useState(false);

  // Check if we're in a popout window
  const isPopoutWindow = typeof window !== 'undefined' &&
    window.location.pathname === '/controls';

  // Initialize BroadcastChannel
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') {
      console.warn('BroadcastChannel not supported');
      return;
    }

    const channel = new BroadcastChannel(CHANNEL_NAME);
    channelRef.current = channel;

    channel.onmessage = (event: MessageEvent<PopoutMessage>) => {
      const { type, payload } = event.data;

      switch (type) {
        case 'ping':
          // Respond to ping to confirm connection
          channel.postMessage({ type: 'pong', timestamp: Date.now() });
          setIsConnected(true);
          // If we're the main window and have state, send it
          if (!isPopoutWindow && onStateRequest) {
            const state = onStateRequest();
            if (state) {
              channel.postMessage({ type: 'state_update', payload: state, timestamp: Date.now() });
            }
          }
          break;

        case 'pong':
          setIsConnected(true);
          break;

        case 'filter_change':
          if (onFilterChange && payload) {
            const { sourceId, filterState } = payload as FilterChangePayload;
            onFilterChange(sourceId, filterState);
          }
          break;

        case 'comparison_change':
          if (onComparisonChange && payload) {
            onComparisonChange(payload as Partial<ComparisonState>);
          }
          break;

        case 'source_select':
          if (onSourceSelect && payload) {
            const { sourceId, fileName } = payload as SourceSelectPayload;
            onSourceSelect(sourceId, fileName);
          }
          break;

        case 'state_update':
          if (payload) {
            const state = payload as StateUpdatePayload;
            // Handle full state updates (for popout window initialization)
            if (onVisibleColumnsChange) {
              onVisibleColumnsChange(state.visibleColumns);
            }
          }
          break;
      }
    };

    // Send ping to check for connections
    if (isPopoutWindow) {
      channel.postMessage({ type: 'ping', timestamp: Date.now() });
      setIsPoppedOut(true);
    }

    return () => {
      channel.close();
      channelRef.current = null;
    };
  }, [onFilterChange, onComparisonChange, onSourceSelect, onVisibleColumnsChange, onStateRequest, isPopoutWindow]);

  // Check popout window status
  useEffect(() => {
    if (!popoutWindowRef.current) return;

    const checkWindow = setInterval(() => {
      if (popoutWindowRef.current?.closed) {
        setIsConnected(false);
        setIsPoppedOut(false);
        popoutWindowRef.current = null;
      }
    }, 1000);

    return () => clearInterval(checkWindow);
  }, []);

  const openPopout = useCallback(() => {
    if (popoutWindowRef.current && !popoutWindowRef.current.closed) {
      popoutWindowRef.current.focus();
      return;
    }

    // Calculate popout window size and position
    const width = 400;
    const height = window.innerHeight;
    const left = window.screenX - width - 10;
    const top = window.screenY;

    const features = `width=${width},height=${height},left=${left},top=${top},resizable=yes,scrollbars=yes`;

    popoutWindowRef.current = window.open('/controls', 'ptat-controls', features);

    if (popoutWindowRef.current) {
      setIsPoppedOut(true);

      // Send ping after a short delay to establish connection
      setTimeout(() => {
        channelRef.current?.postMessage({ type: 'ping', timestamp: Date.now() });
      }, 500);
    }
  }, []);

  const closePopout = useCallback(() => {
    if (popoutWindowRef.current && !popoutWindowRef.current.closed) {
      popoutWindowRef.current.close();
    }
    popoutWindowRef.current = null;
    setIsPoppedOut(false);
    setIsConnected(false);
  }, []);

  const sendFilterChange = useCallback((sourceId: SourceId, filterState: Partial<FilterState>) => {
    channelRef.current?.postMessage({
      type: 'filter_change',
      payload: { sourceId, filterState },
      timestamp: Date.now()
    });
  }, []);

  const sendComparisonChange = useCallback((comparison: Partial<ComparisonState>) => {
    channelRef.current?.postMessage({
      type: 'comparison_change',
      payload: comparison,
      timestamp: Date.now()
    });
  }, []);

  const sendSourceSelect = useCallback((sourceId: SourceId, fileName: string | null) => {
    channelRef.current?.postMessage({
      type: 'source_select',
      payload: { sourceId, fileName },
      timestamp: Date.now()
    });
  }, []);

  const sendStateUpdate = useCallback((payload: StateUpdatePayload) => {
    channelRef.current?.postMessage({
      type: 'state_update',
      payload,
      timestamp: Date.now()
    });
  }, []);

  return {
    isConnected,
    isPoppedOut,
    openPopout,
    closePopout,
    sendFilterChange,
    sendComparisonChange,
    sendSourceSelect,
    sendStateUpdate
  };
}

export default usePopoutSync;
