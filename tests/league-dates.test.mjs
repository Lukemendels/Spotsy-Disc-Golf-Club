import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  checkInDay,
  clubDay,
  isThursday,
  nextThursday,
  nightDate,
  nightId,
  shotgunStart,
  virginiaStart,
} from '../src/lib/leagueDates.ts';
import { checkInFormValues, initialState, reconcile } from '../src/lib/memberDemo.ts';

test('the club day follows Virginia time and handles DST and New Year', () => {
  assert.equal(clubDay(new Date('2027-01-01T04:59:59Z')), '2026-12-31');
  assert.equal(clubDay(new Date('2027-01-01T05:00:00Z')), '2027-01-01');
  assert.equal(shotgunStart('2027-03-11'), '2027-03-11T23:00:00.000Z');
  assert.equal(shotgunStart('2027-03-18'), '2027-03-18T22:00:00.000Z');
  assert.equal(nextThursday('2026-12-31', ['2026-12-31', '2027-01-07']), '2027-01-14');
});

test('old printed links follow the next Thursday, dated links stay pinned and invalid links fail closed', () => {
  for (const link of ['thursday', 'sample-thursday']) {
    assert.equal(checkInDay(link, '2026-12-17'), '2026-12-17');
    assert.equal(checkInDay(link, '2026-12-18'), '2026-12-24');
  }
  assert.equal(checkInDay('2026-12-17', '2026-12-24'), '2026-12-17');
  for (const bad of ['2026-12-18', '2027-02-32', 'other', '', '2026-12-17/other']) {
    assert.equal(isThursday(bad), false);
    assert.throws(() => nightId(bad));
    assert.equal(checkInDay(bad, '2026-12-24'), '');
  }
  assert.equal(nightDate(nightId('2027-01-07')), '2027-01-07');
});

test('prior tags, payments requested and attendance never qualify a player for another date', () => {
  const s = initialState();
  const memberId = s.members[0].id;
  const first = nightId('2026-12-17'),
    second = nightId('2026-12-24');
  s.attendance = [
    { id: 'one', eventId: first, memberId, division: 'MA3', spotsyTag: 24, aceRequested: true },
  ];
  assert.equal(checkInFormValues(s, memberId, first).tag, '24');
  assert.deepEqual(checkInFormValues(s, memberId, second), {
    division: 'MA4',
    tag: '',
    stafford: '',
    ace: false,
  });
  const rows = [{ username: '', name: 'Alex', score: 0, pdga: '' }];
  assert.equal(reconcile(s, rows, { 0: memberId }, second).ready, false);
  s.attendance.push({ ...s.attendance[0], id: 'two', eventId: second, spotsyTag: 2 });
  assert.equal(checkInFormValues(s, memberId, second).tag, '2');
  assert.equal(reconcile(s, rows, { 0: memberId }, second).ready, true);
});

test('event and casual tee times stay in Virginia across clock changes', () => {
  assert.equal(virginiaStart('2027-01-09', '10:00'), '2027-01-09T15:00:00.000Z');
  assert.equal(virginiaStart('2027-07-09', '10:00'), '2027-07-09T14:00:00.000Z');
  assert.throws(() => virginiaStart('2027-03-14', '02:15'));
});
