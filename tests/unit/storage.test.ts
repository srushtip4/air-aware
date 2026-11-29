import { describe, expect, it, beforeEach, vi } from 'vitest';
import {
  DEFAULT_USER_PROFILE,
  loadStoredProfile,
  saveStoredProfile,
  loadStoredReading,
  saveStoredReading,
  loadStoredDemoMode,
  saveStoredDemoMode,
  loadStoredTheme,
  saveStoredTheme,
} from '../../src/lib/storage';
import type { AirQualityReading } from '../../src/types';

describe('Local Storage Persistence Helpers', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('loads default profile when nothing stored, on parse error, or on invalid schema', () => {
    expect(loadStoredProfile()).toEqual(DEFAULT_USER_PROFILE);

    localStorage.setItem('airaware_user_profile_v1', 'invalid-json');
    expect(loadStoredProfile()).toEqual(DEFAULT_USER_PROFILE);

    // Invalid numeric range outside schema bounds falls back safely
    localStorage.setItem(
      'airaware_user_profile_v1',
      JSON.stringify({ household: { householdSize: 999 } }),
    );
    expect(loadStoredProfile()).toEqual(DEFAULT_USER_PROFILE);

    // Partial valid profile merges cleanly with defaults
    localStorage.setItem(
      'airaware_user_profile_v1',
      JSON.stringify({ locationQuery: 'Pune', household: { hasElderly: true } }),
    );
    const merged = loadStoredProfile();
    expect(merged.locationQuery).toBe('Pune');
    expect(merged.household.hasElderly).toBe(true);
    expect(merged.household.householdSize).toBe(
      DEFAULT_USER_PROFILE.household.householdSize,
    );
  });

  it('saves and loads custom user profile successfully', () => {
    const customProfile = {
      ...DEFAULT_USER_PROFILE,
      locationQuery: 'Kanpur',
    };
    saveStoredProfile(customProfile);
    expect(loadStoredProfile().locationQuery).toBe('Kanpur');
  });

  it('validates stored reading schema and rejects corrupted readings', () => {
    expect(loadStoredReading()).toBeNull();

    localStorage.setItem('airaware_last_reading_v1', '{bad-json');
    expect(loadStoredReading()).toBeNull();

    localStorage.setItem(
      'airaware_last_reading_v1',
      JSON.stringify({ aqi: 'corrupted' }),
    );
    expect(loadStoredReading()).toBeNull();

    const sampleReading: AirQualityReading = {
      aqi: 220,
      pm25: 95,
      pm10: 150,
      no2: 40,
      o3: 25,
      band: 'Poor',
      source: 'Test Source',
      timestamp: new Date().toISOString(),
      isDemoData: false,
      locationName: 'Delhi',
      latitude: 28.6,
      longitude: 77.2,
      hourly: [],
      trend: {
        trend: 'stable',
        delta: 0,
        percentChange: 0,
        windowHours: 6,
        summary: 'Stable',
      },
    };

    saveStoredReading(sampleReading);
    const loaded = loadStoredReading();
    expect(loaded?.aqi).toBe(220);
    expect(loaded?.locationName).toBe('Delhi');
  });

  it('handles demo mode storage preference', () => {
    expect(loadStoredDemoMode()).toBe(false);
    saveStoredDemoMode(true);
    expect(loadStoredDemoMode()).toBe(true);
  });

  it('handles theme persistence and media query fallback', () => {
    expect(loadStoredTheme()).toBe('light');

    saveStoredTheme('dark');
    expect(loadStoredTheme()).toBe('dark');

    localStorage.clear();
    const matchMediaMock = vi.fn().mockReturnValue({ matches: true });
    vi.stubGlobal('matchMedia', matchMediaMock);

    expect(loadStoredTheme()).toBe('dark');
    vi.unstubAllGlobals();
  });

  it('gracefully handles throwing storage errors during read and write', () => {
    const failingStorage = {
      getItem: () => {
        throw new Error('Quota / security blocked');
      },
      setItem: () => {
        throw new Error('Quota / security blocked');
      },
      removeItem: () => undefined,
      clear: () => undefined,
      key: () => null,
      length: 0,
    };
    vi.stubGlobal('localStorage', failingStorage);

    expect(loadStoredProfile()).toEqual(DEFAULT_USER_PROFILE);
    expect(loadStoredReading()).toBeNull();
    expect(() => saveStoredProfile(DEFAULT_USER_PROFILE)).not.toThrow();
    expect(() => saveStoredDemoMode(false)).not.toThrow();
    vi.unstubAllGlobals();
  });
});
