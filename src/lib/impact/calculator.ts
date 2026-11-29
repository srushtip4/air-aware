import type {
  ActionImpactEstimate,
  CommuteMode,
  CommunityProjection,
  ExposureBaseline,
  FactorConfidence,
  FactorKind,
  ImpactActionId,
  ImpactMetricResult,
  ImpactReport,
  RecommendationPlan,
  UserProfile,
} from '../../types';
import { IMPACT_FACTORS, type SourcedFactor } from './factors';

const DAYS_PER_WEEK = 7;
const ROUND_TRIP_MULTIPLIER = 2;
const DEFAULT_WFH_SHIFT_DAYS = 2;
const DEFAULT_COMMUNITY_HOUSEHOLDS = 100;
const ROUND_PRECISION = 100;
const MAX_PERCENTAGE = 100;

const ACTION_LABELS: Record<ImpactActionId, string> = {
  shift_car_to_transit: 'Shift car commute to public transit',
  shift_car_to_carpool: 'Share commute via carpool',
  shift_car_to_wfh: 'Shift 2 commute days/week to work-from-home',
  shift_car_to_bike_walk: 'Switch short trips to walking or cycling',
  shift_motorcycle_to_transit: 'Shift motorcycle commute to public transit',
  clean_cooking_biomass_to_lpg: 'Switch cooking fuel from biomass/coal to LPG',
  clean_cooking_lpg_to_induction: 'Shift simmer/boil cooking to electric induction',
  stop_open_waste_burning: 'Compost yard/organic waste instead of open burning',
  replace_wood_heating_with_electric: 'Replace wood/coal heating with electric heating',
  diy_box_fan_filter: 'Run DIY MERV-13 box-fan air cleaner',
  timed_ventilation_and_sealing: 'Seal door/window drafts & time ventilation',
  kitchen_exhaust_ventilation: 'Use kitchen exhaust & cover pots while cooking',
};

const KIND_UNCERTAINTY_RANK: Record<FactorKind, number> = {
  sourced: 0,
  proxy: 1,
  assumption: 2,
};

const CONFIDENCE_RANK: Record<FactorConfidence, number> = {
  low: 0,
  medium: 1,
  high: 2,
};

function round2(value: number): number {
  return Math.round(value * ROUND_PRECISION) / ROUND_PRECISION;
}

function combineFactorKinds(...kinds: readonly FactorKind[]): FactorKind {
  let worst: FactorKind = 'sourced';
  for (const kind of kinds) {
    if (KIND_UNCERTAINTY_RANK[kind] > KIND_UNCERTAINTY_RANK[worst]) {
      worst = kind;
    }
  }
  return worst;
}

function minConfidence(
  ...confidences: readonly FactorConfidence[]
): FactorConfidence {
  let lowest: FactorConfidence = 'high';
  for (const confidence of confidences) {
    if (CONFIDENCE_RANK[confidence] < CONFIDENCE_RANK[lowest]) {
      lowest = confidence;
    }
  }
  return lowest;
}

function combineNotes(
  ...notes: readonly (string | undefined)[]
): string | undefined {
  const unique = Array.from(
    new Set(notes.filter((n): n is string => Boolean(n && n.trim().length > 0))),
  );
  return unique.length > 0 ? unique.join(' ') : undefined;
}

function unavailableMetric(
  unit: string,
  reason: string,
  assumptions: string[] = [],
  baseline?: ExposureBaseline,
): ImpactMetricResult {
  return {
    value: null,
    unit,
    kind: 'assumption',
    confidence: 'low',
    assumptions,
    isEstimate: true,
    ...(baseline ? { baseline } : {}),
    unavailableReason: reason,
  };
}

function zeroMetric(
  unit: string,
  assumption: string,
  baseline?: ExposureBaseline,
): ImpactMetricResult {
  return {
    value: 0,
    unit,
    kind: 'assumption',
    confidence: 'medium',
    assumptions: [assumption],
    isEstimate: true,
    ...(baseline ? { baseline } : {}),
  };
}

