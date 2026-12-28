import React from 'react';
import { MemberLeagueDemo } from '../components/MemberLeagueDemo';

export const LeagueCheckInPage = () => (
  <main className="min-h-dvh bg-slate-100 text-slate-900">
    <div className="bg-slate-900 text-white px-5 pt-6 pb-12 border-t-4 border-green-500">
      <div className="mx-auto max-w-xl">
        <a href={import.meta.env.BASE_URL} className="font-bold text-green-300 text-sm">Spotsy Disc Golf Club</a>
        <h1 className="mt-4 text-2xl font-extrabold">Thursday Night League</h1>
        <p className="text-slate-300 text-sm mt-2">Check in by 5:45 PM · Shotgun start at 6:00 PM</p>
      </div>
    </div>
    <div className="mx-auto max-w-xl -mt-7 px-3 sm:px-0 pb-10">
      <MemberLeagueDemo />
      <a href={import.meta.env.BASE_URL} className="block mt-6 text-center font-bold text-green-800 text-sm">Back to the club</a>
    </div>
  </main>
);
