import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import axe from 'axe-core';
import App from '../../src/App';
import { AssistantView } from '../../src/components/AssistantView';
import { ErrorBoundary } from '../../src/components/ErrorBoundary';
import { FactorBadge } from '../../src/components/FactorBadge';
import { FallbackBanner } from '../../src/components/FallbackBanner';
import { HomeView } from '../../src/components/HomeView';
import { HourlyTrajectoryChart } from '../../src/components/HourlyTrajectoryChart';
import { ImpactView } from '../../src/components/ImpactView';
import { Navbar } from '../../src/components/Navbar';
import { NotFoundView } from '../../src/components/NotFoundView';
import { PlanView } from '../../src/components/PlanView';
import { PrintablePlanView } from '../../src/components/PrintablePlanView';
import { ProfileView } from '../../src/components/ProfileView';
import { generateRecommendations } from '../../src/lib/recommendations';
import { DEFAULT_USER_PROFILE } from '../../src/lib/storage';
import type { AirQualityReading } from '../../src/types';

function createSampleReading(
  overrides: Partial<AirQualityReading> = {},
): AirQualityReading {
  return {
    aqi: 265,
    pm25: 112,
    pm10: 185,
    no2: 42,
    o3: 28,
    band: 'Poor',
    source: 'Open-Meteo Air Quality API',
    timestamp: '2026-11-25T09:30:00.000Z',
    isDemoData: false,
    locationName: 'New Delhi, India',
    latitude: 28.6139,
    longitude: 77.209,
    hourly: [],
    trend: {
      trend: 'worsening',
      delta: 35,
      percentChange: 15,
      windowHours: 6,
      summary: 'Rising PM2.5',
    },
    ...overrides,
  };
}

