import { useCallback, useState } from 'react';
import {
  loadStoredDemoMode,
  loadStoredProfile,
  saveStoredDemoMode,
  saveStoredProfile,
} from '../lib/storage';
import type { UserProfile } from '../types';

export interface UseHouseholdProfileResult {
  profile: UserProfile;
  isDemoMode: boolean;
  saveProfile: (nextProfile: UserProfile) => void;
  setDemoMode: (enabled: boolean) => void;
}

export function useHouseholdProfile(): UseHouseholdProfileResult {
  const [profile, setProfile] = useState<UserProfile>(loadStoredProfile);
  const [isDemoMode, setIsDemoMode] = useState<boolean>(loadStoredDemoMode);

  const saveProfile = useCallback((nextProfile: UserProfile) => {
    setProfile(nextProfile);
    saveStoredProfile(nextProfile);
  }, []);

  const setDemoMode = useCallback((enabled: boolean) => {
    setIsDemoMode(enabled);
    saveStoredDemoMode(enabled);
  }, []);

  return {
    profile,
    isDemoMode,
    saveProfile,
    setDemoMode,
  };
}