function buildMetricFromFactors(params: {
  value: number;
  unit: string;
  factors: readonly SourcedFactor[];
  assumptions: string[];
  citationSeparator?: string;
  baseline?: ExposureBaseline;
}): ImpactMetricResult {
  const {
    value,
    unit,
    factors,
    assumptions,
    citationSeparator = '; ',
    baseline,
  } = params;

  return {
    value,
    unit,
    kind: combineFactorKinds(...factors.map((f) => f.kind)),
    confidence: minConfidence(...factors.map((f) => f.confidence)),
    ...(baseline ? { baseline } : {}),
    assumptions,
    isEstimate: true,
    sourceCitation: factors.map((f) => f.citation).join(citationSeparator),
    note: combineNotes(...factors.map((f) => f.note)),
  };
}

function buildExposureMetric(
  factor: SourcedFactor,
  assumption: string,
): ImpactMetricResult {
  return {
    value: factor.value,
    unit: factor.unit,
    kind: factor.kind,
    confidence: factor.confidence,
    baseline: factor.baseline,
    assumptions: [assumption],
    isEstimate: true,
    sourceCitation: factor.citation,
    note: factor.note,
  };
}

function buildZeroCommuteEstimate(
  actionId: ImpactActionId,
  message: string,
  exposureUnavailableReason: string,
): ActionImpactEstimate {
  return {
    actionId,
    label: ACTION_LABELS[actionId],
    avoidedCo2eKgPerWeek: zeroMetric('kg CO2e/week', message),
    avoidedPmGramsPerWeek: zeroMetric('g PM2.5/week', message),
    householdExposureReductionPct: unavailableMetric(
      '% indoor PM2.5 reduction',
      exposureUnavailableReason,
      [],
      'indoor_pm25',
    ),
  };
}

function buildExposureOnlyEstimate(params: {
  actionId: ImpactActionId;
  co2Reason: string;
  pmReason: string;
  exposureFactor: SourcedFactor;
  exposureAssumption: string;
}): ActionImpactEstimate {
  return {
    actionId: params.actionId,
    label: ACTION_LABELS[params.actionId],
    avoidedCo2eKgPerWeek: unavailableMetric('kg CO2e/week', params.co2Reason),
    avoidedPmGramsPerWeek: unavailableMetric('g PM2.5/week', params.pmReason),
    householdExposureReductionPct: buildExposureMetric(
      params.exposureFactor,
      params.exposureAssumption,
    ),
  };
}

interface VehicleFactorPair {
  co2Factor: SourcedFactor;
  pmFactor: SourcedFactor;
}

const VEHICLE_FACTOR_MAP: Partial<Record<CommuteMode, VehicleFactorPair>> = {
  car_petrol: {
    co2Factor: IMPACT_FACTORS.CAR_PETROL_CO2E_KG_PER_KM,
    pmFactor: IMPACT_FACTORS.CAR_PETROL_PM25_G_PER_KM,
  },
  car_diesel: {
    co2Factor: IMPACT_FACTORS.CAR_DIESEL_CO2E_KG_PER_KM,
    pmFactor: IMPACT_FACTORS.CAR_DIESEL_PM25_G_PER_KM,
  },
  motorcycle: {
    co2Factor: IMPACT_FACTORS.MOTORCYCLE_CO2E_KG_PER_KM,
    pmFactor: IMPACT_FACTORS.MOTORCYCLE_PM25_G_PER_KM,
  },
};

function getVehicleFactors(mode: CommuteMode): VehicleFactorPair | null {
  return VEHICLE_FACTOR_MAP[mode] ?? null;
}

function getWeeklyCommuteKm(profile: UserProfile): number {
  return (
    profile.commuteDistanceKmOneWay *
    ROUND_TRIP_MULTIPLIER *
    profile.commuteDaysPerWeek
  );
}

