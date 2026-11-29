# Code Quality Guidelines

AirAware enforces strict static typing, cyclomatic-complexity and circular-dependency gates, modular React hooks and typed services, runtime Zod validation across API/storage boundaries, and full-stack V8 coverage gates.

## Code Quality Practices & File Paths

- **Strict TypeScript (`tsconfig.json`)**: Enables `strict: true`, `noImplicitAny`, `strictNullChecks`, `noUncheckedIndexedAccess`, and `noEmit` type verification (`npm run typecheck`). Zero `any` types, non-null assertions (`!`), or unsafe type casts are permitted across `src/`.
- **Static Linting & Complexity Gates (`oxlint.json`)**: `npm run lint` executes `oxlint` across `server.ts`, `src`, `tests`, `scripts`, and `playwright.config.ts` with `typescript`, `import`, `typescript/no-explicit-any`, `typescript/no-non-null-assertion`, `typescript/consistent-type-imports`, `no-duplicate-imports`, `no-unused-vars`, `eqeqeq`, `no-var`, `prefer-const`, `complexity` (`max: 20`), `max-depth` (`max: 4`), and `import/no-cycle` set to `error`, followed by `tsc --noEmit`.
- **Modular React Hooks & Derived State (`src/hooks/`, `src/App.tsx`)**:
  - `src/hooks/useTheme.ts`: Synchronizes light/dark theme mode, root `.dark` class, `colorScheme`, and `localStorage`.
  - `src/hooks/useHouseholdProfile.ts`: Encapsulates household profile state, demo mode preference, and local persistence.
  - `src/hooks/useAirQuality.ts`: Coordinates `/api/air` queries with `AbortController` request cancellation, monotonic request IDs to ignore stale responses, and unmount cleanup.
  - `src/hooks/useCleanAirPlan.ts`: Derives the deterministic `RecommendationPlan` via `useMemo` from the active reading and household profile, eliminating redundant synchronized state.
  - `src/hooks/useAssistantChat.ts`: Extracts AI assistant conversation state, discriminated-union message modeling (`UserChatMessage | AssistantChatMessage`), `AbortController` cleanup, and rule-based fallback synthesis from `src/components/AssistantView.tsx`.
- **Unified Typed API Client & Runtime Validation (`src/services/airAwareApi.ts`, `src/lib/validation/schemas.ts`, `src/lib/storage.ts`)**:
  - Merges city and coordinate `/api/air` lookups plus `/api/assist` requests into one typed client (`fetchAirQuality`, `requestAssistantGuidance`) using `AbortSignal`, structured `AirAwareApiError` codes (`HTTP_ERROR`, `RATE_LIMITED`, `INVALID_RESPONSE`, `NETWORK_ERROR`), and runtime Zod schema validation (`airApiResponseSchema`, `assistApiResponseSchema`).
  - Validates upstream Open-Meteo payloads (`src/lib/aqi/adapter.ts`) and browser `localStorage` data (`src/lib/storage.ts`) with Zod schemas rather than unsafe type assertions.
- **Route-Level Code Splitting & Vendor Chunking (`src/App.tsx`, `vite.config.ts`)**: Keeps `HomeView` eager while lazy-loading `ProfileView`, `PlanView`, `ImpactView`, `AssistantView`, and `PrintablePlanView` via `React.lazy` and `<Suspense>`, paired with explicit vendor splitting (`vendor-react`, `vendor-icons`, `vendor`) in `vite.config.ts` so every production JS chunk stays under Vite's `500 kB` threshold.
- **Decomposed Domain & Express Modules (`src/lib/impact/calculator.ts`, `src/lib/recommendations/engine.ts`, `src/app/`)**: Action-specific impact estimators (`ACTION_ESTIMATORS`), recommendation section builders, shared Express defaults (`src/app/constants.ts`), and standardized error responses (`src/app/api/httpResponses.ts`) keep functions focused and shallowly nested.
- **Full-Stack V8 Coverage Gates (`vitest.config.ts`)**: Enforces coverage across `src/App.tsx`, `src/app/**/*.ts`, `src/hooks/**/*.ts`, `src/services/**/*.ts`, `src/lib/**/*.ts`, and `src/components/**/*.tsx` (excluding barrel `src/**/index.ts`) with minimum thresholds of `lines >= 98%`, `functions >= 99%`, `branches >= 90%`, and `statements >= 98%`.
- **Environment-Driven AI Configuration (`src/lib/config/env.ts`)**: Model IDs (`GEMINI_MODEL`) and secrets (`GEMINI_API_KEY`) are validated from server environment variables with zero hard-coded model names in application code.

## Known Limitations

- **Generated Build Artifacts**: `dist/` and `dist-server/server.mjs` are produced at deploy time by `npm run build` (`vite build && esbuild server.ts`) and excluded from source control via `.gitignore`.
- **Offline Test Mocks for External Services**: Unit, API, component, and E2E suites mock live Open-Meteo and Google Gemini HTTP calls for deterministic CI runs without API keys.
