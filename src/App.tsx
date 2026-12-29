import React, { useEffect, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { CalendarDays, Home, MessagesSquare, MapPin, Users, LogOut, Settings2 } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { db } from './lib/firebase';
import { ClubContext, usePublicClub, route, go, link } from './lib/clubhouse';
import { useClubDay } from './components/LeagueSchedule';
import { PWAInstaller } from './components/PWAInstaller';
import { HomePage } from './pages/HomePage';
import { EventsPage } from './pages/EventsPage';
import { RoundsPage } from './pages/RoundsPage';
import { NewToDiscGolfPage } from './pages/NewToDiscGolfPage';
import { JoinClubPage } from './pages/JoinClubPage';
import { CoursesPage } from './pages/CoursesPage';
import { LeagueCheckInPage, PlayerNight } from './pages/LeagueCheckInPage';
import { LeadershipPage } from './pages/LeadershipPage';
import { AdminPage } from './pages/AdminPage';
import { CommunityFeedPage } from './pages/CommunityFeedPage';
import { INITIAL_COURSES as courses, INITIAL_OFFICERS as officers } from './data/seedData';
import type { Event, Round } from './types';

const nav = [
  { key: 'home', title: 'Home', Icon: Home },
  {
    key: 'play',
    title: 'Play',
    Icon: CalendarDays,
    children: [
      ['play', 'Calendar'],
      ['member', 'League check-in'],
      ['rounds', 'Casual rounds'],
    ],
  },
  { key: 'community', title: 'Community', Icon: MessagesSquare },
  { key: 'courses', title: 'Courses', Icon: MapPin },
  {
    key: 'club',
    title: 'Club',
    Icon: Users,
    children: [
      ['club', 'New players'],
      ['join', 'Membership'],
      ['leadership', 'Contact'],
    ],
  },
];
function Clubhouse() {
  const [[page, id], setRoute] = useState(route);
  const {
    user,
    userProfile,
    isAdmin,
    authError,
    showBrowserFallback,
    standaloneUrl,
    clearAuthError,
    signInWithGoogle,
    signOut,
  } = useAuth();
  const [privateData, setData] = useState<{ uid: string; events: Event[]; rounds: Round[] }>({
    uid: '',
    events: [],
    rounds: [],
  });
  const [error, setError] = useState(false);
  const club = usePublicClub(useClubDay());
  useEffect(() => {
    const update = () => setRoute(route());
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  useEffect(() => {
    const uid = user?.uid;
    setData({ uid: uid || '', events: [], rounds: [] });
    setError(false);
    if (!uid) return;
    const off = ['rounds', 'events'].map((key) =>
      onSnapshot(
        collection(db, key),
        (snap) => {
          const rows = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
          setData((old) => ({ ...old, uid, [key]: rows }));
        },
        () => setError(true),
      ),
    );
    return () => off.forEach((f) => f());
  }, [user?.uid]);
  const { events, rounds } = privateData.uid === user?.uid ? privateData : { events: [], rounds: [] };
  const section = nav.find((n) => n.key === page || n.children?.some(([k]) => k === page));
  const active = section?.key ?? (page === 'admin' ? 'admin' : 'home');
  const name = userProfile?.displayName || user?.displayName || 'Player';
  return (
    <ClubContext.Provider value={club}>
      <div className="flex h-dvh flex-col bg-[#f6f7f2] text-slate-900">
        <header className="border-b border-black/10 bg-white">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6 gap-2">
            <a
              href="#/home"
              aria-label="Spotsy Disc Golf Club home"
              className="flex items-center gap-2 shrink-0"
            >
              <svg viewBox="0 0 48 48" className="size-10" aria-hidden="true">
                <circle cx="24" cy="24" r="23" fill="#104436" />
                <path d="M5 29Q24 6 42 19Q31 13 5 29" fill="#baf196" />
                <ellipse cx="24" cy="26" rx="16" ry="3" fill="#fff" transform="rotate(-18 24 26)" />
                <path d="m15 35 18-6-12 8z" fill="#c2ed88" />
              </svg>
              <span className="font-black leading-none text-xl tracking-tight text-[#103f32]">
                Spotsy
                <small className="block text-[9px] mt-1 uppercase tracking-[.15em]">Disc golf club</small>
              </span>
            </a>
            <nav
              aria-label="Main"
              className="fixed bottom-0 inset-x-0 z-40 flex justify-around bg-white border-t border-black/10 pb-[env(safe-area-inset-bottom)] lg:static lg:border-none lg:gap-1"
            >
              {nav.map(({ key, title, Icon }) => (
                <button
                  key={key}
                  onClick={() => go(key)}
                  aria-current={active === key ? 'page' : undefined}
                  className={
                    'flex flex-col lg:flex-row items-center gap-1 lg:gap-2 py-3 px-2 lg:px-4 text-xs lg:text-sm font-bold lg:rounded-full ' +
                    (active === key
                      ? 'text-emerald-900 lg:bg-emerald-50'
                      : 'text-slate-500 hover:text-emerald-900')
                  }
                >
                  <Icon className="size-5 lg:hidden" />
                  {title}
                </button>
              ))}
            </nav>
            <div className="flex gap-2 items-center min-w-0">
              {isAdmin && (
                <button className="primary !p-2 text-xs" onClick={() => go('admin')} aria-label="Manage club">
                  <Settings2 className="size-4" />
                  <span className="hidden sm:inline">Manage club</span>
                </button>
              )}
              {user ? (
                <>
                  <button
                    onClick={() => go('member')}
                    className="max-w-28 truncate font-bold text-sm"
                    title="My league"
                  >
                    {name}
                  </button>
                  <button aria-label="Sign out" onClick={() => void signOut()}>
                    <LogOut className="size-4" />
                  </button>
                </>
              ) : (
                <button className="textlink text-xs" onClick={() => void signInWithGoogle()}>
                  Sign in with Google
                </button>
              )}
            </div>
          </div>
        </header>
        <main className="flex flex-col flex-1 min-h-0">
          {authError && (
            <div role="alert" className="p-3 bg-rose-50">
              {authError}{' '}
              {showBrowserFallback && (
                <a href={standaloneUrl} className="textlink" target="_blank" rel="noopener noreferrer">
                  Open in browser
                </a>
              )}{' '}
              <button onClick={clearAuthError}>Dismiss</button>
            </div>
          )}
          {error && (
            <p role="alert" className="p-3">
              Some member details couldn’t load. Refresh to try again.
            </p>
          )}
          <div key={page + ':' + id} className="overflow-y-auto flex-1">
            <div className="mx-auto max-w-6xl px-4 sm:px-6 py-5 sm:py-8 space-y-5 pb-28">
              {section?.children && (
                <nav className="flex flex-wrap gap-2">
                  {section.children.map(([k, label]) => (
                    <button key={k} className={page === k ? 'primary' : 'secondary'} onClick={() => go(k)}>
                      {label}
                    </button>
                  ))}
                </nav>
              )}
              {active === 'home' && <HomePage />}
              {page === 'play' && <EventsPage selected={id} events={events} />}
              {page === 'member' && (
                <div className="mx-auto max-w-xl">
                  <PlayerNight link={id || undefined} />
                </div>
              )}
              {page === 'rounds' && <RoundsPage rounds={rounds} courses={courses} />}
              {page === 'community' && <CommunityFeedPage selected={id} />}
              {page === 'courses' && <CoursesPage courses={courses} events={club.events} selected={id} />}
              {page === 'club' && <NewToDiscGolfPage courses={courses} />}
              {page === 'join' && <JoinClubPage />}
              {page === 'leadership' && <LeadershipPage officers={officers} />}
              {page === 'admin' &&
                (isAdmin ? (
                  <AdminPage
                    key={user?.uid}
                    events={events}
                    rounds={rounds}
                    courses={courses}
                    officers={officers}
                  />
                ) : (
                  <a className="textlink" href={link('home')}>
                    Return home
                  </a>
                ))}
              <PWAInstaller />
            </div>
          </div>
        </main>
      </div>
    </ClubContext.Provider>
  );
}
export default function App() {
  return (
    <AuthProvider>
      {new URLSearchParams(location.search).has('leagueCheckIn') ? <LeagueCheckInPage /> : <Clubhouse />}
    </AuthProvider>
  );
}