function estimateTransitShift(
  actionId: ImpactActionId,
  profile: UserProfile,
): ActionImpactEstimate {
  const sourceFactors = getVehicleFactors(profile.commuteMode);
  const exposureReason =
    'Commute shifts reduce ambient tailpipe emissions rather than filtering indoor household air.';
  if (!sourceFactors) {
    return buildZeroCommuteEstimate(
      actionId,
      `Current commute mode (${profile.commuteMode}) is not a private fuel vehicle; 0 incremental savings.`,
      exposureReason,
    );
  }

  const weeklyCommuteKm = getWeeklyCommuteKm(profile);
  const transitCo2 = IMPACT_FACTORS.PUBLIC_TRANSIT_CO2E_KG_PER_PKM;
  const transitPm = IMPACT_FACTORS.PUBLIC_TRANSIT_PM25_G_PER_PKM;
  const co2DeltaPerKm = Math.max(
    0,
    sourceFactors.co2Factor.value - transitCo2.value,
  );
  const pmDeltaPerKm = Math.max(
    0,
    sourceFactors.pmFactor.value - transitPm.value,
  );
  const baseAssumptions = [
    `Weekly round-trip commute distance: ${round2(weeklyCommuteKm)} km (${profile.commuteDistanceKmOneWay} km one-way × 2 × ${profile.commuteDaysPerWeek} days).`,
    `Assumes shifting 100% of ${profile.commuteMode} trips to urban public transit.`,
  ];

  return {
    actionId,
    label: ACTION_LABELS[actionId],
    avoidedCo2eKgPerWeek: buildMetricFromFactors({
      value: round2(weeklyCommuteKm * co2DeltaPerKm),
      unit: 'kg CO2e/week',
      factors: [sourceFactors.co2Factor, transitCo2],
      assumptions: baseAssumptions,
      citationSeparator: ' vs ',
    }),
    avoidedPmGramsPerWeek: buildMetricFromFactors({
      value: round2(weeklyCommuteKm * pmDeltaPerKm),
      unit: 'g PM2.5/week',
      factors: [sourceFactors.pmFactor, transitPm],
      assumptions: baseAssumptions,
    }),
    householdExposureReductionPct: unavailableMetric(
      '% indoor PM2.5 reduction',
      exposureReason,
      [],
      'indoor_pm25',
    ),
  };
}

function estimateCarpoolShift(
  actionId: ImpactActionId,
  profile: UserProfile,
): ActionImpactEstimate {
  const sourceFactors = getVehicleFactors(profile.commuteMode);
  const exposureReason =
    'Carpooling reduces road emissions rather than filtering indoor household air.';
  if (
    !sourceFactors ||
    (profile.commuteMode !== 'car_petrol' &&
      profile.commuteMode !== 'car_diesel')
  ) {
    return buildZeroCommuteEstimate(
      actionId,
      `Carpool comparison applies to private car commutes; current mode is ${profile.commuteMode}.`,
      exposureReason,
    );
  }

  const weeklyCommuteKm = getWeeklyCommuteKm(profile);
  const carpoolFactor = IMPACT_FACTORS.CARPOOL_AVG_OCCUPANTS;
  const shareSaved = 1 - 1 / carpoolFactor.value;
  const assumptions = [
    `Weekly round-trip commute distance: ${round2(weeklyCommuteKm)} km.`,
    `Assumes ${carpoolFactor.value} occupants per carpool vehicle (${Math.round(shareSaved * MAX_PERCENTAGE)}% reduction per commuter).`,
  ];

  return {
    actionId,
    label: ACTION_LABELS[actionId],
    avoidedCo2eKgPerWeek: buildMetricFromFactors({
      value: round2(weeklyCommuteKm * sourceFactors.co2Factor.value * shareSaved),
      unit: 'kg CO2e/week',
      factors: [sourceFactors.co2Factor, carpoolFactor],
      assumptions,
    }),
    avoidedPmGramsPerWeek: buildMetricFromFactors({
      value: round2(weeklyCommuteKm * sourceFactors.pmFactor.value * shareSaved),
      unit: 'g PM2.5/week',
      factors: [sourceFactors.pmFactor, carpoolFactor],
      assumptions,
    }),
    householdExposureReductionPct: unavailableMetric(
      '% indoor PM2.5 reduction',
      exposureReason,
      [],
      'indoor_pm25',
    ),
  };
}

