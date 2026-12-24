// Wuthering Tools+ — a page that opens on a team starts at its top (batch 36).
//
// An open team is a query of the list's own page (/teams?team=<id>, /build-team?team=<id>) or, on /rotation, the hash
// (#chars=…, #team=…), and the router keeps the scroll on both. So a team picked far down the list opened in the middle:
// 1,345 px down its own page on a phone. Only the step from a list to a team counts: from one team to the next the place is
// kept, and Back has its saved position.
//
// A hash that holds values is no place on the page either: the router's own rule for a guide's section looks for an element
// of that name, finds none, and leaves the scroll of the page before. /rotation#chars=… opened from far down another page
// stood 68 px down, its head cut off.
import type { LocationQuery } from "vue-router";

interface Place {
  path: string;
  query: LocationQuery;
  hash: string;
}

const namesTeam = (p: Place): boolean => !!p.query.team || (p.path === "/rotation" && /[#&](team|chars)=/.test(p.hash));
const holdsValues = (p: Place): boolean => /[#&][\w-]+=/.test(p.hash);

export const startsAtTop = (to: Place, from: Place): boolean =>
  to.path === from.path ? namesTeam(to) && !namesTeam(from) : holdsValues(to);
