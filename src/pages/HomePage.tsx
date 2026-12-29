import React, { useState, useEffect } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { ArrowRight, MapPin } from 'lucide-react';
import { useClub, courseFor, link, localDate } from '../lib/clubhouse';
import { INITIAL_COURSES } from '../data/seedData';
import { useCoursePhotos } from '../lib/coursePhotos';
import { useAuth } from '../context/AuthContext';
import { EventCard } from './EventsPage';
import { Post, FeedStatus } from './CommunityFeedPage';

export function HomePage() {
  const { events, tonight, posts, info, announcement, calendar, listings } = useClub();
  const { isAdmin, user } = useAuth();
  const [phase, setPhase] = useState('');
  useEffect(() => {
    setPhase('');
    if (tonight && user)
      return onSnapshot(
        doc(db, 'leagueState', tonight.id),
        (s) => {
          const state = s.data();
          setPhase(
            state?.hasResults
              ? 'results'
              : state?.published
                ? 'cards'
                : state?.locked
                  ? 'closed'
                  : state
                    ? 'open'
                    : '',
          );
        },
        () => setPhase(''),
      );
  }, [user?.uid, tonight?.id]);
  const { photos } = useCoursePhotos(INITIAL_COURSES);
  const featured = tonight || events.find((e) => e.category !== 'Closure');
  const course = featured ? courseFor(featured.courseId) : undefined;
  const cover = course ? photos[course.id] : Object.values(photos)[0];
  const courses = [...INITIAL_COURSES].sort((a, b) => Number(!!photos[b.id]) - Number(!!photos[a.id]));
  const alerts = events.filter((e) => e.category === 'Closure');
  const next = events.filter((e) => e.category !== 'Closure').slice(0, 4);
  return (
    <>
      <section className="relative isolate overflow-hidden rounded-3xl bg-[#103f34] text-white px-6 py-8 sm:px-10 sm:py-11">
        {cover ? (
          <>
            <img
              className="absolute right-0 top-0 h-full w-full lg:w-3/5 object-cover -z-20"
              src={'data:image/jpeg;base64,' + cover.jpeg}
              alt={cover.description || ''}
            />
            <div className="absolute inset-0 -z-10 bg-gradient-to-r from-[#103f34] via-[#103f34]/95 to-black/60 lg:to-black/35" />
            {cover.credit && <small className="absolute right-4 bottom-2">Photo by {cover.credit}</small>}
          </>
        ) : (
          <Fairway />
        )}
        <div className="max-w-xl">
          <h1 className="eyebrow !text-[#b8edac]">Spotsy Disc Golf Club</h1>
          <h2 className="my-3 text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight leading-[1.04]">
            {tonight
              ? (phase === 'results'
                  ? 'Scores are in at '
                  : phase === 'cards'
                    ? 'Cards are ready at '
                    : 'Thursday league at ') + course?.name
              : 'Find your next round.'}
          </h2>
          <p className="max-w-md text-white/90 text-base leading-relaxed">
            {tonight
              ? phase === 'results'
                ? 'Check your score and confirm your bag tags at the table.'
                : phase === 'cards'
                  ? 'Find your starting hole and the players on your card.'
                  : phase === 'closed'
                    ? 'Check-in is closed. Groups will appear here when the organizer finalizes cards.'
                    : tonight.description
              : 'Local rounds, club news and courses around Fredericksburg. No Facebook account needed.'}
          </p>
          <div className="flex flex-wrap gap-2 mt-6">
            <a
              className="primary !bg-[#caf58e] !text-emerald-950"
              href={tonight ? link('member') : link('play')}
            >
              {tonight
                ? phase === 'results'
                  ? 'See my score'
                  : phase === 'cards'
                    ? 'See my card'
                    : phase === 'open'
                      ? 'Check in'
                      : 'My league night'
                : 'See what’s on'}{' '}
              <ArrowRight className="size-4" />
            </a>
            <a className="primary !bg-white/10 border border-white/30" href={link('club')}>
              I’m new here
            </a>
            {isAdmin && (
              <a className="primary !bg-white !text-emerald-950" href={link('admin', 'league')}>
                Run league night
              </a>
            )}
          </div>
        </div>
      </section>
      {announcement && (
        <section className="panel !bg-[#fff5d8]">
          <h2 className="eyebrow !text-amber-900">Club announcement</h2>
          <p className="mt-1 whitespace-pre-line font-medium">{announcement}</p>
          {info.source && posts.some((p) => p.id === info.source) && (
            <a className="textlink" href={link('community', info.source)}>
              Read the post →
            </a>
          )}
        </section>
      )}
      {alerts.map((e) => (
        <a key={e.id} href={link('play', e.id)} className="panel block !bg-amber-50">
          <b>Course alert · {courseFor(e.courseId)?.name}</b> · {localDate(e.startDateTime)}
          <p>{e.title} →</p>
        </a>
      ))}
      <div className="grid gap-5 lg:grid-cols-[1.1fr_1fr] items-start">
        <section className={'panel ' + (!next.length ? 'order-last lg:order-first' : '')}>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h2 className="title">Coming up</h2>
            <a className="textlink text-sm" href="#/play">
              Calendar →
            </a>
          </div>
          {next.map((e) => (
            <EventCard key={e.id} event={e} compact />
          ))}
          {!next.length && (
            <p className="text-slate-600 pb-5">
              {calendar === 'ready'
                ? 'No upcoming dates posted yet. Check the latest group updates.'
                : calendar === 'failed'
                  ? 'Calendar unavailable. See the latest group updates.'
                  : 'Checking the calendar…'}
            </p>
          )}
          <a className="block rounded-xl p-4 bg-[#edf4e6] text-emerald-950" href={link('rounds')}>
            <b>Looking for company? →</b>
            <p className="text-sm mt-1">
              {listings.length
                ? courseFor(listings[0].courseId)?.name + ' · ' + localDate(listings[0].teeTime)
                : 'Find a casual round or invite others to play.'}
            </p>
          </a>
        </section>
        <section className="panel">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h2 className="title">Around the club</h2>
            <a className="textlink text-sm" href="#/community">
              All posts →
            </a>
          </div>
          <FeedStatus />
          {posts
            .filter((p) => p.text.trim() && (!announcement || p.id !== info.source))
            .slice(0, 3)
            .map((post) => (
              <Post key={post.id} post={post} compact />
            ))}
        </section>
      </div>
      <section className="py-2">
        <div className="flex items-center justify-between mb-4">
          <h2 className="title">Local courses</h2>
          <a className="textlink text-sm" href="#/courses">
            All {courses.length} courses →
          </a>
        </div>
        <div className="grid sm:grid-cols-3 gap-3">
          {courses.slice(0, 3).map((c) => (
            <a
              key={c.id}
              className="overflow-hidden rounded-2xl bg-white border border-black/10"
              href={link('courses', c.id)}
            >
              {photos[c.id] && (
                <figure>
                  <img
                    className="aspect-video w-full"
                    src={'data:image/jpeg;base64,' + photos[c.id].jpeg}
                    alt={photos[c.id].description || c.name}
                  />
                  {photos[c.id].credit && (
                    <figcaption className="px-4 pt-2 text-xs">Photo by {photos[c.id].credit}</figcaption>
                  )}
                </figure>
              )}
              <div className="p-4">
                <b className="flex gap-2 items-center">
                  <MapPin className="size-4 text-emerald-700" />
                  {c.name} →
                </b>
                <p className="text-sm mt-1 text-slate-600">{c.accessFees}</p>
              </div>
            </a>
          ))}
        </div>
      </section>
      <section className="panel flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="title">Join Spotsy</h2>
          <p className="mt-1">
            Support local courses, get a bag tag and play Wilderness Ridge with your club tag.
          </p>
        </div>
        <a className="secondary" href="#/join">
          Membership details →
        </a>
      </section>
    </>
  );
}