function estimateWfhShift(
  actionId: ImpactActionId,
  profile: UserProfile,
): ActionImpactEstimate {
  const sourceFactors = getVehicleFactors(profile.commuteMode);
  const exposureReason =
    'Avoids road travel emissions; indoor exposure depends on home sealing and filtration.';
  if (!sourceFactors || profile.commuteDaysPerWeek === 0) {
    return buildZeroCommuteEstimate(
      actionId,
      'No motorized commute days to shift to remote work.',
      exposureReason,
    );
  }

  const wfhDays = Math.min(DEFAULT_WFH_SHIFT_DAYS, profile.commuteDaysPerWeek);
  const avoidedKm =
    profile.commuteDistanceKmOneWay * ROUND_TRIP_MULTIPLIER * wfhDays;
  const assumptions = [
    `Assumes shifting ${wfhDays} commute day(s)/week (${round2(avoidedKm)} km/week) to remote work.`,
    'Excludes marginal home electricity difference due to regional grid variation.',
  ];

  return {
    actionId,
    label: ACTION_LABELS[actionId],
    avoidedCo2eKgPerWeek: buildMetricFromFactors({
      value: round2(avoidedKm * sourceFactors.co2Factor.value),
      unit: 'kg CO2e/week',
      factors: [sourceFactors.co2Factor],
      assumptions,
    }),
    avoidedPmGramsPerWeek: buildMetricFromFactors({
      value: round2(avoidedKm * sourceFactors.pmFactor.value),
      unit: 'g PM2.5/week',
      factors: [sourceFactors.pmFactor],
      assumptions,
    }),
    householdExposureReductionPct: unavailableMetric(
      '% indoor PM2.5 reduction',
      exposureReason,
      [],
      'indoor_pm25',
    ),
  };
}

function estimateActiveTransportShift(
  actionId: ImpactActionId,
  profile: UserProfile,
): ActionImpactEstimate {
  const sourceFactors = getVehicleFactors(profile.commuteMode);
  const exposureReason =
    'Active transport avoids outdoor tailpipe emissions rather than filtering indoor air.';
  if (!sourceFactors) {
    return buildZeroCommuteEstimate(
      actionId,
      'Current commute mode already has zero tailpipe emissions.',
      exposureReason,
    );
  }

  const weeklyCommuteKm = getWeeklyCommuteKm(profile);
  const assumptions = [
    `Weekly round-trip distance: ${round2(weeklyCommuteKm)} km shifted to zero-tailpipe walking/cycling.`,
  ];

  return {
    actionId,
    label: ACTION_LABELS[actionId],
    avoidedCo2eKgPerWeek: buildMetricFromFactors({
      value: round2(weeklyCommuteKm * sourceFactors.co2Factor.value),
      unit: 'kg CO2e/week',
      factors: [sourceFactors.co2Factor],
      assumptions,
    }),
    avoidedPmGramsPerWeek: buildMetricFromFactors({
      value: round2(weeklyCommuteKm * sourceFactors.pmFactor.value),
      unit: 'g PM2.5/week',
      factors: [sourceFactors.pmFactor],
      assumptions,
    }),
    householdExposureReductionPct: unavailableMetric(
      '% indoor PM2.5 reduction',
      exposureReason,
      [],
      'indoor_pm25',
    ),
  };
}

