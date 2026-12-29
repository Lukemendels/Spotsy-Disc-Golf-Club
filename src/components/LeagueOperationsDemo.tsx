import { actionMessage } from '../lib/firebase';
import React, { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { CheckCircle2, ClipboardCopy, Clock3, Shuffle } from 'lucide-react';
import { playerLabel } from '../lib/playerLabel';
import { useAuth } from '../context/AuthContext';
import { cardSizes, shotgunHoleOrder } from '../lib/leagueCards';
import { nightLabel, clubDay } from '../lib/leagueDates';
import {
  openLeagueNight,
  cancelUnopenedNight,
  defaultLeagueState,
  DEMO_DIVISIONS,
  removeFirestoreAttendance,
  saveFirestoreLeagueCardsAndState,
  subscribeLeagueData,
  toLeagueCheckIns,
  updateFirestoreAttendanceAndPayment,
  type FirestoreLeagueSnapshot,
  type LeagueCheckIn,
  type StoredCard,
} from '../lib/leagueFirestore';
import { MemberLeagueDemo } from './MemberLeagueDemo';
import { ResultsImportDemo } from './ResultsImportDemo';

const DIVISION_ORDER = new Map(DEMO_DIVISIONS.map((division, index) => [division, index]));
const HOLES = Array.from({ length: 18 }, (_, index) => index + 1);

function divisionLabel(players: LeagueCheckIn[]): string {
  const divisions = [...new Set(players.map((player) => player.division))];
  return divisions.length === 1 ? divisions[0] : divisions.join(' / ');
}

function buildCards(players: LeagueCheckIn[], targetCardSize: number, firstHole: number): StoredCard[] {
  const sorted = [...players].sort((a, b) => {
    const divisionDelta = (DIVISION_ORDER.get(a.division) ?? 999) - (DIVISION_ORDER.get(b.division) ?? 999);
    return divisionDelta || (a.spotsyTag ?? 9999) - (b.spotsyTag ?? 9999) || a.name.localeCompare(b.name);
  });
  const sizes = cardSizes(sorted.length, targetCardSize);
  const holes = shotgunHoleOrder(firstHole);
  const cards: StoredCard[] = [];
  let offset = 0;
  sizes.forEach((size, index) => {
    const chunk = sorted.slice(offset, offset + size);
    offset += size;
    cards.push({
      id: `card-${index + 1}`,
      hole: holes[index % holes.length],
      division: divisionLabel(chunk),
      players: chunk,
    });
  });
  return cards;
}

export const LeagueOperationsDemo = ({
  eventId,
  date,
  today,
  course,
}: {
  eventId: string;
  date: string;
  today: string;
  course?: string;
}) => {
  const { user, isAdmin } = useAuth();
  const [snapshot, setSnapshot] = useState<FirestoreLeagueSnapshot | null>(null);
  const [targetCardSize, setTargetCardSize] = useState(3);
  const [firstHole, setFirstHole] = useState(1);
  const [step, setStep] = useState<number | null>(null);
  const [syncFailed, setSyncFailed] = useState(false);
  const [editingCards, setEditingCards] = useState(false);
  const [copied, setCopied] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!user || !isAdmin) {
      setSnapshot(null);
      return;
    }
    setSyncFailed(false);
    return subscribeLeagueData({
      uid: user.uid,
      isAdmin: true,
      eventId,
      onChange: (next) => {
        setSnapshot(next);
        setErrorMsg(null);
      },
      onError: () => setSyncFailed(true),
    });
  }, [user, isAdmin, eventId]);

  if (!user || !isAdmin) return null;
  if (syncFailed) return <p role="alert">Can’t load the full roster. Refresh before making changes.</p>;
  if (!snapshot) return <p role="status">Loading the roster…</p>;

  const leagueState = snapshot?.leagueState || defaultLeagueState(eventId);
  const leagueStateExists = Boolean(snapshot?.leagueStateExists);
  const rawAttendance = snapshot?.rawAttendance || [];
  const rawMembers = snapshot?.rawMembers || [];
  const rawPayments = snapshot?.rawPayments || [];
  const players = toLeagueCheckIns(rawAttendance, rawMembers, rawPayments, eventId);
  const archived = date < today;
  const checkInClosed = date !== today || !leagueStateExists || leagueState.locked || leagueState.hasResults;
  const cards = snapshot?.cards || [];
  const published = snapshot?.published || false;
  const hasResults = leagueState.hasResults;

  const activeStep = step ?? (hasResults ? 2 : cards.length ? 1 : 0);
  const pendingClaims = snapshot.rawClaims.filter((c) => c.status === 'pending').length;
  const label = (id: string) => playerLabel(rawMembers, id);
  const duplicateTags = (field: 'spotsyTag' | 'staffordTag') => {
    const values = players.flatMap((player) => (player[field] ? [player[field]] : []));
    return [...new Set(values.filter((value, index) => values.indexOf(value) !== index))];
  };
  const conflicts = [
    ...duplicateTags('spotsyTag').map((value) => 'Spotsy #' + value),
    ...duplicateTags('staffordTag').map((value) => 'Stafford #' + value),
  ];
  const checkInUrl = `${window.location.origin}${import.meta.env.BASE_URL}?leagueCheckIn=${date}`;
  const acePotCount = players.filter((player) => player.acePotPaid).length;
  const spotsyTagCount = players.filter((player) => Number.isFinite(player.spotsyTag)).length;
  const staffordTagCount = players.filter((player) => Number.isFinite(player.staffordTag)).length;

  const runAction = async (fn: () => Promise<void>) => {
    if (date !== clubDay()) {
      setErrorMsg('Choose today’s league to make changes.');
      return;
    }
    setErrorMsg(null);
    try {
      await fn();
    } catch (err) {
      setErrorMsg(actionMessage(err));
    }
  };

  const persistCards = async (nextCards: StoredCard[], nextPublished: boolean, lockedOverride?: boolean) => {
    await saveFirestoreLeagueCardsAndState({
      leagueState,
      cards: nextCards,
      statePatch: {
        published: nextPublished,
        locked: lockedOverride !== undefined ? lockedOverride : leagueState.locked,
      },
    });
  };

  const updatePlayer = (
    player: LeagueCheckIn,
    patch: { division?: string; spotsyTag?: number; staffordTag?: number; acePotPaid?: boolean },
  ) => {
    const attendance = rawAttendance.find((a) => a.id === player.attendanceId);
    if (!attendance) return;
    const existingPayment = rawPayments.find((p) => p.attendanceId === attendance.id);
    void runAction(() =>
      updateFirestoreAttendanceAndPayment({
        eventId,
        attendance,
        existingPayment,
        division: patch.division,
        spotsyTag: patch.spotsyTag,
        staffordTag: patch.staffordTag,
        aceConfirmed: patch.acePotPaid,
        confirmedByUid: user.uid,
      }),
    );
  };

  const removePlayer = (player: LeagueCheckIn) => {
    if (
      !window.confirm('Remove ' + label(player.id) + ' and any ace-pot confirmation from tonight’s roster?')
    )
      return;
    void runAction(() =>
      removeFirestoreAttendance({
        eventId,
        attendanceId: player.attendanceId,
        leagueState,
        hasResults,
      }),
    );
  };

  const generateCards = () => {
    if (!players.length || hasResults) return;
    if (
      cards.length &&
      !window.confirm('Rebuild all cards? This replaces the current groups and starting holes.')
    )
      return;
    const nextCards = buildCards(
      players.map((p) => ({ ...p, name: label(p.id) })),
      targetCardSize,
      firstHole,
    );
    void runAction(() => persistCards(nextCards, false, true));
  };

  const movePlayer = (playerId: string, destinationCardId: string) => {
    let moving: LeagueCheckIn | undefined;
    const without = cards.map((card) => {
      const match = card.players.find((player) => player.id === playerId);
      if (match) moving = match;
      const remaining = card.players.filter((player) => player.id !== playerId);
      return { ...card, players: remaining, division: divisionLabel(remaining) };
    });
    if (!moving) return;
    const nextCards = without.map((card) => {
      if (card.id !== destinationCardId) return card;
      const updatedPlayers = [...card.players, moving as LeagueCheckIn];
      return { ...card, players: updatedPlayers, division: divisionLabel(updatedPlayers) };
    });
    void runAction(() => persistCards(nextCards, false));
  };

  const updateHole = (cardId: string, hole: number) => {
    const nextCards = cards.map((card) => (card.id === cardId ? { ...card, hole } : card));
    void runAction(() => persistCards(nextCards, false));
  };

  const copyCallout = async () => {
    const calloutText = cards
      .map(
        (card, index) =>
          `${index + 1}. Hole ${card.hole} — ${card.division}: ${card.players.map((player) => player.name).join(', ')}`,
      )
      .join('\n');
    try {
      await navigator.clipboard.writeText(`6:00 PM SHOTGUN CALL-OUT\n${calloutText}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
      setErrorMsg('Couldn’t copy the list. Read the groups below or select the text to copy it.');
    }
  };

  const validCards =
    cards.length > 0 &&
    cards.length <= 18 &&
    new Set(cards.map((c) => c.hole)).size === cards.length &&
    cards.flatMap((c) => c.players).length === players.length &&
    players.every((player) => cards.some((c) => c.players.some((p) => p.id === player.id))) &&
    cards.every((c) => c.players.length > 0 && c.players.length <= 4);

  return (
    <div className="space-y-4 text-slate-900">
      <section className="rounded-2xl bg-slate-900 text-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-widest font-bold text-green-300">
              Spotsy Disc Golf Club
            </p>
            <h1 className="text-2xl font-extrabold mt-1">
              {date ? nightLabel(date) : 'Earlier undated league'}
            </h1>
            {course && <p className="mt-1 font-bold text-green-200">{course}</p>}
            <p className="mt-1 text-sm text-slate-300">Check-in by 5:45 PM · Shotgun at 6:00 PM</p>
          </div>
          <div className="text-left sm:text-right">
            <p className="font-bold text-green-300">
              {archived
                ? 'League history'
                : hasResults
                  ? 'Scores saved'
                  : published
                    ? 'Cards ready'
                    : !leagueStateExists
                      ? 'Not open yet'
                      : checkInClosed
                        ? 'Check-in closed'
                        : 'Check-in open'}
            </p>
            <p className="text-sm">
              {players.length} checked in · {acePotCount} paid into the ace pot
            </p>
          </div>
        </div>
        <nav aria-label="League night" className="mt-5 grid grid-cols-3 gap-1 bg-slate-800 rounded-xl p-1">
          {['Check-in', 'Cards', 'Results'].map((title, index) => (
            <button
              key={title}
              aria-current={activeStep === index ? 'step' : undefined}
              onClick={() => setStep(index)}
              className={
                'rounded-lg text-sm font-bold py-2.5 ' +
                (activeStep === index ? 'bg-white text-slate-900' : 'text-slate-200 hover:bg-slate-700')
              }
            >
              {title}
            </button>
          ))}
        </nav>
      </section>

      {archived && (
        <p className="rounded-xl bg-slate-100 p-3 text-sm">
          Past league night · View the roster, cards and results here.
        </p>
      )}
      {date > today && (
        <p className="rounded-xl bg-emerald-50 p-3 text-sm">
          On the calendar. Come back on {nightLabel(date)} to open check-in.
        </p>
      )}
      {!leagueStateExists && date >= today && (
        <div className="text-right">
          <button
            className="text-sm font-bold text-slate-600 underline"
            onClick={() => {
              if (!window.confirm('Cancel ' + nightLabel(date) + ' and remove it from the calendar?')) return;
              setErrorMsg(null);
              void cancelUnopenedNight(eventId).catch((err) => setErrorMsg(actionMessage(err)));
            }}
          >
            Cancel scheduled night
          </button>
        </div>
      )}
      {conflicts.length > 0 && !hasResults && !archived && (
        <p role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
          More than one player entered {conflicts.join(', ')}.{' '}
          {checkInClosed
            ? 'Reopen check-in to correct the roster.'
            : 'Check the numbers before building cards.'}
        </p>
      )}
      {errorMsg && (
        <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900">
          {errorMsg}
        </p>
      )}

      {activeStep === 0 && (
        <>
          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 card-shadow">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="max-w-md space-y-3">
                <h2 className="text-xl font-bold">
                  {date !== today
                    ? 'Roster'
                    : !leagueStateExists
                      ? 'Ready for the first player?'
                      : checkInClosed
                        ? 'Tonight’s roster'
                        : 'Scan to check in'}
                </h2>
                <p className="text-sm text-slate-600">
                  {date !== today
                    ? ''
                    : !leagueStateExists
                      ? 'Open check-in to start taking names.'
                      : hasResults
                        ? 'See Results for scores and bag tags.'
                        : checkInClosed
                          ? 'Review the roster. Reopening check-in clears any cards you’ve built.'
                          : 'Players can use their phones or check in at the table. Mark the ace pot paid when you collect it.'}
                </p>
                {date === today && !hasResults && (
                  <button
                    onClick={() => {
                      if (
                        cards.length &&
                        !window.confirm(
                          'Reopen check-in and clear the current cards? Players stay on the roster.',
                        )
                      )
                        return;
                      setEditingCards(false);
                      void runAction(() =>
                        leagueStateExists
                          ? persistCards([], false, !checkInClosed)
                          : openLeagueNight(eventId),
                      );
                    }}
                    className="rounded-lg bg-green-700 px-4 py-2.5 text-sm font-bold text-white"
                  >
                    {!leagueStateExists
                      ? 'Open check-in'
                      : checkInClosed
                        ? 'Reopen check-in'
                        : 'Close check-in'}
                  </button>
                )}
                {!!players.length && date === today && !hasResults && (
                  <button className="ml-3 text-sm font-bold text-green-800" onClick={() => setStep(1)}>
                    Go to cards →
                  </button>
                )}
              </div>
              {!checkInClosed && (
                <div className="order-first mx-auto text-center sm:order-last sm:mx-0">
                  <QRCodeSVG value={checkInUrl} size={166} level="M" marginSize={4} />
                  <a
                    href={checkInUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-sm font-bold text-green-800 underline"
                  >
                    Player check-in
                  </a>
                </div>
              )}
            </div>
            {date === today && (!checkInClosed || pendingClaims > 0) && (
              <details className="rounded-xl bg-white border p-3 border-slate-200">
                <summary className="cursor-pointer p-1 text-green-800 font-bold">
                  Add a walk-up or find a player
                  {pendingClaims > 0 && ' · Requests to review (' + pendingClaims + ')'}
                </summary>
                <MemberLeagueDemo eventId={eventId} staff snapshot={snapshot} />
              </details>
            )}
            <p className="text-sm font-semibold">
              {players.length} checked in · {spotsyTagCount} Spotsy tags · {staffordTagCount} Stafford tags
            </p>
            {!players.length && leagueStateExists && (
              <p className="text-sm text-slate-600">
                The first player will appear here as soon as they check in.
              </p>
            )}
            {players.length > 0 && (
              <RosterTable
                players={players.map((p) => ({ ...p, name: label(p.id) }))}
                checkInClosed={checkInClosed}
                updatePlayer={updatePlayer}
                removePlayer={removePlayer}
                onInvalid={setErrorMsg}
              />
            )}
          </section>
        </>
      )}

      {activeStep === 1 && (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 card-shadow">
          {date !== today && !cards.length && <p>No cards saved for this date.</p>}
          {(published || archived) && cards.length > 0 && !editingCards && (
            <Callout cards={cards} copied={copied} copyCallout={copyCallout} />
          )}
          {date === today && published && !hasResults && (
            <button
              className="text-sm font-bold text-green-800"
              onClick={() => setEditingCards(!editingCards)}
            >
              {editingCards ? 'Back to call-out' : 'Edit cards'}
            </button>
          )}
          {date === today && !hasResults && (!published || editingCards) && (
            <>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-green-700">
                    <Shuffle className="h-4 w-4" />
                    6:00 PM shotgun
                  </div>
                  <h2 className="mt-1 text-lg font-extrabold text-slate-900">Starting holes</h2>
                  <p className="mt-1 max-w-2xl text-xs text-slate-600">
                    {published
                      ? 'Changing a group or hole will take down the call-out until you finalize again.'
                      : !players.length
                        ? 'Check in players first, then return here to build cards.'
                        : 'Building cards closes check-in. Review groups and starting holes before calling them out.'}
                  </p>
                </div>
                <button
                  disabled={!players.length}
                  onClick={generateCards}
                  className="flex items-center gap-1.5 rounded-lg bg-green-600 px-3 py-2 text-xs font-bold text-white hover:bg-green-500 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Shuffle className="h-3.5 w-3.5" />
                  {cards.length ? 'Rebuild cards' : 'Build cards'}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Metric value={players.length} label="Roster" />
                <label className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200">
                  <span className="block text-[10px] font-bold uppercase text-slate-500">
                    Target card size
                  </span>
                  <select
                    value={targetCardSize}
                    onChange={(event) => {
                      setTargetCardSize(Number(event.target.value));
                    }}
                    className="mt-1 w-full bg-transparent text-lg font-extrabold outline-none"
                  >
                    <option value={3}>3 players</option>
                    <option value={4}>4 players</option>
                  </select>
                </label>
                <label className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200">
                  <span className="block text-[10px] font-bold uppercase text-slate-500">
                    First starting hole
                  </span>
                  <select
                    value={firstHole}
                    onChange={(event) => {
                      setFirstHole(Number(event.target.value));
                    }}
                    className="mt-1 w-full bg-transparent text-lg font-extrabold outline-none"
                  >
                    {HOLES.map((hole) => (
                      <option key={hole} value={hole}>
                        Hole {hole}
                      </option>
                    ))}
                  </select>
                </label>
                <Metric value={cards.length || '—'} label="Cards" />
              </div>

              {!!cards.length && <CardGrid cards={cards} movePlayer={movePlayer} updateHole={updateHole} />}
              {cards.length > 0 && !validCards && (
                <p className="text-sm font-bold text-rose-700">
                  Check that every player is on one card. Use a different starting hole for each group of 1–4
                  players. Rebuild cards if the roster changed.
                </p>
              )}
              {cards.length > 0 && !published && (
                <div className="flex justify-end">
                  <button
                    disabled={!validCards}
                    onClick={() =>
                      void runAction(async () => {
                        await persistCards(cards, true);
                        setEditingCards(false);
                      })
                    }
                    className="flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-bold text-white disabled:opacity-40"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Finalize cards
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      )}

      {activeStep === 2 &&
        ((published && cards.length > 0) || hasResults ? (
          <ResultsImportDemo snapshot={snapshot} archived={archived && hasResults} />
        ) : (
          <p className="p-4">
            Finalize cards before importing scores.{' '}
            <button className="text-green-800 font-bold" onClick={() => setStep(1)}>
              Go to cards →
            </button>
          </p>
        ))}
    </div>
  );
};

const Metric: React.FC<{ value: React.ReactNode; label: string; className?: string }> = ({
  value,
  label,
  className = '',
}) => (
  <div className="rounded-xl bg-slate-50 p-3 text-center ring-1 ring-slate-200">
    <p className={`text-2xl font-extrabold text-slate-900 ${className}`}>{value}</p>
    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{label}</p>
  </div>
);

const TagInput: React.FC<{
  value?: number;
  pool: string;
  playerId: string;
  disabled: boolean;
  onCommit: (next: number) => void;
  onInvalid: (msg: string | null) => void;
}> = ({ value, pool, playerId, disabled, onCommit, onInvalid }) => {
  const [draft, setDraft] = useState(value ? String(value) : '');

  useEffect(() => {
    setDraft(value ? String(value) : '');
  }, [value]);

  const commit = () => {
    const trimmed = draft.trim();
    if (!trimmed) {
      if ((value ?? 0) !== 0) {
        onInvalid(null);
        onCommit(0);
      }
      return;
    }
    if (!/^\d+$/.test(trimmed) || Number(trimmed) < 1 || Number(trimmed) > 9999) {
      setDraft(value ? String(value) : '');
      onInvalid('Tags must be whole numbers between 1 and 9999');
      return;
    }
    const parsed = Number(trimmed);
    if (parsed !== (value ?? 0)) {
      onInvalid(null);
      onCommit(parsed);
    }
  };

  return (
    <input
      aria-label={`${pool} tag for ${playerId}`}
      type="text"
      inputMode="numeric"
      placeholder="—"
      disabled={disabled}
      value={draft}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.currentTarget.blur();
        }
      }}
      className="w-16 max-md:w-full max-md:min-h-10 rounded border border-slate-300 bg-white px-2 py-1 text-xs disabled:opacity-50"
    />
  );
};

const RosterTable: React.FC<{
  players: LeagueCheckIn[];
  checkInClosed: boolean;
  updatePlayer: (
    player: LeagueCheckIn,
    patch: { division?: string; spotsyTag?: number; staffordTag?: number; acePotPaid?: boolean },
  ) => void;
  removePlayer: (player: LeagueCheckIn) => void;
  onInvalid: (msg: string | null) => void;
}> = ({ players, checkInClosed, updatePlayer, removePlayer, onInvalid }) => (
  <div className="overflow-x-auto rounded-xl border border-slate-200">
    <table className="w-full max-md:block text-left text-xs">
      <thead className="max-md:sr-only bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-500">
        <tr>
          <th className="px-3 py-2">Player</th>
          <th className="px-3 py-2">Division</th>
          <th className="px-3 py-2">Spotsy tag</th>
          <th className="px-3 py-2">Stafford tag</th>
          <th className="px-3 py-2">Ace pot</th>
          <th className="px-3 py-2">Check-in</th>
        </tr>
      </thead>
      <tbody className="max-md:block">
        {players.map((player) => (
          <tr
            key={player.id}
            className="border-t border-slate-200 max-md:grid max-md:grid-cols-3 max-md:p-2 max-md:gap-y-2"
          >
            <td className="px-3 py-2 font-bold text-slate-900 max-md:col-span-3 max-md:px-1 max-md:text-base break-words">
              {player.name}
              {player.aceRequested && !player.acePotPaid && (
                <span className="block text-amber-800">Ace pot requested</span>
              )}
            </td>
            <td className="px-3 py-2 max-md:p-1">
              <span aria-hidden="true" className="mb-1 block font-semibold md:hidden">
                Division
              </span>
              <select
                aria-label={'Division for ' + player.name}
                value={player.division}
                disabled={checkInClosed}
                onChange={(event) => updatePlayer(player, { division: event.target.value })}
                className="rounded border border-slate-300 bg-white px-2 py-1 max-md:w-full max-md:min-h-10 max-md:px-0"
              >
                {DEMO_DIVISIONS.map((division) => (
                  <option key={division}>{division}</option>
                ))}
              </select>
            </td>
            <td className="px-3 py-2 max-md:p-1">
              <span aria-hidden="true" className="mb-1 block font-semibold md:hidden">
                Spotsy tag
              </span>
              <TagInput
                value={player.spotsyTag}
                pool="Spotsy"
                playerId={player.name}
                disabled={checkInClosed}
                onCommit={(spotsyTag) => updatePlayer(player, { spotsyTag })}
                onInvalid={onInvalid}
              />
            </td>
            <td className="px-3 py-2 max-md:p-1">
              <span aria-hidden="true" className="mb-1 block font-semibold md:hidden">
                Stafford tag
              </span>
              <TagInput
                value={player.staffordTag}
                pool="Stafford"
                playerId={player.name}
                disabled={checkInClosed}
                onCommit={(staffordTag) => updatePlayer(player, { staffordTag })}
                onInvalid={onInvalid}
              />
            </td>
            <td className="px-3 py-2 max-md:col-span-2 max-md:px-1">
              <label className="flex items-center gap-1.5 max-md:min-h-10">
                <span aria-hidden="true" className="md:hidden font-semibold">
                  Ace pot
                </span>
                <input
                  aria-label={'Confirm ace pot for ' + player.name}
                  type="checkbox"
                  className="max-md:size-5"
                  checked={player.acePotPaid}
                  disabled={checkInClosed}
                  onChange={(event) => updatePlayer(player, { acePotPaid: event.target.checked })}
                />
                <span>{player.acePotPaid ? 'Paid' : player.aceRequested ? 'Unpaid' : 'Not requested'}</span>
              </label>
            </td>
            <td className="px-3 py-2 text-slate-500 max-md:px-1 max-md:text-right">
              {new Date(player.checkedInAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
              {!checkInClosed && (
                <button
                  className="ml-2 text-rose-700 underline max-md:py-2"
                  onClick={() => removePlayer(player)}
                >
                  Remove
                </button>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

const CardGrid: React.FC<{
  cards: StoredCard[];
  movePlayer: (playerId: string, destinationCardId: string) => void;
  updateHole: (cardId: string, hole: number) => void;
}> = ({ cards, movePlayer, updateHole }) => (
  <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
    {cards.map((card, cardIndex) => (
      <div key={card.id} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <p className="text-xs font-bold uppercase text-slate-500">
              Card {cardIndex + 1} · {card.division}
            </p>
            <p className="text-sm font-extrabold">{card.players.length} players</p>
          </div>
          <label className="text-[10px] font-bold uppercase text-slate-500">
            Hole{' '}
            <select
              value={card.hole}
              onChange={(event) => updateHole(card.id, Number(event.target.value))}
              className="ml-1 rounded border border-slate-300 bg-white px-2 py-1 text-sm font-extrabold text-slate-900"
            >
              {HOLES.map((hole) => (
                <option key={hole} value={hole}>
                  {hole}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="space-y-2">
          {card.players.map((player) => (
            <div
              key={player.id}
              className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2"
            >
              <div>
                <p className="text-xs font-bold">{player.name}</p>
                <p className="text-[10px] text-slate-500">
                  {player.division} · Spotsy {player.spotsyTag ?? '—'} · Stafford {player.staffordTag ?? '—'}{' '}
                  · Ace {player.acePotPaid ? '✓' : '—'}
                </p>
              </div>
              <select
                value={card.id}
                onChange={(event) => movePlayer(player.id, event.target.value)}
                className="rounded border border-slate-300 bg-white px-1.5 py-1 text-[10px] font-bold"
              >
                {cards.map((_, destinationIndex) => (
                  <option key={cards[destinationIndex].id} value={cards[destinationIndex].id}>
                    Card {destinationIndex + 1}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
      </div>
    ))}
  </div>
);

const Callout: React.FC<{ cards: StoredCard[]; copied: boolean; copyCallout: () => void }> = ({
  cards,
  copied,
  copyCallout,
}) => (
  <div className="rounded-xl border border-green-300 bg-green-50 p-4">
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <div className="flex items-center gap-2 text-xs font-bold uppercase text-green-800">
          <Clock3 className="h-4 w-4" />
          6:00 PM · Starting holes
        </div>
        <p className="mt-1 text-sm text-green-800">
          Read each group’s starting hole aloud. Signed-in players can also see their starting hole and group.
        </p>
      </div>
      <button
        onClick={copyCallout}
        className="rounded-lg bg-white px-3 py-2 text-xs font-bold text-green-800 ring-1 ring-green-300"
      >
        <ClipboardCopy className="mr-1 inline h-3.5 w-3.5" />
        {copied ? 'Copied' : 'Copy call-out'}
      </button>
    </div>
    <ol className="mt-3 space-y-2">
      {cards.map((card, index) => (
        <li key={card.id} className="rounded-lg bg-white px-4 py-3 text-base text-slate-800">
          <strong>
            {index + 1}. Hole {card.hole} — {card.division}:
          </strong>{' '}
          {card.players.map((player) => player.name).join(', ')}
        </li>
      ))}
    </ol>
  </div>
);
