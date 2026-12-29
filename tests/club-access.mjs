// These are direct Firestore authorization tests. No web UI or live project is involved.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initializeApp, deleteApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, GoogleAuthProvider, signInWithCredential } from 'firebase/auth';
import {
  collection,
  documentId,
  query,
  where,
  connectFirestoreEmulator,
  deleteDoc,
  doc,
  getDocFromServer,
  getDocsFromServer,
  getFirestore,
  setDoc,
  setLogLevel,
  updateDoc,
} from 'firebase/firestore';

assert.equal(process.env.GCLOUD_PROJECT, 'demo-spotsy');
assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8080');
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9099');
const apps = [];
const maintainer = readFileSync('src/lib/firebase.ts', 'utf8').match(/MAINTAINER_EMAIL = '([^']+)'/)[1];
const now = new Date().toISOString();
async function account(sub, email) {
  const app = initializeApp({ projectId: 'demo-spotsy', apiKey: 'demo-key' }, sub);
  apps.push(app);
  const auth = getAuth(app);
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  const db = getFirestore(app);
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  const token = JSON.stringify({ sub, email, email_verified: true, name: sub });
  const { user } = await signInWithCredential(auth, GoogleAuthProvider.credential(token));
  const uid = user.uid;
  await setDoc(doc(db, 'users', uid), {
    uid,
    displayName: sub,
    role: 'user',
    experienceLevel: 'Intermediate',
    preferredCourse: 'loriella-park',
    createdAt: now,
    updatedAt: now,
  });
  await setDoc(doc(db, 'users_private', uid), { uid, email, updatedAt: now });
  return { db, uid, email };
}
const denied = (task) => assert.rejects(task, { code: 'permission-denied' });
const office = (who) => doc(who.db, 'clubLeadership', 'president');
const list = (who, name) => getDocsFromServer(collection(who.db, name));
setLogLevel('silent');
try {
  const site = await account('builder', maintainer);
  const president = await account('office', 'office@example.test');
  const player = await account('player', 'player@example.test');
  await denied(list(president, 'leaguePayments'));
  await denied(setDoc(office(player), { email: player.email }));
  await setDoc(office(site), { email: president.email });
  await denied(getDocFromServer(office(player)));
  await denied(list(player, 'clubLeadership'));
  await denied(setDoc(office(president), { email: player.email }));
  await denied(deleteDoc(office(president)));
  await denied(updateDoc(doc(president.db, 'users', president.uid), { role: 'club_admin' }));
  await denied(updateDoc(doc(president.db, 'users', player.uid), { role: 'moderator' }));
  await denied(getDocFromServer(doc(president.db, 'users_private', player.uid)));
  await denied(list(president, 'users_private'));
  await list(site, 'users_private');
  for (const name of ['leagueState', 'leagueCards', 'leagueImports']) {
    await denied(deleteDoc(doc(president.db, name, 'test')));
  }
  const visitorApp = initializeApp({ projectId: 'demo-spotsy', apiKey: 'demo-key' }, 'visitor');
  apps.push(visitorApp);
  const visitor = getFirestore(visitorApp);
  connectFirestoreEmulator(visitor, '127.0.0.1', 8080);
  const photo = (db, id = 'loriella-park') => doc(db, 'coursePhotos', id);
  const cover = { jpeg: '/9j/' + 'a'.repeat(131068), description: 'Fairway', credit: 'Club' };
  const ids = [
    ...readFileSync('src/data/seedData.ts', 'utf8')
      .split('export const INITIAL_OFFICERS')[0]
      .matchAll(/    id: "([^"]+)"/g),
  ].map((m) => m[1]);
  assert.equal(ids.length, 8);
  await setDoc(photo(president.db), cover);
  assert.deepEqual((await getDocFromServer(photo(visitor))).data(), cover);
  const gallery = query(collection(visitor, 'coursePhotos'), where(documentId(), 'in', ids));
  assert.equal((await getDocsFromServer(gallery)).size, 1);
  await denied(list({ db: visitor }, 'coursePhotos'));
  await denied(getDocFromServer(photo(visitor, 'other')));
  for (const reader of [visitor, player.db]) {
    await denied(setDoc(photo(reader, 'pratt-park'), cover));
    await denied(updateDoc(photo(reader), { description: 'replace' }));
    await denied(deleteDoc(photo(reader)));
  }
  await denied(setDoc(photo(president.db, 'unlisted'), cover));
  for (const extra of [
    { jpeg: cover.jpeg + 'abcd' },
    { jpeg: 'data:image/svg+xml,unsafe' },
    { jpeg: '/9j/' + '.'.repeat(256) },
    { description: 'x'.repeat(161) },
    { credit: 'x'.repeat(81) },
    { email: president.email },
  ]) {
    await denied(setDoc(photo(president.db), { ...cover, ...extra }));
  }
  await updateDoc(photo(site.db), { credit: 'Club photographer' });
  await deleteDoc(photo(president.db));
  await setDoc(photo(site.db), cover);
  console.log(
    'PASS visitor reads, president and maintainer writes, member denials, photo IDs, fields and size limits',
  );
  const sample = {
    title: 'Test',
    category: 'League',
    courseId: 'loriella-park',
    layout: '',
    startDateTime: now,
    description: 'Practice',
    officialUrl: '',
    isDemo: true,
    isOfficial: false,
    createdBy: president.uid,
    createdAt: now,
  };
  await denied(setDoc(doc(president.db, 'events', 'demo-thursday-league'), sample));
  await setDoc(doc(site.db, 'events', 'demo-thursday-league'), { ...sample, createdBy: site.uid });
  await deleteDoc(doc(site.db, 'events', 'demo-thursday-league'));
  console.log('PASS private profiles, roles, sample events and league archives restricted');
  const publicInfo = {
    email: 'club@example.test',
    membership: 'Ask at the table',
    announcement: 'Update',
    expires: '',
    source: '',
  };
  const details = (db) => doc(db, 'clubPublic', 'details');
  await setDoc(details(president.db), publicInfo);
  assert.deepEqual((await getDocFromServer(details(visitor))).data(), publicInfo);
  await denied(setDoc(details(player.db), publicInfo));
  await denied(setDoc(details(president.db), { ...publicInfo, secret: 'x' }));
  const { createdAt, createdBy, isDemo, ...safe } = sample;
  safe.isOfficial = true;
  await setDoc(doc(president.db, 'events', 'outing'), { ...sample, isOfficial: true, isDemo: false });
  const calendar = (db) => doc(db, 'calendar', 'outing');
  await setDoc(calendar(president.db), safe);
  assert.deepEqual((await getDocFromServer(calendar(visitor))).data(), safe);
  await denied(setDoc(calendar(president.db), { ...safe, createdBy }));
  await denied(setDoc(calendar(player.db), safe));
  await denied(getDocFromServer(doc(visitor, 'events', 'outing')));
  for (const name of ['myCards', 'myScores']) {
    await denied(list(player, name));
    await denied(getDocFromServer(doc(visitor, name, 'arbitrary')));
    await denied(setDoc(doc(player.db, name, 'arbitrary'), { hole: 1, group: 'Friends' }));
  }
  console.log('PASS public event and contact fields, private member documents and organizer-only writes');
  const other = await account('other', 'other@example.test');
  const eventId = 'test-night',
    id = eventId + '__member';
  const state = doc(president.db, 'leagueState', eventId);
  await setDoc(state, {
    eventId,
    locked: true,
    resultsReviewRequired: false,
    published: false,
    hasResults: false,
    updatedAt: now,
  });
  await setDoc(doc(president.db, 'leagueAttendance', id), {
    id,
    eventId,
    memberId: 'member',
    ownerUid: player.uid,
    memberName: 'Player',
    division: 'MA3',
    spotsyTag: 10,
    staffordTag: 0,
    aceRequested: false,
    checkedInAt: now,
  });
  for (const [name, flag, values] of [
    ['myCards', 'published', { hole: 3, group: 'Player, Guest' }],
    ['myScores', 'hasResults', { label: '52 strokes', spotsy: 2, stafford: 0 }],
  ]) {
    const personal = (db) => doc(db, name, id);
    await setDoc(personal(president.db), values);
    await denied(getDocFromServer(personal(player.db)));
    await updateDoc(state, { [flag]: true });
    assert.deepEqual((await getDocFromServer(personal(player.db))).data(), values);
    await denied(getDocFromServer(personal(other.db)));
    await denied(getDocFromServer(personal(visitor)));
    await denied(setDoc(personal(player.db), values));
  }
  await updateDoc(state, { resultsReviewRequired: true });
  await denied(getDocFromServer(doc(player.db, 'myScores', id)));
  console.log('PASS individual card and score privacy, publication gates and score review');
  const signup = { uid: player.uid, email: player.email, createdAt: now };
  await setDoc(doc(player.db, 'announcementSubscriptions', player.uid), signup);
  await setDoc(doc(player.db, 'beginnerSignups', player.uid), {
    ...signup,
    name: 'Player',
    experience: 'Brand New / First Time',
    interest: 'Interested in joining MA4 / Novice league',
  });
  for (const name of ['beginnerSignups', 'announcementSubscriptions']) {
    assert.equal((await list(president, name)).docs[0].data().email, player.email);
    await denied(list(player, name));
  }
  const round = {
    courseId: 'loriella-park',
    layout: 'White',
    teeTime: now,
    organizerId: player.uid,
    organizerName: 'player',
    maxCapacity: 4,
    participantIds: [player.uid],
    participantNames: { [player.uid]: 'player' },
    pace: 'Standard',
    isBeginnerFriendly: true,
    notes: '',
    status: 'open',
    createdAt: now,
  };
  await setDoc(doc(player.db, 'rounds', 'outing'), round);
  const listing = { courseId: round.courseId, teeTime: now, spots: 3, isBeginnerFriendly: true };
  const open = (db) => doc(db, 'openRounds', 'outing');
  await denied(setDoc(open(president.db), listing));
  await setDoc(open(player.db), listing);
  await denied(updateDoc(open(player.db), { participantNames: round.participantNames }));
  await denied(updateDoc(open(player.db), { spots: 2 }));
  await denied(getDocFromServer(doc(visitor, 'rounds', 'outing')));
  assert.deepEqual((await getDocFromServer(open(visitor))).data(), listing);
  await deleteDoc(open(player.db));
  console.log('PASS public casual listings require organizer consent and omit identities and notes');
  await updateDoc(doc(president.db, 'rounds', 'outing'), { status: 'cancelled' });
  await deleteDoc(doc(president.db, 'rounds', 'outing'));
  await list(president, 'leaguePayments');
  await setDoc(office(site), { email: player.email });
  await denied(deleteDoc(photo(president.db)));
  await denied(setDoc(photo(president.db), cover));
  await deleteDoc(photo(site.db));
  await denied(list(president, 'leaguePayments'));
  await list(player, 'leaguePayments');
  await deleteDoc(office(site));
  await denied(list(player, 'leaguePayments'));
  await list(site, 'leaguePayments');
  console.log('PASS club contacts, moderation, succession and revocation enforced in rules');
} finally {
  await Promise.all(apps.map((app) => deleteApp(app)));
}
