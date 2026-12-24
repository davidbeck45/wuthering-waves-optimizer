// Wuthering Tools+ — a team opened from a list starts at its top (batch 36).
//
// An open team is a query of the list's own page (/teams?team=<id>, /build-team?team=<id>), and the router keeps the scroll on
// a query change. So a team picked far down the list opened in the middle: 1,345 px down its own page on a phone. Only the
// step from a list to a team counts: from one team to the next the place is kept, and Back has its saved position.
import type { LocationQuery } from "vue-router";

interface Place {
  path: string;
  query: LocationQuery;
}

export const opensTeam = (to: Place, from: Place): boolean => to.path === from.path && !!to.query.team && !from.query.team;
