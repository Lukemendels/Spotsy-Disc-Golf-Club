import React, { useEffect, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { LeagueOperationsDemo } from '../components/LeagueOperationsDemo';
import { ScheduleNight, useClubDay } from '../components/LeagueSchedule';
import { INITIAL_COURSES } from '../data/seedData';
import { db } from '../lib/firebase';
import { nightDate, nightLabel } from '../lib/leagueDates';
import { DEMO_EVENT_ID } from '../lib/memberDemo';
import type { Event } from '../types';

export function ClubOpsPage({ events }: { events: Event[] }) {
  const { user, isAdmin } = useAuth();
  const today = useClubDay();
  const [selected, setSelected] = useState('');
  const [scheduling, setScheduling] = useState(false);
  const [started, setStarted] = useState<string[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!isAdmin || !user) return;
    return onSnapshot(
      collection(db, 'leagueState'),
      (snapshot) => {
        setStarted(snapshot.docs.map((d) => d.id));
      },
      () => setFailed(true),
    );
  }, [isAdmin, user]);

  if (!isAdmin || !user) return null;
  if (failed) return <p role="alert">Couldn’t load league nights. Refresh before making changes.</p>;
  if (!started) return <p role="status">Loading league nights…</p>;

  // Keep played nights discoverable independently of their calendar listing.
  const nights = [...new Set([...events.map((e) => e.id), ...started])].filter((id) => nightDate(id)).sort();
  if (started.includes(DEMO_EVENT_ID)) nights.unshift(DEMO_EVENT_ID);
  const upcoming = nights.find((id) => nightDate(id) >= today);
  const id = nights.includes(selected) ? selected : upcoming || nights.at(-1);
  const course = (key?: string) => events.find((e) => e.id === key)?.courseId;
  const label = (key: string) =>
    key === DEMO_EVENT_ID ? 'Earlier undated league' : nightLabel(nightDate(key));
  const day = id ? nightDate(id) : '';
  const location = INITIAL_COURSES.find((c) => c.id === course(id))?.name;
  if (scheduling || !id)
    return (
      <ScheduleNight
        taken={nights.map(nightDate)}
        previousCourse={course(id)}
        cancel={id ? () => setScheduling(false) : undefined}
        onSave={(key) => {
          setSelected(key);
          setScheduling(false);
        }}
      />
    );

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:flex sm:items-end">
        <label className="min-w-0 flex-1 text-sm font-bold text-slate-700">
          League night
          <select
            className="mt-1 block w-full min-w-0 rounded-lg border border-slate-300 bg-white p-3"
            value={id}
            onChange={(e) => setSelected(e.target.value)}
          >
            {[...nights].reverse().map((key) => (
              <option key={key} value={key}>
                {label(key)}
                {nightDate(key) === today ? ' · Today' : ''}
              </option>
            ))}
          </select>
        </label>
        <button
          onClick={() => setScheduling(true)}
          className="rounded-lg bg-green-700 px-4 py-3 text-sm font-bold text-white"
        >
          Schedule next Thursday
        </button>
      </div>
      <LeagueOperationsDemo key={user.uid + id} eventId={id} date={day} today={today} course={location} />
    </div>
  );
}
