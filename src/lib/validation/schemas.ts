import { z } from 'zod';

export const aqiCategoryBandSchema = z.enum([
  'Good',
  'Satisfactory',
  'Moderate',
  'Poor',
  'Very Poor',
  'Severe',
]);

export const aqiTrendSchema = z.enum([
  'improving',
  'worsening',
  'stable',
  'insufficient_data',
]);

export const commuteModeSchema = z.enum([
  'car_petrol',
  'car_diesel',
  'motorcycle',
  'public_transit',
  'carpool',
  'bicycle',
  'walk',
  'work_from_home',
]);

export const cookingFuelSchema = z.enum([
  'lpg',
  'electric_induction',
  'piped_gas',
  'biomass_wood',
  'coal_kerosene',
]);

export const heatingSourceSchema = z.enum([
  'none',
  'electric_heater',
  'heat_pump',
  'gas_heater',
  'wood_biomass',
  'coal_charcoal',
]);

export const homeTypeSchema = z.enum([
  'apartment',
  'independent_house',
  'semi_detached',
  'shared_room',
]);

export const budgetTierSchema = z.enum([
  'zero_cost',
  'low_cost',
  'moderate_investment',
]);

export const householdMemberProfileSchema = z
  .object({
    hasChildren: z.boolean(),
    hasElderly: z.boolean(),
    hasRespiratoryCondition: z.boolean(),
    householdSize: z.number().int().min(1).max(20),
  })
  .strict();

export const userProfileSchema = z
  .object({
    locationQuery: z.string().trim().min(1).max(120),
    household: householdMemberProfileSchema,
    commuteMode: commuteModeSchema,
    commuteDistanceKmOneWay: z.number().finite().min(0).max(300),
    commuteDaysPerWeek: z.number().int().min(0).max(7),
    cookingFuel: cookingFuelSchema,
    heatingSource: heatingSourceSchema,
    homeType: homeTypeSchema,
    budgetTier: budgetTierSchema,
  })
  .strict();

export const partialStoredProfileSchema = z
  .object({
    locationQuery: z.string().trim().min(1).max(120).optional(),
    household: householdMemberProfileSchema.partial().optional(),
    commuteMode: commuteModeSchema.optional(),
    commuteDistanceKmOneWay: z.number().finite().min(0).max(300).optional(),
    commuteDaysPerWeek: z.number().int().min(0).max(7).optional(),
    cookingFuel: cookingFuelSchema.optional(),
    heatingSource: heatingSourceSchema.optional(),
    homeType: homeTypeSchema.optional(),
    budgetTier: budgetTierSchema.optional(),
  })
  .strip();

export const geocodeQuerySchema = z
  .object({
    q: z.string().trim().min(1).max(120),
    limit: z.number().int().min(1).max(10).optional(),
  })
  .strict();

export const aqiQueryByLocationSchema = z
  .object({
    location: z.string().trim().min(1).max(120),
    demo: z.boolean().optional(),
  })
  .strict();

export const aqiQueryByCoordsSchema = z
  .object({
    lat: z.number().finite().min(-90).max(90),
    lon: z.number().finite().min(-180).max(180),
    locationName: z.string().trim().min(1).max(120).optional(),
    demo: z.boolean().optional(),
  })
  .strict();

export const aqiQuerySchema = z.union([
  aqiQueryByLocationSchema,
  aqiQueryByCoordsSchema,
]);

export const recommendationsRequestSchema = z
  .object({
    aqi: z.number().finite().min(0).max(1000),
    trend: aqiTrendSchema,
    profile: userProfileSchema,
    communityHouseholds: z.number().int().min(1).max(100_000).optional(),
  })
  .strict();

export const aiAssistantContextSchema = z
  .object({
    aqi: z.number().finite().min(0).max(1000),
    band: aqiCategoryBandSchema,
    trend: aqiTrendSchema,
    locationName: z.string().trim().min(1).max(120),
    source: z.string().trim().min(1).max(120),
    timestamp: z.string().trim().min(1).max(64),
  })
  .strict();

