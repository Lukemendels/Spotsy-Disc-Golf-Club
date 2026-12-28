import type { FirestoreMemberDoc } from './leagueFirestore';

// Keep the stable document key in form values. Show recognizable details at the table.
export function playerLabel(members: FirestoreMemberDoc[], id: string) {
  const member = members.find((m) => m.id === id);
  if (!member) return 'Player unavailable';
  const sameName = members.filter((m) => m.name.trim().toLowerCase() === member.name.trim().toLowerCase());
  if (sameName.length === 1) return member.name;
  const detail = member.udiscUsername
    ? '@' + member.udiscUsername
    : member.pdga
      ? 'PDGA #' + member.pdga
      : 'Player ' + (sameName.indexOf(member) + 1);
  return member.name + ' · ' + detail;
}
