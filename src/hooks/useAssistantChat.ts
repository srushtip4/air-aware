import { useCallback, useEffect, useRef, useState } from 'react';
import { categorize } from '../lib/aqi';
import { generateRecommendations } from '../lib/recommendations';
import type { AssistApiResponse } from '../lib/validation/schemas';
import {
  AirAwareApiError,
  isAbortError,
  requestAssistantGuidance,
} from '../services/airAwareApi';
import type {
  AirQualityReading,
  GeminiStructuredExplanation,
  RecommendationPlan,
  UserProfile,
} from '../types';

export interface UserChatMessage {
  id: string;
  sender: 'user';
  content: string;
  timestamp: string;
}

export interface AssistantChatMessage {
  id: string;
  sender: 'assistant';
  content: GeminiStructuredExplanation;
  timestamp: string;
  isFallback?: boolean;
  fallbackReason?: string;
}

export type ChatMessage = UserChatMessage | AssistantChatMessage;

const DEFAULT_FALLBACK_AQI = 250;
const DEFAULT_FALLBACK_REASON =
  'AI assistant is currently unavailable; displaying your deterministic rule-based clean-air plan.';

export function buildRuleBasedExplanation(
  plan: RecommendationPlan,
  reason: string,
): GeminiStructuredExplanation {
  const focusPoints = [
    ...plan.dailyRoutine.slice(0, 2).map((r) => `${r.title}: ${r.summary}`),
    ...plan.indoorHacks.slice(0, 1).map((r) => `${r.title}: ${r.summary}`),
    ...plan.sustainableAlternatives
      .slice(0, 1)
      .map((r) => `${r.title}: ${r.summary}`),
  ];

  const firstPrecaution = plan.safetyPrecautions[0];
  const primarySafety = firstPrecaution
    ? `${firstPrecaution.title} — ${firstPrecaution.guidance} ${plan.medicalDisclaimer}`
    : plan.medicalDisclaimer;

  return {
    headline: `AI unavailable — Rule-Based Clean-Air Plan (${plan.band})`,
    summary: reason,
    dailyFocus:
      focusPoints.length > 0
        ? focusPoints
        : [
            'Keep windows sealed during smog peaks and review the Clean-Air Plan tab.',
          ],
    impactExplanation:
      'Open the Clean-Air Plan and Impact & Community tabs for quantified weekly CO2e, PM2.5, and indoor exposure estimates.',
    safetyReminder: primarySafety,
    followUpSuggestions: [],
  };
}

function buildFallbackReasonFromError(err: unknown): string {
  if (err instanceof AirAwareApiError) {
    if (err.code === 'RATE_LIMITED') {
      return 'AI rate limit reached; displaying your rule-based clean-air plan instead.';
    }
    if (err.code === 'HTTP_ERROR') {
      return 'Assistant service returned an error; displaying your rule-based clean-air plan.';
    }
    return `${err.message}. Showing your rule-based clean-air plan.`;
  }
  if (err instanceof Error) {
    return `${err.message}. Showing your rule-based clean-air plan.`;
  }
  return 'Failed to reach AI assistant. Showing your rule-based clean-air plan.';
}

function buildSuccessOutcome(
  data: AssistApiResponse,
  requestId: number,
): {
  message: AssistantChatMessage;
  fallbackNotice: string | null;
  announcement: string;
} {
  const reason = data.fallbackReason ?? DEFAULT_FALLBACK_REASON;
  const assistContent =
    data.assist ?? buildRuleBasedExplanation(data.plan, reason);

  return {
    message: {
      id: `assistant-${Date.now()}-${requestId}`,
      sender: 'assistant',
      content: assistContent,
      timestamp: new Date().toISOString(),
      isFallback: data.fallback,
      fallbackReason: data.fallback ? reason : undefined,
    },
    fallbackNotice: data.fallback ? reason : null,
    announcement: data.fallback
      ? `AI unavailable. ${reason}`
      : `Assistant responded: ${assistContent.headline}`,
  };
}

