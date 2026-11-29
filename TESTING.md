# Testing Architecture & Coverage

AirAware verifies domain rules, API endpoints, React hooks, frontend API services, UI components, accessibility, and production HTTP serving using Vitest, React Testing Library, Playwright, `axe-core`, and `scripts/verify-http.mjs`.

## Test Suites & File Paths

- **AQI & Adapters Unit Tests (`tests/unit/aqi.test.ts` — 31 tests)**: Indian CPCB NAQI sub-index math, `categorize()`, hourly trend classification, Zod-validated `OpenMeteoAdapter` abort/timeout/fallback/error handling, and `DemoAirQualityAdapter`.
- **Recommendations Engine (`tests/unit/recommendations.test.ts` — 13 tests)**: Deterministic `dailyRoutine`, `indoorHacks` (free / low-cost / investment), `sustainableAlternatives`, and safety precautions across AQI bands and profiles.
- **Impact Calculator & Factor Honesty (`tests/unit/impact.test.ts` — 9 tests)**: Baseline isolation (`indoor_pm25` vs `cooking_pm25`), 90% multiplicative indoor exposure cap, community projections, non-solid zero metrics, and `sourced` / `proxy` / `assumption` factor metadata.
- **React Hooks (`tests/unit/hooks.test.tsx` — 6 tests)**: `useTheme`, `useHouseholdProfile`, derived `useCleanAirPlan`, `deriveInitialAirMeta`, concurrent request cancellation + race-condition safety in `useAirQuality`, and `useAssistantChat` fallback handling.
- **Frontend API Service (`tests/unit/air_aware_api.test.ts` — 5 tests)**: URL builder, `AbortError` detection, runtime Zod validation for `/api/air` and `/api/assist`, `429` rate-limit classification, malformed JSON, and network error handling.
- **Client Storage (`tests/unit/storage.test.ts` — 6 tests)**: Zod validation of stored profiles and readings, corrupted JSON recovery, theme/demo persistence, and storage exception safety.
- **TTL Cache (`tests/unit/cache.test.ts` — 6 tests)**: Expiration, in-flight deduplication, LRU eviction (`maxEntries`), and stale-while-error fallback.
- **Resilience & Security (`tests/unit/resilience_and_security.test.ts` — 7 tests)**: Circuit breaker state transitions, retry with exponential backoff, per-IP rate limiting + eviction + bounds checks, secret redaction, logger sinks, and security headers.
- **Config & AI Guardrails (`tests/unit/config_and_ai.test.ts` — 4 tests)**: Runtime `GEMINI_MODEL` wiring (`requireGeminiConfig`), coarse profile stripping, and prompt construction.
- **Structured Assist & Gemini Clients (`tests/unit/structured_assist.test.ts`, `tests/unit/gemini_clients.test.ts` — 5 tests)**: End-to-end structured JSON generation, fallback on circuit open/failure, and `@google/genai` client factories.
- **Validation (`tests/unit/validation.test.ts` — 3 tests)**: `.strict()` Zod schema bounds and unknown-key rejection.
- **API Route Integration (`tests/api/routes.test.ts` — 9 tests)**: HTTP checks for `/api/health`, `/api/air`, `/api/plan`, `/api/assist`, `400` validation/JSON errors, `404` unknown/missing locations, `429` rate limits, `503` upstream errors, cache hits, Gemini fallback, gzip compression, and prompt-injection safety.
- **UI Component & Accessibility (`tests/component/ui.test.tsx` — 18 tests)**: React Testing Library + `axe-core` WCAG checks across `Navbar`, `FallbackBanner`, `ProfileView`, `NotFoundView`, `FactorBadge`, `PlanView`, `ImpactView`, `PrintablePlanView`, `ErrorBoundary`, `HomeView`, `HourlyTrajectoryChart`, `App` lazy-loaded tabs + freshness banners, and `AssistantView` live/fallback flows.
- **Playwright E2E & Full-Page Accessibility (`tests/e2e/smoke.spec.ts` — 1 end-to-end journey)**: Headless Chromium test against the built Express server (`PORT=3100`) covering keyboard skip-link focus flow, `aria-live` announcements, city search (demo mode), household profile save, Clean-Air Plan calculation drawer, Impact slider/table, Assistant `"AI unavailable"` fallback, Printable Plan, Light/Dark toggles, and `axe-core` WCAG 2.1 AA audits across view states.
- **Production HTTP Verification (`scripts/verify-http.mjs`)**: Boots `dist-server/server.mjs` in `NODE_ENV=production` and asserts `GET /` (200 HTML), `GET /api/air?q=New%20Delhi&demo=true` (200), `400` validation failures, `429` rate limiting on `/api/assist`, and security headers.

## Measured Results & Coverage

- **Vitest Run (`npm run test:coverage`)**: **14 test files passed, 122 tests passed**.
- **Vitest V8 Coverage Scope** (`vitest.config.ts`: `src/App.tsx`, `src/app/**/*.ts`, `src/hooks/**/*.ts`, `src/services/**/*.ts`, `src/lib/**/*.ts`, `src/components/**/*.tsx`, excluding barrel `src/**/index.ts`):
  - **Statements**: `98.17%`
  - **Branches**: `90.23%`
  - **Functions**: `99.41%`
  - **Lines**: `98.20%`
- **Playwright E2E (`npm run test:e2e`)**: **1 passed** (`axe-core` WCAG 2.1 AA scans with 0 violations across Light and Dark modes).
- **Production HTTP Smoke (`npm run verify:http`)**: Passed against `dist-server/server.mjs`.

## Known Limitations

- **Mocked Upstream Calls**: Unit, API, component, and E2E tests mock live Open-Meteo and Gemini network calls so CI executes deterministically offline without API keys or external network flakiness.
