import React, { useState } from 'react';
import { deleteDoc, doc, runTransaction, setDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import {
  cleanText,
  headline,
  link,
  localDate,
  suggestedCourse,
  suggestedDate,
  useClub,
  type ClubInfo,
} from '../lib/clubhouse';
import { INITIAL_COURSES } from '../data/seedData';
import { CreateEventModal } from '../components/CreateEventModal';
import type { FacebookPost, Event } from '../types';

export function FeedStatus() {
  const { feed, hidden, failed, refresh } = useClub();
  if (failed || !feed || hidden === null)
    return (
      <p role="status" className="my-3 text-sm">
        {failed ? 'Updates unavailable. ' : 'Checking group updates… '}
        {failed && (
          <button className="textlink" onClick={refresh}>
            Try again
          </button>
        )}
      </p>
    );
  return (
    <p className="mt-1 mb-3 text-xs text-slate-500">
      From the Facebook group · Updated {localDate(feed.updated_at)}
    </p>
  );
}
function PostText({ text }: { text: string }) {
  return (
    <p className="whitespace-pre-line text-[15px] leading-relaxed text-slate-700">
      {text.split(/(https?:\/\/[^\s]+)/gi).map((s, i) =>
        i % 2 ? (
          <a className="textlink underline" href={s} target="_blank" rel="noreferrer" key={i}>
            {s}
          </a>
        ) : (
          s
        ),
      )}
    </p>
  );
}
export function Post({
  post,
  compact = false,
  full = false,
}: {
  post: FacebookPost;
  compact?: boolean;
  full?: boolean;
}) {
  const { isAdmin } = useAuth();
  const [expanded, setExpanded] = useState(full);
  const [copy, setCopy] = useState('');
  const url = link('community', post.id);
  const text = cleanText(post.text),
    long = text.length > 340 || text.split('\n').length > 6;
  return (
    <article className="border-t border-slate-200 py-4 space-y-2">
      <p className="text-xs text-slate-500 font-semibold">
        {localDate(post.created_at)}
        {!compact && ' · Community post'}
      </p>
      {compact ? (
        <a className="block text-[15px] leading-snug font-semibold hover:underline break-words" href={url}>
          {headline(post)}
          {text.split('\n')[0].length > 105 ? '…' : ''}
        </a>
      ) : (
        <>
          {text ? (
            <>
              <div className={long && !expanded ? 'line-clamp-5' : ''}>
                <PostText text={text} />
              </div>
              {long && !full && (
                <button className="textlink text-sm" onClick={() => setExpanded(!expanded)}>
                  {expanded ? 'Show less' : 'Read more'}
                </button>
              )}
            </>
          ) : (
            <p className="text-slate-600">
              This post has no text. See the club calendar for confirmed event details.
            </p>
          )}
          <div className="flex gap-4 flex-wrap items-center text-sm">
            <a className="textlink" href={url}>
              Post link
            </a>
            <button
              className="textlink"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(new URL(url, location.href).href);
                  setCopy('Link copied');
                } catch {
                  location.hash = url;
                  setCopy('Copy the address above');
                }
              }}
            >
              {copy || 'Copy link'}
            </button>
            {/^https:\/\/(www\.)?facebook\.com\//i.test(post.url) && (
              <a href={post.url} target="_blank" rel="noreferrer" className="text-slate-500">
                Original on Facebook ↗
              </a>
            )}
          </div>
          {isAdmin && <PostActions post={post} />}
        </>
      )}
    </article>
  );
}

function PostActions({ post }: { post: FacebookPost }) {
  const { hidden, info, infoReady } = useClub();
  const [event, setEvent] = useState<Partial<Event>>();
  const [pin, setPin] = useState(false);
  const [notice, setNotice] = useState('');
  const hiddenNow = hidden?.includes(post.id);
  const text = cleanText(post.text);
  async function toggle() {
    if (
      !hiddenNow &&
      !confirm(
        'Hide this post on the club site? The original Facebook post and public feed file will remain unchanged.',
      )
    )
      return;
    try {
      const ref = doc(db, 'hiddenUpdates', post.id);
      if (hiddenNow) await deleteDoc(ref);
      else await setDoc(ref, { hidden: true });
    } catch {
      setNotice('Couldn’t update the post. Please try again.');
    }
  }
  function start(alert = false) {
    setEvent({
      title: headline(post),
      courseId: suggestedCourse(text),
      category: alert ? 'Closure' : /workday/i.test(text) ? 'Workday' : 'League',
      startDateTime: suggestedDate(text, Number(post.created_at.slice(0, 4))),
      description: text.slice(0, 2000),
      officialUrl: text.match(/https:\/\/[^\s)]+/i)?.[0] || '',
    });
  }
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2 text-sm">
        {!hiddenNow && (
          <>
            <button className="secondary" disabled={!infoReady} onClick={() => setPin(!pin)}>
              Feature on homepage
            </button>
            <button className="secondary" onClick={() => start()}>
              Add to calendar
            </button>
            <button className="secondary" onClick={() => start(true)}>
              Course alert
            </button>
          </>
        )}
        {info.source === post.id ? (
          <p>Clear the announcement in Manage club before hiding this post.</p>
        ) : (
          <button className="textlink" onClick={toggle}>
            {hiddenNow ? 'Restore post' : 'Hide post'}
          </button>
        )}
      </div>
      {notice && <p role="status">{notice}</p>}
      {pin && (
        <ClubEditor
          post={post}
          onDone={() => {
            setPin(false);
            setNotice('Announcement published.');
          }}
        />
      )}
      {event && (
        <CreateEventModal
          courses={INITIAL_COURSES}
          initial={event}
          isOpen
          onClose={() => setEvent(undefined)}
          onSuccess={() => setNotice('Added to the public calendar.')}
        />
      )}
    </div>
  );
}

