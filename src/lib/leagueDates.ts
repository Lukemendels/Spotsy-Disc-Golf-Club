// League dates are Virginia calendar days, even for players travelling out of state.
const eastern = 'America/New_York';
const dayFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: eastern,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function clubDay(now = new Date()) {
  const parts = dayFormat.formatToParts(now);
  return ['year', 'month', 'day'].map((key) => parts.find((p) => p.type === key)!.value).join('-');
}

export function isThursday(day: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const date = new Date(day + 'T12:00:00Z');
  return date.getUTCDay() === 4 && date.toISOString().startsWith(day);
}

export function nextThursday(day: string, taken: string[] = []) {
  const date = new Date(day + 'T12:00:00Z');
  date.setUTCDate(date.getUTCDate() + ((11 - date.getUTCDay()) % 7));
  while (taken.includes(date.toISOString().slice(0, 10))) date.setUTCDate(date.getUTCDate() + 7);
  return date.toISOString().slice(0, 10);
}

export function nightId(day: string) {
  if (!isThursday(day)) throw new Error('Choose a Thursday for league night.');
  return 'thursday-' + day;
}

export function nightDate(id: string) {
  const day = id.slice('thursday-'.length);
  return id.startsWith('thursday-') && isThursday(day) ? day : '';
}

export function nightLabel(day: string) {
  return new Date(day + 'T12:00:00Z').toLocaleDateString('en-US', {
    timeZone: eastern,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function checkInDay(value: string, today: string) {
  if (value === 'thursday' || value === 'sample-thursday') return nextThursday(today);
  return isThursday(value) ? value : '';
}

export function shotgunStart(day: string) {
  // 18:00 Eastern is either 22:00 or 23:00 UTC. Determine the offset on the event day.
  const at22 = new Date(day + 'T22:00:00Z');
  const hour = Number(
    new Intl.DateTimeFormat('en-US', {
      timeZone: eastern,
      hour: 'numeric',
      hourCycle: 'h23',
    }).format(at22),
  );
  return new Date(at22.getTime() + (18 - hour) * 3600000).toISOString();
}

// A visiting organizer may be using a phone set to a different time zone.
export function virginiaStart(day: string, time: string) {
  const clock = new Intl.DateTimeFormat('en-GB', {
    timeZone: eastern,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  for (const offset of ['-04:00', '-05:00']) {
    const instant = new Date(day + 'T' + time + ':00' + offset);
    if (Number.isFinite(+instant) && clubDay(instant) === day && clock.format(instant) === time)
      return instant.toISOString();
  }
  throw new Error('Choose a valid local date and time.');
}
