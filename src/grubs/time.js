import React, { useEffect, useState } from 'react';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

export function ago(at, now) {
  const d = Math.max(0, now - at);
  const n = (x, unit) => `${x} ${unit}${x === 1 ? '' : 's'} ago`;
  if (d < 45_000) return 'just now';
  if (d < HOUR) return n(Math.max(1, Math.round(d / MIN)), 'minute');
  if (d < DAY) return n(Math.round(d / HOUR), 'hour');
  if (d < 14 * DAY) return n(Math.round(d / DAY), 'day');
  return new Date(at).toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' });
}

export const clock = (at) => new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

const startOfDay = (t) => new Date(t).setHours(0, 0, 0, 0);
export function dayName(at, now) {
  const days = Math.round((startOfDay(now) - startOfDay(at)) / DAY);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return new Date(at).toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'long' });
}

export function useNow(every = 15_000) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(t);
  }, [every]);
  return now;
}

export function Ago({ at }) {
  const now = useNow();
  return (
    <time dateTime={new Date(at).toISOString()} title={new Date(at).toLocaleString()}>
      {ago(at, now)}
    </time>
  );
}
