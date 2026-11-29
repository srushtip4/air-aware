import type { Request, Response } from 'express';
import { runStructuredAssist, type StructuredGeminiClient } from '../../lib/ai';
import type { TtlCache } from '../../lib/cache';
import type { AppEnvConfig } from '../../lib/config';
import type { CircuitBreaker } from '../../lib/resilience';
import type { ServerLogger } from '../../lib/security';
import { assistRequestSchema, validateInput } from '../../lib/validation';
import type { GeminiStructuredExplanation } from '../../types';
import { APP_DEFAULTS } from '../constants';
import { sendErrorResponse } from './httpResponses';

export interface AssistHandlerDeps {
  envConfig: AppEnvConfig;
  cache: TtlCache<GeminiStructuredExplanation>;
  circuitBreaker: CircuitBreaker;
  logger: ServerLogger;
  client?: StructuredGeminiClient;
  timeoutMs?: number;
  maxRetries?: number;
  baseDelayMs?: number;
  sleepFn?: (ms: number) => Promise<void>;
}

export function createAssistHandler(deps: AssistHandlerDeps) {
  return async (req: Request, res: Response): Promise<void> => {
    const startedAt = Date.now();
    const validation = validateInput(assistRequestSchema, req.body);

    if (!validation.ok) {
      sendErrorResponse({
        logger: deps.logger,
        res,
        level: 'warn',
        event: 'assist_validation_failed',
        route: '/api/assist',
        method: 'POST',
        statusCode: 400,
        errorCode: 'VALIDATION_ERROR',
        message: 'Invalid assistant request payload.',
        durationMs: Date.now() - startedAt,
        issues: validation.errors,
      });
      return;
    }

    const result = await runStructuredAssist(validation.data, {
      envConfig: deps.envConfig,
      cache: deps.cache,
      circuitBreaker: deps.circuitBreaker,
      client: deps.client,
      timeoutMs: deps.timeoutMs ?? APP_DEFAULTS.assistTimeoutMs,
      maxRetries: deps.maxRetries ?? APP_DEFAULTS.assistMaxRetries,
      baseDelayMs: deps.baseDelayMs ?? APP_DEFAULTS.assistBaseDelayMs,
      sleepFn: deps.sleepFn,
    });

    deps.logger.log({
      level: result.fallback ? 'warn' : 'info',
      event: result.fallback ? 'assist_fallback_served' : 'assist_served',
      route: '/api/assist',
      method: 'POST',
      statusCode: 200,
      durationMs: Date.now() - startedAt,
      cacheStatus: result.cacheStatus,
      fallback: result.fallback,
    });

    res.status(200).json({
      fallback: result.fallback,
      ...(result.fallbackReason ? { fallbackReason: result.fallbackReason } : {}),
      cached: result.cached,
      cacheStatus: result.cacheStatus,
      bandInfo: result.bandInfo,
      plan: result.plan,
      impact: result.impact,
      assist: result.assist,
      medicalDisclaimer: result.medicalDisclaimer,
    });
  };
}
