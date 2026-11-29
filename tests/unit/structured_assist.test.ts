import { describe, expect, it, vi } from 'vitest';
import { runStructuredAssist } from '../../src/lib/ai';
import { TtlCache } from '../../src/lib/cache';
import { loadEnvConfig } from '../../src/lib/config';
import { CircuitBreaker } from '../../src/lib/resilience';
import type { GeminiStructuredExplanation, UserProfile } from '../../src/types';

const sampleProfile: UserProfile = {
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

describe('runStructuredAssist & Gemini Integration Resilience', () => {
  it('falls back gracefully when GEMINI_API_KEY is missing', async () => {
    const envConfig = loadEnvConfig({});
    const cache = new TtlCache<GeminiStructuredExplanation>({ ttlMs: 600_000 });
    const circuitBreaker = new CircuitBreaker({ name: 'gemini-assist' });

    const result = await runStructuredAssist(
      {
        city: 'New Delhi',
        aqi: 280,
        trend: 'worsening',
        profile: sampleProfile,
        question: 'Is outdoor exercise safe?',
      },
      { envConfig, cache, circuitBreaker },
    );

    expect(result.fallback).toBe(true);
    expect(result.fallbackReason).toContain('not configured');
    expect(result.assist).toBeNull();
    expect(result.plan).toBeDefined();
    expect(result.impact).toBeDefined();
  });

  it('generates structured JSON via client and caches result', async () => {
    const envConfig = loadEnvConfig({
      GEMINI_API_KEY: 'test-key',
      GEMINI_MODEL: 'gemini-4-hydrogen',
    });
    const cache = new TtlCache<GeminiStructuredExplanation>({ ttlMs: 600_000 });
    const circuitBreaker = new CircuitBreaker({ name: 'gemini-assist' });

    const validResponse = {
      headline: 'Severe Smog Advisory — Keep Windows Sealed',
      summary: 'AQI is in the Poor/Severe band with rising PM2.5 levels.',
      dailyFocus: ['Keep windows shut during peak morning hours.', 'Use kitchen exhaust when cooking.'],
      impactExplanation: 'Switching your commute prevents 12.5 kg CO2e weekly.',
      safetyReminder: 'Consult your doctor if you experience respiratory discomfort. Not medical advice.',
      followUpSuggestions: ['What time should I ventilate?'],
    };

    const generateStructuredJson = vi.fn(async () => JSON.stringify(validResponse));
    const client = { generateStructuredJson };

    const result1 = await runStructuredAssist(
      {
        city: 'New Delhi',
        aqi: 280,
        trend: 'worsening',
        profile: sampleProfile,
        question: 'Is outdoor exercise safe?',
      },
      { envConfig, cache, circuitBreaker, client },
    );

    expect(result1.fallback).toBe(false);
    expect(result1.assist?.headline).toContain('Severe Smog Advisory');
    expect(result1.cached).toBe(false);
    expect(generateStructuredJson).toHaveBeenCalledTimes(1);

    // Second call should hit cache
    const result2 = await runStructuredAssist(
      {
        city: 'New Delhi',
        aqi: 280,
        trend: 'worsening',
        profile: sampleProfile,
        question: 'Is outdoor exercise safe?',
      },
      { envConfig, cache, circuitBreaker, client },
    );

    expect(result2.fallback).toBe(false);
    expect(result2.cached).toBe(true);
    expect(generateStructuredJson).toHaveBeenCalledTimes(1);
  });

  it('falls back when Gemini output fails schema validation or safety filters', async () => {
    const envConfig = loadEnvConfig({
      GEMINI_API_KEY: 'test-key',
      GEMINI_MODEL: 'gemini-4-hydrogen',
    });
    const cache = new TtlCache<GeminiStructuredExplanation>({ ttlMs: 600_000 });
    const circuitBreaker = new CircuitBreaker({ name: 'gemini-assist' });

    // Invalid schema (missing required fields)
    const clientInvalid = {
      generateStructuredJson: vi.fn(async () => JSON.stringify({ headline: 'Incomplete' })),
    };

    const resultInvalid = await runStructuredAssist(
      {
        city: 'New Delhi',
        aqi: 350,
        trend: 'worsening',
        profile: sampleProfile,
      },
      { envConfig, cache, circuitBreaker, client: clientInvalid },
    );

    expect(resultInvalid.fallback).toBe(true);
    expect(resultInvalid.assist).toBeNull();
  });
});
