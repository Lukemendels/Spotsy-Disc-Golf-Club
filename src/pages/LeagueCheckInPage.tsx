import React, { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { INITIAL_COURSES } from '../data/seedData';
import { MemberLeagueDemo } from '../components/MemberLeagueDemo';
import { useClubDay } from '../components/LeagueSchedule';
import { checkInDay, nightId, nightLabel } from '../lib/leagueDates';
import { useAuth } from '../context/AuthContext';

export function PlayerNight({ link = 'thursday' }: { link?: string }) {
  const { user } = useAuth();
  const today = useClubDay();
  const date = checkInDay(link, today);
  const [checked, setChecked] = useState(false);
  const [venue, setVenue] = useState<{ date: string; name: string }>();
  useEffect(() => {
    if (!date || date < today) return;
    setChecked(false);
    return onSnapshot(
      doc(db, user ? 'events' : 'calendar', nightId(date)),
      { includeMetadataChanges: true },
      (snap) => {
        const course = INITIAL_COURSES.find((c) => c.id === snap.data()?.courseId);
        setChecked(!snap.metadata.fromCache);
        setVenue(course ? { date, name: course.name } : undefined);
      },
      () => {
        setVenue(undefined);
        setChecked(true);
      },
    );
  }, [user, date, today]);
  if (!date || date < today)
    return (
      <div className="rounded-2xl bg-white p-5 shadow-sm">
        <h2 className="text-lg font-bold">
          {date ? nightLabel(date) + ' has ended.' : 'Check your league link.'}
        </h2>
        <a
          className="mt-3 inline-block font-bold text-green-800 underline"
          href={import.meta.env.BASE_URL + '?leagueCheckIn=thursday'}
        >
          Go to the next Thursday check-in
        </a>
      </div>
    );
  return (
    <div className="space-y-3">
      <p className="rounded-xl bg-green-100 px-4 py-3 font-bold text-green-950">
        {nightLabel(date)}
        {venue?.date === date && <span className="block text-sm">{venue.name}</span>}
      </p>
      {checked && venue?.date !== date && (
        <p className="rounded-xl bg-amber-50 p-4">
          No course confirmed here for this date.{' '}
          <a className="textlink" href={import.meta.env.BASE_URL + '#/play'}>
            Check the club calendar
          </a>{' '}
          before heading out.
        </p>
      )}
      <MemberLeagueDemo key={date + user?.uid} eventId={nightId(date)} />
    </div>
  );
}

export const LeagueCheckInPage = () => (
  <main className="min-h-dvh bg-slate-100 text-slate-900">
    <div className="bg-slate-900 text-white px-5 pt-6 pb-12 border-t-4 border-green-500">
      <div className="mx-auto max-w-xl">
        <a href={import.meta.env.BASE_URL} className="font-bold text-green-300 text-sm">
          Spotsy Disc Golf Club
        </a>
        <h1 className="mt-4 text-2xl font-extrabold">Thursday Night League</h1>
        <p className="text-slate-300 text-sm mt-2">Check in by 5:45 PM · Shotgun start at 6:00 PM</p>
      </div>
    </div>
    <div className="mx-auto max-w-xl -mt-7 px-3 sm:px-0 pb-10">
      <PlayerNight link={new URLSearchParams(window.location.search).get('leagueCheckIn') || ''} />
      <a href={import.meta.env.BASE_URL} className="block mt-6 text-center font-bold text-green-800 text-sm">
        Back to the club
      </a>
    </div>
  </main>
);
