import { useCallback, useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from 'expo-router';

/**
 * Polls `fetcher` every `intervalMs` while the screen is focused and the app
 * is active, skipping overlapping calls if a request is still in flight.
 */
export function usePolling(
  fetcher: () => Promise<void> | void,
  intervalMs = 8000,
  enabled = true
) {
  const fetcherRef = useRef(fetcher);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlightRef = useRef(false);
  const activeRef = useRef(false);

  useEffect(() => {
    fetcherRef.current = fetcher;
  }, [fetcher]);

  const clearTimer = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const runLoop = useCallback(async () => {
    if (!activeRef.current || !enabled) return;
    if (inFlightRef.current) return;

    inFlightRef.current = true;
    try {
      await fetcherRef.current();
    } finally {
      inFlightRef.current = false;
      if (activeRef.current && enabled) {
        clearTimer();
        timerRef.current = setTimeout(runLoop, intervalMs);
      }
    }
  }, [intervalMs, enabled]);

  useFocusEffect(
    useCallback(() => {
      activeRef.current = AppState.currentState === 'active';
      if (activeRef.current && enabled) {
        runLoop();
      }

      const sub = AppState.addEventListener('change', (nextState) => {
        activeRef.current = nextState === 'active';
        if (activeRef.current && enabled) {
          runLoop();
        } else {
          clearTimer();
        }
      });

      return () => {
        activeRef.current = false;
        clearTimer();
        sub.remove();
      };
    }, [enabled, runLoop])
  );

  useEffect(() => {
    return () => {
      activeRef.current = false;
      clearTimer();
    };
  }, []);
}