export function ClubEditor({ post, onDone }: { post?: FacebookPost; onDone?: () => void }) {
  const { info, infoReady, today } = useClub();
  const [base, setBase] = useState(info);
  const [form, setForm] = useState<ClubInfo>(() =>
    post ? { ...info, announcement: cleanText(post.text).slice(0, 600), source: post.id, expires: '' } : info,
  );
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const edit = (fields: Partial<ClubInfo>) => {
    setForm({ ...form, ...fields });
    setStatus('');
  };
  async function publish(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !infoReady) return;
    const next = {
      ...form,
      email: form.email.trim(),
      membership: form.membership.trim(),
      announcement: form.announcement.trim(),
    };
    if (!next.announcement) {
      next.source = '';
      next.expires = '';
    }
    if (next.expires && next.expires < today) {
      setStatus('Choose a future date or clear the announcement.');
      return;
    }
    setBusy(true);
    try {
      const ok = await runTransaction(db, async (tx) => {
        const ref = doc(db, 'clubPublic', 'details');
        const now = (await tx.get(ref)).data();
        if (Object.entries(base).some(([k, v]) => (now?.[k] ?? '') !== v)) return false;
        tx.set(ref, next);
        return true;
      });
      if (!ok) {
        setStatus('Someone else made changes. Reopen this editor to get the latest version.');
        return;
      }
      setBase(next);
      setForm(next);
      setStatus('Club information published.');
      onDone?.();
    } catch {
      setStatus('Couldn’t publish. Check your email address and connection.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="panel space-y-4" onSubmit={publish}>
      <h2 className="title">{post ? 'Feature this update' : 'Club information'}</h2>
      <p className="text-sm">
        These details are public.{' '}
        {post
          ? 'Review the text and remove personal details. This replaces any current announcement.'
          : 'Use a club-approved email address.'}
      </p>
      {!post && (
        <>
          <label className="block font-bold">
            Club email
            <input
              className="entry"
              type="email"
              maxLength={254}
              value={form.email}
              onChange={(e) => edit({ email: e.target.value })}
            />
          </label>
          <label className="block font-bold">
            Dues, payment and tag pickup
            <textarea
              className="entry"
              rows={4}
              maxLength={900}
              value={form.membership}
              onChange={(e) => edit({ membership: e.target.value })}
            />
          </label>
        </>
      )}
      <label className="block font-bold">
        Homepage announcement
        <textarea
          rows={4}
          className="entry"
          maxLength={600}
          required={!!post}
          value={form.announcement}
          onChange={(e) => edit({ announcement: e.target.value, source: post?.id || '' })}
        />
      </label>
      <label className="block font-bold">
        Show through (optional)
        <input
          className="entry"
          type="date"
          value={form.expires}
          onChange={(e) => edit({ expires: e.target.value })}
        />
      </label>
      <div className="flex gap-2 flex-wrap">
        <button disabled={busy || !infoReady} className="primary">
          {post ? 'Publish announcement' : 'Publish changes'}
        </button>
        {!post && form.announcement && (
          <button
            className="secondary"
            type="button"
            onClick={() => edit({ announcement: '', source: '', expires: '' })}
          >
            Clear announcement
          </button>
        )}
      </div>
      <p role="status">{status}</p>
    </form>
  );
}

export function CommunityFeedPage({ selected }: { selected: string }) {
  const { isAdmin } = useAuth();
  const { posts, feed, hidden, refresh, announcement } = useClub();
  const [search, setSearch] = useState('');
  const [showHidden, setShowHidden] = useState(false);
  const source = showHidden && isAdmin ? (feed?.posts || []).filter((p) => hidden?.includes(p.id)) : posts;
  const shown = source.filter((p) =>
    selected ? p.id === selected : p.text.toLowerCase().includes(search.trim().toLowerCase()),
  );
  return (
    <section className="panel max-w-3xl mx-auto">
      <div className="flex justify-between gap-3 flex-wrap items-center">
        <h1 className="title">Community updates</h1>
        {selected ? (
          <a href="#/community" className="textlink">
            All posts →
          </a>
        ) : (
          <button className="secondary" onClick={refresh}>
            Reload posts
          </button>
        )}
      </div>
      <FeedStatus />
      {!selected && (
        <>
          {announcement && (
            <div className="my-4 rounded-xl bg-amber-50 p-4">
              <strong>Club announcement</strong>
              <p className="whitespace-pre-line">{announcement}</p>
            </div>
          )}
          <p className="mb-4 text-sm text-slate-600">
            Read recent group posts here without Facebook. Updates are checked about every six hours.{' '}
            <a className="textlink" href="#/play">
              Check the club calendar
            </a>{' '}
            for confirmed plans.
          </p>
          <input
            type="search"
            aria-label="Search posts"
            placeholder="Search posts, courses or leagues"
            value={search}
            className="entry"
            onChange={(e) => setSearch(e.target.value)}
          />
          {isAdmin && (
            <button className="textlink my-2" onClick={() => setShowHidden(!showHidden)}>
              {showHidden ? 'Show public posts' : 'Review hidden posts'}
            </button>
          )}
          {feed && hidden && (
            <p className="text-sm py-3">
              {shown.length} {showHidden ? 'hidden' : 'recent'} posts
            </p>
          )}
        </>
      )}
      {shown.map((post) => (
        <Post key={post.id} post={post} full={!!selected} />
      ))}
      {!shown.length && feed && hidden && (
        <p>{selected ? 'This update is no longer in the feed.' : 'No matching posts.'}</p>
      )}
    </section>
  );
}
