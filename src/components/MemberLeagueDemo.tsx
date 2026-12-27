import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { DEMO_EVENT_ID, checkInFormValues } from '../lib/memberDemo';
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
  staff = false,
  snapshot: sharedSnapshot,
}: {
  staff?: boolean;
  snapshot?: FirestoreLeagueSnapshot | null;
}) {
  const { user, userProfile, isAdmin, signInWithGoogle, ensureUserProfile, signOut, showBrowserFallback, standaloneUrl } = useAuth();
  const [localSnapshot, setLocalSnapshot] = useState<FirestoreLeagueSnapshot | null>(null);
  const snapshot = sharedSnapshot !== undefined ? sharedSnapshot : localSnapshot;

  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [pdga, setPdga] = useState('');
  const [division, setDivision] = useState('MA4');
  const [tag, setTag] = useState('');
  const [stafford, setStafford] = useState('');
  const [ace, setAce] = useState(false);
  const [selection, setSelection] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (sharedSnapshot !== undefined || !user) {
      setLocalSnapshot(null);
      return;
    }
    return subscribeLeagueData({
      uid: user.uid,
      isAdmin,
      eventId: DEMO_EVENT_ID,
      onChange: setLocalSnapshot,
      onError: (err) => setNotice(err instanceof Error ? err.message : 'Unable to sync league data.'),
    });
  }, [sharedSnapshot, user, isAdmin]);

  const rawMembers = snapshot?.rawMembers || [];
  const guestDirectory = snapshot?.guestDirectory || [];
  const rawMappings = snapshot?.rawMappings || [];
  const rawAttendance = snapshot?.rawAttendance || [];
  const rawPayments = snapshot?.rawPayments || [];
  const rawClaims = snapshot?.rawClaims || [];
  const leagueState = snapshot?.leagueState || defaultLeagueState(DEMO_EVENT_ID);
  const leagueStateExists = Boolean(snapshot?.leagueStateExists);
  const hasResults = leagueState.hasResults;
  const memberCheckInBlocked = !isAdmin && (!leagueStateExists || leagueState.locked || hasResults);

  const myMember = user ? rawMembers.find((m) => m.authUid === user.uid) : undefined;
  const selectedId = staff ? selection : myMember?.id;
  const selectedMember = rawMembers.find((m) => m.id === selectedId);
  const selectedAttendance = rawAttendance.find((a) => a.memberId === selectedId && a.eventId === DEMO_EVENT_ID);

  useEffect(() => {
    if (staff) return;
    setName(myMember?.name || userProfile?.displayName || user?.displayName || '');
    setPdga(myMember?.pdga || '');
    const activeHandle = rawMappings.filter((m) => m.memberId === myMember?.id && m.active).at(-1)?.username;
    setUsername(activeHandle || myMember?.udiscUsername || '');
  }, [staff, myMember?.id, myMember?.name, myMember?.pdga, myMember?.udiscUsername, userProfile?.displayName, user?.displayName]);

  useEffect(() => {
    if (!snapshot) return;
    const values = checkInFormValues(snapshot.state, selectedId);
    setDivision(values.division);
    setTag(values.tag);
    setStafford(values.stafford);
    setAce(values.ace);
  }, [
    snapshot,
    selectedId,
    selectedAttendance?.division,
    selectedAttendance?.spotsyTag,
    selectedAttendance?.staffordTag,
    selectedAttendance?.aceRequested,
  ]);

  function selectMember(id: string) {
    setSelection(id);
    if (snapshot) {
      const values = checkInFormValues(snapshot.state, id);
      setDivision(values.division);
      setTag(values.tag);
      setStafford(values.stafford);
      setAce(values.ace);
    }
    setNotice('');
  }

  async function act(fn: () => Promise<void>) {
    setBusy(true);
    try {
      await fn();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  }

  async function submitCheckIn() {
    if (!user) throw new Error('Sign in with Google first.');
    if (!selectedMember) throw new Error(staff ? 'Select a member or create a guest first.' : 'Save your member profile first.');
    const parseTag = (s: string) => {
      const trimmed = s.trim();
      if (!trimmed) return undefined;
      if (!/^\d+$/.test(trimmed) || Number(trimmed) < 1 || Number(trimmed) > 9999) {
        throw new Error('Tags must be whole numbers between 1 and 9999');
      }
      return Number(trimmed);
    };
    await checkInFirestoreMember({
      eventId: DEMO_EVENT_ID,
      member: selectedMember,
      existingAttendance: selectedAttendance,
      leagueState,
      leagueStateExists,
      hasResults,
      isAdmin,
      fields: {
        division,
        spotsyTag: parseTag(tag),
        staffordTag: parseTag(stafford),
        aceRequested: ace,
      },
    });
    setNotice('Checked in live to Firestore. Ace-pot entry awaits organizer confirmation.');
  }

  if (staff && !isAdmin) return null;

  const fieldClass = 'w-full rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-900';
  const buttonClass = 'rounded-lg bg-green-700 hover:bg-green-600 disabled:opacity-40 px-4 py-3 text-sm font-bold text-white transition';

  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 text-slate-800">
      <div>
        <p className="text-xs font-bold uppercase text-green-700">
          {staff ? 'Organizer • table assistance' : 'Member • live league check-in'}
        </p>
        <h2 className="text-xl font-extrabold">
          {staff ? 'Walk-ups and account review' : 'Your profile, then quick check-in'}
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          Synced live across devices via Firebase Auth and Firestore (`spotsy-disc-golf-db`).
        </p>
      </div>

      {!staff && !user && (
        <div className="space-y-3 rounded-xl bg-slate-50 border border-slate-200 p-4">
          <p className="text-sm text-slate-700">
            Sign in with Google to save your member profile once and check in for league nights from any phone.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <button className={buttonClass} onClick={() => void signInWithGoogle()}>
              Sign in with Google
            </button>
            {showBrowserFallback && (
              <a href={standaloneUrl} target="_blank" rel="noopener noreferrer" className="text-sm font-bold text-green-800 underline">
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
              {' • '}member ID: <code>{myMember?.id || 'profile not created'}</code>
            </p>
            <button className="text-xs underline text-slate-600" onClick={() => void signOut()}>
              Sign out
            </button>
          </div>

          <details open={!myMember?.profileComplete} className="rounded-lg bg-slate-50 p-3">
            <summary className="cursor-pointer text-sm font-bold text-green-800">
              {myMember?.profileComplete ? 'Profile saved — edit details' : 'Set up your member profile once'}
            </summary>
            <form
              className="mt-3 grid gap-3 sm:grid-cols-3"
              onSubmit={(e) => {
                e.preventDefault();
                void act(async () => {
                  await saveFirestoreMemberProfile(user, myMember, rawMappings, { name, username, pdga });
                  setNotice('Profile saved to Firestore. Future check-ins reuse this member ID.');
                });
              }}
            >
              <label className="text-sm">
                Display name
                <input required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} className={fieldClass} />
              </label>
              <label className="text-sm">
                UDisc username (optional)
                <input maxLength={100} value={username} onChange={(e) => setUsername(e.target.value)} className={fieldClass} />
              </label>
              <label className="text-sm">
                PDGA number (optional)
                <input inputMode="numeric" maxLength={10} value={pdga} onChange={(e) => setPdga(e.target.value)} className={fieldClass} />
              </label>
              <button disabled={busy} className={buttonClass}>Save profile once</button>
            </form>
          </details>
        </>
      )}

      {staff && (
        <div className="space-y-3">
          <label className="block text-sm">
            Existing member (IDs distinguish identical names)
            <select value={selection} onChange={(e) => selectMember(e.target.value)} className={fieldClass}>
              <option value="">Select member or add a guest</option>
              {rawMembers.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} • {m.id} {m.guest ? '(guest)' : ''}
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
                setNotice('Guest created in Firestore. No app or account required; check them in below.');
              });
            }}
          >
            <label className="text-sm">
              Guest name
              <input required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} className={fieldClass} />
            </label>
            <label className="text-sm">
              UDisc username (optional)
              <input maxLength={100} value={username} onChange={(e) => setUsername(e.target.value)} className={fieldClass} />
            </label>
            <label className="text-sm">
              PDGA (optional)
              <input inputMode="numeric" maxLength={10} value={pdga} onChange={(e) => setPdga(e.target.value)} className={fieldClass} />
            </label>
            <button disabled={busy} className={buttonClass}>Create guest record</button>
          </form>
        </div>
      )}

      {user && (staff || myMember?.profileComplete) && (
        <form
          className="grid gap-3 sm:grid-cols-3"
          onSubmit={(e) => {
            e.preventDefault();
            void act(submitCheckIn);
          }}
        >
          <label className="text-sm">
            Division
            <select aria-label="Division" value={division} onChange={(e) => setDivision(e.target.value)} className={fieldClass}>
              {DEMO_DIVISIONS.map((d) => <option key={d}>{d}</option>)}
            </select>
          </label>
          <label className="text-sm">
            Spotsy tag (optional)
            <input inputMode="numeric" value={tag} onChange={(e) => setTag(e.target.value)} className={fieldClass} />
          </label>
          <label className="text-sm">
            Stafford tag (optional)
            <input inputMode="numeric" value={stafford} onChange={(e) => setStafford(e.target.value)} className={fieldClass} />
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={ace} onChange={(e) => setAce(e.target.checked)} />
            Request ace-pot entry
          </label>
          <button disabled={busy || memberCheckInBlocked} className={buttonClass}>
            {!isAdmin && !leagueStateExists
              ? 'Check-in not open yet'
              : !isAdmin && leagueState.locked
                ? 'Check-in closed'
                : !isAdmin && hasResults
                  ? 'Results imported — ask organizer'
                  : 'Check in for league'}
          </button>
        </form>
      )}

      {!staff && user && !isAdmin && (
        <div className="space-y-2 border-t pt-4">
          <p className="text-sm font-bold">Played as a guest? Request account claim</p>
          <p className="text-xs text-slate-500">
            Names never merge records automatically. An organizer verifies the guest ID before linking.
          </p>
          <select value={selection} onChange={(e) => setSelection(e.target.value)} className={fieldClass}>
            <option value="">Select guest record</option>
            {guestDirectory.map((g) => (
              <option key={g.id} value={g.id}>{g.name} • {g.id}</option>
            ))}
          </select>
          <button
            disabled={busy}
            className={buttonClass}
            onClick={() =>
              void act(async () => {
                const activeProfile =
                  userProfile?.uid === user.uid ? userProfile : await ensureUserProfile(user);
                await requestFirestoreGuestClaim(user, activeProfile.displayName, selection, rawClaims);
                setNotice('Claim queued for organizer review. No records have been merged.');
              })
            }
          >
            Request review
          </button>
        </div>
      )}

      {staff && (
        <div className="space-y-2">
          <h3 className="font-bold">Pending account claims</h3>
          {rawClaims.filter((c) => c.status === 'pending').map((c) => (
            <div key={c.id} className="rounded-lg bg-amber-50 p-3 text-sm">
              <p>
                {rawMembers.find((m) => m.id === c.memberId)?.name || 'Unknown'} • <code>{c.memberId}</code> ← {c.requesterName} (UID: <code>{c.authId}</code>)
              </p>
              <p className="text-xs">
                Confirm identity outside the app; approving links the Google account to this guest record.
              </p>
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
                    setNotice('Guest record linked after organizer review.');
                  })
                }
              >
                Approve reviewed claim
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
                    setNotice('Claim rejected.');
                  })
                }
              >
                Reject
              </button>
            </div>
          ))}
          {!rawClaims.some((c) => c.status === 'pending') && (
            <p className="text-sm text-slate-500">No pending claims.</p>
          )}
        </div>
      )}

      {notice && <p role="status" className="rounded-lg bg-blue-50 p-3 text-sm text-blue-900">{notice}</p>}
    </section>
  );
}
