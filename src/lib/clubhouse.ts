import { createContext, useContext, useEffect, useState } from 'react';
import { collection, doc, onSnapshot, query, where, writeBatch, type WriteBatch } from 'firebase/firestore';
import type { Event, Round, FacebookActivityFeed, FacebookPost } from '../types';
import { db } from './firebase';
import { clubDay, nightDate } from './leagueDates';
import { INITIAL_COURSES } from '../data/seedData';

export const courseFor = (id: string) => INITIAL_COURSES.find((c) => c.id === id);
export const localDate = (time: string) =>
  new Date(time).toLocaleString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'America/New_York',
  });
export const link = (page: string, id = '') => '#/' + page + (id ? '/' + encodeURIComponent(id) : '');
export const go = (page: string, id = '') => {
  window.location.hash = link(page, id);
};
export function route() {
  const [, page, id] = location.hash.split('/');
  try {
    return [page || 'home', decodeURIComponent(id || '')];
  } catch {
    return ['home', ''];
  }
}
export const blank = { email: '', membership: '', announcement: '', expires: '', source: '' };
export type ClubInfo = typeof blank;
export type Listing = Pick<Round, 'id' | 'courseId' | 'teeTime' | 'isBeginnerFriendly'> & { spots: number };

export function publicEvent(e: Omit<Event, 'id'>) {
  const { title, category, courseId, layout = '', startDateTime, description, officialUrl = '' } = e;
  return { title, category, courseId, layout, startDateTime, description, officialUrl, isOfficial: true };
}
export async function saveEvent(event: Event) {
  const { id, ...record } = event;
  const batch = writeBatch(db);
  batch.set(doc(db, 'events', id), record);
  batch.set(doc(db, 'calendar', id), publicEvent(record));
  await batch.commit();
}
export async function changeListing(event: Event, publish: boolean, remove = false) {
  const batch = writeBatch(db);
  if (remove) batch.delete(doc(db, 'events', event.id));
  const ref = doc(db, 'calendar', event.id);
  if (publish) batch.set(ref, publicEvent(event));
  else batch.delete(ref);
  await batch.commit();
}
export function listRound(
  batch: WriteBatch,
  id: string,
  r: Pick<Round, 'courseId' | 'teeTime' | 'isBeginnerFriendly'>,
  spots: number,
) {
  batch.set(doc(db, 'openRounds', id), {
    courseId: r.courseId,
    teeTime: r.teeTime,
    isBeginnerFriendly: r.isBeginnerFriendly,
    spots,
  });
}
export function upcoming(events: Event[], today: string) {
  return events
    .filter((e) => !e.isDemo && clubDay(new Date(e.startDateTime)) >= today)
    .sort((a, b) => a.startDateTime.localeCompare(b.startDateTime));
}
export const cleanText = (s: string) =>
  s
    .replace(/@\[(\d+):\d+:([^\]]+)\]/g, '$2')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '$1\n$2')
    .replace(/^#+\s*|\*\*/gm, '')
    .trim();
export const headline = (post: FacebookPost) =>
  cleanText(post.text).split('\n')[0].slice(0, 105) || 'Media shared in the group';
export function suggestedCourse(text: string) {
  return (
    INITIAL_COURSES.find((c) =>
      text.toLowerCase().includes(c.name.toLowerCase().replace(/ park$| putting course$/i, '')),
    )?.id || ''
  );
}
// Only suggest explicit dates. Organizers always choose a time and confirm publication.
export function suggestedDate(text: string, year: number) {
  const named =
    /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(20\d{2}))?\b/i.exec(
      text,
    );
  const numeric = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|20\d{2}))?\b/.exec(text);
  const m = named || numeric;
  if (!m) return '';
  const month = named
    ? 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ').indexOf(m[1].toLowerCase()) + 1
    : Number(m[1]);
  const day = [
    m[3] ? 2000 + (Number(m[3]) % 100) : year,
    String(month).padStart(2, '0'),
    m[2].padStart(2, '0'),
  ].join('-');
  const date = new Date(day + 'T12:00Z');
  return Number.isFinite(+date) && clubDay(date) === day ? day : '';
}
export function usePublicClub(today: string) {
  const [events, setEvents] = useState<Event[]>([]);
  const [listings, setListings] = useState<Listing[]>([]);
  const [info, setInfo] = useState(blank);
  const [hidden, setHidden] = useState<string[] | null>(null);
  const [feed, setFeed] = useState<FacebookActivityFeed>();
  const [failed, setFailed] = useState(false);
  const [version, refresh] = useState(0);
  const [hiddenError, setHiddenError] = useState(false);
  const [calendar, setCalendar] = useState('loading');
  const [infoReady, setReady] = useState(false);
  const [roundsReady, setRoundsReady] = useState(false);
  useEffect(() => {
    const off = [
      onSnapshot(
        query(collection(db, 'calendar'), where('startDateTime', '>=', today)),
        (snap) => {
          setEvents(snap.docs.map((d) => ({ ...d.data(), id: d.id }) as Event));
          setCalendar('ready');
        },
        () => setCalendar('failed'),
      ),
      onSnapshot(
        query(collection(db, 'openRounds'), where('teeTime', '>=', today)),
        (snap) => {
          setListings(snap.docs.map((d) => ({ ...d.data(), id: d.id }) as Listing));
          setRoundsReady(true);
        },
        () => setRoundsReady(false),
      ),
      onSnapshot(
        doc(db, 'clubPublic', 'details'),
        { includeMetadataChanges: true },
        (snap) => {
          setInfo({ ...blank, ...snap.data() });
          setReady(!snap.metadata.fromCache);
        },
        () => setReady(false),
      ),
      onSnapshot(
        collection(db, 'hiddenUpdates'),
        { includeMetadataChanges: true },
        (snap) => {
          if (!snap.metadata.fromCache) {
            setHidden(snap.docs.map((d) => d.id));
            setHiddenError(false);
          }
        },
        () => setHiddenError(true),
      ),
    ];
    return () => off.forEach((fn) => fn());
  }, [today, version]);
  useEffect(() => {
    const ctrl = new AbortController();
    const slow = window.setTimeout(() => setHiddenError(true), 10000);
    setFailed(false);
    fetch(import.meta.env.BASE_URL + 'activity.json', { cache: 'no-store', signal: ctrl.signal })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const data = await r.json();
        if (!Array.isArray(data.posts)) throw Error();
        setFeed(data);
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setFailed(true);
      });
    return () => {
      window.clearTimeout(slow);
      ctrl.abort();
    };
  }, [version]);
  const items = upcoming(events, today);
  const posts = (feed?.posts || []).filter((p) => hidden && !hidden.includes(p.id));
  const announcement = info.expires && info.expires < today ? '' : info.announcement;
  const tonight = items.find((e) => nightDate(e.id) === today);
  return {
    today,
    events: items,
    calendar,
    tonight,
    info,
    infoReady,
    announcement,
    hidden,
    feed,
    posts,
    failed: failed || (!hidden && hiddenError),
    refresh: () => refresh((n) => n + 1),
    roundsReady,
    listings: listings
      .filter((r) => r.spots > 0 && Date.parse(r.teeTime) > Date.now())
      .sort((a, b) => a.teeTime.localeCompare(b.teeTime)),
  };
}
export const ClubContext = createContext<ReturnType<typeof usePublicClub>>(null!);
export const useClub = () => useContext(ClubContext);
