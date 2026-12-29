import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  initialState,
  checkIn,
  checkInFormValues,
  replaceAttendance,
  saveProfile,
  memberForIdentity,
  approveClaim,
  parseResultRows,
  reconcile,
  commitResults,
  SAMPLE_ROWS,
} from '../src/lib/memberDemo.ts';
import { fastThreeCardSizes, cardSizes, shotgunHoleOrder } from '../src/lib/leagueCards.ts';

const fields = { division: 'MA3', aceRequested: true, spotsyTag: 4 };
function field() {
  let s = initialState();
  for (const m of s.members) s = checkIn(s, m.id, fields);
  return s;
}
const sample = () => parseResultRows(SAMPLE_ROWS.slice(0, 4));

test('staff form uses the selected stable ID and a fresh guest starts empty', () => {
  let s = checkIn(initialState(), 'sample-alex-a', { ...fields, division: 'MA4', spotsyTag: 1 });
  s = checkIn(s, 'sample-alex-b', { ...fields, spotsyTag: 2, staffordTag: 101 });
  assert.deepEqual(checkInFormValues(s, 'sample-alex-b'), {
    division: 'MA3',
    tag: '2',
    stafford: '101',
    ace: true,
  });
  assert.deepEqual(checkInFormValues(s, 'sample-alex-a'), {
    division: 'MA4',
    tag: '1',
    stafford: '',
    ace: true,
  });
  assert.deepEqual(checkInFormValues(s, 'new-guest'), { division: 'MA4', tag: '', stafford: '', ace: false });
});

test('payment edits and repeated check-in preserve raw imports; roster changes require review', () => {
  const imported = commitResults(field(), sample(), {}, 'evidence.xlsx');
  let s = {
    ...imported,
    payments: imported.attendance.map((a) => ({
      attendanceId: a.id,
      aceConfirmed: true,
      confirmedBy: 'admin-uid',
    })),
  };
  assert.deepEqual(s.results, imported.results);
  assert.deepEqual(s.imports, imported.imports);
  assert.equal(
    s.payments.every((p) => p.aceConfirmed),
    true,
  );
  assert.equal(s.resultsReviewRequired, false);

  s = checkIn(s, 'sample-alex-a', fields);
  s = checkIn(s, 'sample-alex-b', { ...fields, division: 'MA1', spotsyTag: 50 });
  assert.deepEqual(s.results, imported.results);
  assert.deepEqual(s.imports, imported.imports);
  assert.equal(s.resultsReviewRequired, false);

  s = replaceAttendance(
    s,
    s.attendance.filter((a) => a.memberId !== 'sample-morgan'),
  );
  assert.equal(s.resultsReviewRequired, true);
  assert.deepEqual(s.results, imported.results);

  s = checkIn(s, 'sample-morgan', fields);
  s = commitResults(s, sample(), {}, 'same-evidence.xlsx');
  assert.equal(s.resultsReviewRequired, false);
  assert.deepEqual(s.imports, imported.imports);
});

test('same display names stay separate and returning check-in retains stable attendance ID', () => {
  let s = initialState();
  s = checkIn(s, 'sample-alex-a', fields);
  s = checkIn(s, 'sample-alex-b', fields);
  const first = s.attendance[0];
  s = checkIn(s, 'sample-alex-a', { ...fields, division: 'MA2' });
  assert.equal(s.attendance.length, 2);
  assert.equal(s.attendance.find((a) => a.memberId === first.memberId).id, first.id);
  assert.equal(s.payments.length, 0, 'member self-report never confirms payment');
  assert.throws(() => checkIn({ ...s, locked: true }, 'sample-alex-a', fields), /closed/);
});