function buildErrorOutcome(
  err: unknown,
  reading: AirQualityReading | null,
  profile: UserProfile,
  requestId: number,
): {
  message: AssistantChatMessage;
  reason: string;
} {
  const localBand = reading?.band ?? categorize(DEFAULT_FALLBACK_AQI).band;
  const localPlan = generateRecommendations({
    band: localBand,
    trend: reading?.trend.trend ?? 'stable',
    profile,
  });
  const reason = buildFallbackReasonFromError(err);

  return {
    reason,
    message: {
      id: `assistant-${Date.now()}-${requestId}`,
      sender: 'assistant',
      content: buildRuleBasedExplanation(localPlan, reason),
      timestamp: new Date().toISOString(),
      isFallback: true,
      fallbackReason: reason,
    },
  };
}

const WELCOME_MESSAGE: AssistantChatMessage = {
  id: 'welcome',
  sender: 'assistant',
  content: {
    headline: 'Welcome to AirAware AI Assistant',
    summary:
      'I am ready to help you navigate local winter smog, determine the safest ventilation windows, and review your family clean-air plan.',
    dailyFocus: [
      'Ask about safe morning/evening window timing.',
      'Review indoor filtration and DIY box-fan setup.',
      'Explore commuting options on high pollution days.',
    ],
    impactExplanation:
      'All suggestions adhere strictly to CPCB NAQI bands and your household profile.',
    safetyReminder:
      'Always consult a medical professional for pediatric or asthma symptoms.',
    followUpSuggestions: [
      'When is the best time to ventilate today?',
      'How do I reduce indoor PM2.5 while cooking?',
    ],
  },
  timestamp: new Date().toISOString(),
};

export interface UseAssistantChatResult {
  messages: ChatMessage[];
  inputQuery: string;
  setInputQuery: (value: string) => void;
  isLoading: boolean;
  error: string | null;
  fallbackNotice: string | null;
  liveAnnouncement: string;
  sendMessage: (customQuestion?: string) => Promise<void>;
}

export function useAssistantChat(
  reading: AirQualityReading | null,
  profile: UserProfile,
): UseAssistantChatResult {
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME_MESSAGE]);
  const [inputQuery, setInputQuery] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState('');

  const abortControllerRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef(0);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const sendMessage = useCallback(
    async (customQuestion?: string) => {
      const questionText = (customQuestion ?? inputQuery).trim();
      if (!questionText || isLoading) {
        return;
      }

      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;
      requestIdRef.current += 1;
      const currentRequestId = requestIdRef.current;

      const userMsg: UserChatMessage = {
        id: `user-${Date.now()}-${currentRequestId}`,
        sender: 'user',
        content: questionText,
        timestamp: new Date().toISOString(),
      };

      setMessages((prev) => [...prev, userMsg]);
      setInputQuery('');
      setIsLoading(true);
      setError(null);
      setLiveAnnouncement('Requesting guidance from AirAware assistant.');

      try {
        const data = await requestAssistantGuidance(
          {
            city: reading?.locationName ?? profile.locationQuery,
            aqi: reading?.aqi ?? DEFAULT_FALLBACK_AQI,
            trend: reading?.trend.trend ?? 'stable',
            profile,
            question: questionText,
          },
          controller.signal,
        );

        if (
          controller.signal.aborted ||
          currentRequestId !== requestIdRef.current
        ) {
          return;
        }

        const outcome = buildSuccessOutcome(data, currentRequestId);
        setFallbackNotice(outcome.fallbackNotice);
        setLiveAnnouncement(outcome.announcement);
        setMessages((prev) => [...prev, outcome.message]);
      } catch (err) {
        if (
          isAbortError(err) ||
          controller.signal.aborted ||
          currentRequestId !== requestIdRef.current
        ) {
          return;
        }

        const outcome = buildErrorOutcome(
          err,
          reading,
          profile,
          currentRequestId,
        );
        setError(outcome.reason);
        setFallbackNotice(outcome.reason);
        setLiveAnnouncement(`AI unavailable. ${outcome.reason}`);
        setMessages((prev) => [...prev, outcome.message]);
      } finally {
        if (currentRequestId === requestIdRef.current) {
          setIsLoading(false);
        }
      }
    },
    [inputQuery, isLoading, profile, reading],
  );

  return {
    messages,
    inputQuery,
    setInputQuery,
    isLoading,
    error,
    fallbackNotice,
    liveAnnouncement,
    sendMessage,
  };
}