function estimateBiomassToLpg(
  actionId: ImpactActionId,
  profile: UserProfile,
): ActionImpactEstimate {
  const usesSolidFuel =
    profile.cookingFuel === 'biomass_wood' ||
    profile.cookingFuel === 'coal_kerosene';

  if (!usesSolidFuel) {
    return {
      actionId,
      label: ACTION_LABELS[actionId],
      avoidedCo2eKgPerWeek: unavailableMetric(
        'kg CO2e/week',
        'Household already uses cleaner cooking fuel.',
      ),
      avoidedPmGramsPerWeek: zeroMetric(
        'g PM2.5/week',
        `Current cooking fuel (${profile.cookingFuel}) is not solid biomass/coal.`,
      ),
      householdExposureReductionPct: zeroMetric(
        '% indoor PM2.5 reduction',
        `Current cooking fuel (${profile.cookingFuel}) already avoids solid-fuel smoke.`,
        'indoor_pm25',
      ),
    };
  }

  const biomassKg = IMPACT_FACTORS.BIOMASS_COOKING_KG_WOOD_PER_DAY;
  const biomassPm = IMPACT_FACTORS.BIOMASS_COOKING_PM25_G_PER_KG_WOOD;
  const lpgKg = IMPACT_FACTORS.LPG_COOKING_KG_PER_DAY;
  const lpgPm = IMPACT_FACTORS.LPG_COOKING_PM25_G_PER_KG;

  const weeklyBiomassPm = biomassKg.value * DAYS_PER_WEEK * biomassPm.value;
  const weeklyLpgPm = lpgKg.value * DAYS_PER_WEEK * lpgPm.value;

  return {
    actionId,
    label: ACTION_LABELS[actionId],
    avoidedCo2eKgPerWeek: unavailableMetric(
      'kg CO2e/week',
      'Net CO2e depends on local non-renewable biomass fraction (fNRB), which varies by region; no invented global number is used.',
    ),
    avoidedPmGramsPerWeek: buildMetricFromFactors({
      value: round2(Math.max(0, weeklyBiomassPm - weeklyLpgPm)),
      unit: 'g PM2.5/week',
      factors: [biomassPm, lpgPm, biomassKg, lpgKg],
      assumptions: [
        `Assumes ${biomassKg.value} kg/day fuelwood replaced by ${lpgKg.value} kg/day LPG.`,
      ],
    }),
    householdExposureReductionPct: buildExposureMetric(
      IMPACT_FACTORS.BIOMASS_TO_LPG_EXPOSURE_REDUCTION_PCT,
      'Applies to whole-home indoor PM2.5 baseline where unvented biomass cooking is a primary indoor particle source.',
    ),
  };
}

function estimateLpgToInduction(actionId: ImpactActionId): ActionImpactEstimate {
  return {
    actionId,
    label: ACTION_LABELS[actionId],
    avoidedCo2eKgPerWeek: unavailableMetric(
      'kg CO2e/week',
      'Net CO2e depends on local electricity grid carbon intensity, which is not provided in profile.',
    ),
    avoidedPmGramsPerWeek: unavailableMetric(
      'g PM2.5/week',
      'No universal outdoor PM2.5 emission delta factor applies across varied cooking oils and grid mixes.',
    ),
    householdExposureReductionPct: unavailableMetric(
      '% cooking PM2.5 reduction',
      'Induction eliminates gas NO2/CO spikes, while cooking oil aerosol PM2.5 still depends on exhaust ventilation.',
      [],
      'cooking_pm25',
    ),
  };
}

function estimateStopWasteBurning(actionId: ImpactActionId): ActionImpactEstimate {
  const wasteKg = IMPACT_FACTORS.HOUSEHOLD_YARD_WASTE_KG_PER_WEEK;
  const wastePm = IMPACT_FACTORS.OPEN_WASTE_BURNING_PM25_G_PER_KG;

  return {
    actionId,
    label: ACTION_LABELS[actionId],
    avoidedCo2eKgPerWeek: unavailableMetric(
      'kg CO2e/week',
      'Biogenic vs synthetic plastic composition in open waste varies widely; CO2e is omitted rather than guessed.',
    ),
    avoidedPmGramsPerWeek: buildMetricFromFactors({
      value: round2(wasteKg.value * wastePm.value),
      unit: 'g PM2.5/week',
      factors: [wastePm, wasteKg],
      assumptions: [
        `Assumes ${wasteKg.value} kg/week of dry leaves/yard waste composted instead of open-burned.`,
      ],
    }),
    householdExposureReductionPct: unavailableMetric(
      '% indoor PM2.5 reduction',
      'Depends on wind direction and distance from burn site; no fixed household % applies.',
      [],
      'indoor_pm25',
    ),
  };
}

