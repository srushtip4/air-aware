import type { AirQualityReading, UserProfile } from '../types';
import {
  airQualityReadingSchema,
  partialStoredProfileSchema,
  userProfileSchema,
} from './validation/schemas';

const PROFILE_STORAGE_KEY = 'airaware_user_profile_v1';
const READING_STORAGE_KEY = 'airaware_last_reading_v1';
const DEMO_MODE_STORAGE_KEY = 'airaware_demo_mode_v1';
const THEME_STORAGE_KEY = 'airaware_theme_v1';

export type ThemeMode = 'light' | 'dark';

export const DEFAULT_USER_PROFILE: UserProfile = {
  locationQuery: 'New Delhi',
  household: {
    hasChildren: true,
    hasElderly: false,
    hasRespiratoryCondition: false,
    householdSize: 4,
  },
  commuteMode: 'car_petrol',
  commuteDistanceKmOneWay: 10,
  commuteDaysPerWeek: 5,
  cookingFuel: 'lpg',
  heatingSource: 'electric_heater',
  homeType: 'apartment',
  budgetTier: 'low_cost',
};

function readStorageItem(key: string): string | null {
  try {
    if (typeof window === 'undefined') {
      return null;
    }
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorageItem(key: string, value: string): void {
  try {
    if (typeof window !== 'undefined') {
      localStorage.setItem(key, value);
    }
  } catch {
    // Storage quota exceeded or disabled
  }
}

export function loadStoredProfile(): UserProfile {
  const raw = readStorageItem(PROFILE_STORAGE_KEY);
  if (!raw) {
    return DEFAULT_USER_PROFILE;
  }

  try {
    const parsedJson: unknown = JSON.parse(raw);
    const partialResult = partialStoredProfileSchema.safeParse(parsedJson);
    if (!partialResult.success) {
      return DEFAULT_USER_PROFILE;
    }

    const mergedCandidate = {
      ...DEFAULT_USER_PROFILE,
      ...partialResult.data,
      household: {
        ...DEFAULT_USER_PROFILE.household,
        ...partialResult.data.household,
      },
    };

    const fullResult = userProfileSchema.safeParse(mergedCandidate);
    return fullResult.success ? fullResult.data : DEFAULT_USER_PROFILE;
  } catch {
    return DEFAULT_USER_PROFILE;
  }
}

export function saveStoredProfile(profile: UserProfile): void {
  writeStorageItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
}

export function loadStoredReading(): AirQualityReading | null {
  const raw = readStorageItem(READING_STORAGE_KEY);
  if (!raw) {
    return null;
  }

  try {
    const parsedJson: unknown = JSON.parse(raw);
    const validated = airQualityReadingSchema.safeParse(parsedJson);
    return validated.success ? validated.data : null;
  } catch {
    return null;
  }
}

export function saveStoredReading(reading: AirQualityReading): void {
  writeStorageItem(READING_STORAGE_KEY, JSON.stringify(reading));
}

export function loadStoredDemoMode(): boolean {
  return readStorageItem(DEMO_MODE_STORAGE_KEY) === 'true';
}

export function saveStoredDemoMode(isDemo: boolean): void {
  writeStorageItem(DEMO_MODE_STORAGE_KEY, String(isDemo));
}

export function loadStoredTheme(): ThemeMode {
  const stored = readStorageItem(THEME_STORAGE_KEY);
  if (stored === 'light' || stored === 'dark') {
    return stored;
  }

  try {
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches
    ) {
      return 'dark';
    }
  } catch {
    // Fallback to light when matchMedia is unavailable
  }
  return 'light';
}

export function saveStoredTheme(theme: ThemeMode): void {
  writeStorageItem(THEME_STORAGE_KEY, theme);
}
