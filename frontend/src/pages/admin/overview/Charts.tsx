import type { CSSProperties } from 'react';
import { shortDay } from '../types';

export type Segment = { label: string; count: number; color: string };

export function Donut({ segments, centerLabel }: { segments: Segment[]; centerLabel: string }) {
  const total = segments.reduce((sum, item) => sum + item.count, 0);
  let start = 0;
  const stops = segments.filter((item) => item.count > 0).map((item) => {
    const end = start + item.count / total * 100;
    const stop = item.color + ' ' + start + '% ' + end + '%';
    start = end;
    return stop;
  });
  const description = segments.map((item) => item.label + ': ' + item.count).join(', ');
  return (
    <div className="analytics-donut-layout">
      <div className="analytics-donut" role="img" aria-label={centerLabel + ': ' + total + '. ' + description}
        style={{ background: total ? 'conic-gradient(' + stops.join(', ') + ')' : 'var(--mist)' }}>
        <div className="analytics-donut-center" aria-hidden="true">
          <strong>{total}</strong><span>{centerLabel}</span>
        </div>
      </div>
      <ul className="analytics-legend">
        {segments.map((item) => (
          <li key={item.label}>
            <span className="analytics-dot" style={{ background: item.color }} />
            <span>{item.label}</span><strong>{item.count}</strong>
            <small>{total ? Math.round(item.count / total * 100) : 0}%</small>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function DailyChart({ days }: { days: { date: string; count: number }[] }) {
  const max = Math.max(0, ...days.map((day) => day.count));
  const step = Math.max(1, Math.ceil(max / 4));
  const ticks = [4, 3, 2, 1, 0].map((value) => value * step);
  const ceiling = step * 4;
  const labelInterval = days.length <= 7 ? 1 : days.length <= 14 ? 3 : 6;
  return (
    <div className="analytics-chart" role="img" aria-label={'Daily booking requests. ' + days.map((d) => shortDay(d.date) + ': ' + d.count).join(', ')}>
      <div className="analytics-chart-axis" aria-hidden="true">
        {ticks.map((tick) => <span key={tick}>{tick}</span>)}
      </div>
      <div className="analytics-plot" aria-hidden="true">
        <div className="analytics-gridlines">{ticks.map((tick) => <span key={tick} />)}</div>
        <div className="analytics-bars" style={{ '--columns': days.length } as CSSProperties}>
          {days.map((day) => (
            <div className="analytics-bar-slot" key={day.date} title={shortDay(day.date) + ': ' + day.count + ' requests'}>
              {day.count > 0 && <div className="analytics-bar" style={{ height: day.count / ceiling * 100 + '%' }}>
                {days.length <= 14 && <span>{day.count}</span>}
              </div>}
            </div>
          ))}
        </div>
        <div className="analytics-chart-dates" style={{ '--columns': days.length } as CSSProperties}>
          {days.map((day, index) => <span key={day.date}>{index % labelInterval === 0 || index === days.length - 1 ? shortDay(day.date) : ''}</span>)}
        </div>
      </div>
    </div>
  );
}

export function Distribution({ segments }: { segments: Segment[] }) {
  const total = segments.reduce((sum, item) => sum + item.count, 0);
  if (!total) return <div className="analytics-empty">No bookings in this period.</div>;
  return (
    <ul className="analytics-distribution">
      {segments.map((item) => (
        <li key={item.label}>
          <div><span>{item.label}</span><strong>{item.count}</strong></div>
          <div className="analytics-meter"><span style={{ width: item.count / total * 100 + '%', background: item.color }} /></div>
        </li>
      ))}
    </ul>
  );
}