export const aiAssistantRequestSchema = z
  .object({
    question: z.string().trim().min(1).max(600),
    profile: userProfileSchema,
    aqiContext: aiAssistantContextSchema,
  })
  .strict();

export const airRouteQuerySchema = z
  .object({
    q: z.string().trim().min(1).max(120).optional(),
    lat: z.coerce.number().finite().min(-90).max(90).optional(),
    lon: z.coerce.number().finite().min(-180).max(180).optional(),
    locationName: z.string().trim().min(1).max(120).optional(),
    demo: z
      .union([
        z.boolean(),
        z.enum(['true', 'false', '1', '0']).transform((v) => v === 'true' || v === '1'),
      ])
      .optional(),
  })
  .strict()
  .refine(
    (val) =>
      val.q !== undefined ||
      (val.lat !== undefined && val.lon !== undefined),
    {
      message: 'Either query "q" or both "lat" and "lon" coordinates are required.',
    },
  );

export const assistRequestSchema = z
  .object({
    city: z.string().trim().min(1).max(120),
    aqi: z.number().finite().min(0).max(1000),
    trend: aqiTrendSchema,
    profile: userProfileSchema,
    question: z.string().trim().min(1).max(600).optional(),
    communityHouseholds: z.number().int().min(1).max(100_000).optional(),
  })
  .strict();

export const geminiAssistOutputSchema = z
  .object({
    headline: z.string().trim().min(1).max(160),
    summary: z.string().trim().min(1).max(800),
    dailyFocus: z.array(z.string().trim().min(1).max(240)).min(1).max(5),
    impactExplanation: z.string().trim().min(1).max(800),
    safetyReminder: z.string().trim().min(1).max(500),
    followUpSuggestions: z.array(z.string().trim().min(1).max(160)).max(3),
  })
  .strict();

export const hourlyAqiPointSchema = z.object({
  timestamp: z.string().min(1),
  aqi: z.number().finite().min(0),
  pm25: z.number().finite().nullable().optional(),
  pm10: z.number().finite().nullable().optional(),
});

export const aqiTrendSummarySchema = z.object({
  trend: aqiTrendSchema,
  delta: z.number().finite(),
  percentChange: z.number().finite().nullable(),
  windowHours: z.number().int().min(0),
  summary: z.string(),
});

export const airQualityReadingSchema = z.object({
  aqi: z.number().finite().min(0),
  pm25: z.number().finite().nullable(),
  pm10: z.number().finite().nullable(),
  no2: z.number().finite().nullable(),
  o3: z.number().finite().nullable(),
  band: aqiCategoryBandSchema,
  source: z.string().min(1),
  timestamp: z.string().min(1),
  isDemoData: z.boolean(),
  locationName: z.string().min(1),
  latitude: z.number().finite().min(-90).max(90),
  longitude: z.number().finite().min(-180).max(180),
  hourly: z.array(hourlyAqiPointSchema),
  trend: aqiTrendSummarySchema,
});

export const airApiResponseSchema = z.object({
  reading: airQualityReadingSchema,
  cacheStatus: z.string().optional(),
  isStale: z.boolean().optional(),
  cachedAt: z.string().optional(),
  expiresAt: z.string().optional(),
});

export const impactActionIdSchema = z.enum([
  'shift_car_to_transit',
  'shift_car_to_carpool',
  'shift_car_to_wfh',
  'shift_car_to_bike_walk',
  'shift_motorcycle_to_transit',
  'clean_cooking_biomass_to_lpg',
  'clean_cooking_lpg_to_induction',
  'stop_open_waste_burning',
  'replace_wood_heating_with_electric',
  'diy_box_fan_filter',
  'timed_ventilation_and_sealing',
  'kitchen_exhaust_ventilation',
]);

