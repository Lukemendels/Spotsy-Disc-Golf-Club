import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { actionMessage } from '../lib/firebase';
import React, { useEffect, useState } from 'react';
import { playerLabel } from '../lib/playerLabel';
import { useAuth } from '../context/AuthContext';
import { checkInFormValues } from '../lib/memberDemo';
import {
  DEMO_DIVISIONS,
  checkInFirestoreMember,
  createFirestoreGuestMember,
  defaultLeagueState,
  requestFirestoreGuestClaim,
  reviewFirestoreClaim,
  saveFirestoreMemberProfile,
  subscribeLeagueData,
  type FirestoreLeagueSnapshot,
} from '../lib/leagueFirestore';

export function MemberLeagueDemo({
  eventId,
  staff = false,
  snapshot: sharedSnapshot,
}: {
  eventId: string;
  staff?: boolean;
  snapshot?: FirestoreLeagueSnapshot | null;
}) {
  const {
    user,
    userProfile,
    isAdmin,
    authError,
    loading,
    signInWithGoogle,
    ensureUserProfile,
    signOut,
    showBrowserFallback,
    standaloneUrl,
  } = useAuth();
  const [localSnapshot, setLocalSnapshot] = useState<FirestoreLeagueSnapshot | null>(null);
  const shared = sharedSnapshot !== undefined;
  const snapshot = shared ? sharedSnapshot : localSnapshot;

  const editingProfile = React.useRef(false);
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [pdga, setPdga] = useState('');
  const [division, setDivision] = useState('MA4');
  const [tag, setTag] = useState('');
  const [stafford, setStafford] = useState('');
  const [ace, setAce] = useState(false);
  const [selection, setSelection] = useState('');
  const [notice, setNotice] = useState('');
  const [syncError, setSyncError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [checkingIn, setCheckingIn] = useState(false);

  useEffect(() => {
    editingProfile.current = false;
    setSelection('');
    setSyncError(false);
    setNotice('');
    if (shared || !user) {
      setLocalSnapshot(null);
      return;
    }
    return subscribeLeagueData({
      uid: user.uid,
      isAdmin,
      eventId,
      onChange: setLocalSnapshot,
      onError: () => setSyncError(true),
    });
  }, [shared, user, isAdmin, eventId]);

  const rawMembers = snapshot?.rawMembers || [];
  const guestDirectory = snapshot?.guestDirectory || [];
  const rawMappings = snapshot?.rawMappings || [];
  const rawAttendance = snapshot?.rawAttendance || [];
  const rawPayments = snapshot?.rawPayments || [];
  const rawClaims = snapshot?.rawClaims || [];
  const leagueState = snapshot?.leagueState || defaultLeagueState(eventId);
  const leagueStateExists = Boolean(snapshot?.leagueStateExists);
  const hasResults = leagueState.hasResults;
  const memberCheckInBlocked = !leagueStateExists || leagueState.locked || hasResults;

  const myMember = user ? rawMembers.find((m) => m.authUid === user.uid) : undefined;
  const selectedId = staff ? selection : myMember?.id;
  const selectedMember = rawMembers.find((m) => m.id === selectedId);
  const selectedAttendance = rawAttendance.find((a) => a.memberId === selectedId && a.eventId === eventId);

  useEffect(() => {
    if (staff || editingProfile.current) return;
    setName(myMember?.name || userProfile?.displayName || user?.displayName || '');
    setPdga(myMember?.pdga || '');
    const activeHandle = rawMappings.filter((m) => m.memberId === myMember?.id && m.active).at(-1)?.username;
    setUsername(activeHandle || myMember?.udiscUsername || '');
  }, [
    staff,
    myMember?.id,
    myMember?.name,
    myMember?.pdga,
    myMember?.udiscUsername,
    userProfile?.displayName,
    user?.displayName,
  ]);

  useEffect(() => {
    if (!snapshot) return;
    const values = checkInFormValues(snapshot.state, selectedId, eventId);
    setDivision(values.division);
    setTag(values.tag);
    setStafford(values.stafford);
    setAce(values.ace);
  }, [
    selectedId,
    selectedAttendance?.id,
    selectedAttendance?.division,
    selectedAttendance?.spotsyTag,
    selectedAttendance?.staffordTag,
    selectedAttendance?.aceRequested,
  ]);

  function selectMember(id: string) {
    setSelection(id);
    if (snapshot) {
      const values = checkInFormValues(snapshot.state, id, eventId);
      setDivision(values.division);
      setTag(values.tag);
      setStafford(values.stafford);
      setAce(values.ace);
    }
    setNotice('');
  }

  async function act(fn: () => Promise<void>) {
    setNotice('');
    setBusy(true);
    try {
      await fn();
    } catch (error) {
      setNotice(actionMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function submitCheckIn() {
    if (!user) throw new Error('Sign in with Google first.');
    if (!selectedMember)
      throw new Error(staff ? 'Select a member or create a guest first.' : 'Save your member profile first.');
    const parseTag = (s: string) => {
      const trimmed = s.trim();
      if (!trimmed) return undefined;
      if (!/^\d+$/.test(trimmed) || Number(trimmed) < 1 || Number(trimmed) > 9999) {
        throw new Error('Tags must be whole numbers between 1 and 9999');
      }
      return Number(trimmed);
    };
    const fields = { division, spotsyTag: parseTag(tag), staffordTag: parseTag(stafford), aceRequested: ace };
    setCheckingIn(true);
    try {
      await checkInFirestoreMember({
        eventId,
        member: selectedMember,
        existingAttendance: selectedAttendance,
        leagueState,
        leagueStateExists,
        hasResults,
        isAdmin,
        fields,
      });
    } finally {
      setCheckingIn(false);
    }
    setNotice(staff ? selectedMember.name + ' is checked in.' : '');
  }

  if (staff && !isAdmin) return null;

  if (syncError) return <p role="alert">Can’t load check-in. Refresh or ask at the table.</p>;
  if (loading || (user && !snapshot)) return <p role="status">Loading league night…</p>;

  const paid = rawPayments.some((p) => p.attendanceId === selectedAttendance?.id && p.aceConfirmed);
  const pending = rawClaims.some((c) => c.authId === user?.uid && c.status === 'pending');
  const next = hasResults
    ? 'Scores are in. Check with the organizer for tag handoffs.'
    : leagueState.published
      ? 'Cards are ready. Listen for your name and starting hole.'
      : leagueState.locked
        ? 'Check-in is closed. Listen for your card assignment.'
        : 'Meet at the check-in table for the 6:00 PM start.';

  const fieldClass = 'w-full rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-900';
  const buttonClass =
    'rounded-lg bg-green-700 hover:bg-green-600 disabled:opacity-40 px-4 py-3 text-sm font-bold text-white transition';

  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 text-slate-800 shadow-sm">
      <h2 className="text-xl font-extrabold">
        {staff
          ? 'Check in at the table'
          : checkingIn
            ? 'Saving check-in…'
            : selectedAttendance
              ? 'You’re checked in'
              : 'League check-in'}
      </h2>
      {!staff && !checkingIn && selectedAttendance && (
        <div
          role="status"
          className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 space-y-2 text-emerald-950"
        >
          <p className="text-lg font-bold">
            {selectedMember?.name} · {selectedAttendance.division}
          </p>
          {!!selectedAttendance.spotsyTag && <p>Spotsy #{selectedAttendance.spotsyTag}</p>}
          {!!selectedAttendance.staffordTag && <p>Stafford #{selectedAttendance.staffordTag}</p>}
          {paid ? (
            <p className="font-semibold">Ace pot paid</p>
          ) : selectedAttendance.aceRequested ? (
            <p className="font-semibold text-amber-900">
              Ace pot requested. Pay at the table to confirm your entry.
            </p>
          ) : null}
          <MyNight
            key={selectedAttendance.id}
            id={selectedAttendance.id}
            scores={hasResults && !leagueState.resultsReviewRequired}
            cards={leagueState.published}
            fallback={leagueState.resultsReviewRequired ? 'Scores are under review.' : next}
          />
        </div>
      )}

      {!staff && !user && (
        <div className="space-y-3 rounded-xl bg-slate-50 border border-slate-200 p-4">
          <p className="text-sm text-slate-700">
            Sign in to choose your division and enter your bag tags. No Google account? Check in at the table.
          </p>
          {authError && (
            <p role="alert" className="text-sm text-rose-800">
              {authError}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <button className={buttonClass} onClick={() => void signInWithGoogle()}>
              Sign in with Google
            </button>
            {showBrowserFallback && (
              <a
                href={standaloneUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm font-bold text-green-800 underline"
              >
                Open in Browser to Sign In
              </a>
            )}
          </div>
        </div>
      )}

      {!staff && user && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <p>
              Signed in as <strong>{userProfile?.displayName || user.displayName || user.email}</strong>
            </p>
            <button className="text-xs underline text-slate-600" onClick={() => void signOut()}>
              Sign out
            </button>
          </div>

          <details open={!myMember?.profileComplete} className="rounded-lg bg-slate-50 p-3">
            <summary className="cursor-pointer text-sm font-bold text-green-800">
              {myMember?.profileComplete ? 'Edit profile' : 'How should we list you on the card?'}
            </summary>
            <form
              onInput={() => {
                editingProfile.current = true;
              }}
              className="mt-3 grid gap-3 sm:grid-cols-3"
              onSubmit={(e) => {
                e.preventDefault();
                void act(async () => {
                  await saveFirestoreMemberProfile(user, myMember, rawMappings, { name, username, pdga });
                  editingProfile.current = false;
                  setNotice('Profile saved.');
                });
              }}
            >
              <label className="text-sm">
                Display name
                <input
                  required
                  maxLength={100}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className={fieldClass}
                />
              </label>
              <label className="text-sm">
                UDisc username (optional)
                <input
                  maxLength={100}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className={fieldClass}
                />
              </label>
              <label className="text-sm">
                PDGA number (optional)
                <input
                  inputMode="numeric"
                  maxLength={10}
                  value={pdga}
                  onChange={(e) => setPdga(e.target.value)}
                  className={fieldClass}
                />
              </label>
              <button disabled={busy} className={buttonClass}>
                Save profile
              </button>
            </form>
          </details>
        </>
      )}

      {staff && !memberCheckInBlocked && (
        <div className="space-y-3">
          <label className="block text-sm">
            Find a player
            <select value={selection} onChange={(e) => selectMember(e.target.value)} className={fieldClass}>
              <option value="">Choose a player</option>
              {rawMembers.map((m) => (
                <option key={m.id} value={m.id}>
                  {playerLabel(rawMembers, m.id)} {m.guest ? '(guest)' : ''}
                </option>
              ))}
            </select>
          </label>
          <form
            className="grid gap-3 sm:grid-cols-3"
            onSubmit={(e) => {
              e.preventDefault();
              void act(async () => {
                const id = await createFirestoreGuestMember(rawMappings, { name, username, pdga });
                selectMember(id);
                setName('');
                setUsername('');
                setPdga('');
                setNotice('Choose a division to finish check-in.');
              });
            }}
          >
            <label className="text-sm">
              Guest name
              <input
                required
                maxLength={100}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={fieldClass}
              />
            </label>
            <label className="text-sm">
              UDisc username (optional)
              <input
                maxLength={100}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className={fieldClass}
              />
            </label>
            <label className="text-sm">
              PDGA (optional)
              <input
                inputMode="numeric"
                maxLength={10}
                value={pdga}
                onChange={(e) => setPdga(e.target.value)}
                className={fieldClass}
              />
            </label>
            <button disabled={busy} className={buttonClass}>
              Add guest
            </button>
          </form>
        </div>
      )}

      {user && !staff && !selectedAttendance && memberCheckInBlocked && (
        <p role="status" className="text-sm font-semibold text-amber-900">
          {!leagueStateExists
            ? 'Check-in hasn’t opened yet. Keep this page open.'
            : 'Check-in is closed. Please see the organizer.'}
        </p>
      )}
      {user &&
        (staff ? !!selectedMember : myMember?.profileComplete) &&
        !memberCheckInBlocked &&
        (staff || !pending) && (
          <details open={staff || !selectedAttendance}>
            <summary className="font-bold text-green-800 cursor-pointer mb-3">
              {staff ? selectedMember?.name : selectedAttendance ? 'Edit check-in' : 'Your round'}
            </summary>
            <form
              className="grid gap-3 sm:grid-cols-3"
              onSubmit={(e) => {
                e.preventDefault();
                void act(submitCheckIn);
              }}
            >
              <label className="text-sm">
                Division
                <select
                  aria-label="Division"
                  value={division}
                  onChange={(e) => setDivision(e.target.value)}
                  className={fieldClass}
                >
                  {DEMO_DIVISIONS.map((d) => (
                    <option key={d}>{d}</option>
                  ))}
                </select>
              </label>
              <label className="text-sm">
                Spotsy tag (optional)
                <input
                  inputMode="numeric"
                  value={tag}
                  onChange={(e) => setTag(e.target.value)}
                  className={fieldClass}
                />
              </label>
              <label className="text-sm">
                Stafford tag (optional)
                <input
                  inputMode="numeric"
                  value={stafford}
                  onChange={(e) => setStafford(e.target.value)}
                  className={fieldClass}
                />
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={ace} onChange={(e) => setAce(e.target.checked)} />
                Request ace-pot entry
              </label>
              <button disabled={busy} className={buttonClass}>
                {busy ? 'Saving…' : selectedAttendance ? 'Save changes' : 'Check in for league'}
              </button>
            </form>
          </details>
        )}

      {!staff &&
        user &&
        !isAdmin &&
        !selectedAttendance &&
        (pending ? (
          <p role="status">The organizer is reviewing your request. Please wait before checking in again.</p>
        ) : (
          guestDirectory.length > 0 && (
            <details className="space-y-2 border-t pt-4">
              <summary className="text-sm font-bold cursor-pointer">Already checked in at the table?</summary>
              <p className="text-sm">
                Choose your name. If more than one matches, ask the organizer for help.
              </p>
              <select
                aria-label="Guest name"
                value={selection}
                onChange={(e) => setSelection(e.target.value)}
                className={fieldClass}
              >
                <option value="">Choose your name</option>
                {guestDirectory.map((g) => (
                  <option
                    key={g.id}
                    value={g.id}
                    disabled={guestDirectory.filter((x) => x.name === g.name).length > 1}
                  >
                    {g.name}
                  </option>
                ))}
              </select>
              <button
                disabled={busy || !selection}
                className={buttonClass}
                onClick={() =>
                  void act(async () => {
                    const profile =
                      userProfile?.uid === user.uid ? userProfile : await ensureUserProfile(user);
                    await requestFirestoreGuestClaim(user, profile.displayName, selection, rawClaims);
                  })
                }
              >
                Ask to link my check-in
              </button>
            </details>
          )
        ))}

      {staff && rawClaims.some((c) => c.status === 'pending') && (
        <div className="space-y-2">
          <h3 className="font-bold">Requests to link a guest</h3>
          {rawClaims
            .filter((c) => c.status === 'pending')
            .map((c) => (
              <div key={c.id} className="rounded-lg bg-amber-50 p-3 text-sm">
                <p>
                  {c.requesterName} wants to link to {playerLabel(rawMembers, c.memberId)}.
                </p>
                <p className="text-xs">Check with the player in person before linking.</p>
                <button
                  disabled={busy}
                  className="p-2 font-bold underline"
                  onClick={() =>
                    void act(async () => {
                      await reviewFirestoreClaim({
                        claim: c,
                        action: 'approved',
                        rawMembers,
                        rawAttendance,
                        rawPayments,
                        rawMappings,
                      });
                      setNotice('Player linked.');
                    })
                  }
                >
                  Link player
                </button>
                <button
                  disabled={busy}
                  className="p-2 underline"
                  onClick={() =>
                    void act(async () => {
                      await reviewFirestoreClaim({
                        claim: c,
                        action: 'rejected',
                        rawMembers,
                        rawAttendance,
                        rawPayments,
                        rawMappings,
                      });
                      setNotice('Request declined.');
                    })
                  }
                >
                  Decline
                </button>
              </div>
            ))}
        </div>
      )}

      {notice && (
        <p role="status" className="rounded-lg bg-blue-50 p-3 text-sm text-blue-900">
          {notice}
        </p>
      )}
    </section>
  );
}

function MyNight({
  id,
  scores,
  cards,
  fallback,
}: {
  id: string;
  scores: boolean;
  cards: boolean;
  fallback: string;
}) {
  const [card, setCard] = useState<{ hole: number; group: string }>();
  const [result, setResult] = useState<{ label: string; spotsy: number; stafford: number }>();
  useEffect(() => {
    setCard(undefined);
    if (cards && !scores)
      return onSnapshot(
        doc(db, 'myCards', id),
        { includeMetadataChanges: true },
        (s) => {
          if (!s.metadata.fromCache) setCard(s.data() as typeof card);
        },
        () => setCard(undefined),
      );
  }, [id, cards, scores]);
  useEffect(() => {
    setResult(undefined);
    if (scores)
      return onSnapshot(
        doc(db, 'myScores', id),
        { includeMetadataChanges: true },
        (s) => {
          if (!s.metadata.fromCache) setResult(s.data() as typeof result);
        },
        () => setResult(undefined),
      );
  }, [id, scores]);
  if (scores && result)
    return (
      <div className="mt-3 border-t border-green-200 pt-3">
        <h3 className="text-xl font-extrabold">Your score · {result.label}</h3>
        {!!(result.spotsy || result.stafford) && (
          <>
            <p className="mt-2 text-sm font-bold">Suggested tag pickup</p>
            <p>
              {[
                result.spotsy && 'Spotsy #' + result.spotsy,
                result.stafford && 'Stafford #' + result.stafford,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
            <p className="text-sm">Confirm your tags with the organizer at the table.</p>
          </>
        )}
      </div>
    );
  if (cards && !scores && card)
    return (
      <div className="border-t border-green-200 pt-3">
        <p className="text-sm">Cards are ready</p>
        <h3 className="text-2xl font-black">Start on hole {card.hole}</h3>
        <p className="text-sm break-words">{card.group}</p>
      </div>
    );
  return <p className="text-sm">{fallback}</p>;
}