test('profile identity is separate; blank UDisc and PDGA are valid; username collision is blocked', () => {
  let s = saveProfile(initialState(), 'new-demo-account', 'Sample Guest', '', '');
  const m = memberForIdentity(s, 'new-demo-account');
  assert.ok(m);
  assert.notEqual(m.id, 'new-demo-account');
  s = saveProfile(s, 'new-demo-account', 'Renamed Sample', 'sample.new', '123456');
  assert.equal(memberForIdentity(s, 'new-demo-account').id, m.id);
  s = saveProfile(s, 'new-demo-account', 'Renamed Sample', 'sample.changed', '123456');
  assert.equal(s.mappings.find((mapping) => mapping.username === 'sample.new').active, false);
  assert.equal(s.mappings.find((mapping) => mapping.username === 'sample.changed').active, true);
  assert.throws(() => saveProfile(s, 'another-account', 'Sample', 'sample.new', ''), /already mapped/);
  assert.throws(() => saveProfile(s, 'another-account', 'Sample', '', 'NaN'), /digits/);
});

test('guest claim requires explicit review; no name merge; conflict with attending account is blocked', () => {
  let s = initialState();
  s.members.push({ id: 'guest-id', name: 'Alex River', guest: true, profileComplete: false });
  s = checkIn(s, 'guest-id', fields);
  s.claims.push({ id: 'claim', authId: 'new-account', memberId: 'guest-id', status: 'pending' });
  assert.equal(memberForIdentity(s, 'new-account'), undefined);
  const next = approveClaim(s, 'claim');
  assert.equal(memberForIdentity(next, 'new-account').id, 'guest-id');
  assert.equal(next.members.length, s.members.length);
  assert.equal(next.attendance[0].memberId, 'guest-id');
  s = checkIn(s, 'sample-alex-a', fields);
  s.claims.push({ id: 'conflict', authId: 'demo-user-uid-202', memberId: 'guest-id', status: 'pending' });
  assert.throws(() => approveClaim(s, 'conflict'), /attendance/);
});

test('exact username identifies two Alex Rivers and PDGA corroborates without matching by name', () => {
  const s = field();
  const rows = sample();
  const p = reconcile(s, rows);
  assert.equal(p.ready, true);
  assert.deepEqual(
    p.resolved.map((r) => r.memberId),
    ['sample-alex-a', 'sample-alex-b', 'sample-morgan'],
  );
  rows[0].username = 'sample.changed';
  assert.equal(reconcile(s, rows).ready, false);
  assert.equal(reconcile(s, rows, { 0: 'sample-alex-a' }).ready, true);
  rows[0].pdga = '99999';
  assert.match(reconcile(s, rows, { 0: 'sample-alex-a' }).resolved[0].issue, /PDGA conflict/);
});

test('duplicate usernames, guests, invalid scores and missing attendees block settlement', () => {
  const s = field();
  let rows = sample();
  rows.push({ ...rows[0] });
  assert.equal(reconcile(s, rows).ready, false);
  assert.equal(
    reconcile(s, rows, { 3: 'exclude' }).ready,
    true,
    'explicit duplicate exclusion resolves exception',
  );
  rows = sample();
  rows[1].username = '';
  assert.equal(reconcile(s, rows).ready, false);
  assert.equal(reconcile(s, rows, { 1: 'sample-alex-b' }).ready, true);
  assert.equal(reconcile(s, rows.slice(0, 2)).missing.length, 2);
  const invalid = parseResultRows([SAMPLE_ROWS[0], ['sample.alex.a', 'Alex River', '', '', 3, 3]]);
  assert.match(invalid[0].error, /Missing/);
  assert.throws(
    () =>
      parseResultRows([
        ['Name', 'Total'],
        ['Alex', 54],
      ]),
    /Username/,
  );
});

test('reviewed import is idempotent independent of row order, corrected results replace, previous export can be restored', () => {
  const rows = sample();
  let s = commitResults(field(), rows, {}, 'sample.xlsx');
  const id = s.results[0].memberId;
  assert.equal(s.imports.length, 1);
  const repeated = commitResults(s, [...rows].reverse(), {}, 'renamed.xlsx');
  assert.equal(repeated, s);
  const corrected = rows.map((r) => ({ ...r, score: r.score + 1 }));
  s = commitResults(s, corrected, {}, 'corrected.xlsx');
  assert.equal(s.results.length, 3);
  assert.equal(s.imports.length, 2);
  assert.equal(s.results[0].memberId, id);
  s = commitResults(s, rows, {}, 'sample.xlsx');
  assert.equal(s.results[0].score, -3);
  assert.equal(s.imports.length, 2);
  assert.throws(() => commitResults(field(), rows.slice(0, 1), {}, 'partial.xlsx'), /Resolve/);
});