function estimateWoodHeatingReplace(
  actionId: ImpactActionId,
  profile: UserProfile,
): ActionImpactEstimate {
  const usesSolidHeating =
    profile.heatingSource === 'wood_biomass' ||
    profile.heatingSource === 'coal_charcoal';
  if (!usesSolidHeating) {
    const msg = `Current heating source (${profile.heatingSource}) does not burn solid fuel.`;
    return {
      actionId,
      label: ACTION_LABELS[actionId],
      avoidedCo2eKgPerWeek: unavailableMetric(
        'kg CO2e/week',
        'Household does not use wood/coal heating.',
      ),
      avoidedPmGramsPerWeek: zeroMetric('g PM2.5/week', msg),
      householdExposureReductionPct: zeroMetric(
        '% indoor PM2.5 reduction',
        msg,
        'indoor_pm25',
      ),
    };
  }

  const woodKg = IMPACT_FACTORS.WOOD_HEATING_KG_PER_DAY;
  const woodPm = IMPACT_FACTORS.WOOD_HEATING_PM25_G_PER_KG;

  return {
    actionId,
    label: ACTION_LABELS[actionId],
    avoidedCo2eKgPerWeek: unavailableMetric(
      'kg CO2e/week',
      'Net CO2e depends on local electricity grid carbon intensity and wood sustainability.',
    ),
    avoidedPmGramsPerWeek: buildMetricFromFactors({
      value: round2(woodKg.value * DAYS_PER_WEEK * woodPm.value),
      unit: 'g PM2.5/week',
      factors: [woodPm, woodKg],
      assumptions: [
        `Assumes ${woodKg.value} kg/day winter wood heating replaced by electric/heat-pump heating.`,
      ],
    }),
    householdExposureReductionPct: buildExposureMetric(
      IMPACT_FACTORS.REPLACE_WOOD_HEATING_EXPOSURE_REDUCTION_PCT,
      'Assumes indoor wood smoke infiltration was a primary indoor PM2.5 contributor (indoor_pm25 baseline).',
    ),
  };
}

type ActionEstimator = (
  actionId: ImpactActionId,
  profile: UserProfile,
) => ActionImpactEstimate;

const ACTION_ESTIMATORS: Record<ImpactActionId, ActionEstimator> = {
  shift_car_to_transit: estimateTransitShift,
  shift_motorcycle_to_transit: estimateTransitShift,
  shift_car_to_carpool: estimateCarpoolShift,
  shift_car_to_wfh: estimateWfhShift,
  shift_car_to_bike_walk: estimateActiveTransportShift,
  clean_cooking_biomass_to_lpg: estimateBiomassToLpg,
  clean_cooking_lpg_to_induction: (id) => estimateLpgToInduction(id),
  stop_open_waste_burning: (id) => estimateStopWasteBurning(id),
  replace_wood_heating_with_electric: estimateWoodHeatingReplace,
  diy_box_fan_filter: (actionId) =>
    buildExposureOnlyEstimate({
      actionId,
      co2Reason:
        'Air filtration captures indoor particles rather than avoiding combustion CO2e.',
      pmReason:
        'Filtration captures airborne indoor PM rather than preventing outdoor source emissions.',
      exposureFactor: IMPACT_FACTORS.DIY_BOX_FAN_EXPOSURE_REDUCTION_PCT,
      exposureAssumption:
        'Assumes continuous operation of a sealed MERV-13 box-fan purifier sized to the main living/sleeping room (indoor_pm25 baseline).',
    }),
  timed_ventilation_and_sealing: (actionId) =>
    buildExposureOnlyEstimate({
      actionId,
      co2Reason:
        'Passive draft sealing and timed ventilation do not directly reduce combustion CO2e.',
      pmReason:
        'Reduces outdoor smog infiltration indoors rather than cutting ambient emissions.',
      exposureFactor:
        IMPACT_FACTORS.TIMED_VENTILATION_SEALING_EXPOSURE_REDUCTION_PCT,
      exposureAssumption:
        'Assumes sealing major door/window gaps and keeping windows closed during morning/evening inversion peaks (indoor_pm25 baseline).',
    }),
  kitchen_exhaust_ventilation: (actionId) =>
    buildExposureOnlyEstimate({
      actionId,
      co2Reason:
        'Exhaust ventilation removes indoor cooking aerosols rather than reducing fuel CO2e.',
      pmReason:
        'Vents cooking aerosols out of the kitchen rather than reducing total PM generation.',
      exposureFactor: IMPACT_FACTORS.KITCHEN_EXHAUST_EXPOSURE_REDUCTION_PCT,
      exposureAssumption:
        'Applies ONLY to cooking-generated PM2.5 (cooking_pm25 baseline) when covering pots and venting directly outdoors.',
    }),
};