export const recommendationItemSchema = z.object({
  id: z.string().min(1),
  group: z.enum(['dailyRoutine', 'indoorHacks', 'sustainableAlternatives']),
  timeSlot: z.enum(['early_morning', 'midday', 'evening', 'night', 'all_day']).optional(),
  title: z.string().min(1),
  summary: z.string().min(1),
  rationale: z.string().min(1),
  costTier: z.enum(['free', 'low_cost', 'investment']),
  priority: z.enum(['critical', 'high', 'medium', 'low']),
  tags: z.array(z.string()),
  applicableToVulnerable: z.boolean(),
  impactActionId: impactActionIdSchema.optional(),
});

export const safetyPrecautionSchema = z.object({
  id: z.string().min(1),
  severity: z.enum(['advisory', 'warning', 'emergency']),
  title: z.string().min(1),
  guidance: z.string().min(1),
  targetGroups: z.array(z.string()),
});

export const recommendationPlanSchema = z.object({
  band: aqiCategoryBandSchema,
  trend: aqiTrendSchema,
  dailyRoutine: z.array(recommendationItemSchema),
  indoorHacks: z.array(recommendationItemSchema),
  sustainableAlternatives: z.array(recommendationItemSchema),
  safetyPrecautions: z.array(safetyPrecautionSchema),
  medicalDisclaimer: z.string().min(1),
  generatedAt: z.string().min(1),
});

export const assistApiResponseSchema = z.object({
  fallback: z.boolean(),
  fallbackReason: z.string().optional(),
  cached: z.boolean().optional(),
  cacheStatus: z.string().optional(),
  assist: geminiAssistOutputSchema.nullable(),
  plan: recommendationPlanSchema,
});

export const openMeteoGeocodingResultItemSchema = z.object({
  name: z.string().optional(),
  admin1: z.string().optional(),
  country: z.string().optional(),
  latitude: z.number().finite().optional(),
  longitude: z.number().finite().optional(),
});

export const openMeteoGeocodingResponseSchema = z.object({
  results: z.array(openMeteoGeocodingResultItemSchema).optional(),
});

export const openMeteoAirQualityResponseSchema = z.object({
  latitude: z.number().finite().optional(),
  longitude: z.number().finite().optional(),
  current: z
    .object({
      time: z.string().optional(),
      pm2_5: z.number().finite().nullable().optional(),
      pm10: z.number().finite().nullable().optional(),
      nitrogen_dioxide: z.number().finite().nullable().optional(),
      ozone: z.number().finite().nullable().optional(),
      us_aqi: z.number().finite().nullable().optional(),
    })
    .optional(),
  hourly: z
    .object({
      time: z.array(z.string()).optional(),
      pm2_5: z.array(z.number().finite().nullable()).optional(),
      pm10: z.array(z.number().finite().nullable()).optional(),
      us_aqi: z.array(z.number().finite().nullable()).optional(),
    })
    .optional(),
});

export type AirApiResponse = z.infer<typeof airApiResponseSchema>;
export type AssistApiResponse = z.infer<typeof assistApiResponseSchema>;
export type OpenMeteoAirQualityResponse = z.infer<
  typeof openMeteoAirQualityResponseSchema
>;

export interface ValidationIssue {
  path: string;
  message: string;
}

export type ValidationResult<TData> =
  | { ok: true; data: TData }
  | { ok: false; errors: ValidationIssue[] };

export function validateInput<TSchema extends z.ZodType>(
  schema: TSchema,
  input: unknown,
): ValidationResult<z.infer<TSchema>> {
  const parsed = schema.safeParse(input);
  if (parsed.success) {
    return { ok: true, data: parsed.data };
  }

  return {
    ok: false,
    errors: parsed.error.issues.map((issue) => ({
      path: issue.path.join('.') || 'root',
      message: issue.message,
    })),
  };
}
