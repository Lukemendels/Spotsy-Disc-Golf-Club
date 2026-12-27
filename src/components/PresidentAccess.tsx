import React, { useEffect, useState } from 'react';
import { doc, onSnapshot, runTransaction } from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { db, MAINTAINER_EMAIL } from '../lib/firebase';

export function PresidentAccess() {
  const { isMaintainer } = useAuth();
  const [current, setCurrent] = useState<string | undefined>();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isMaintainer) return;
    return onSnapshot(
      doc(db, 'clubLeadership', 'president'),
      { includeMetadataChanges: true },
      (snap) => {
        if (snap.metadata.fromCache || snap.metadata.hasPendingWrites) return;
        setCurrent(snap.data()?.email || '');
      },
      () => {
        setCurrent(undefined);
        setError('Couldn’t load president access. Refresh before making changes.');
      },
    );
  }, [isMaintainer]);

  if (!isMaintainer) return null;
  const address = email.trim().toLowerCase();
  async function change(next: string) {
    if (!isMaintainer || busy || current === undefined || next === current) return;
    if (next === MAINTAINER_EMAIL) {
      setError('Your account already has club access.');
      return;
    }
    const action = next
      ? 'Give ' + next + ' control of club operations, including signups and newsletter contacts?'
      : 'Remove club president access from ' + current + '?';
    if (!window.confirm(action + (current && next ? ' This replaces ' + current + '.' : ''))) return;
    setBusy(true);
    setError('');
    try {
      await runTransaction(db, async (tx) => {
        const ref = doc(db, 'clubLeadership', 'president');
        const saved = await tx.get(ref);
        if ((saved.data()?.email || '') !== current) throw new Error('Assignment changed');
        if (next) tx.set(ref, { email: next });
        else tx.delete(ref);
      });
      setEmail('');
    } catch {
      setError('Couldn’t update access. Refresh and check the current president before trying again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-800">
      <h2 className="text-lg font-bold">Club president</h2>
      <p>
        The president can run league night, manage events, moderate rounds and view signup and newsletter contacts.
        Only you can change this assignment.
      </p>
      {error && (
        <p role="alert" className="text-rose-800">
          {error}
        </p>
      )}
      {current !== undefined && (
        <>
          <div className="flex flex-wrap items-center gap-4 rounded-lg bg-slate-50 p-3">
            <p role="status" className="font-bold break-all">
              {current || 'No president assigned'}
            </p>
            {current && (
              <button
                disabled={busy}
                onClick={() => void change('')}
                className="font-semibold text-rose-800 underline"
              >
                Remove access
              </button>
            )}
          </div>
          <form
            className="max-w-md space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              void change(address);
            }}
          >
            <label className="block font-semibold">
              {current ? 'New president’s Google email' : 'President’s Google email'}
              <input
                type="email"
                required
                autoComplete="off"
                autoCapitalize="none"
                maxLength={320}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 block w-full rounded-lg border border-slate-300 p-3 font-normal"
              />
            </label>
            <p>They must sign in with this Google account. No invitation will be sent.</p>
            <button
              disabled={busy || !address || current === address}
              className="rounded-lg bg-green-700 px-4 py-3 font-bold text-white disabled:opacity-50"
            >
              {busy ? 'Saving…' : current ? 'Replace president' : 'Give president access'}
            </button>
          </form>
        </>
      )}
    </section>
  );
}
