import {
  airApiResponseSchema,
  assistApiResponseSchema,
  type AirApiResponse,
  type AssistApiResponse,
} from '../lib/validation/schemas';
import type { AqiTrend, UserProfile } from '../types';

export type AirQualityQuery =
  | { kind: 'city'; city: string; demo: boolean }
  | {
      kind: 'coords';
      lat: number;
      lon: number;
      locationName: string;
      demo: boolean;
    };

export interface AssistGuidanceRequest {
  city: string;
  aqi: number;
  trend: AqiTrend;
  profile: UserProfile;
  question: string;
}

export type AirAwareApiErrorCode =
  | 'HTTP_ERROR'
  | 'RATE_LIMITED'
  | 'INVALID_RESPONSE'
  | 'NETWORK_ERROR';

export class AirAwareApiError extends Error {
  public readonly status?: number;
  public readonly code: AirAwareApiErrorCode;

  constructor(
    message: string,
    code: AirAwareApiErrorCode,
    status?: number,
  ) {
    super(message);
    this.name = 'AirAwareApiError';
    this.code = code;
    this.status = status;
  }
}

export function isAbortError(error: unknown): boolean {
  if (error instanceof DOMException && error.name === 'AbortError') {
    return true;
  }
  return error instanceof Error && error.name === 'AbortError';
}

export function buildAirQualityUrl(query: AirQualityQuery): string {
  const params = new URLSearchParams();
  if (query.kind === 'city') {
    params.set('q', query.city);
  } else {
    params.set('lat', String(query.lat));
    params.set('lon', String(query.lon));
    params.set('locationName', query.locationName);
  }
  params.set('demo', String(query.demo));
  return `/api/air?${params.toString()}`;
}

async function fetchValidatedJson<TSchema extends { safeParse: (input: unknown) => { success: true; data: TData } | { success: false } }, TData>(
  url: string,
  init: RequestInit,
  schema: TSchema,
  defaultErrorMessage: string,
): Promise<TData> {
  let response: Response;
  try {
    response = await fetch(url, init);
  } catch (err) {
    if (isAbortError(err)) {
      throw err;
    }
    throw new AirAwareApiError(
      err instanceof Error ? err.message : 'Network error',
      'NETWORK_ERROR',
    );
  }

  if (!response.ok) {
    const code: AirAwareApiErrorCode =
      response.status === 429 ? 'RATE_LIMITED' : 'HTTP_ERROR';
    throw new AirAwareApiError(defaultErrorMessage, code, response.status);
  }

  let rawJson: unknown;
  try {
    rawJson = await response.json();
  } catch {
    throw new AirAwareApiError(
      'Received malformed JSON from server.',
      'INVALID_RESPONSE',
      response.status,
    );
  }

  const parsed = schema.safeParse(rawJson);
  if (!parsed.success) {
    throw new AirAwareApiError(
      'Server response failed runtime schema validation.',
      'INVALID_RESPONSE',
      response.status,
    );
  }

  return parsed.data;
}

export async function fetchAirQuality(
  query: AirQualityQuery,
  signal?: AbortSignal,
): Promise<AirApiResponse> {
  const endpoint = buildAirQualityUrl(query);
  return fetchValidatedJson<typeof airApiResponseSchema, AirApiResponse>(
    endpoint,
    { signal },
    airApiResponseSchema,
    'Failed to fetch air quality data',
  );
}

export async function requestAssistantGuidance(
  payload: AssistGuidanceRequest,
  signal?: AbortSignal,
): Promise<AssistApiResponse> {
  return fetchValidatedJson<typeof assistApiResponseSchema, AssistApiResponse>(
    '/api/assist',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal,
    },
    assistApiResponseSchema,
    'Assistant service returned an error',
  );
}
