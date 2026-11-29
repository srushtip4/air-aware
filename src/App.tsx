import React, { Suspense, lazy, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FallbackBanner } from './components/FallbackBanner';
import { Footer } from './components/Footer';
import { HomeView } from './components/HomeView';
import { Navbar, type ActiveTab } from './components/Navbar';
import {
  useAirQuality,
  useCleanAirPlan,
  useHouseholdProfile,
  useTheme,
} from './hooks';
import type { Language } from './i18n/translations';

const ProfileView = lazy(() =>
  import('./components/ProfileView').then((mod) => ({ default: mod.ProfileView })),
);
const PlanView = lazy(() =>
  import('./components/PlanView').then((mod) => ({ default: mod.PlanView })),
);
const ImpactView = lazy(() =>
  import('./components/ImpactView').then((mod) => ({ default: mod.ImpactView })),
);
const AssistantView = lazy(() =>
  import('./components/AssistantView').then((mod) => ({
    default: mod.AssistantView,
  })),
);
const PrintablePlanView = lazy(() =>
  import('./components/PrintablePlanView').then((mod) => ({
    default: mod.PrintablePlanView,
  })),
);

const ViewLoadingFallback: React.FC = () => (
  <main
    id="main-content"
    tabIndex={-1}
    role="status"
    aria-live="polite"
    className="max-w-5xl mx-auto px-4 py-16 text-center focus:outline-none"
  >
    <p className="text-sm font-medium text-slate-600 dark:text-slate-400">
      Loading view...
    </p>
  </main>
);

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('home');
  const [language, setLanguage] = useState<Language>('en');

  const { theme, toggleTheme } = useTheme();
  const { profile, isDemoMode, saveProfile, setDemoMode } =
    useHouseholdProfile();
  const {
    reading,
    airMeta,
    isLoading,
    error,
    isDemoReading,
    isStaleReading,
    fetchByCity,
    fetchByCoords,
  } = useAirQuality();
  const plan = useCleanAirPlan(reading, profile);

  return (
    <ErrorBoundary>
      <div className="min-h-screen flex flex-col bg-[#F4F7F6] dark:bg-[#090F12] text-slate-900 dark:text-slate-100 dark:tracking-[0.01em] font-sans selection:bg-teal-700 selection:text-white transition-colors">
        <Navbar
          activeTab={activeTab}
          onTabChange={setActiveTab}
          language={language}
          onLanguageChange={setLanguage}
          theme={theme}
          onToggleTheme={toggleTheme}
        />

        <FallbackBanner
          isDemo={isDemoReading}
          isStale={isStaleReading}
          lastUpdated={airMeta.cachedAt ?? reading?.timestamp ?? null}
          isFallback={false}
          language={language}
        />

        <div className="flex-1">
          {activeTab === 'home' ? (
            <HomeView
              reading={reading}
              isLoading={isLoading}
              error={error}
              isDemoMode={isDemoMode}
              onToggleDemoMode={setDemoMode}
              onFetchByCity={fetchByCity}
              onFetchByCoords={fetchByCoords}
              profile={profile}
              language={language}
            />
          ) : (
            <Suspense fallback={<ViewLoadingFallback />}>
              {activeTab === 'profile' && (
                <ProfileView
                  profile={profile}
                  onSaveProfile={saveProfile}
                  language={language}
                />
              )}

              {activeTab === 'plan' && (
                <PlanView plan={plan} profile={profile} language={language} />
              )}

              {activeTab === 'impact' && (
                <ImpactView plan={plan} profile={profile} language={language} />
              )}

              {activeTab === 'assistant' && (
                <AssistantView
                  reading={reading}
                  profile={profile}
                  language={language}
                />
              )}

              {activeTab === 'printable' && (
                <PrintablePlanView
                  plan={plan}
                  reading={reading}
                  profile={profile}
                  language={language}
                />
              )}
            </Suspense>
          )}
        </div>

        <Footer language={language} />
      </div>
    </ErrorBoundary>
  );
}