export function estimateActionImpact(
  actionId: ImpactActionId,
  profile: UserProfile,
): ActionImpactEstimate {
  return ACTION_ESTIMATORS[actionId](actionId, profile);
}

function combinePercentageBaseline(
  metrics: readonly ImpactMetricResult[],
  baseline: ExposureBaseline,
  unit: string,
  emptyReason: string,
): ImpactMetricResult {
  const matching = metrics.filter(
    (m) => m.baseline === baseline && m.value !== null && m.value > 0,
  );
  if (matching.length === 0) {
    return unavailableMetric(unit, emptyReason, [], baseline);
  }

  // Multiplicative independent mitigation within the SAME baseline: 1 - prod(1 - r_i),
  // capped at MAX_COMBINED_EXPOSURE_REDUCTION_PCT so stacked interventions stay conservative.
  const remainingFraction = matching.reduce(
    (acc, metric) =>
      acc * (1 - Math.min(metric.value ?? 0, MAX_PERCENTAGE) / MAX_PERCENTAGE),
    1,
  );
  const rawCombinedPct = (1 - remainingFraction) * MAX_PERCENTAGE;
  const maxCap = IMPACT_FACTORS.MAX_COMBINED_EXPOSURE_REDUCTION_PCT;

  return {
    value: Math.min(round2(rawCombinedPct), maxCap.value),
    unit,
    kind: combineFactorKinds(...matching.map((m) => m.kind), maxCap.kind),
    confidence: minConfidence(
      ...matching.map((m) => m.confidence),
      maxCap.confidence,
    ),
    baseline,
    assumptions: [
      `Combined multiplicatively (1 - Π(1 - r_i)) across ${matching.length} action(s) targeting the ${baseline} baseline and capped at ${maxCap.value}%.`,
    ],
    isEstimate: true,
    sourceCitation: maxCap.citation,
    note: maxCap.note,
  };
}

function aggregateWeeklyMetrics(
  metrics: readonly ImpactMetricResult[],
  unit: string,
  summaryAssumption: string,
  emptyReason: string,
): ImpactMetricResult {
  const quantified = metrics.filter(
    (m): m is ImpactMetricResult & { value: number } => m.value !== null,
  );
  if (quantified.length === 0) {
    return unavailableMetric(unit, emptyReason);
  }

  const positive = quantified.filter((m) => m.value > 0);
  const metadataSource = positive.length > 0 ? positive : quantified;

  return {
    value: round2(quantified.reduce((acc, m) => acc + m.value, 0)),
    unit,
    kind: combineFactorKinds(...metadataSource.map((m) => m.kind)),
    confidence: minConfidence(...metadataSource.map((m) => m.confidence)),
    assumptions: [summaryAssumption],
    isEstimate: true,
    note: combineNotes(...metadataSource.map((m) => m.note)),
  };
}

function projectLinearMetric(
  metric: ImpactMetricResult,
  unit: string,
  householdCount: number,
  fallbackReason: string,
): ImpactMetricResult {
  if (metric.value === null) {
    return unavailableMetric(unit, metric.unavailableReason ?? fallbackReason);
  }

  return {
    value: round2(metric.value * householdCount),
    unit,
    kind: metric.kind,
    confidence: metric.confidence,
    assumptions: [
      `Linear projection scaling one household's weekly estimate across ${householdCount} participating households with similar profiles.`,
      ...metric.assumptions,
    ],
    isEstimate: true,
    note: metric.note,
  };
}

