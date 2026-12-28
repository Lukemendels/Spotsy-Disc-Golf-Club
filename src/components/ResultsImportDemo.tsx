import { actionMessage } from '../lib/firebase';
import React, { useState } from 'react';
import readXlsxFile, { readSheetNames } from 'read-excel-file';
import { playerLabel } from '../lib/playerLabel';
import { useAuth } from '../context/AuthContext';
import { parseResultRows, reconcile, type ResultRow } from '../lib/memberDemo';
import {
  commitFirestoreResults,
  saveReviewedHandleAlias,
  type FirestoreLeagueSnapshot,
} from '../lib/leagueFirestore';

function scoreLabel(row: { scoreSource: string; score: number }) {
  if (!/relative/i.test(row.scoreSource)) return row.score + ' strokes';
  return row.score === 0 ? 'Even' : row.score > 0 ? '+' + row.score : String(row.score);
}

export function ResultsImportDemo({
  snapshot,
  archived,
}: {
  snapshot: FirestoreLeagueSnapshot;
  archived: boolean;
}) {
  const { user, isAdmin } = useAuth();
  const [rows, setRows] = useState<ResultRow[]>([]);
  const [choices, setChoices] = useState<Record<number, string>>({});
  const [filename, setFilename] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [workbook, setWorkbook] = useState<File>();
  const [sheets, setSheets] = useState<string[]>([]);

  if (!user || !isAdmin || !snapshot) return null;

  const state = snapshot.state;
  const rawMembers = snapshot.rawMembers;
  const label = (id: string) => playerLabel(rawMembers, id);
  const { leagueState } = snapshot;
  const { eventId } = leagueState;
  const preview = reconcile(state, rows, choices, eventId);
  const attendance = state.attendance.filter((a) => a.eventId === eventId);
  const results = state.results.filter((r) => r.eventId === eventId);

  function load(data: unknown[][], name: string) {
    try {
      setRows(parseResultRows(data));
      setChoices({});
      setFilename(name);
      setNotice('');
    } catch (error) {
      setRows([]);
      setNotice(actionMessage(error));
    }
  }

  async function loadSheet(file: File, sheet: string) {
    setBusy(true);
    try {
      load(await readXlsxFile(file, { sheet }), file.name + ' / ' + sheet);
    } catch (error) {
      setRows([]);
      setNotice('Couldn’t open that sheet. Choose another sheet or export the scores again.');
    } finally {
      setBusy(false);
    }
  }

  async function upload(file?: File) {
    setRows([]);
    setSheets([]);
    setWorkbook(undefined);
    if (!file) return;
    if (!/\.xlsx$/i.test(file.name) || file.size > 5 * 1024 * 1024) {
      setNotice('Select an XLSX workbook no larger than 5 MB.');
      return;
    }
    setBusy(true);
    try {
      const names = await readSheetNames(file);
      setSheets(names);
      setWorkbook(file);
      if (names.length) await loadSheet(file, names[0]);
      else setNotice('Workbook has no worksheets');
    } catch (error) {
      setNotice('Couldn’t open that file. Choose the original Excel export from UDisc.');
    } finally {
      setBusy(false);
    }
  }

  async function commit() {
    setBusy(true);
    try {
      const outcome = await commitFirestoreResults({
        eventId,
        state,
        leagueState,
        rows,
        choices,
        filename,
        importedByUid: user.uid,
      });
      setRows([]);
      setWorkbook(undefined);
      setSheets([]);
      setNotice(
        outcome.repeated
          ? 'These scores are already saved.'
          : 'Review both sets of tags before handing them out.',
      );
    } catch (error) {
      setNotice(actionMessage(error));
    } finally {
      setBusy(false);
    }
  }

  function tagPool(field: 'spotsyTag' | 'staffordTag') {
    const entries = results.flatMap((r) => {
      const a = attendance.find((row) => row.memberId === r.memberId);
      return a?.[field] ? [{ ...r, tag: a[field]! }] : [];
    });
    const tags = entries.map((e) => e.tag).sort((a, b) => a - b);
    if (new Set(tags).size !== tags.length) {
      return (
        <p className="text-rose-700">
          Two players brought the same tag number. Check their numbers before handing out tags.
        </p>
      );
    }
    if (!entries.length) return <p className="text-sm">No tags entered.</p>;
    const ordered = entries.sort((a, b) => a.score - b.score || a.tag - b.tag);
    return (
      <ol className="space-y-2">
        {ordered.map((r, i) => (
          <li className="rounded-lg bg-white p-3" key={r.memberId}>
            <strong>
              #{tags[i]} → {label(r.memberId)}
            </strong>
            <span className="block text-xs text-slate-500">
              Brought #{r.tag} · Score {scoreLabel(r)}
            </span>
          </li>
        ))}
      </ol>
    );
  }

  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
      <div>
        <p className="text-xs font-bold uppercase text-teal-700">After the round</p>
        <h2 className="text-xl font-extrabold">League results</h2>
        {!archived && (
          <p className="mt-2 text-sm text-slate-600">
            Upload the Excel file from UDisc. Check each player against the roster, then save the scores to
            see who gets each tag.
          </p>
        )}
      </div>
      {!archived && (
        <>
          <div className="flex flex-wrap gap-3">
            <label className="max-w-full rounded-lg border border-teal-300 bg-teal-50 p-3 text-sm font-bold">
              UDisc scores (.xlsx)
              <input
                aria-label="Upload UDisc XLSX"
                type="file"
                accept=".xlsx"
                disabled={busy}
                className="mt-2 block max-w-full text-xs"
                onChange={(e) => {
                  void upload(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </label>
          </div>
          {sheets.length > 1 && (
            <label className="block text-sm">
              Worksheet
              <select
                className="ml-2 rounded border p-2"
                onChange={(e) => workbook && void loadSheet(workbook, e.target.value)}
              >
                {sheets.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
          )}
          {busy && <p role="status">Updating scores…</p>}
          {rows.length > 0 && (
            <>
              <p className="text-sm font-bold">
                {rows.length} scores to review · {filename}
              </p>
              <div className="space-y-3">
                {preview.resolved.map((r, i) => {
                  const matchedMapping = r.row.username
                    ? state.mappings.find((m) => m.username === r.row.username)
                    : undefined;
                  const isSelfEntered =
                    Boolean(r.memberId && r.memberId !== 'exclude') &&
                    matchedMapping?.memberId === r.memberId &&
                    matchedMapping?.reviewedAt === 'member profile entry';
                  return (
                    <div
                      key={i}
                      className={
                        'rounded-xl border p-3 ' +
                        (r.issue
                          ? 'border-amber-300 bg-amber-50'
                          : isSelfEntered
                            ? 'border-amber-200 bg-amber-50/60'
                            : 'border-green-200 bg-green-50')
                      }
                    >
                      <p className="text-sm font-bold">
                        {r.row.name} • {r.row.username || 'no username'} • score{' '}
                        {r.row.error ? 'invalid' : scoreLabel(r.row)}
                      </p>
                      <p className="text-xs">
                        PDGA {r.row.pdga || 'not supplied'} •{' '}
                        {r.issue ||
                          (r.memberId === 'exclude' ? 'Skipped' : 'Matched to ' + label(r.memberId))}
                        {!r.issue && isSelfEntered && (
                          <span className="font-semibold text-amber-800">
                            {' '}
                            · Confirm this username with the player
                          </span>
                        )}
                      </p>
                      <label className="mt-2 block text-xs">
                        Checked-in player
                        <select
                          aria-label={'Match row ' + (i + 1)}
                          className="mt-1 w-full rounded-lg border bg-white p-2 text-sm"
                          value={r.memberId}
                          onChange={(e) => setChoices({ ...choices, [i]: e.target.value })}
                        >
                          <option value="">Pending match</option>
                          {attendance.map((a) => (
                            <option key={a.id} value={a.memberId}>
                              {label(a.memberId)}
                            </option>
                          ))}
                          <option value="exclude">Exclude — not an attendee / duplicate export</option>
                        </select>
                      </label>
                      {choices[i] &&
                        choices[i] !== 'exclude' &&
                        !r.issue &&
                        r.row.username &&
                        !state.mappings.some((m) => m.username === r.row.username) && (
                          <button
                            className="mt-2 text-xs font-bold underline"
                            onClick={() => {
                              const target = rawMembers.find((m) => m.id === choices[i]);
                              if (!target) return;
                              void saveReviewedHandleAlias({ username: r.row.username, member: target })
                                .then(() => setNotice('We’ll recognize that UDisc username next time.'))
                                .catch((err) => setNotice(actionMessage(err)));
                            }}
                          >
                            Remember this UDisc username
                          </button>
                        )}
                    </div>
                  );
                })}
              </div>
              {!!preview.missing.length && (
                <p className="rounded-lg bg-amber-50 p-3 text-sm">
                  Still missing scores for {preview.missing.map((a) => label(a.memberId)).join(', ')}. Check
                  the file and roster before saving.
                </p>
              )}
              <button
                disabled={!preview.ready || busy}
                onClick={() => void commit()}
                className="rounded-lg bg-teal-700 px-4 py-3 text-sm font-bold text-white disabled:opacity-40"
              >
                Save results
              </button>
            </>
          )}
        </>
      )}
      {notice && (
        <p role="status" className="rounded-lg bg-blue-50 p-3 text-sm text-blue-900">
          {notice}
        </p>
      )}
      <p className="text-xs text-slate-500">
        {!!results.length && (
          <>
            {results.length} {results.length === 1 ? 'score' : 'scores'} saved.
            {!archived && ' A corrected file replaces these scores after review.'}
          </>
        )}
      </p>
      {state.resultsReviewRequired && (
        <p role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          The roster changed. Match the scores again before handing out tags.
        </p>
      )}
      {!!results.length && !state.resultsReviewRequired && (
        <div className="space-y-4 rounded-xl bg-slate-50 p-4">
          <details className="rounded-lg bg-white p-3">
            <summary className="cursor-pointer font-bold text-green-800">All scores</summary>
            <ul className="mt-2 divide-y divide-slate-100">
              {[...results]
                .sort((a, b) => a.score - b.score)
                .map((row) => (
                  <li className="flex justify-between gap-3 py-2 text-sm" key={row.memberId}>
                    <span>{label(row.memberId)}</span>
                    <strong>{scoreLabel(row)}</strong>
                  </li>
                ))}
            </ul>
          </details>
          <div className="space-y-1 rounded-lg bg-white p-3">
            <h3 className="font-bold">Ace pot</h3>
            {!results.some((r) => r.aceHoles.length) && <p className="text-sm">No aces found in the file.</p>}
            {results
              .filter((r) => r.aceHoles.length)
              .map((r) => {
                const a = attendance.find((row) => row.memberId === r.memberId);
                const paid = state.payments.find((p) => p.attendanceId === a?.id)?.aceConfirmed;
                return (
                  <p className="text-sm" key={r.memberId}>
                    {label(r.memberId)} · {r.aceHoles.map((h) => h.replace(/^hole/, 'Hole ')).join(', ')} ·{' '}
                    {paid ? 'Entry paid' : 'Payment unconfirmed'}
                  </p>
                );
              })}
            <p className="text-xs">
              Verify the scorecard and payment before awarding the pot. Aces only appear if the file includes
              hole scores.
            </p>
          </div>
          <h3 className="font-extrabold">Bag tag handoff</h3>
          <p className="text-xs text-slate-600">
            Suggested order by score. For ties, the lower incoming tag wins. Check the club’s tiebreaker
            before handing out tags.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <h4 className="mb-2 font-bold">Spotsy</h4>
              {tagPool('spotsyTag')}
            </div>
            <div>
              <h4 className="mb-2 font-bold">Stafford</h4>
              {tagPool('staffordTag')}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
