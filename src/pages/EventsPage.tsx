import React, { useState } from 'react';
import { useClub, courseFor, localDate, upcoming, link } from '../lib/clubhouse';
import { nightDate } from '../lib/leagueDates';
import { useAuth } from '../context/AuthContext';
import type { Event } from '../types';

export function EventCard({ event: e, compact = false }: { event: Event; compact?: boolean }) {
  const course = courseFor(e.courseId),
    night = nightDate(e.id);

  const date = new Date(e.startDateTime);
  const label = (opts: Intl.DateTimeFormatOptions) =>
    date.toLocaleDateString('en-US', { ...opts, timeZone: 'America/New_York' });
  return (
    <article className="flex items-start gap-4 border-t border-slate-200 py-4">
      <div
        className={
          'rounded-xl w-14 shrink-0 text-center py-2 ' +
          (e.category === 'Closure' ? 'bg-amber-100 text-amber-900' : 'bg-[#edf4e6] text-emerald-950')
        }
      >
        <p className="uppercase text-[11px] tracking-wide font-bold">{label({ month: 'short' })}</p>
        <p className="font-black text-2xl">{label({ day: 'numeric' })}</p>
      </div>
      <div className="min-w-0 space-y-1 flex-1">
        <span className="eyebrow">{e.category === 'Closure' ? 'Course alert' : e.category}</span>
        <h3 className="font-bold text-lg leading-tight">
          <a className="hover:underline" href={link('play', e.id)}>
            {e.title}
          </a>
        </h3>
        <p className="text-sm text-slate-600">
          {localDate(e.startDateTime)} ·{' '}
          <a className="textlink" href={link('courses', e.courseId)}>
            {course?.name}
          </a>
        </p>
        {!compact && (
          <>
            <p className="text-sm">{e.layout}</p>
            <p className="whitespace-pre-line py-2 text-slate-700">{e.description}</p>
            <div className="flex items-center flex-wrap gap-3 text-sm">
              {night && (
                <a className="primary" href={import.meta.env.BASE_URL + '?leagueCheckIn=' + night}>
                  League check-in
                </a>
              )}
              {course?.directionsUrl && (
                <a href={course.directionsUrl} className="textlink" target="_blank" rel="noreferrer">
                  Directions
                </a>
              )}
              {e.officialUrl?.startsWith('https://') && (
                <a href={e.officialUrl} target="_blank" rel="noreferrer" className="textlink">
                  Event website ↗
                </a>
              )}
              <a href={link('play', e.id)} className="textlink">
                Event link
              </a>
            </div>
          </>
        )}
      </div>
    </article>
  );
}

export function EventsPage({ selected, events }: { selected: string; events: Event[] }) {
  const club = useClub();
  const { user } = useAuth();
  const [filter, setFilter] = useState('All');
  const merged = new Map(club.events.map((e) => [e.id, e]));
  if (user) for (const e of events) merged.set(e.id, e);
  const visible = upcoming([...merged.values()], club.today).filter((e) =>
    selected ? e.id === selected : filter === 'All' || e.category === filter,
  );
  return (
    <section className="panel">
      <div className="flex flex-wrap gap-3 justify-between items-center pb-4">
        <div>
          <h1 className="title">{selected ? 'Event details' : 'Upcoming events'}</h1>
          <p className="text-sm text-slate-600 mt-1">All times are local to Virginia.</p>
        </div>
        {selected ? (
          <a className="textlink" href={link('play')}>
            All events →
          </a>
        ) : (
          <select
            aria-label="Filter events"
            className="rounded-xl border border-slate-300 p-2"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            {['All', 'League', 'Tournament', 'Beginner', 'Meeting', 'Workday', 'Closure'].map((t) => (
              <option value={t} key={t}>
                {t === 'All' ? 'All activities' : t === 'Closure' ? 'Course alerts' : t}
              </option>
            ))}
          </select>
        )}
      </div>
      {visible.map((e) => (
        <EventCard key={e.id} event={e} />
      ))}
      {!visible.length && (
        <p className="pt-4 border-t border-slate-200">
          {club.calendar === 'ready'
            ? selected
              ? 'This event is no longer listed.'
              : 'No matching events on the calendar yet.'
            : club.calendar === 'failed'
              ? 'Calendar unavailable.'
              : 'Checking the calendar…'}{' '}
          <a className="textlink" href={link('community')}>
            See community updates →
          </a>
        </p>
      )}
    </section>
  );
}
