// Wuthering Tools+: the player's word that a saved team stays as it is, on the team itself (`held`, syncNotice/teamOrigin.ts).
import { nextTick } from "vue";
import { useTeamRotationsStore } from "../../stores/teamRotations";
import { accountStoresRefused } from "../storage/persistGuard";
import type { TeamOriginFields } from "../syncNotice/teamOrigin";
import { liftTried } from "./history";

type Marked = TeamOriginFields & { id: string };
const store = (): { teams: Marked[]; $patch: (fn: (s: { teams: Marked[] }) => void) => void } => useTeamRotationsStore() as never;

/** These teams stay as they are until a sync by hand. False when the browser would not store it, and then none is marked. */
export async function holdTeams(ids: readonly string[], word: NonNullable<TeamOriginFields["held"]>): Promise<boolean> {
  const was = new Map(store().teams.filter((t) => ids.includes(t.id) && t.held !== word).map((t) => [t.id, t.held]));
  if (!was.size) return true;
  const put = (held: (id: string) => TeamOriginFields["held"]): void =>
    store().$patch((s) => {
      for (const t of s.teams) {
        if (!was.has(t.id)) continue;
        const next = held(t.id);
        if (next) t.held = next;
        else delete t.held;
      }
    });
  put(() => word);
  await nextTick();
  if (!accountStoresRefused()) return true;
  put((id) => was.get(id));
  await nextTick();
  return false;
}

/** A sync by hand: these teams follow again. Writes only where there is something to lift. */
export function liftHolds(ids: readonly string[]): void {
  if (store().teams.some((t) => t.held && ids.includes(t.id))) store().$patch((s) => s.teams.forEach((t) => ids.includes(t.id) && delete t.held));
  liftTried(ids);
}