function Fairway() {
  return (
    <svg
      viewBox="0 0 480 320"
      aria-hidden="true"
      className="absolute right-0 bottom-0 h-full -z-10 opacity-15 lg:opacity-100 [mask-image:linear-gradient(to_right,transparent,black_25%)]"
    >
      <defs>
        <linearGradient id="sky">
          <stop stopColor="#103f34" />
          <stop offset="1" stopColor="#457762" />
        </linearGradient>
        <path id="pine" d="M0 0l-15 43h6l-15 28h10l-20 36h30v20h8v-20h30L14 71h10L9 43h6Z" />
      </defs>
      <path fill="url(#sky)" d="M0 0h480v320H0z" />
      <circle fill="#e5edaa" cx="320" cy="125" r="76" />
      <path fill="#6e9968" d="M0 250Q150 110 290 165T480 130V320H0Z" />
      <path fill="#31674b" d="M0 200Q130 134 254 200T480 170V320H0Z" />
      {[110, 165, 200, 222, 400, 430, 460].map((x, i) => (
        <use
          key={x}
          href="#pine"
          fill="#123f33"
          transform={
            'translate(' +
            x +
            ' ' +
            (i > 4 ? 10 : 76 + i * 12) +
            ') scale(' +
            (i > 4 ? 2 : 1.3 - i * 0.12) +
            ')'
          }
        />
      ))}
      <path fill="#194e37" d="M0 196Q240 280 480 188V320H0Z" />
      <path fill="#8bb76b" d="M200 228Q340 210 420 320H18Q170 295 260 255Q300 232 200 228" />
      <g stroke="#123728" strokeWidth="5" fill="none">
        <path d="M335 280V114M296 200l10 25h58l10-25zM304 148l19 52m43-52-19 52m-26-52 9 52m19-52-9 52" />
        <path fill="#f3c667" d="M297 132h76v17h-76z" />
      </g>
      <path fill="#f3c667" d="M333 118V86l-39 14Z" />
    </svg>
  );
}
