import React, { useState } from 'react';
import type { Course } from '../types';
import { type Photo, preparePhoto, savePhoto, useCoursePhotos } from '../lib/coursePhotos';

const field = 'block mt-1 w-full rounded-xl border border-slate-300 p-3 text-base font-normal';
const action = 'rounded-xl px-4 py-3 text-sm font-bold disabled:opacity-50';

export function CoursePhotos({ courses }: { courses: Course[] }) {
  const { photos, status } = useCoursePhotos(courses);
  const [id, setId] = useState(courses[0]?.id);
  const course = courses.find((c) => c.id === id);
  const [busy, setBusy] = useState(false);
  if (!course) return null;
  return (
    <section className="max-w-2xl space-y-5 rounded-2xl bg-white border border-slate-200 p-4 sm:p-6 text-slate-900">
      <div>
        <h2 className="text-xl font-extrabold">Course photos</h2>
        <p className="mt-1 text-sm text-slate-600">
          Choose one featured photo for each course. Anyone visiting Courses can see it.
        </p>
      </div>
      <label className="block text-sm font-bold">
        Course
        <select className={field} disabled={busy} value={id} onChange={(e) => setId(e.target.value)}>
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
              {photos[c.id] ? ' ✓' : ''}
            </option>
          ))}
        </select>
      </label>
      {status === 'unavailable' ? (
        <p role="alert">Photos are unavailable right now. Please try again later.</p>
      ) : (
        <PhotoEditor
          key={id}
          course={course}
          current={photos[id]}
          ready={status === 'ready'}
          busy={busy}
          setBusy={setBusy}
        />
      )}
    </section>
  );
}

function PhotoEditor({
  course,
  current,
  ready,
  busy,
  setBusy,
}: {
  course: Course;
  current?: Photo;
  ready: boolean;
  busy: boolean;
  setBusy: (busy: boolean) => void;
}) {
  const [draft, setDraft] = useState<{ expected?: Photo; photo: Photo } | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const shown = draft?.photo ?? current;
  async function choose(file: File) {
    setBusy(true);
    setMessage('Preparing preview…');
    setError('');
    try {
      const jpeg = await preparePhoto(file);
      setDraft({ expected: current, photo: { jpeg, description: '', credit: '' } });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Try another photo.');
    } finally {
      setMessage('');
      setBusy(false);
    }
  }
  async function publish() {
    if (!draft && !window.confirm('Remove the featured photo for ' + course.name + '?')) return;
    setBusy(true);
    setMessage(draft ? 'Publishing…' : 'Removing…');
    setError('');
    try {
      const next = draft
        ? { ...draft.photo, description: draft.photo.description.trim(), credit: draft.photo.credit.trim() }
        : null;
      const saved = await savePhoto(course.id, draft ? draft.expected : current, next);
      if (saved) {
        setDraft(null);
        setMessage(course.name + (draft ? ' photo published.' : ' photo removed.'));
      } else {
        setDraft(null);
        setMessage('');
        setError('Someone else changed this photo. Check the latest photo and try again.');
      }
    } catch {
      setMessage('');
      setError('Couldn’t save this change. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-4">
      {shown ? (
        <figure>
          <figcaption className="mb-2 text-sm font-semibold">
            {draft ? 'Preview for ' : 'Featured photo for '}
            {course.name}
          </figcaption>
          <img
            className="w-full aspect-video rounded-xl"
            alt={shown.description || course.name}
            src={'data:image/jpeg;base64,' + shown.jpeg}
          />
          {!draft && shown.credit && (
            <p className="mt-1 break-words text-xs text-slate-600">Photo by {shown.credit}</p>
          )}
        </figure>
      ) : (
        ready && <p className="text-sm">No featured photo yet.</p>
      )}
      <div>
        <label className="block text-sm font-bold">
          {draft ? 'Choose a different photo' : current ? 'Replace photo' : 'Choose photo'}
          <input
            className="block mt-2 w-full text-sm file:mr-3 file:rounded-xl file:bg-green-50 file:font-bold file:text-green-900 file:px-4 file:py-3 file:border-0"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={busy || !ready}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) void choose(file);
            }}
          />
        </label>
        <p className="mt-2 text-xs text-slate-600">
          JPG, PNG or WebP up to 15 MB. Landscape photos work best. Only share photos you have permission to
          use.
        </p>
      </div>
      {draft && (
        <>
          <label className="block text-sm font-bold">
            Photo description (optional)
            <input
              className={field}
              placeholder="Describe the view for screen readers"
              maxLength={160}
              disabled={busy}
              value={draft.photo.description}
              onChange={(e) => setDraft({ ...draft, photo: { ...draft.photo, description: e.target.value } })}
            />
          </label>
          <label className="block text-sm font-bold">
            Photographer (optional)
            <input
              className={field}
              placeholder="Name for the photo credit"
              maxLength={80}
              disabled={busy}
              value={draft.photo.credit}
              onChange={(e) => setDraft({ ...draft, photo: { ...draft.photo, credit: e.target.value } })}
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              className={action + ' bg-green-800 text-white'}
              disabled={busy || !ready}
              onClick={publish}
            >
              Publish photo
            </button>
            <button
              className={action + ' bg-slate-100'}
              disabled={busy}
              onClick={() => {
                setDraft(null);
                setError('');
                setMessage('');
              }}
            >
              Cancel
            </button>
          </div>
        </>
      )}
      {!draft && current && (
        <button className={action + ' text-red-800 bg-red-50'} disabled={busy || !ready} onClick={publish}>
          Remove photo
        </button>
      )}
      <p role="status" className="text-sm font-semibold text-green-800">
        {message || (!ready && 'Connecting to course photos…')}
      </p>
      {error && (
        <p role="alert" className="text-sm text-red-800">
          {error}
        </p>
      )}
    </div>
  );
}
