import React from 'react';
import type { HourlyAqiPoint } from '../types';

interface HourlyTrajectoryChartProps {
  points: HourlyAqiPoint[];
}

const getBarColor = (aqi: number): string => {
  if (aqi <= 50) return '#047857';
  if (aqi <= 100) return '#65A30D';
  if (aqi <= 200) return '#D97706';
  if (aqi <= 300) return '#C2410C';
  if (aqi <= 400) return '#B91C1C';
  return '#881337';
};

const formatHourLabel = (timestamp: string): string => {
  const parsed = new Date(timestamp);
  if (Number.isNaN(parsed.getTime())) return '';
  return parsed.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
};

export const HourlyTrajectoryChart: React.FC<HourlyTrajectoryChartProps> = ({ points }) => {
  const windowPoints = points.slice(0, 24);
  if (windowPoints.length < 2) {
    return null;
  }

  const aqiValues = windowPoints.map((p) => p.aqi);
  const minAqi = Math.min(...aqiValues);
  const maxAqi = Math.max(...aqiValues);
  const scaleMax = Math.max(maxAqi, 100);
  const chartWidth = 640;
  const chartHeight = 132;
  const barSlot = chartWidth / windowPoints.length;
  const barWidth = Math.max(8, barSlot * 0.66);

  const firstLabel = formatHourLabel(windowPoints[0]?.timestamp ?? '');
  const midLabel = formatHourLabel(
    windowPoints[Math.floor(windowPoints.length / 2)]?.timestamp ?? '',
  );
  const lastLabel = formatHourLabel(
    windowPoints[windowPoints.length - 1]?.timestamp ?? '',
  );

  return (
    <div className="pt-5 border-t border-[#D5DFDC] dark:border-[#22323A] space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
          Hourly AQI Trajectory ({windowPoints.length}h window)
        </span>
        <div className="flex items-center gap-4 text-xs font-mono tabular-nums text-slate-700 dark:text-slate-300">
          <span>
            Low <strong className="text-slate-900 dark:text-slate-100">{minAqi}</strong>
          </span>
          <span>
            Peak <strong className="text-slate-900 dark:text-slate-100">{maxAqi}</strong>
          </span>
        </div>
      </div>

      <div className="bg-[#ECF1EF] dark:bg-[#162228] rounded-xl p-3">
        <svg
          viewBox={`0 0 ${chartWidth} ${chartHeight}`}
          role="img"
          aria-label={`Hourly AQI trajectory over ${windowPoints.length} hours ranging from ${minAqi} to ${maxAqi}`}
          className="w-full h-28 overflow-visible"
        >
          <line
            x1={0}
            y1={chartHeight - 1}
            x2={chartWidth}
            y2={chartHeight - 1}
            stroke="currentColor"
            className="text-slate-300 dark:text-slate-700"
            strokeWidth={1}
          />
          {windowPoints.map((pt, idx) => {
            const normalized = Math.max(0.08, pt.aqi / scaleMax);
            const h = Math.round(normalized * (chartHeight - 14));
            const x = idx * barSlot + (barSlot - barWidth) / 2;
            const y = chartHeight - 2 - h;
            return (
              <rect
                key={`${pt.timestamp}-${idx}`}
                x={x}
                y={y}
                width={barWidth}
                height={h}
                rx={3}
                fill={getBarColor(pt.aqi)}
              >
                <title>{`${formatHourLabel(pt.timestamp) || `Hour ${idx + 1}`}: AQI ${pt.aqi}`}</title>
              </rect>
            );
          })}
        </svg>

        <div className="flex justify-between text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-400 mt-1.5 px-1">
          <span>{firstLabel || 'Start'}</span>
          <span>{midLabel}</span>
          <span>{lastLabel || 'Latest'}</span>
        </div>
      </div>
    </div>
  );
};
