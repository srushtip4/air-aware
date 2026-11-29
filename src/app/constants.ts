export const APP_DEFAULTS = {
  jsonBodyLimit: '32kb',
  geocodeCacheTtlMultiplier: 6,
  geminiCircuitFailureThreshold: 3,
  geminiCircuitCooldownMs: 30_000,
  rateLimitWindowMs: 60_000,
  generalRateLimitMaxRequests: 60,
  assistRateLimitMaxRequests: 10,
  assistTimeoutMs: 8_000,
  assistMaxRetries: 1,
  assistBaseDelayMs: 150,
  defaultCommunityHouseholds: 100,
  defaultGeocodeLimit: 5,
} as const;
