import { useCallback, useEffect, useRef, useState } from 'react';
import { loadStoredReading, saveStoredReading } from '../lib/storage';
import type { AirApiResponse } from '../lib/validation/schemas';
import {
  fetchAirQuality,
  isAbortError,
  type AirQualityQuery,
} from '../services/airAwareApi';
import type { AirQualityReading } from '../types';

export interface AirCacheMeta {
  isStale: boolean;
  cachedAt: string | null;
  expiresAt: string | null;
}

export const DEFAULT_CLIENT_STALE_MS = 10 * 60_000;

export function deriveInitialAirMeta(
  storedReading: AirQualityReading | null,
  nowMs = Date.now(),
): AirCacheMeta {
  if (!storedReading || storedReading.isDemoData) {
    return { isStale: false, cachedAt: null, expiresAt: null };
  }
  const tsMs = Date.parse(storedReading.timestamp);
  const isOlderThanTtl =
    Number.isFinite(tsMs) && nowMs - tsMs > DEFAULT_CLIENT_STALE_MS;
  return {
    isStale: isOlderThanTtl,
    cachedAt: storedReading.timestamp,
    expiresAt: Number.isFinite(tsMs)
      ? new Date(tsMs + DEFAULT_CLIENT_STALE_MS).toISOString()
      : null,
  };
}

export interface UseAirQualityResult {
  reading: AirQualityReading | null;
  airMeta: AirCacheMeta;
  isLoading: boolean;
  error: string | null;
  isDemoReading: boolean;
  isStaleReading: boolean;
  fetchByCity: (city: string, demo: boolean) => Promise<void>;
  fetchByCoords: (
    lat: number,
    lon: number,
    locationName: string,
    demo: boolean,
  ) => Promise<void>;
}

export function useAirQuality(): UseAirQualityResult {
  const [initialReading] = useState<AirQualityReading | null>(loadStoredReading);
  const [reading, setReading] = useState<AirQualityReading | null>(initialReading);
  const [airMeta, setAirMeta] = useState<AirCacheMeta>(() =>
    deriveInitialAirMeta(initialReading),
  );
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef(0);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const applyReadingResponse = useCallback((data: AirApiResponse) => {
    setReading(data.reading);
    saveStoredReading(data.reading);
    setAirMeta({
      isStale: Boolean(data.isStale || data.cacheStatus === 'stale_on_error'),
      cachedAt: data.cachedAt ?? data.reading.timestamp,
      expiresAt: data.expiresAt ?? null,
    });
  }, []);

  const executeQuery = useCallback(
    async (query: AirQualityQuery) => {
      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;
      requestIdRef.current += 1;
      const currentRequestId = requestIdRef.current;

      setIsLoading(true);
      setError(null);

      try {
        const data = await fetchAirQuality(query, controller.signal);
        if (controller.signal.aborted || currentRequestId !== requestIdRef.current) {
          return;
        }
        applyReadingResponse(data);
      } catch (err) {
        if (
          isAbortError(err) ||
          controller.signal.aborted ||
          currentRequestId !== requestIdRef.current
        ) {
          return;
        }
        setError(err instanceof Error ? err.message : 'Network error');
      } finally {
        if (currentRequestId === requestIdRef.current) {
          setIsLoading(false);
        }
      }
    },
    [applyReadingResponse],
  );

  const fetchByCity = useCallback(
    (city: string, demo: boolean) =>
      executeQuery({ kind: 'city', city, demo }),
    [executeQuery],
  );

  const fetchByCoords = useCallback(
    (lat: number, lon: number, locationName: string, demo: boolean) =>
      executeQuery({ kind: 'coords', lat, lon, locationName, demo }),
    [executeQuery],
  );

  const isExpiredOnClient =
    airMeta.expiresAt !== null && Date.now() > Date.parse(airMeta.expiresAt);
  const isDemoReading = Boolean(reading?.isDemoData);
  const isStaleReading = Boolean(
    reading && !reading.isDemoData && (airMeta.isStale || isExpiredOnClient),
  );

  return {
    reading,
    airMeta,
    isLoading,
    error,
    isDemoReading,
    isStaleReading,
    fetchByCity,
    fetchByCoords,
  };
}
