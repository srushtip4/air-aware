import { useMemo } from 'react';
import { generateRecommendations } from '../lib/recommendations';
import type { AirQualityReading, RecommendationPlan, UserProfile } from '../types';

export function useCleanAirPlan(
  reading: AirQualityReading | null,
  profile: UserProfile,
): RecommendationPlan | null {
  return useMemo(() => {
    if (!reading) {
      return null;
    }
    return generateRecommendations({
      band: reading.band,
      trend: reading.trend.trend,
      profile,
    });
  }, [reading, profile]);
}