describe('AirAware UI Components & Accessibility (WCAG 2.1 AA)', () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('Navbar renders navigation tabs, skip link, and interactive controls without axe violations', async () => {
    const handleTab = vi.fn();
    const handleLang = vi.fn();
    const handleTheme = vi.fn();

    const { container } = render(
      <Navbar
        activeTab="home"
        onTabChange={handleTab}
        language="en"
        onLanguageChange={handleLang}
        theme="light"
        onToggleTheme={handleTheme}
      />,
    );

    expect(screen.getByText('Live AQI')).toBeDefined();
    expect(screen.getByText('Household Profile')).toBeDefined();
    expect(screen.getByText('English')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: /Clean-Air Plan/i }));
    expect(handleTab).toHaveBeenCalledWith('plan');

    fireEvent.click(screen.getByRole('button', { name: 'हिन्दी' }));
    expect(handleLang).toHaveBeenCalledWith('hi');
    fireEvent.click(screen.getByRole('button', { name: 'English' }));
    expect(handleLang).toHaveBeenCalledWith('en');

    fireEvent.click(
      screen.getByRole('button', { name: /Switch to dark mode/i }),
    );
    expect(handleTheme).toHaveBeenCalledTimes(1);

    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('FallbackBanner renders cache and fallback notices correctly', () => {
    const { rerender } = render(
      <FallbackBanner
        isCached={true}
        lastUpdated="2026-11-25T10:15:00.000Z"
        language="en"
      />,
    );
    expect(screen.getByText(/showing cached air quality data/i)).toBeDefined();

    rerender(<FallbackBanner isFallback={true} language="en" />);
    expect(screen.getByText(/AI unavailable/i)).toBeDefined();

    rerender(
      <FallbackBanner
        isFallback={true}
        fallbackReason="API timeout"
        language="en"
      />,
    );
    expect(screen.getByText(/AI unavailable/i)).toBeDefined();
    expect(screen.getByText('API timeout')).toBeDefined();

    rerender(<FallbackBanner isStale={true} lastUpdated={null} language="en" />);
    expect(screen.getByText(/unknown time/i)).toBeDefined();

    rerender(
      <FallbackBanner
        isStale={true}
        lastUpdated="invalid-time"
        language="en"
      />,
    );
    expect(screen.getByText(/invalid-time/i)).toBeDefined();
  });

  it('ProfileView allows editing all household profile fields and saving', () => {
    const handleSave = vi.fn();
    render(
      <ProfileView
        profile={DEFAULT_USER_PROFILE}
        onSaveProfile={handleSave}
        language="en"
      />,
    );

    fireEvent.change(screen.getByLabelText(/city \/ location query/i), {
      target: { value: 'Kanpur' },
    });
    fireEvent.change(screen.getByLabelText(/Household Size/i), {
      target: { value: '6' },
    });
    fireEvent.click(screen.getByLabelText(/Household includes children/i));
    fireEvent.click(
      screen.getByLabelText(/Household includes elderly members/i),
    );
    fireEvent.click(
      screen.getByLabelText(
        /Includes members with asthma or respiratory conditions/i,
      ),
    );
    fireEvent.change(screen.getByLabelText(/Primary Commute Mode/i), {
      target: { value: 'motorcycle' },
    });
    fireEvent.change(screen.getByLabelText(/One-way Commute Distance/i), {
      target: { value: '15' },
    });
    fireEvent.change(screen.getByLabelText(/Commute Days per Week/i), {
      target: { value: '6' },
    });
    fireEvent.change(screen.getByLabelText(/Primary Cooking Fuel/i), {
      target: { value: 'biomass_wood' },
    });
    fireEvent.change(screen.getByLabelText(/Winter Space Heating/i), {
      target: { value: 'wood_biomass' },
    });
    fireEvent.change(screen.getByLabelText(/Home Building Type/i), {
      target: { value: 'independent_house' },
    });
    fireEvent.change(screen.getByLabelText(/Budget Preference for Upgrades/i), {
      target: { value: 'moderate_investment' },
    });

    fireEvent.click(screen.getByRole('button', { name: /save profile/i }));

    expect(handleSave).toHaveBeenCalledTimes(1);
    expect(handleSave).toHaveBeenCalledWith(
      expect.objectContaining({
        locationQuery: 'Kanpur',
        commuteMode: 'motorcycle',
        commuteDistanceKmOneWay: 15,
        commuteDaysPerWeek: 6,
        cookingFuel: 'biomass_wood',
        heatingSource: 'wood_biomass',
        homeType: 'independent_house',
        budgetTier: 'moderate_investment',
      }),
    );
    expect(screen.getByRole('status')).toBeDefined();
  });

  it('ProfileView auto-hides saved notice after timeout and handles empty numeric inputs cleanly', () => {
    vi.useFakeTimers();
    const handleSave = vi.fn();
    render(
      <ProfileView
        profile={DEFAULT_USER_PROFILE}
        onSaveProfile={handleSave}
        language="en"
      />,
    );

    fireEvent.change(screen.getByLabelText(/Household Size/i), {
      target: { value: '' },
    });
    fireEvent.change(screen.getByLabelText(/One-way Commute Distance/i), {
      target: { value: '' },
    });
    fireEvent.change(screen.getByLabelText(/Commute Days per Week/i), {
      target: { value: '' },
    });

    fireEvent.click(screen.getByRole('button', { name: /save profile/i }));
    expect(handleSave).toHaveBeenCalledWith(
      expect.objectContaining({
        commuteDistanceKmOneWay: 0,
        commuteDaysPerWeek: 0,
        household: expect.objectContaining({ householdSize: 1 }),
      }),
    );
    expect(screen.getByRole('status')).toBeDefined();

    act(() => {
      vi.advanceTimersByTime(4500);
    });
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('NotFoundView renders error state and return home button', () => {
    const handleHome = vi.fn();
    render(<NotFoundView onGoHome={handleHome} language="en" />);

    expect(screen.getByText(/page not found/i)).toBeDefined();
    fireEvent.click(
      screen.getByRole('button', { name: /return to live aqi/i }),
    );
    expect(handleHome).toHaveBeenCalledTimes(1);
  });

  it('FactorBadge renders text and icon for Sourced, Proxy, and Assumption without axe violations', async () => {
    const { container } = render(
      <div>
        <FactorBadge kind="sourced" confidence="high" />
        <FactorBadge kind="proxy" confidence="medium" />
        <FactorBadge kind="assumption" confidence="low" />
      </div>,
    );

    expect(screen.getByText('Sourced')).toBeDefined();
    expect(screen.getByText('Proxy')).toBeDefined();
    expect(screen.getByText('Assumption')).toBeDefined();
    expect(container.querySelectorAll('svg').length).toBe(3);

    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('PlanView renders empty state, expands action calculations, and collapses cleanly', () => {
    const { rerender } = render(
      <PlanView plan={null} profile={DEFAULT_USER_PROFILE} language="en" />,
    );
    expect(screen.getByText(/No active clean-air plan/i)).toBeDefined();

    const carProfile = {
      ...DEFAULT_USER_PROFILE,
      commuteMode: 'car_petrol' as const,
      commuteDistanceKmOneWay: 10,
      commuteDaysPerWeek: 5,
    };
    const plan = generateRecommendations({
      band: 'Very Poor',
      trend: 'worsening',
      profile: carProfile,
    });

    rerender(<PlanView plan={plan} profile={carProfile} language="en" />);

    const calcButtons = screen.getAllByRole('button', {
      name: /how was this calculated/i,
    });
    expect(calcButtons.length).toBeGreaterThan(0);

    const transitIndex = [
      ...plan.dailyRoutine,
      ...plan.indoorHacks,
      ...plan.sustainableAlternatives,
    ]
      .filter((item) => Boolean(item.impactActionId))
      .findIndex((item) => item.impactActionId === 'shift_car_to_transit');
    expect(transitIndex).toBeGreaterThanOrEqual(0);

    const transitButton = calcButtons[transitIndex];
    expect(transitButton).toBeDefined();
    if (!transitButton) {
      return;
    }

    fireEvent.click(transitButton);
    expect(screen.getAllByText('Proxy').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Assumption').length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Assumptions:/i).length).toBeGreaterThan(0);

    // Toggle closed
    fireEvent.click(transitButton);
    expect(screen.queryByText(/Methodology & Stand-in Notes/i)).toBeNull();

    // Also verify cooking_pm25 baseline item renders cleanly
    const cookingIndex = [
      ...plan.dailyRoutine,
      ...plan.indoorHacks,
      ...plan.sustainableAlternatives,
    ]
      .filter((item) => Boolean(item.impactActionId))
      .findIndex(
        (item) => item.impactActionId === 'kitchen_exhaust_ventilation',
      );
    const cookingBtn = calcButtons[cookingIndex];
    if (cookingBtn) {
      fireEvent.click(cookingBtn);
      expect(screen.getByText(/Baseline:\s*Cooking PM2\.5/i)).toBeDefined();
    }
  });

  it('ImpactView renders empty state, updates community projection slider, and displays table rows', () => {
    const { rerender } = render(
      <ImpactView plan={null} profile={DEFAULT_USER_PROFILE} language="en" />,
    );
    expect(screen.getByText(/No active impact report/i)).toBeDefined();

    const plan = generateRecommendations({
      band: 'Severe',
      trend: 'worsening',
      profile: DEFAULT_USER_PROFILE,
    });

    rerender(
      <ImpactView plan={plan} profile={DEFAULT_USER_PROFILE} language="en" />,
    );

    expect(
      screen.getByText(/Community Projection \(100 similar households\)/i),
    ).toBeDefined();
    expect(
      screen.getByText(/Data Table Alternative \(Accessible\)/i),
    ).toBeDefined();

    const slider = screen.getByLabelText(/Number of Participating Households/i);
    fireEvent.change(slider, { target: { value: '500' } });
    expect(
      screen.getByText(/Community Projection \(500 similar households\)/i),
    ).toBeDefined();

    // Cover null metric / N/A table & KPI rendering when WFH removes transport savings
    const wfhProfile = {
      ...DEFAULT_USER_PROFILE,
      commuteMode: 'work_from_home' as const,
      budgetTier: 'zero_cost' as const,
    };
    const wfhPlan = generateRecommendations({
      band: 'Moderate',
      trend: 'stable',
      profile: wfhProfile,
    });
    rerender(<ImpactView plan={wfhPlan} profile={wfhProfile} language="en" />);
    expect(screen.getAllByText('N/A').length).toBeGreaterThan(0);
  });

  it('PrintablePlanView handles empty plan, renders print preview sections, and invokes window.print()', () => {
    const { rerender } = render(
      <PrintablePlanView
        plan={null}
        reading={null}
        profile={DEFAULT_USER_PROFILE}
        language="en"
      />,
    );
    expect(screen.getByText(/No plan available to print/i)).toBeDefined();

    const printSpy = vi.fn();
    vi.stubGlobal('print', printSpy);

    const reading = createSampleReading();
    const plan = generateRecommendations({
      band: 'Poor',
      trend: 'worsening',
      profile: DEFAULT_USER_PROFILE,
    });

    rerender(
      <PrintablePlanView
        plan={plan}
        reading={reading}
        profile={DEFAULT_USER_PROFILE}
        language="en"
      />,
    );

    expect(screen.getByText(/1\. Daily Routine/i)).toBeDefined();
    fireEvent.click(
      screen.getByRole('button', { name: /Print \/ Save PDF Plan/i }),
    );
    expect(printSpy).toHaveBeenCalledTimes(1);
  });

  it('ErrorBoundary catches rendering errors and displays recovery UI', () => {
    const consoleErrorSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);

    const BrokenChild: React.FC = () => {
      throw new Error('Simulated chart crash');
    };

    render(
      <ErrorBoundary>
        <BrokenChild />
      </ErrorBoundary>,
    );

    expect(screen.getByText(/Something went wrong/i)).toBeDefined();
    expect(screen.getByText('Simulated chart crash')).toBeDefined();
    expect(consoleErrorSpy).toHaveBeenCalled();

    const reloadSpy = vi.fn();
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...window.location, reload: reloadSpy },
    });
    const reloadBtn = screen.getByRole('button', { name: /Reload Application/i });
    fireEvent.click(reloadBtn);
    expect(reloadSpy).toHaveBeenCalledTimes(1);
  });

  it('HomeView handles search submit, quick cities, loading skeleton, error banner, and trend badges', () => {
    const onFetchByCity = vi.fn();
    const { rerender } = render(
      <HomeView
        reading={null}
        isLoading={true}
        error="Upstream offline"
        isDemoMode={false}
        onToggleDemoMode={vi.fn()}
        onFetchByCity={onFetchByCity}
        onFetchByCoords={vi.fn()}
        profile={DEFAULT_USER_PROFILE}
        language="en"
      />,
    );

    expect(screen.getByRole('alert').textContent).toContain('Upstream offline');
    expect(
      screen.getByLabelText(/Loading air quality data/i),
    ).toBeDefined();

    const searchInput = screen.getByLabelText(/City or location query/i);
    fireEvent.change(searchInput, { target: { value: 'Bengaluru' } });
    fireEvent.submit(
      screen.getByRole('button', { name: /Search/i }).closest('form') ??
        searchInput,
    );
    expect(onFetchByCity).toHaveBeenCalledWith('Bengaluru', false);

    fireEvent.click(screen.getByRole('button', { name: 'Kanpur' }));
    expect(onFetchByCity).toHaveBeenCalledWith('Kanpur', false);

    rerender(
      <HomeView
        reading={createSampleReading({
          band: 'Severe',
          aqi: 430,
          pm25: null,
          trend: {
            trend: 'improving',
            delta: -20,
            percentChange: -5,
            windowHours: 6,
            summary: 'Improving',
          },
        })}
        isLoading={false}
        error={null}
        isDemoMode={false}
        onToggleDemoMode={vi.fn()}
        onFetchByCity={onFetchByCity}
        onFetchByCoords={vi.fn()}
        profile={DEFAULT_USER_PROFILE}
        language="en"
      />,
    );

    expect(screen.getByText(/Improving/i)).toBeDefined();
    expect(screen.getByText('N/A')).toBeDefined();

    // Render additional CPCB AQI bands to cover all badge styles and empty search guard
    for (const band of [
      'Good',
      'Satisfactory',
      'Moderate',
      'Very Poor',
      'Unknown',
    ] as const) {
      rerender(
        <HomeView
          reading={createSampleReading({
            band: band as unknown as AirQualityReading['band'],
            aqi: 100,
          })}
          isLoading={false}
          error={null}
          isDemoMode={false}
          onToggleDemoMode={vi.fn()}
          onFetchByCity={onFetchByCity}
          onFetchByCoords={vi.fn()}
          profile={DEFAULT_USER_PROFILE}
          language="en"
        />,
      );
      expect(screen.getByText(band)).toBeDefined();
    }

    fireEvent.change(screen.getByLabelText(/City or location query/i), {
      target: { value: '   ' },
    });
    const callsBeforeEmptySubmit = onFetchByCity.mock.calls.length;
    fireEvent.submit(
      screen.getByRole('button', { name: /Search/i }).closest('form') ??
        screen.getByLabelText(/City or location query/i),
    );
    expect(onFetchByCity.mock.calls.length).toBe(callsBeforeEmptySubmit);
  });

  it('HourlyTrajectoryChart renders SVG trajectory bars across CPCB bands and hides when fewer than 2 points', () => {
    const { container, rerender } = render(
      <HourlyTrajectoryChart
        points={[{ timestamp: '2026-11-25T06:00:00.000Z', aqi: 40 }]}
      />,
    );
    expect(container.firstChild).toBeNull();

    rerender(
      <HourlyTrajectoryChart
        points={[
          { timestamp: 'invalid-date', aqi: 40 },
          { timestamp: '2026-11-25T07:00:00.000Z', aqi: 90 },
          { timestamp: '2026-11-25T08:00:00.000Z', aqi: 150 },
          { timestamp: '2026-11-25T09:00:00.000Z', aqi: 250 },
          { timestamp: '2026-11-25T10:00:00.000Z', aqi: 350 },
          { timestamp: 'invalid-last', aqi: 450 },
        ]}
      />,
    );

    expect(
      screen.getByRole('img', { name: /Hourly AQI trajectory over 6 hours/i }),
    ).toBeDefined();
    expect(screen.getByText('Latest')).toBeDefined();
    expect(container.querySelectorAll('rect').length).toBe(6);
  });

  describe('Data Trustworthiness Banners & AQI Provenance', () => {
    beforeEach(() => {
      localStorage.clear();
    });

    it('FallbackBanner renders DEMO DATA, stale cache timestamp, and renders nothing for fresh live data', () => {
      const { container, rerender } = render(
        <FallbackBanner
          isDemo={false}
          isStale={false}
          isCached={false}
          isFallback={false}
          language="en"
        />,
      );
      expect(container.firstChild).toBeNull();

      rerender(<FallbackBanner isDemo={true} isStale={false} language="en" />);
      expect(screen.getByText(/DEMO DATA/i)).toBeDefined();

      rerender(
        <FallbackBanner
          isDemo={false}
          isStale={true}
          lastUpdated="2026-11-25T10:15:00.000Z"
          language="en"
        />,
      );
      expect(screen.getByText(/Cached data, last updated/i)).toBeDefined();
    });

    it('HomeView always displays data source and observation time right next to AQI', () => {
      render(
        <HomeView
          reading={createSampleReading()}
          isLoading={false}
          error={null}
          isDemoMode={false}
          onToggleDemoMode={vi.fn()}
          onFetchByCity={vi.fn()}
          onFetchByCoords={vi.fn()}
          profile={DEFAULT_USER_PROFILE}
          language="en"
        />,
      );

      const provenance = screen.getByTestId('aqi-provenance');
      expect(provenance.textContent).toContain('Open-Meteo Air Quality API');
      expect(provenance.textContent).toContain('Observed:');
    });

    it('App hides banner for fresh live data, shows DEMO/stale banners, and lazy-loads secondary tabs', async () => {
      const baseReading = createSampleReading({
        aqi: 210,
        pm25: 94,
        pm10: 160,
        no2: 35,
        o3: 22,
        timestamp: new Date().toISOString(),
        trend: {
          trend: 'stable',
          delta: 2,
          percentChange: 1,
          windowHours: 6,
          summary: 'Steady',
        },
      });

      let mode: 'live' | 'demo' | 'stale' = 'live';
      const fetchMock = vi.fn(async () => {
        if (mode === 'live') {
          return new Response(
            JSON.stringify({
              reading: { ...baseReading, isDemoData: false },
              cacheStatus: 'miss',
              isStale: false,
              cachedAt: new Date().toISOString(),
              expiresAt: new Date(Date.now() + 600_000).toISOString(),
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        if (mode === 'demo') {
          return new Response(
            JSON.stringify({
              reading: {
                ...baseReading,
                isDemoData: true,
                source: 'AirAware Demo Dataset (Offline Winter Smog Simulation)',
              },
              cacheStatus: 'miss',
              isStale: false,
              cachedAt: new Date().toISOString(),
              expiresAt: new Date(Date.now() + 600_000).toISOString(),
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        return new Response(
          JSON.stringify({
            reading: { ...baseReading, isDemoData: false },
            cacheStatus: 'stale_on_error',
            isStale: true,
            cachedAt: '2026-11-25T08:00:00.000Z',
            expiresAt: '2026-11-25T08:10:00.000Z',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      });
      vi.stubGlobal('fetch', fetchMock);

      render(<App />);

      await waitFor(() => {
        expect(screen.getByTestId('aqi-provenance')).toBeDefined();
      });
      expect(
        screen.getByRole('status', { name: /Air quality update/i }).textContent,
      ).toContain('Loaded air quality for New Delhi');
      expect(
        screen.queryByRole('status', { name: /Data status notice/i }),
      ).toBeNull();

      mode = 'demo';
      fireEvent.click(screen.getByLabelText(/Offline Demo Mode/i));
      await waitFor(() => {
        expect(
          screen.getByRole('status', { name: /Data status notice/i })
            .textContent,
        ).toContain('DEMO DATA');
      });

      mode = 'stale';
      fireEvent.click(screen.getByLabelText(/Offline Demo Mode/i));
      await waitFor(() => {
        expect(
          screen.getByRole('status', { name: /Data status notice/i })
            .textContent,
        ).toContain('Cached data, last updated');
      });

      // Verify lazy-loaded tabs mount cleanly through Suspense
      fireEvent.click(
        screen.getByRole('button', { name: /Household Profile/i }),
      );
      await waitFor(() => {
        expect(
          screen.getByRole('heading', {
            name: /Household & Lifestyle Profile/i,
          }),
        ).toBeDefined();
      });

      fireEvent.click(screen.getByRole('button', { name: /Clean-Air Plan/i }));
      await waitFor(() => {
        expect(
          screen.getByRole('heading', { name: /Poor Air Quality Guidance/i }),
        ).toBeDefined();
      });

      fireEvent.click(
        screen.getByRole('button', { name: /Impact & Community/i }),
      );
      await waitFor(() => {
        expect(
          screen.getByRole('heading', {
            name: /Weekly Household Impact Summary/i,
          }),
        ).toBeDefined();
      });

      fireEvent.click(screen.getByRole('button', { name: /AI Assistant/i }));
      await waitFor(() => {
        expect(
          screen.getByRole('heading', {
            level: 1,
            name: /AirAware AI Assistant/i,
          }),
        ).toBeDefined();
      });

      fireEvent.click(screen.getByRole('button', { name: /Printable Plan/i }));
      await waitFor(() => {
        expect(
          screen.getByRole('heading', { name: /Family Clean-Air Plan/i }),
        ).toBeDefined();
      });
    });
  });

  describe('AssistantView AI Live, Follow-Up, & Fallback Behavior', () => {
    it('displays explicit AI unavailable notice and deterministic rule-based plan on fallback response', async () => {
      const plan = generateRecommendations({
        band: 'Severe',
        trend: 'worsening',
        profile: DEFAULT_USER_PROFILE,
      });

      vi.stubGlobal(
        'fetch',
        vi.fn(async () =>
          new Response(
            JSON.stringify({
              fallback: true,
              fallbackReason:
                'AI assistant is not configured; returning deterministic plan.',
              cached: false,
              cacheStatus: 'miss',
              bandInfo: { band: 'Severe', isUnhealthy: true },
              plan,
              assist: null,
              medicalDisclaimer: plan.medicalDisclaimer,
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        ),
      );

      render(
        <AssistantView
          reading={null}
          profile={DEFAULT_USER_PROFILE}
          language="en"
        />,
      );

      const input = screen.getByLabelText(/Ask AirAware Assistant/i);
      fireEvent.change(input, { target: { value: 'Should I open windows?' } });
      fireEvent.click(screen.getByRole('button', { name: /Ask Assistant/i }));

      await waitFor(() => {
        expect(
          screen.getByText(
            /AI unavailable — displaying your rule-based clean-air plan/i,
          ),
        ).toBeDefined();
      });

      expect(
        screen.getByText(/AI unavailable • Rule-based plan/i),
      ).toBeDefined();
      const firstRoutineTitle = plan.dailyRoutine[0]?.title ?? '';
      expect(firstRoutineTitle.length).toBeGreaterThan(0);
      expect(
        screen.getByText(new RegExp(firstRoutineTitle, 'i')),
      ).toBeDefined();
    });

    it('renders live structured AI response and triggers follow-up suggestion queries', async () => {
      const plan = generateRecommendations({
        band: 'Poor',
        trend: 'improving',
        profile: DEFAULT_USER_PROFILE,
      });

      const fetchSpy = vi.fn(async () =>
        new Response(
          JSON.stringify({
            fallback: false,
            cached: false,
            assist: {
              headline: 'Keep windows closed until noon',
              summary: 'PM2.5 is still elevated.',
              dailyFocus: ['Use bedroom filtration'],
              impactExplanation: 'Saves 8.2 kg CO2e/week.',
              safetyReminder: 'Not medical advice.',
              followUpSuggestions: ['How long should I run the box fan?'],
            },
            plan,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );
      vi.stubGlobal('fetch', fetchSpy);

      render(
        <AssistantView
          reading={createSampleReading()}
          profile={DEFAULT_USER_PROFILE}
          language="en"
        />,
      );

      fireEvent.click(
        screen.getByRole('button', {
          name: /When is the best time to ventilate today\?/i,
        }),
      );

      await waitFor(() => {
        expect(
          screen.getByRole('heading', {
            name: /Keep windows closed until noon/i,
          }),
        ).toBeDefined();
      });
      expect(fetchSpy).toHaveBeenCalledTimes(1);

      fireEvent.click(
        screen.getByRole('button', {
          name: /How long should I run the box fan\?/i,
        }),
      );
      await waitFor(() => {
        expect(fetchSpy).toHaveBeenCalledTimes(2);
      });
    });
  });

  describe('Light/Dark Theme Persistence & Hourly Trajectory Chart', () => {
    beforeEach(() => {
      localStorage.clear();
      document.documentElement.classList.remove('dark');
    });

    it('toggles dark mode on root documentElement and persists choice to localStorage', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn(async () =>
          new Response(
            JSON.stringify({
              reading: createSampleReading({
                aqi: 210,
                pm25: 94,
                pm10: 160,
                no2: 35,
                o3: 22,
                timestamp: new Date().toISOString(),
                hourly: [
                  {
                    timestamp: '2026-11-25T06:00:00.000Z',
                    aqi: 245,
                    pm25: 104,
                    pm10: 170,
                  },
                  {
                    timestamp: '2026-11-25T07:00:00.000Z',
                    aqi: 268,
                    pm25: 112,
                    pm10: 185,
                  },
                  {
                    timestamp: '2026-11-25T08:00:00.000Z',
                    aqi: 210,
                    pm25: 94,
                    pm10: 160,
                  },
                ],
                trend: {
                  trend: 'improving',
                  delta: -35,
                  percentChange: -14,
                  windowHours: 3,
                  summary: 'Improving',
                },
              }),
              cacheStatus: 'miss',
              isStale: false,
              cachedAt: new Date().toISOString(),
              expiresAt: new Date(Date.now() + 600_000).toISOString(),
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        ),
      );

      render(<App />);

      await waitFor(() => {
        expect(
          screen.getByRole('img', { name: /Hourly AQI trajectory/i }),
        ).toBeDefined();
      });

      const themeBtn = screen.getByRole('button', {
        name: /Switch to dark mode/i,
      });
      expect(themeBtn.getAttribute('aria-pressed')).toBe('false');
      expect(document.documentElement.classList.contains('dark')).toBe(false);

      fireEvent.click(themeBtn);
      expect(document.documentElement.classList.contains('dark')).toBe(true);
      expect(localStorage.getItem('airaware_theme_v1')).toBe('dark');

      const lightBtn = screen.getByRole('button', {
        name: /Switch to light mode/i,
      });
      expect(lightBtn.getAttribute('aria-pressed')).toBe('true');

      fireEvent.click(lightBtn);
      expect(document.documentElement.classList.contains('dark')).toBe(false);
      expect(localStorage.getItem('airaware_theme_v1')).toBe('light');
    });
  });
});
