import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildAirQualityUrl,
  fetchAirQuality,
  isAbortError,
  requestAssistantGuidance,
  type AirAwareApiError,
} from '../../src/services/airAwareApi';
import { generateRecommendations } from '../../src/lib/recommendations';
import { DEFAULT_USER_PROFILE } from '../../src/lib/storage';
import type { AirQualityReading } from '../../src/types';

const sampleReading: AirQualityReading = {
  aqi: 245,
  pm25: 103,
  pm10: 175,
  no2: 38,
  o3: 24,
  band: 'Poor',
  source: 'Open-Meteo Air Quality API',
  timestamp: '2026-11-26T08:00:00.000Z',
  isDemoData: false,
  locationName: 'New Delhi, India',
  latitude: 28.6139,
  longitude: 77.209,
  hourly: [],
  trend: {
    trend: 'stable',
    delta: 0,
    percentChange: 0,
    windowHours: 6,
    summary: 'Stable',
  },
};

describe('airAwareApi frontend client service', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('builds encoded URLs for city and coordinate queries', () => {
    expect(
      buildAirQualityUrl({ kind: 'city', city: 'New Delhi', demo: true }),
    ).toBe('/api/air?q=New+Delhi&demo=true');

    expect(
      buildAirQualityUrl({
        kind: 'coords',
        lat: 28.6,
        lon: 77.2,
        locationName: 'Delhi NCR',
        demo: false,
      }),
    ).toBe('/api/air?lat=28.6&lon=77.2&locationName=Delhi+NCR&demo=false');
  });

  it('detects AbortError across DOMException and standard Error', () => {
    expect(isAbortError(new DOMException('Aborted', 'AbortError'))).toBe(true);
    const err = new Error('cancelled');
    err.name = 'AbortError';
    expect(isAbortError(err)).toBe(true);
    expect(isAbortError(new Error('other'))).toBe(false);
    expect(isAbortError('string')).toBe(false);
  });

  it('validates /api/air responses with Zod and rejects malformed payloads', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            reading: sampleReading,
            cacheStatus: 'miss',
            isStale: false,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    );

    const valid = await fetchAirQuality({
      kind: 'city',
      city: 'New Delhi',
      demo: false,
    });
    expect(valid.reading.aqi).toBe(245);

    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(JSON.stringify({ reading: { aqi: 'not-a-number' } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    );

    await expect(
      fetchAirQuality({ kind: 'city', city: 'New Delhi', demo: false }),
    ).rejects.toMatchObject({
      name: 'AirAwareApiError',
      code: 'INVALID_RESPONSE',
    });
  });

  it('maps HTTP errors, 429 rate limits, malformed JSON, network failures, and aborts cleanly', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('Rate limited', { status: 429 })),
    );
    await expect(
      requestAssistantGuidance({
        city: 'Delhi',
        aqi: 250,
        trend: 'stable',
        profile: DEFAULT_USER_PROFILE,
        question: 'Test?',
      }),
    ).rejects.toMatchObject({
      code: 'RATE_LIMITED',
      status: 429,
    } satisfies Partial<AirAwareApiError>);

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('Server error', { status: 503 })),
    );
    await expect(
      fetchAirQuality({
        kind: 'coords',
        lat: 28.6,
        lon: 77.2,
        locationName: 'Delhi',
        demo: false,
      }),
    ).rejects.toMatchObject({
      code: 'HTTP_ERROR',
      status: 503,
    });

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('not-json', { status: 200 })),
    );
    await expect(
      fetchAirQuality({ kind: 'city', city: 'Delhi', demo: false }),
    ).rejects.toMatchObject({
      code: 'INVALID_RESPONSE',
    });

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('Offline');
      }),
    );
    await expect(
      fetchAirQuality({ kind: 'city', city: 'Delhi', demo: false }),
    ).rejects.toMatchObject({
      code: 'NETWORK_ERROR',
    });

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new DOMException('Aborted', 'AbortError');
      }),
    );
    await expect(
      fetchAirQuality({ kind: 'city', city: 'Delhi', demo: false }),
    ).rejects.toMatchObject({
      name: 'AbortError',
    });
  });

  it('validates /api/assist response payload', async () => {
    const plan = generateRecommendations({
      band: 'Poor',
      trend: 'stable',
      profile: DEFAULT_USER_PROFILE,
    });

    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            fallback: false,
            assist: {
              headline: 'Stay indoors tonight',
              summary: 'Keep windows closed.',
              dailyFocus: ['Seal drafts'],
              impactExplanation: 'Reduces PM2.5.',
              safetyReminder: 'Not medical advice.',
              followUpSuggestions: ['Check morning trend'],
            },
            plan,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    );

    const result = await requestAssistantGuidance({
      city: 'Delhi',
      aqi: 220,
      trend: 'stable',
      profile: DEFAULT_USER_PROFILE,
      question: 'Advice?',
    });
    expect(result.fallback).toBe(false);
    expect(result.assist?.headline).toBe('Stay indoors tonight');

    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(JSON.stringify({ bad: true }), { status: 200 }),
      ),
    );
    await expect(
      requestAssistantGuidance({
        city: 'Delhi',
        aqi: 220,
        trend: 'stable',
        profile: DEFAULT_USER_PROFILE,
        question: 'Advice?',
      }),
    ).rejects.toMatchObject({
      code: 'INVALID_RESPONSE',
    });
  });
});