export function sumWeeklyImpact(
  perAction: readonly ActionImpactEstimate[],
): ImpactReport['weeklyTotal'] {
  const avoidedCo2eKg = aggregateWeeklyMetrics(
    perAction.map((a) => a.avoidedCo2eKgPerWeek),
    'kg CO2e/week',
    'Sum of quantified action CO2e reductions (excludes actions without universal CO2e factors).',
    'None of the selected actions have a universal CO2e factor for this profile.',
  );

  const avoidedPmGrams = aggregateWeeklyMetrics(
    perAction.map((a) => a.avoidedPmGramsPerWeek),
    'g PM2.5/week',
    'Sum of quantified source PM2.5 emission reductions across selected actions.',
    'None of the selected actions have a quantified outdoor PM2.5 source reduction factor.',
  );

  const exposureMetrics = perAction.map((a) => a.householdExposureReductionPct);

  // Only combine actions whose baseline is 'indoor_pm25'; never mix cooking_pm25 into indoor_pm25.
  const combinedExposureReductionPct = combinePercentageBaseline(
    exposureMetrics,
    'indoor_pm25',
    '% indoor PM2.5 reduction',
    'No indoor PM2.5 exposure-reduction actions were included in this set.',
  );

  const cookingExposureReductionPct = combinePercentageBaseline(
    exposureMetrics,
    'cooking_pm25',
    '% cooking PM2.5 reduction',
    'No cooking PM2.5 capture actions were included in this set.',
  );

  return {
    avoidedCo2eKg,
    avoidedPmGrams,
    combinedExposureReductionPct,
    ...(cookingExposureReductionPct.value !== null
      ? { cookingExposureReductionPct }
      : {}),
  };
}

export function projectCommunityImpact(
  weeklyTotal: ImpactReport['weeklyTotal'],
  householdCount: number,
): CommunityProjection {
  if (!Number.isInteger(householdCount) || householdCount < 1) {
    throw new RangeError(
      `householdCount must be a positive integer, received: ${householdCount}`,
    );
  }

  return {
    householdCount,
    isProjection: true,
    label: `Community Projection (${householdCount.toLocaleString('en-US')} similar households)`,
    weeklyAvoidedCo2eKg: projectLinearMetric(
      weeklyTotal.avoidedCo2eKg,
      'kg CO2e/week',
      householdCount,
      'No household CO2e estimate available to project.',
    ),
    weeklyAvoidedPmGrams: projectLinearMetric(
      weeklyTotal.avoidedPmGrams,
      'g PM2.5/week',
      householdCount,
      'No household PM2.5 estimate available to project.',
    ),
  };
}

export function calculateImpactReport(
  actionIds: readonly ImpactActionId[],
  profile: UserProfile,
  communityHouseholds = DEFAULT_COMMUNITY_HOUSEHOLDS,
): ImpactReport {
  const uniqueIds = Array.from(new Set(actionIds));
  const perAction = uniqueIds.map((id) => estimateActionImpact(id, profile));
  const weeklyTotal = sumWeeklyImpact(perAction);
  const communityProjection = projectCommunityImpact(
    weeklyTotal,
    communityHouseholds,
  );

  return {
    perAction,
    weeklyTotal,
    communityProjection,
  };
}

export function calculateImpactForPlan(
  plan: RecommendationPlan,
  profile: UserProfile,
  communityHouseholds = DEFAULT_COMMUNITY_HOUSEHOLDS,
): ImpactReport {
  const allItems = [
    ...plan.dailyRoutine,
    ...plan.indoorHacks,
    ...plan.sustainableAlternatives,
  ];
  const actionIds = allItems
    .map((item) => item.impactActionId)
    .filter((id): id is ImpactActionId => id !== undefined);

  return calculateImpactReport(actionIds, profile, communityHouseholds);
}
