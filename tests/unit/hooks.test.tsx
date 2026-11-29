import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import {
  deriveInitialAirMeta,
  useAirQuality,
  useAssistantChat,
  useCleanAirPlan,
  useHouseholdProfile,
  useTheme,
} from '../../src/hooks';
import { generateRecommendations } from '../../src/lib/recommendations';
import { DEFAULT_USER_PROFILE } from '../../src/lib/storage';
import type { AirQualityReading } from '../../src/types';

function makeReading(locationName: string, aqi: number): AirQualityReading {
  return {
    aqi,
    pm25: 90,
    pm10: 150,
    no2: 35,
    o3: 24,
    band: aqi > 300 ? 'Very Poor' : 'Poor',
    source: 'Open-Meteo Air Quality API',
    timestamp: new Date().toISOString(),
    isDemoData: false,
    locationName,
    latitude: 28.6139,
    longitude: 77.209,
    hourly: [],
    trend: {
      trend: 'stable',
      delta: 0,
      percentChange: 0,
      windowHours: 6,
      summary: 'Steady',
    },
  };
}

describe('AirAware React Hooks', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove('dark');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    document.documentElement.classList.remove('dark');
  });

  it('useTheme syncs dark class, colorScheme, and localStorage on toggle', () => {
    const { result } = renderHook(() => useTheme());
    expect(result.current.theme).toBe('light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);

    act(() => {
      result.current.toggleTheme();
    });
    expect(result.current.theme).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(document.documentElement.style.colorScheme).toBe('dark');
    expect(localStorage.getItem('airaware_theme_v1')).toBe('dark');
  });

  it('useHouseholdProfile persists profile and demo mode updates', () => {
    const { result } = renderHook(() => useHouseholdProfile());
    expect(result.current.profile).toEqual(DEFAULT_USER_PROFILE);
    expect(result.current.isDemoMode).toBe(false);

    act(() => {
      result.current.saveProfile({
        ...DEFAULT_USER_PROFILE,
        locationQuery: 'Lucknow',
      });
      result.current.setDemoMode(true);
    });

    expect(result.current.profile.locationQuery).toBe('Lucknow');
    expect(result.current.isDemoMode).toBe(true);
    expect(localStorage.getItem('airaware_demo_mode_v1')).toBe('true');
  });

  it('useCleanAirPlan derives plan from reading and profile without duplicate state', () => {
    const initialReading = makeReading('Delhi', 240);
    const { result, rerender } = renderHook(
      ({ reading, profile }) => useCleanAirPlan(reading, profile),
      {
        initialProps: {
          reading: null as AirQualityReading | null,
          profile: DEFAULT_USER_PROFILE,
        },
      },
    );

    expect(result.current).toBeNull();

    rerender({ reading: initialReading, profile: DEFAULT_USER_PROFILE });
    expect(result.current?.band).toBe('Poor');

    const updatedProfile = {
      ...DEFAULT_USER_PROFILE,
      budgetTier: 'moderate_investment' as const,
    };
    rerender({ reading: initialReading, profile: updatedProfile });
    expect(
      result.current?.indoorHacks.some((h) => h.costTier === 'investment'),
    ).toBe(true);
  });

  it('deriveInitialAirMeta detects null, demo, fresh, and expired timestamps', () => {
    const nowMs = Date.parse('2026-11-26T12:00:00.000Z');
    expect(deriveInitialAirMeta(null, nowMs)).toEqual({
      isStale: false,
      cachedAt: null,
      expiresAt: null,
    });

    const demoReading = {
      ...makeReading('Delhi', 350),
      isDemoData: true,
    };
    expect(deriveInitialAirMeta(demoReading, nowMs).isStale).toBe(false);

    const oldReading = {
      ...makeReading('Delhi', 210),
      timestamp: '2026-11-26T11:00:00.000Z',
    };
    const staleMeta = deriveInitialAirMeta(oldReading, nowMs);
    expect(staleMeta.isStale).toBe(true);
    expect(staleMeta.cachedAt).toBe(oldReading.timestamp);
    expect(staleMeta.expiresAt).toBe('2026-11-26T11:10:00.000Z');
  });

  it('useAirQuality aborts superseded concurrent requests, supports coords, handles errors, and cleans up on unmount', async () => {
    let resolveSlow: ((res: Response) => void) | undefined;
    let firstSignal: AbortSignal | undefined;

    const fetchMock = vi.fn((_url: string | URL | Request, init?: RequestInit) => {
      if (fetchMock.mock.calls.length === 1) {
        firstSignal = init?.signal ?? undefined;
        return new Promise<Response>((resolve, reject) => {
          resolveSlow = resolve;
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'));
          });
        });
      }
      return Promise.resolve(
        new Response(
          JSON.stringify({
            reading: makeReading('Mumbai, India', 120),
            cacheStatus: 'miss',
            isStale: false,
            cachedAt: new Date().toISOString(),
            expiresAt: new Date(Date.now() + 600_000).toISOString(),
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const { result, unmount } = renderHook(() => useAirQuality());

    // Fire slow request 1 and immediately supersede with request 2
    let p1!: Promise<void>;
    let p2!: Promise<void>;
    await act(async () => {
      p1 = result.current.fetchByCity('New Delhi', false);
      p2 = result.current.fetchByCoords(19.07, 72.87, 'Mumbai', false);
      await Promise.all([p1, p2]);
    });

    expect(firstSignal?.aborted).toBe(true);
    expect(result.current.reading?.locationName).toBe('Mumbai, India');
    expect(result.current.error).toBeNull();
    expect(resolveSlow).toBeDefined();

    // Verify error handling on failed request
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('fail', { status: 503 })),
    );
    await act(async () => {
      await result.current.fetchByCity('BrokenCity', false);
    });
    expect(result.current.error).toContain('Failed to fetch air quality data');

    // Verify unmount aborts in-flight fetch cleanly
    let unmountSignal: AbortSignal | undefined;
    vi.stubGlobal(
      'fetch',
      vi.fn((_u: string | URL | Request, init?: RequestInit) => {
        unmountSignal = init?.signal ?? undefined;
        return new Promise<Response>(() => undefined);
      }),
    );
    act(() => {
      void result.current.fetchByCity('Chennai', false);
    });
    unmount();
    expect(unmountSignal?.aborted).toBe(true);
  });

  it('useAssistantChat handles live AI responses and 429 error fallbacks cleanly', async () => {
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
              headline: 'Midday airing guidance',
              summary: 'Open windows briefly at noon.',
              dailyFocus: ['Monitor PM2.5'],
              impactExplanation: 'Avoids 8 kg CO2e.',
              safetyReminder: 'Not medical advice.',
              followUpSuggestions: ['How to seal doors?'],
            },
            plan,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    );

    const { result, unmount } = renderHook(() =>
      useAssistantChat(makeReading('New Delhi', 230), DEFAULT_USER_PROFILE),
    );

    await act(async () => {
      await result.current.sendMessage('When can I ventilate?');
    });

    expect(result.current.fallbackNotice).toBeNull();
    expect(result.current.liveAnnouncement).toContain('Midday airing guidance');
    expect(result.current.messages).toHaveLength(3);

    // Trigger 429 rate-limit fallback
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('Too many requests', { status: 429 })),
    );

    await act(async () => {
      await result.current.sendMessage('Second question');
    });

    expect(result.current.error).toContain('rate limit reached');
    expect(result.current.fallbackNotice).toContain('rate limit reached');

    // Empty/whitespace message is ignored without sending
    const msgCountBefore = result.current.messages.length;
    await act(async () => {
      await result.current.sendMessage('   ');
    });
    expect(result.current.messages).toHaveLength(msgCountBefore);

    // 500 HTTP_ERROR fallback
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('Server error', { status: 500 })),
    );
    await act(async () => {
      await result.current.sendMessage('What about tonight?');
    });
    expect(result.current.error).toContain('Assistant service returned an error');

    // Network failure fallback
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('Offline network');
      }),
    );
    await act(async () => {
      await result.current.sendMessage('Third question');
    });
    expect(result.current.error).toContain('Offline network');

    // Non-Error rejection fallback
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw 'unexpected string rejection';
      }),
    );
    await act(async () => {
      await result.current.sendMessage('Fourth question');
    });
    expect(result.current.error).toContain('Network error');

    unmount();
  });
});