test('card policy conserves players, never creates five, spreads unique starting holes', () => {
  assert.deepEqual(fastThreeCardSizes(8), [4, 4]);
  assert.deepEqual(fastThreeCardSizes(11), [3, 4, 4]);
  assert.deepEqual(fastThreeCardSizes(5), [3, 2]);
  for (let count = 0; count <= 72; count++) {
    for (const target of [3, 4]) {
      const sizes = cardSizes(count, target);
      assert.equal(
        sizes.reduce((a, b) => a + b, 0),
        count,
      );
      assert.ok(sizes.every((n) => n >= 1 && n <= 4));
    }
  }
  for (let start = 1; start <= 18; start++) {
    const holes = shotgunHoleOrder(start);
    assert.equal(new Set(holes).size, 18);
    assert.equal(holes[0], start);
  }
});

test('Firebase Auth, named Firestore Enterprise DB, and hardened rules are wired cleanly', () => {
  const config = JSON.parse(fs.readFileSync('firebase-applet-config.json', 'utf8'));
  assert.equal(config.projectId, 'omega-synapse-v4flp');
  assert.equal(config.firestoreDatabaseId, 'spotsy-disc-golf-db');

  const firebaseSrc = fs.readFileSync('src/lib/firebase.ts', 'utf8');
  assert.match(firebaseSrc, /getFirestore\(app,\s*firebaseConfig\.firestoreDatabaseId\)/);
  assert.match(firebaseSrc, /getAuth\(app\)/);

  const authSrc = fs.readFileSync('src/context/AuthContext.tsx', 'utf8');
  assert.match(authSrc, /signInWithPopup/);
  assert.doesNotMatch(authSrc, /toggleDemoAdminRole|signInDemoUser/);

  const rules = fs.readFileSync('firestore.rules', 'utf8');
  assert.match(rules, /^rules_version = '2';/);
  assert.doesNotMatch(rules, /allow write:\s*if isSignedIn\(\)/);
  const blocks = rules.split(/(?=^    match \/)/m);
  const publicReads = blocks.filter((block) => /allow (?:read|get|list|get, list):\s*if true;/.test(block));
  assert.deepEqual(
    publicReads.map((b) => b.trim().split('/')[1]),
    ['calendar', 'openRounds', 'clubPublic', 'hiddenUpdates'],
  );
  assert.match(rules, /match \/leagueCards\/\{eventId\}/);
  assert.match(rules, /match \/leagueMemberByUid\/\{uid\}/);
  assert.match(rules, /match \/pendingClaimByUid\/\{uid\}/);
  assert.match(rules, /match \/guestClaimsDir\/\{memberId\}/);
  assert.match(rules, /function isValidUdiscHandle/);
  assert.match(rules, /request\.auth\.token\.email_verified == true/);
  assert.doesNotMatch(rules, /function isValidLeagueState\([^)]*\)\s*\{[^}]*'cardsJson'/);
});

test('Track 2 polish: service worker cache hygiene, accurate copy, and course badge fix', () => {
  const sw = fs.readFileSync('public/sw.js', 'utf8');
  assert.match(sw, /spotsy-discgolf-pages-v3/);
  assert.match(sw, /url\.origin !== self\.location\.origin/);
  assert.match(sw, /scopedUrl\("activity\.json"\)/);
  assert.match(sw, /if \(response\.ok\)/);

  const createRoundModal = fs.readFileSync('src/components/CreateRoundModal.tsx', 'utf8');
  assert.doesNotMatch(createRoundModal, /\.includes\("Required"\)/);
  assert.match(createRoundModal, /courseAccessBadge/);

  for (const relPath of [
    'src/pages/HomePage.tsx',
    'src/pages/JoinClubPage.tsx',
    'src/pages/NewToDiscGolfPage.tsx',
  ]) {
    const content = fs.readFileSync(relPath, 'utf8');
    assert.doesNotMatch(content, /Hazel Run|\$25/);
  }
});
