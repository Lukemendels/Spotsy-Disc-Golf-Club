import { publicEvent } from '../lib/clubhouse';
import React, { useEffect, useState } from 'react';
import { doc, runTransaction } from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { INITIAL_COURSES } from '../data/seedData';
import { actionMessage, db } from '../lib/firebase';
import { clubDay, nextThursday, nightId, nightLabel, shotgunStart } from '../lib/leagueDates';

export function useClubDay() {
  const [today, setToday] = useState(() => clubDay());
  useEffect(() => {
    const refresh = () => setToday(clubDay());
    const timer = window.setInterval(refresh, 60000);
    window.addEventListener('focus', refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, []);
  return today;
}

export function ScheduleNight({
  taken = [],
  previousCourse,
  onSave,
  cancel,
}: {
  taken?: string[];
  previousCourse?: string;
  onSave: (id: string) => void;
  cancel?: () => void;
}) {
  const { user, isAdmin } = useAuth();
  const [date, setDate] = useState(() => nextThursday(clubDay(), taken));
  const [course, setCourse] = useState(previousCourse || INITIAL_COURSES[0].id);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!user || !isAdmin) return null;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!user || busy) return;
    setBusy(true);
    setError('');
    try {
      const id = nightId(date);
      if (date < clubDay()) throw new Error('Choose today or a future Thursday.');
      const calendar = doc(db, 'events', id);
      // One calendar entry per Thursday, even if two organizers submit together.
      await runTransaction(db, async (tx) => {
        if ((await tx.get(calendar)).exists() || (await tx.get(doc(db, 'leagueState', id))).exists()) {
          throw new Error(nightLabel(date) + ' is already scheduled. Select it under Run league night.');
        }
        const event = {
          title: 'Thursday Night League',
          category: 'League',
          courseId: course,
          layout: '',
          startDateTime: shotgunStart(date),
          description: 'Check in by 5:45 PM. Shotgun start at 6:00 PM. Walk-ups welcome at the table.',
          isOfficial: true,
          isDemo: false,
          officialUrl: '',
          createdBy: user.uid,
          createdAt: new Date().toISOString(),
        } as const;
        tx.set(calendar, event);
        tx.set(doc(db, 'calendar', id), publicEvent(event));
      });
      onSave(id);
    } catch (err) {
      setError(actionMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={save}
      className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 text-slate-900"
    >
      <div>
        <h2 className="text-xl font-bold">Schedule a Thursday</h2>
        <p className="mt-1 text-sm text-slate-600">
          Publish the course and time on the public calendar with a fresh roster. Open check-in on league day.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="min-w-0 text-sm font-bold">
          League date
          <input
            type="date"
            required
            min={clubDay()}
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="mt-1 block w-full min-w-0 rounded-lg border p-3 font-normal"
          />
        </label>
        <label className="min-w-0 text-sm font-bold">
          League course
          <select
            value={course}
            onChange={(e) => setCourse(e.target.value)}
            className="mt-1 block w-full rounded-lg border p-3 font-normal"
          >
            {INITIAL_COURSES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="text-sm text-slate-600">Check in by 5:45 PM · Shotgun start at 6:00 PM</p>
      {error && (
        <p role="alert" className="text-rose-800">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-4">
        <button disabled={busy} className="rounded-lg bg-green-700 px-4 py-3 font-bold text-white">
          {busy ? 'Saving…' : 'Schedule league night'}
        </button>
        {cancel && (
          <button type="button" disabled={busy} onClick={cancel}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
