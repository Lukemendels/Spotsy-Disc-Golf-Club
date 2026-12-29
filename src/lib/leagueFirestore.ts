import type { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  setDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  DEMO_EVENT_ID,
  reconcile,
  type Attendance,
  type Claim,
  type DemoState,
  type Identity,
  type Member,
  type Payment,
  type ResultRow,
  type SavedResult,
  type UDiscMapping,
} from './memberDemo';

export const DEMO_DIVISIONS = ['MA4', 'MA3', 'MA2', 'MA1', 'MPO', 'FA4', 'FA3', 'FA2', 'FA1', 'FPO'];
export const DEMO_CHECKIN_COUNT = 11;

export interface LeagueCheckIn {
  id: string;
  attendanceId: string;
  ownerUid: string;
  name: string;
  division: string;
  spotsyTag?: number;
  staffordTag?: number;
  aceRequested: boolean;
  acePotPaid: boolean;
  checkedInAt: string;
}

export interface StoredCard {
  id: string;
  hole: number;
  division: string;
  players: LeagueCheckIn[];
}

export interface FirestoreMemberDoc {
  id: string;
  authUid: string;
  name: string;
  pdga: string;
  udiscUsername: string;
  profileComplete: boolean;
  guest: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface FirestoreMappingDoc {
  username: string;
  memberId: string;
  ownerUid: string;
  active: boolean;
  reviewedAt: string;
}

export interface FirestoreLeagueStateDoc {
  eventId: string;
  locked: boolean;
  resultsReviewRequired: boolean;
  published: boolean;
  hasResults: boolean;
  updatedAt: string;
}

export interface FirestoreLeagueCardsDoc {
  eventId: string;
  cardsJson: string;
  updatedAt: string;
}

export interface FirestoreGuestDirDoc {
  id: string;
  name: string;
  claimable: boolean;
  updatedAt: string;
}

export interface FirestoreAttendanceDoc {
  id: string;
  eventId: string;
  memberId: string;
  ownerUid: string;
  memberName: string;
  division: string;
  spotsyTag: number;
  staffordTag: number;
  aceRequested: boolean;
  checkedInAt: string;
}

export interface FirestorePaymentDoc {
  attendanceId: string;
  eventId: string;
  ownerUid: string;
  aceConfirmed: boolean;
  confirmedBy: string;
  updatedAt: string;
}

export interface FirestoreClaimDoc {
  id: string;
  authId: string;
  requesterName: string;
  memberId: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
  reviewedAt: string;
}

export interface FirestoreLeagueSnapshot {
  state: DemoState;
  rawMembers: FirestoreMemberDoc[];
  guestDirectory: FirestoreGuestDirDoc[];
  rawMappings: FirestoreMappingDoc[];
  rawAttendance: FirestoreAttendanceDoc[];
  rawPayments: FirestorePaymentDoc[];
  rawClaims: FirestoreClaimDoc[];
  leagueState: FirestoreLeagueStateDoc;
  leagueStateExists: boolean;
  cards: StoredCard[];
  published: boolean;
}

export function defaultLeagueState(eventId: string = DEMO_EVENT_ID): FirestoreLeagueStateDoc {
  return {
    eventId,
    locked: false,
    resultsReviewRequired: false,
    published: false,
    hasResults: false,
    updatedAt: new Date().toISOString(),
  };
}

function parseCards(cardsJson: string): StoredCard[] {
  try {
    const parsed = JSON.parse(cardsJson);
    return Array.isArray(parsed) ? (parsed as StoredCard[]) : [];
  } catch {
    return [];
  }
}

export function toLeagueCheckIns(
  rawAttendance: FirestoreAttendanceDoc[],
  rawMembers: FirestoreMemberDoc[],
  rawPayments: FirestorePaymentDoc[],
  eventId: string = DEMO_EVENT_ID,
): LeagueCheckIn[] {
  const memberById = new Map(rawMembers.map((m) => [m.id, m]));
  const paymentByAttendance = new Map(rawPayments.map((p) => [p.attendanceId, p]));
  return rawAttendance
    .filter((a) => a.eventId === eventId)
    .map((a) => ({
      id: a.memberId,
      attendanceId: a.id,
      ownerUid: a.ownerUid,
      name: memberById.get(a.memberId)?.name || a.memberName || 'Unknown member',
      division: a.division,
      spotsyTag: a.spotsyTag > 0 ? a.spotsyTag : undefined,
      staffordTag: a.staffordTag > 0 ? a.staffordTag : undefined,
      aceRequested: a.aceRequested,
      acePotPaid: Boolean(paymentByAttendance.get(a.id)?.aceConfirmed),
      checkedInAt: a.checkedInAt,
    }));
}

function assembleSnapshot(
  eventId: string,
  ownMembers: FirestoreMemberDoc[],
  guestDirectory: FirestoreGuestDirDoc[],
  rawMappings: FirestoreMappingDoc[],
  leagueStateDoc: FirestoreLeagueStateDoc | null,
  leagueStateExists: boolean,
  leagueCardsDoc: FirestoreLeagueCardsDoc | null,
  rawAttendance: FirestoreAttendanceDoc[],
  rawPayments: FirestorePaymentDoc[],
  rawClaims: FirestoreClaimDoc[],
  results: SavedResult[],
  imports: Array<{ id: string; eventId: string; filename: string; importedAt: string }>,
): FirestoreLeagueSnapshot {
  const rawMembers = [...ownMembers];

  const members: Member[] = rawMembers.map((m) => ({
    id: m.id,
    name: m.name,
    pdga: m.pdga || undefined,
    profileComplete: m.profileComplete,
    guest: m.guest,
  }));

  const identities: Identity[] = rawMembers
    .filter((m) => m.authUid)
    .map((m) => ({ authId: m.authUid, memberId: m.id }));

  const mappings: UDiscMapping[] = rawMappings.map((m) => ({
    username: m.username,
    memberId: m.memberId,
    reviewedAt: m.reviewedAt,
    active: m.active,
  }));

  const attendance: Attendance[] = rawAttendance.map((a) => ({
    id: a.id,
    eventId: a.eventId,
    memberId: a.memberId,
    division: a.division,
    spotsyTag: a.spotsyTag > 0 ? a.spotsyTag : undefined,
    staffordTag: a.staffordTag > 0 ? a.staffordTag : undefined,
    aceRequested: a.aceRequested,
    checkedInAt: a.checkedInAt,
  }));

  const payments: Payment[] = rawPayments.map((p) => ({
    attendanceId: p.attendanceId,
    aceConfirmed: p.aceConfirmed,
    confirmedBy: p.confirmedBy,
  }));

  const claims: Claim[] = rawClaims.map((c) => ({
    id: c.id,
    authId: c.authId,
    memberId: c.memberId,
    status: c.status,
  }));

  const leagueState = leagueStateDoc || defaultLeagueState(eventId);
  const state: DemoState = {
    members,
    identities,
    mappings,
    attendance,
    payments,
    claims,
    results,
    imports,
    locked: leagueState.locked,
    resultsReviewRequired: leagueState.resultsReviewRequired,
  };

  return {
    state,
    rawMembers,
    guestDirectory,
    rawMappings,
    rawAttendance,
    rawPayments,
    rawClaims,
    leagueState,
    leagueStateExists,
    cards: parseCards(leagueCardsDoc?.cardsJson || '[]'),
    published: leagueState.published,
  };
}

export function subscribeLeagueData({
  uid,
  isAdmin,
  eventId,
  onChange,
  onError,
}: {
  uid: string;
  isAdmin: boolean;
  eventId: string;
  onChange: (snapshot: FirestoreLeagueSnapshot) => void;
  onError?: (err: unknown) => void;
}): Unsubscribe {
  let ownMembers: FirestoreMemberDoc[] = [];
  let guestDirectory: FirestoreGuestDirDoc[] = [];
  let rawMappings: FirestoreMappingDoc[] = [];
  let leagueStateDoc: FirestoreLeagueStateDoc | null = null;
  let leagueStateExists = false;
  let leagueCardsDoc: FirestoreLeagueCardsDoc | null = null;
  let rawAttendance: FirestoreAttendanceDoc[] = [];
  let rawPayments: FirestorePaymentDoc[] = [];
  let rawClaims: FirestoreClaimDoc[] = [];
  let results: SavedResult[] = [];
  let imports: Array<{ id: string; eventId: string; filename: string; importedAt: string }> = [];

  // Avoid briefly showing an empty roster or offering a second profile while
  // the first snapshots for the current account are still arriving.
  const ready = new Set<string>();
  const emit = (source: string) => {
    ready.add(source);
    if (ready.size < unsubs.length) return;
    onChange(
      assembleSnapshot(
        eventId,
        ownMembers,
        guestDirectory,
        rawMappings,
        leagueStateDoc,
        leagueStateExists,
        leagueCardsDoc,
        rawAttendance,
        rawPayments,
        rawClaims,
        results,
        imports,
      ),
    );
  };

  const report = (op: OperationType, path: string) => (err: unknown) => {
    try {
      handleFirestoreError(err, op, path);
    } catch (wrapped) {
      onError?.(wrapped);
    }
  };

  const unsubs: Unsubscribe[] = [];

  if (isAdmin) {
    unsubs.push(
      onSnapshot(
        collection(db, 'leagueMembers'),
        (snap) => {
          ownMembers = snap.docs.map((d) => d.data() as FirestoreMemberDoc);
          emit('players');
        },
        report(OperationType.LIST, 'leagueMembers'),
      ),
      onSnapshot(
        collection(db, 'udiscMappings'),
        (snap) => {
          rawMappings = snap.docs.map((d) => d.data() as FirestoreMappingDoc);
          emit('handles');
        },
        report(OperationType.LIST, 'udiscMappings'),
      ),
      onSnapshot(
        query(collection(db, 'leagueAttendance'), where('eventId', '==', eventId)),
        (snap) => {
          rawAttendance = snap.docs.map((d) => d.data() as FirestoreAttendanceDoc);
          emit('attendance');
        },
        report(OperationType.LIST, 'leagueAttendance'),
      ),
      onSnapshot(
        query(collection(db, 'leaguePayments'), where('eventId', '==', eventId)),
        (snap) => {
          rawPayments = snap.docs.map((d) => d.data() as FirestorePaymentDoc);
          emit('payments');
        },
        report(OperationType.LIST, 'leaguePayments'),
      ),
      onSnapshot(
        collection(db, 'accountClaims'),
        (snap) => {
          rawClaims = snap.docs.map((d) => d.data() as FirestoreClaimDoc);
          emit('claims');
        },
        report(OperationType.LIST, 'accountClaims'),
      ),
      onSnapshot(
        doc(db, 'leagueCards', eventId),
        (snap) => {
          leagueCardsDoc = snap.exists() ? (snap.data() as FirestoreLeagueCardsDoc) : null;
          emit('cards');
        },
        report(OperationType.GET, `leagueCards/${eventId}`),
      ),
      onSnapshot(
        query(collection(db, 'leagueResults'), where('eventId', '==', eventId)),
        (snap) => {
          results = snap.docs.map((d) => d.data() as SavedResult);
          emit('results');
        },
        report(OperationType.LIST, 'leagueResults'),
      ),
      onSnapshot(
        query(collection(db, 'leagueImports'), where('eventId', '==', eventId)),
        (snap) => {
          imports = snap.docs.map((d) => {
            const data = d.data() as { id: string; eventId: string; filename: string; importedAt: string };
            return {
              id: data.id,
              eventId: data.eventId,
              filename: data.filename,
              importedAt: data.importedAt,
            };
          });
          emit('imports');
        },
        report(OperationType.LIST, 'leagueImports'),
      ),
    );
  } else {
    unsubs.push(
      onSnapshot(
        query(collection(db, 'leagueMembers'), where('authUid', '==', uid)),
        (snap) => {
          ownMembers = snap.docs.map((d) => d.data() as FirestoreMemberDoc);
          emit('players');
        },
        report(OperationType.LIST, 'leagueMembers'),
      ),
      onSnapshot(
        query(collection(db, 'guestClaimsDir'), where('claimable', '==', true)),
        (snap) => {
          guestDirectory = snap.docs.map((d) => d.data() as FirestoreGuestDirDoc);
          emit('guests');
        },
        report(OperationType.LIST, 'guestClaimsDir'),
      ),
      onSnapshot(
        query(collection(db, 'udiscMappings'), where('ownerUid', '==', uid)),
        (snap) => {
          rawMappings = snap.docs.map((d) => d.data() as FirestoreMappingDoc);
          emit('handles');
        },
        report(OperationType.LIST, 'udiscMappings'),
      ),
      onSnapshot(
        query(
          collection(db, 'leagueAttendance'),
          where('ownerUid', '==', uid),
          where('eventId', '==', eventId),
        ),
        (snap) => {
          rawAttendance = snap.docs.map((d) => d.data() as FirestoreAttendanceDoc);
          emit('attendance');
        },
        report(OperationType.LIST, 'leagueAttendance'),
      ),
      onSnapshot(
        query(
          collection(db, 'leaguePayments'),
          where('ownerUid', '==', uid),
          where('eventId', '==', eventId),
        ),
        (snap) => {
          rawPayments = snap.docs.map((d) => d.data() as FirestorePaymentDoc);
          emit('payments');
        },
        report(OperationType.LIST, 'leaguePayments'),
      ),
      onSnapshot(
        query(collection(db, 'accountClaims'), where('authId', '==', uid)),
        (snap) => {
          rawClaims = snap.docs.map((d) => d.data() as FirestoreClaimDoc);
          emit('claims');
        },
        report(OperationType.LIST, 'accountClaims'),
      ),
    );
  }

  unsubs.push(
    onSnapshot(
      doc(db, 'leagueState', eventId),
      (snap) => {
        leagueStateExists = snap.exists();
        leagueStateDoc = snap.exists()
          ? (snap.data() as FirestoreLeagueStateDoc)
          : defaultLeagueState(eventId);
        emit('state');
      },
      report(OperationType.GET, `leagueState/${eventId}`),
    ),
  );

  return () => {
    for (const unsub of unsubs) unsub();
  };
}

function validateHandle(username: string): string {
  const handle = username.trim();
  if (/[/\r\n]/.test(handle)) {
    throw new Error('UDisc username cannot contain "/" or newlines');
  }
  if (handle === '.' || handle === '..' || /^__[\s\S]*__$/.test(handle)) {
    throw new Error('That UDisc username is reserved; request organizer review.');
  }
  if (handle.length > 100) {
    throw new Error('UDisc username must be 100 characters or fewer');
  }
  return handle;
}

export async function saveFirestoreMemberProfile(
  user: User,
  existingMember: FirestoreMemberDoc | undefined,
  existingMappings: FirestoreMappingDoc[],
  { name, username, pdga }: { name: string; username: string; pdga: string },
): Promise<string> {
  const trimmedName = name.trim();
  const trimmedPdga = pdga.trim();
  const handle = validateHandle(username);

  if (!trimmedName) throw new Error('Enter a display name');
  if (trimmedName.length > 100) throw new Error('Display name must be 100 characters or fewer');
  if (trimmedPdga && !/^\d+$/.test(trimmedPdga)) throw new Error('PDGA number must contain digits only');
  if (trimmedPdga.length > 10) throw new Error('PDGA number must be 10 digits or fewer');

  const memberId = existingMember?.id || user.uid;
  const now = new Date().toISOString();
  const memberDoc: FirestoreMemberDoc = {
    id: memberId,
    authUid: user.uid,
    name: trimmedName,
    pdga: trimmedPdga,
    udiscUsername: handle,
    profileComplete: true,
    guest: false,
    createdAt: existingMember?.createdAt || now,
    updatedAt: now,
  };

  if (handle) {
    const ownedConflict = existingMappings.find((m) => m.username === handle && m.memberId !== memberId);
    if (ownedConflict) {
      throw new Error('That UDisc username is already in use. Ask the organizer to check it.');
    }
  }

  const batch = writeBatch(db);
  batch.set(doc(db, 'leagueMembers', memberId), memberDoc);

  if (!existingMember) {
    batch.set(doc(db, 'leagueMemberByUid', user.uid), {
      uid: user.uid,
      memberId,
      createdAt: now,
    });
  }

  if (handle) {
    const existingSelfMapping = existingMappings.find(
      (m) => m.username === handle && m.memberId === memberId && m.ownerUid === user.uid,
    );
    if (existingSelfMapping && !existingSelfMapping.active) {
      throw new Error(
        'That UDisc username has been deactivated by an organizer. Choose another handle or request organizer review.',
      );
    }
    // Only write a new self-entered mapping when absent; preserve existing active or admin-reviewed mappings untouched.
    if (!existingSelfMapping) {
      batch.set(doc(db, 'udiscMappings', handle), {
        username: handle,
        memberId,
        ownerUid: user.uid,
        active: true,
        reviewedAt: 'member profile entry',
      } satisfies FirestoreMappingDoc);
    }
  }

  const deletedUsernames = new Set<string>();
  for (const prev of existingMappings) {
    if (
      prev.memberId === memberId &&
      prev.ownerUid === user.uid &&
      prev.username !== handle &&
      prev.reviewedAt === 'member profile entry' &&
      prev.active
    ) {
      batch.delete(doc(db, 'udiscMappings', prev.username));
      deletedUsernames.add(prev.username);
    }
  }

  // Guard against stale snapshot cache when changing or clearing a prior member-entered handle.
  if (
    existingMember?.udiscUsername &&
    existingMember.udiscUsername !== handle &&
    !deletedUsernames.has(existingMember.udiscUsername) &&
    !existingMappings.some((m) => m.username === existingMember.udiscUsername)
  ) {
    try {
      const prevSnap = await getDoc(doc(db, 'udiscMappings', existingMember.udiscUsername));
      if (prevSnap.exists()) {
        const prevData = prevSnap.data() as FirestoreMappingDoc;
        if (
          prevData.ownerUid === user.uid &&
          prevData.reviewedAt === 'member profile entry' &&
          prevData.active
        ) {
          batch.delete(doc(db, 'udiscMappings', existingMember.udiscUsername));
        }
      }
    } catch (err: any) {
      if (err?.code !== 'permission-denied') {
        throw err;
      }
    }
  }

  try {
    await batch.commit();
  } catch (err: any) {
    if (err?.code === 'permission-denied' && handle) {
      throw new Error('Couldn’t save your profile. Check your UDisc username or ask the organizer.');
    }
    handleFirestoreError(err, OperationType.WRITE, `leagueMembers/${memberId}`);
  }

  return memberId;
}

export async function createFirestoreGuestMember(
  existingMappings: FirestoreMappingDoc[],
  { name, username, pdga }: { name: string; username: string; pdga: string },
): Promise<string> {
  const trimmedName = name.trim();
  const trimmedPdga = pdga.trim();
  const handle = validateHandle(username);

  if (!trimmedName) throw new Error('Enter guest name');
  if (trimmedName.length > 100) throw new Error('Guest name must be 100 characters or fewer');
  if (trimmedPdga && !/^\d+$/.test(trimmedPdga)) throw new Error('PDGA number must contain digits only');
  if (handle && existingMappings.some((m) => m.username === handle)) {
    throw new Error('That UDisc username is already in use. Choose the existing player above.');
  }

  const id = `guest-${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  const batch = writeBatch(db);
  batch.set(doc(db, 'leagueMembers', id), {
    id,
    authUid: '',
    name: trimmedName,
    pdga: trimmedPdga,
    udiscUsername: handle,
    profileComplete: false,
    guest: true,
    createdAt: now,
    updatedAt: now,
  } satisfies FirestoreMemberDoc);

  batch.set(doc(db, 'guestClaimsDir', id), {
    id,
    name: trimmedName,
    claimable: true,
    updatedAt: now,
  } satisfies FirestoreGuestDirDoc);

  if (handle) {
    batch.set(doc(db, 'udiscMappings', handle), {
      username: handle,
      memberId: id,
      ownerUid: '',
      active: true,
      reviewedAt: 'staff-assisted entry',
    } satisfies FirestoreMappingDoc);
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `leagueMembers/${id}`);
  }
  return id;
}

export async function checkInFirestoreMember({
  eventId,
  member,
  existingAttendance,
  leagueState,
  leagueStateExists,
  hasResults,
  isAdmin,
  fields,
}: {
  eventId: string;
  member: FirestoreMemberDoc;
  existingAttendance?: FirestoreAttendanceDoc;
  leagueState: FirestoreLeagueStateDoc;
  leagueStateExists: boolean;
  hasResults: boolean;
  isAdmin: boolean;
  fields: {
    division: string;
    spotsyTag?: number;
    staffordTag?: number;
    aceRequested: boolean;
  };
}): Promise<string> {
  if (!isAdmin) {
    if (!leagueStateExists) {
      throw new Error('Check-in has not been opened yet. Ask the organizer to open the event.');
    }
    if (leagueState.locked) {
      throw new Error('Check-in is closed. Ask the organizer to reopen it.');
    }
    if (hasResults) {
      throw new Error(
        'Results have already been imported for this event. Ask the organizer to adjust attendance.',
      );
    }
  }

  const attendanceId = `${eventId}__${member.id}`;
  const now = new Date().toISOString();
  const attendanceDoc: FirestoreAttendanceDoc = {
    id: attendanceId,
    eventId,
    memberId: member.id,
    ownerUid: member.authUid,
    memberName: member.name,
    division: fields.division,
    spotsyTag: fields.spotsyTag ?? 0,
    staffordTag: fields.staffordTag ?? 0,
    aceRequested: fields.aceRequested,
    checkedInAt: existingAttendance?.checkedInAt || now,
  };

  try {
    if (isAdmin && (!leagueStateExists || (!existingAttendance && hasResults))) {
      const batch = writeBatch(db);
      batch.set(doc(db, 'leagueAttendance', attendanceId), attendanceDoc);
      batch.set(doc(db, 'leagueState', eventId), {
        ...leagueState,
        eventId,
        resultsReviewRequired: !existingAttendance && hasResults ? true : leagueState.resultsReviewRequired,
        hasResults,
        updatedAt: now,
      } satisfies FirestoreLeagueStateDoc);
      await batch.commit();
    } else {
      await setDoc(doc(db, 'leagueAttendance', attendanceId), attendanceDoc);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `leagueAttendance/${attendanceId}`);
  }

  return attendanceId;
}

export async function updateFirestoreAttendanceAndPayment({
  eventId,
  attendance,
  existingPayment,
  division,
  spotsyTag,
  staffordTag,
  aceConfirmed,
  confirmedByUid,
}: {
  eventId: string;
  attendance: FirestoreAttendanceDoc;
  existingPayment?: FirestorePaymentDoc;
  division?: string;
  spotsyTag?: number;
  staffordTag?: number;
  aceConfirmed?: boolean;
  confirmedByUid: string;
}): Promise<void> {
  const now = new Date().toISOString();
  try {
    const batch = writeBatch(db);
    if (division !== undefined || spotsyTag !== undefined || staffordTag !== undefined) {
      // A tag correction must not overwrite a concurrent edit to another column.
      batch.update(doc(db, 'leagueAttendance', attendance.id), {
        ...(division !== undefined && { division }),
        ...(spotsyTag !== undefined && { spotsyTag }),
        ...(staffordTag !== undefined && { staffordTag }),
      });
    }
    if (aceConfirmed !== undefined) {
      batch.set(doc(db, 'leaguePayments', attendance.id), {
        attendanceId: attendance.id,
        eventId,
        ownerUid: attendance.ownerUid,
        aceConfirmed,
        confirmedBy: existingPayment?.confirmedBy || confirmedByUid,
        updatedAt: now,
      } satisfies FirestorePaymentDoc);
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `leagueAttendance/${attendance.id}`);
  }
}

export async function removeFirestoreAttendance({
  eventId,
  attendanceId,
  leagueState,
  hasResults,
}: {
  eventId: string;
  attendanceId: string;
  leagueState: FirestoreLeagueStateDoc;
  hasResults: boolean;
}): Promise<void> {
  const now = new Date().toISOString();
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'leagueAttendance', attendanceId));
    batch.delete(doc(db, 'leaguePayments', attendanceId));
    if (hasResults) {
      batch.set(doc(db, 'leagueState', eventId), {
        ...leagueState,
        eventId,
        resultsReviewRequired: true,
        hasResults: true,
        updatedAt: now,
      } satisfies FirestoreLeagueStateDoc);
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `leagueAttendance/${attendanceId}`);
  }
}

export async function saveFirestoreLeagueState(
  leagueState: FirestoreLeagueStateDoc,
  patch: Partial<
    Pick<FirestoreLeagueStateDoc, 'locked' | 'resultsReviewRequired' | 'published' | 'hasResults'>
  >,
): Promise<void> {
  const next: FirestoreLeagueStateDoc = {
    ...leagueState,
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  try {
    await setDoc(doc(db, 'leagueState', leagueState.eventId), next);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `leagueState/${leagueState.eventId}`);
  }
}

// Opening and cancelling both read the same pair of documents. A second
// organizer cannot cancel an active roster or reopen an already played night.
export async function openLeagueNight(eventId: string) {
  const state = doc(db, 'leagueState', eventId);
  await runTransaction(db, async (tx) => {
    const calendar = await tx.get(doc(db, 'events', eventId));
    if (!calendar.exists()) throw new Error('This league night is no longer scheduled.');
    if ((await tx.get(state)).exists()) throw new Error('This roster already exists. Refresh to see it.');
    tx.set(state, defaultLeagueState(eventId));
  });
}

export async function cancelUnopenedNight(eventId: string) {
  const calendar = doc(db, 'events', eventId);
  await runTransaction(db, async (tx) => {
    if (!(await tx.get(calendar)).exists()) throw new Error('This league night is no longer scheduled.');
    if ((await tx.get(doc(db, 'leagueState', eventId))).exists()) {
      throw new Error('Check-in has already opened. Keep this night for your records.');
    }
    tx.delete(calendar);
    tx.delete(doc(db, 'calendar', eventId));
  });
}

export async function saveFirestoreLeagueCardsAndState({
  leagueState,
  cards,
  statePatch,
}: {
  leagueState: FirestoreLeagueStateDoc;
  cards: StoredCard[];
  statePatch: Partial<
    Pick<FirestoreLeagueStateDoc, 'locked' | 'resultsReviewRequired' | 'published' | 'hasResults'>
  >;
}): Promise<void> {
  const now = new Date().toISOString();
  const batch = writeBatch(db);
  if (statePatch.published) {
    for (const card of cards) {
      const group = card.players.map((p) => p.name.split(' · @')[0]).join(', ');
      for (const player of card.players) {
        batch.set(doc(db, 'myCards', player.attendanceId), { hole: card.hole, group });
      }
    }
  }
  batch.set(doc(db, 'leagueCards', leagueState.eventId), {
    eventId: leagueState.eventId,
    cardsJson: JSON.stringify(cards),
    updatedAt: now,
  } satisfies FirestoreLeagueCardsDoc);
  batch.set(doc(db, 'leagueState', leagueState.eventId), {
    ...leagueState,
    ...statePatch,
    updatedAt: now,
  } satisfies FirestoreLeagueStateDoc);
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `leagueCards/${leagueState.eventId}`);
  }
}

export async function requestFirestoreGuestClaim(
  user: User,
  requesterName: string,
  guestMemberId: string,
  existingClaims: FirestoreClaimDoc[],
): Promise<void> {
  if (!guestMemberId) throw new Error('Choose your name from the guest list.');
  if (existingClaims.some((c) => c.authId === user.uid && c.status === 'pending')) {
    throw new Error('The organizer is already reviewing your request.');
  }
  const id = `${user.uid}__${guestMemberId}`;
  const now = new Date().toISOString();
  const claim: FirestoreClaimDoc = {
    id,
    authId: user.uid,
    requesterName: requesterName.trim().slice(0, 100),
    memberId: guestMemberId,
    status: 'pending',
    createdAt: now,
    reviewedAt: '',
  };
  const batch = writeBatch(db);
  batch.set(doc(db, 'accountClaims', id), claim);
  batch.set(doc(db, 'pendingClaimByUid', user.uid), {
    uid: user.uid,
    claimId: id,
    createdAt: now,
  });
  try {
    await batch.commit();
  } catch (err: any) {
    if (err?.code === 'permission-denied') {
      throw new Error('You already asked to link this check-in. Please see the organizer.');
    }
    handleFirestoreError(err, OperationType.CREATE, `accountClaims/${id}`);
  }
}

export async function reviewFirestoreClaim({
  claim,
  action,
  rawMembers,
  rawAttendance,
  rawPayments,
  rawMappings,
}: {
  claim: FirestoreClaimDoc;
  action: 'approved' | 'rejected';
  rawMembers: FirestoreMemberDoc[];
  rawAttendance: FirestoreAttendanceDoc[];
  rawPayments: FirestorePaymentDoc[];
  rawMappings: FirestoreMappingDoc[];
}): Promise<void> {
  const now = new Date().toISOString();

  if (action === 'rejected') {
    const batch = writeBatch(db);
    batch.set(doc(db, 'accountClaims', claim.id), {
      ...claim,
      status: 'rejected',
      reviewedAt: now,
    } satisfies FirestoreClaimDoc);
    batch.delete(doc(db, 'pendingClaimByUid', claim.authId));
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `accountClaims/${claim.id}`);
    }
    return;
  }

  const target = rawMembers.find((m) => m.id === claim.memberId);
  if (!target) throw new Error('Can’t find that guest. Refresh the roster and try again.');
  if (target.authUid && target.authUid !== claim.authId) {
    throw new Error('Member already linked to another Google account.');
  }
  const previous = rawMembers.find((m) => m.authUid === claim.authId && m.id !== claim.memberId);
  if (previous) {
    const prevAttSnap = await getDocs(
      query(collection(db, 'leagueAttendance'), where('memberId', '==', previous.id)),
    );
    if (!prevAttSnap.empty) {
      throw new Error('This player is already on a roster. Check with them before linking the profiles.');
    }
  }

  const targetAttSnap = await getDocs(
    query(collection(db, 'leagueAttendance'), where('memberId', '==', target.id)),
  );
  const allTargetAttendance = targetAttSnap.empty
    ? rawAttendance.filter((row) => row.memberId === target.id)
    : targetAttSnap.docs.map((d) => d.data() as FirestoreAttendanceDoc);

  const coreBatch = writeBatch(db);
  coreBatch.set(doc(db, 'leagueMembers', target.id), {
    ...target,
    authUid: claim.authId,
    // The organizer has confirmed the named guest in person. The other profile fields are optional.
    profileComplete: true,
    guest: false,
    updatedAt: now,
  } satisfies FirestoreMemberDoc);
  coreBatch.set(doc(db, 'leagueMemberByUid', claim.authId), {
    uid: claim.authId,
    memberId: target.id,
    createdAt: now,
  });
  coreBatch.delete(doc(db, 'guestClaimsDir', target.id));
  coreBatch.delete(doc(db, 'pendingClaimByUid', claim.authId));
  if (previous) {
    coreBatch.set(doc(db, 'leagueMembers', previous.id), {
      ...previous,
      authUid: '',
      updatedAt: now,
    } satisfies FirestoreMemberDoc);
    for (const m of rawMappings.filter((row) => row.memberId === previous.id)) {
      coreBatch.set(doc(db, 'udiscMappings', m.username), { ...m, ownerUid: '', active: false });
    }
  }
  coreBatch.set(doc(db, 'accountClaims', claim.id), {
    ...claim,
    status: 'approved',
    reviewedAt: now,
  } satisfies FirestoreClaimDoc);
  for (const m of rawMappings.filter((row) => row.memberId === target.id)) {
    coreBatch.set(doc(db, 'udiscMappings', m.username), { ...m, ownerUid: claim.authId });
  }

  const paymentUpdates: FirestorePaymentDoc[] = (
    await Promise.all(
      allTargetAttendance.map(async (a) => {
        const cached = rawPayments.find((p) => p.attendanceId === a.id);
        if (cached) return cached;
        const snap = await getDoc(doc(db, 'leaguePayments', a.id));
        return snap.exists() ? (snap.data() as FirestorePaymentDoc) : null;
      }),
    )
  )
    .filter((p): p is FirestorePaymentDoc => p !== null)
    .map((payment) => ({
      ...payment,
      ownerUid: claim.authId,
      updatedAt: now,
    }));

  try {
    await coreBatch.commit();

    // Update attendance first in batches <= 400 so payment updates always see committed ownerUid.
    for (let i = 0; i < allTargetAttendance.length; i += 400) {
      const attBatch = writeBatch(db);
      for (const a of allTargetAttendance.slice(i, i + 400)) {
        attBatch.set(doc(db, 'leagueAttendance', a.id), { ...a, ownerUid: claim.authId });
      }
      await attBatch.commit();
    }

    // Chunk leaguePayments updates to <= 5 docs so raw existsAfter/getAfter rule calls stay <= 15 (< 20).
    for (let i = 0; i < paymentUpdates.length; i += 5) {
      const payBatch = writeBatch(db);
      for (const payment of paymentUpdates.slice(i, i + 5)) {
        payBatch.set(doc(db, 'leaguePayments', payment.attendanceId), payment);
      }
      await payBatch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `accountClaims/${claim.id}`);
  }
}

export async function saveReviewedHandleAlias({
  username,
  member,
}: {
  username: string;
  member: FirestoreMemberDoc;
}): Promise<void> {
  const handle = validateHandle(username);
  if (!handle) throw new Error('UDisc username is empty');
  try {
    await setDoc(doc(db, 'udiscMappings', handle), {
      username: handle,
      memberId: member.id,
      ownerUid: member.authUid,
      active: true,
      reviewedAt: new Date().toISOString(),
    } satisfies FirestoreMappingDoc);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `udiscMappings/${handle}`);
  }
}

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function commitFirestoreResults({
  eventId,
  state,
  leagueState,
  rows,
  choices,
  filename,
  importedByUid,
}: {
  eventId: string;
  state: DemoState;
  leagueState: FirestoreLeagueStateDoc;
  rows: ResultRow[];
  choices: Record<number, string>;
  filename: string;
  importedByUid: string;
}): Promise<{ repeated: boolean; importId: string }> {
  const preview = reconcile(state, rows, choices, eventId);
  if (!preview.ready) {
    throw new Error('Match each player to a score before saving.');
  }

  const included = preview.resolved
    .filter((r) => r.memberId !== 'exclude')
    .sort((a, b) => a.memberId.localeCompare(b.memberId));
  const canonical = included.map((r) => [r.memberId, r.row]);
  const importId = await sha256Hex(JSON.stringify([eventId, canonical]));
  const now = new Date().toISOString();

  const existingEventResults = state.results.filter((r) => r.eventId === eventId);
  const sameBatch =
    existingEventResults.length === included.length &&
    existingEventResults.every((r) => r.importId === importId);

  if (sameBatch) {
    if (leagueState.resultsReviewRequired) {
      await saveFirestoreLeagueState(leagueState, {
        resultsReviewRequired: false,
        hasResults: included.length > 0,
      });
    }
    return { repeated: true, importId };
  }

  const existingImportSnap = await getDoc(doc(db, 'leagueImports', importId));
  const keepIds = new Set(included.map((r) => `${eventId}__${r.memberId}`));
  const staleResultIds = existingEventResults
    .map((old) => `${eventId}__${old.memberId}`)
    .filter((oldDocId) => !keepIds.has(oldDocId));

  try {
    if (!existingImportSnap.exists()) {
      await setDoc(doc(db, 'leagueImports', importId), {
        id: importId,
        eventId,
        filename: filename.slice(0, 240),
        importedAt: now,
        importedBy: importedByUid,
      });
    }

    for (let i = 0; i < staleResultIds.length; i += 200) {
      const delBatch = writeBatch(db);
      for (const oldDocId of staleResultIds.slice(i, i + 200)) {
        delBatch.delete(doc(db, 'leagueResults', oldDocId));
        delBatch.delete(doc(db, 'myScores', oldDocId));
      }
      await delBatch.commit();
    }

    if (included.length === 0) {
      await setDoc(doc(db, 'leagueState', eventId), {
        ...leagueState,
        eventId,
        resultsReviewRequired: false,
        hasResults: false,
        updatedAt: now,
      } satisfies FirestoreLeagueStateDoc);
    } else {
      const roster = state.attendance.filter((a) => a.eventId === eventId);
      const scores = included.map((r) => ({ memberId: r.memberId, score: r.row.score }));
      const tags = (field: 'spotsyTag' | 'staffordTag') => {
        const { ordered, numbers, duplicate } = tagOrder(scores, roster, field);
        return new Map(ordered.map((r, i) => [r.memberId, duplicate ? 0 : numbers[i]]));
      };
      const spotsy = tags('spotsyTag'),
        stafford = tags('staffordTag');
      // Chunk leagueResults writes to <= 8 rows so raw existsAfter/getAfter rule calls stay <= 16 (< 20).
      for (let i = 0; i < included.length; i += 8) {
        const resBatch = writeBatch(db);
        const slice = included.slice(i, i + 8);
        for (const item of slice) {
          const resultDocId = `${eventId}__${item.memberId}`;
          resBatch.set(doc(db, 'myScores', resultDocId), {
            label: scoreLabel(item.row),
            spotsy: spotsy.get(item.memberId) || 0,
            stafford: stafford.get(item.memberId) || 0,
          });
          resBatch.set(doc(db, 'leagueResults', resultDocId), {
            eventId,
            memberId: item.memberId,
            importId,
            username: item.row.username,
            name: item.row.name,
            pdga: item.row.pdga,
            score: item.row.score,
            scoreSource: item.row.scoreSource,
            aceHoles: item.row.aceHoles,
          });
        }
        if (i + 8 >= included.length) {
          resBatch.set(doc(db, 'leagueState', eventId), {
            ...leagueState,
            eventId,
            resultsReviewRequired: false,
            hasResults: true,
            updatedAt: now,
          } satisfies FirestoreLeagueStateDoc);
        }
        await resBatch.commit();
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `leagueResults (${eventId})`);
  }

  return { repeated: false, importId };
}

export async function loadSyntheticFirestoreRoster(
  eventId: string = DEMO_EVENT_ID,
  adminUid: string,
): Promise<void> {
  const now = new Date().toISOString();
  const baseMembers: Array<{ id: string; name: string; pdga: string; username: string }> = [
    { id: 'sample-alex-a', name: 'Alex River', pdga: '900001', username: 'sample.alex.a' },
    { id: 'sample-alex-b', name: 'Alex River', pdga: '', username: 'sample.alex.b' },
    { id: 'sample-morgan', name: 'Morgan Meadow', pdga: '', username: 'sample.morgan' },
    ...Array.from({ length: 8 }, (_, i) => ({
      id: `sample-player-${i + 4}`,
      name: `Sample Player ${i + 4}`,
      pdga: '',
      username: `sample.player.${i + 4}`,
    })),
  ];

  const [existingResults, existingImports, existingAttendance, existingPayments, existingMembersSnap] =
    await Promise.all([
      getDocs(query(collection(db, 'leagueResults'), where('eventId', '==', eventId))),
      getDocs(query(collection(db, 'leagueImports'), where('eventId', '==', eventId))),
      getDocs(query(collection(db, 'leagueAttendance'), where('eventId', '==', eventId))),
      getDocs(query(collection(db, 'leaguePayments'), where('eventId', '==', eventId))),
      getDocs(collection(db, 'leagueMembers')),
    ]);

  // Delete prior event records in a separate batch first so recreating attendance/payments executes as clean creates.
  if (
    !existingResults.empty ||
    !existingImports.empty ||
    !existingAttendance.empty ||
    !existingPayments.empty
  ) {
    const cleanupBatch = writeBatch(db);
    existingResults.forEach((d) => cleanupBatch.delete(d.ref));
    existingImports.forEach((d) => cleanupBatch.delete(d.ref));
    existingAttendance.forEach((d) => cleanupBatch.delete(d.ref));
    existingPayments.forEach((d) => cleanupBatch.delete(d.ref));
    try {
      await cleanupBatch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `leagueState/${eventId} reset`);
    }
  }

  const existingMemberCreatedAt = new Map(
    existingMembersSnap.docs.map((d) => [d.id, String(d.data().createdAt || now)]),
  );

  const batch = writeBatch(db);
  const paymentDocs: FirestorePaymentDoc[] = [];
  baseMembers.forEach((m, i) => {
    const attendanceId = `${eventId}__${m.id}`;
    batch.set(doc(db, 'leagueMembers', m.id), {
      id: m.id,
      authUid: '',
      name: m.name,
      pdga: m.pdga,
      udiscUsername: m.username,
      profileComplete: true,
      guest: false,
      createdAt: existingMemberCreatedAt.get(m.id) || now,
      updatedAt: now,
    } satisfies FirestoreMemberDoc);
    batch.set(doc(db, 'udiscMappings', m.username), {
      username: m.username,
      memberId: m.id,
      ownerUid: '',
      active: true,
      reviewedAt: 'synthetic fixture',
    } satisfies FirestoreMappingDoc);
    batch.set(doc(db, 'leagueAttendance', attendanceId), {
      id: attendanceId,
      eventId,
      memberId: m.id,
      ownerUid: '',
      memberName: m.name,
      division: DEMO_DIVISIONS[i % 4],
      spotsyTag: i + 1,
      staffordTag: i % 2 ? 100 + i : 0,
      aceRequested: i % 3 !== 0,
      checkedInAt: now,
    } satisfies FirestoreAttendanceDoc);
    paymentDocs.push({
      attendanceId,
      eventId,
      ownerUid: '',
      aceConfirmed: i % 3 !== 0,
      confirmedBy: adminUid,
      updatedAt: now,
    });
  });

  batch.set(doc(db, 'leagueState', eventId), {
    eventId,
    locked: false,
    resultsReviewRequired: false,
    published: false,
    hasResults: false,
    updatedAt: now,
  } satisfies FirestoreLeagueStateDoc);

  batch.set(doc(db, 'leagueCards', eventId), {
    eventId,
    cardsJson: '[]',
    updatedAt: now,
  } satisfies FirestoreLeagueCardsDoc);

  try {
    await batch.commit();
    // Chunk leaguePayments writes to <= 5 docs so raw existsAfter/getAfter rule calls stay <= 15 (< 20).
    for (let i = 0; i < paymentDocs.length; i += 5) {
      const paymentBatch = writeBatch(db);
      for (const payment of paymentDocs.slice(i, i + 5)) {
        paymentBatch.set(doc(db, 'leaguePayments', payment.attendanceId), payment);
      }
      await paymentBatch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `leagueState/${eventId}`);
  }
}

export async function clearFirestoreEventRoster(leagueState: FirestoreLeagueStateDoc): Promise<void> {
  const eventId = leagueState.eventId;
  const now = new Date().toISOString();
  const batch = writeBatch(db);
  const [existingAttendance, existingPayments] = await Promise.all([
    getDocs(query(collection(db, 'leagueAttendance'), where('eventId', '==', eventId))),
    getDocs(query(collection(db, 'leaguePayments'), where('eventId', '==', eventId))),
  ]);
  existingAttendance.forEach((d) => batch.delete(d.ref));
  existingPayments.forEach((d) => batch.delete(d.ref));
  batch.set(doc(db, 'leagueState', eventId), {
    eventId,
    locked: false,
    resultsReviewRequired: leagueState.hasResults,
    published: false,
    hasResults: leagueState.hasResults,
    updatedAt: now,
  } satisfies FirestoreLeagueStateDoc);
  batch.set(doc(db, 'leagueCards', eventId), {
    eventId,
    cardsJson: '[]',
    updatedAt: now,
  } satisfies FirestoreLeagueCardsDoc);

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `leagueAttendance (${eventId})`);
  }
}

export async function deleteLeagueResults(leagueState: FirestoreLeagueStateDoc): Promise<void> {
  const snap = await getDocs(
    query(collection(db, 'leagueResults'), where('eventId', '==', leagueState.eventId)),
  );
  const now = new Date().toISOString();
  if (snap.docs.length === 0) {
    await setDoc(doc(db, 'leagueState', leagueState.eventId), {
      ...leagueState,
      hasResults: false,
      resultsReviewRequired: false,
      updatedAt: now,
    } satisfies FirestoreLeagueStateDoc);
    return;
  }
  for (let i = 0; i < snap.docs.length; i += 400) {
    const batch = writeBatch(db);
    for (const d of snap.docs.slice(i, i + 400)) {
      batch.delete(d.ref);
    }
    if (i + 400 >= snap.docs.length) {
      batch.set(doc(db, 'leagueState', leagueState.eventId), {
        ...leagueState,
        hasResults: false,
        resultsReviewRequired: false,
        updatedAt: now,
      } satisfies FirestoreLeagueStateDoc);
    }
    await batch.commit();
  }
}

export function tagOrder<T extends { memberId: string; score: number }>(
  results: T[],
  attendance: Attendance[],
  field: 'spotsyTag' | 'staffordTag',
) {
  const ordered = results
    .flatMap((r) => {
      const tag = attendance.find((a) => a.memberId === r.memberId)?.[field];
      return tag ? [{ ...r, tag }] : [];
    })
    .sort((a, b) => a.score - b.score || a.tag - b.tag);
  const numbers = ordered.map((e) => e.tag).sort((a, b) => a - b);
  return { ordered, numbers, duplicate: new Set(numbers).size !== numbers.length };
}
export function scoreLabel(row: { scoreSource: string; score: number }) {
  if (!/relative/i.test(row.scoreSource)) return row.score + ' strokes';
  return row.score === 0 ? 'Even' : row.score > 0 ? '+' + row.score : String(row.score);
}
