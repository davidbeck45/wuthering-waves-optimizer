// Worker entry for the /rankings page: Riley's solve/solver.ts registers its `onmessage` handler when it
// finds itself in a worker scope (no `document`, a `self`), so importing it is most of the job.
// Wuthering Tools+ adds two messages of its own, since the solver in this worker builds the rows:
// the player's "My build" substat spreads, and the player's account state (the `mine` cost).
// And the Riley run seam's requests (src/sim/engine/rileyWorker.ts, Wave 0): `mine` solves and traced runs as
// plain RunLite data for the pages built on it — answered here so there is one solver worker entry.
import "@skittle/solve/solver";
import * as solver from "@skittle/solve/solver";
import * as teamrun from "@skittle/solve/teamrun";
import * as stats from "@skittle/engine/def/stats";
import * as model from "@skittle/page/model";
import * as substats from "@skittle/echoes/substats";
// the enemy profile's modules (the ToA clear check — src/sim/endgame/effects.ts)
// engine/gear and engine/context before Riley's c37c7f4 rebuild: def/gear holds Gear / Buff / Debuff, hooks/context is
// his kit-facing barrel over hooks/reads, statwrite, stacks and queue (the hooks src/sim/endgame/effects.ts calls)
import * as gear from "@skittle/engine/def/gear";
import * as context from "@skittle/engine/hooks/context";
import * as status from "@skittle/resonators/status";
import * as unison from "@skittle/resonators/unison";
import * as profile from "@skittle/shared/profile";
import { setAccountState, setMySubstat } from "@skittle/solve/solver";
import { customSubstats } from "@skittle/echoes/substats";
import { createRileyHandler } from "../engine/rileyWorker";
import { WUWA_CALC_COMMIT } from "../engine/engineCommit";

interface MyBuildsMessage {
  type: "mySubstats";
  builds: Array<{ name: string; key: string; rolls: Array<{ kind: string; value: number }> }>;
  clear?: string[];
}
interface AccountMessage {
  type: "accountState";
  entries: Record<string, { sequence: number; weapon: string | null; refine: number; owned: boolean }> | null;
  key: string;
}

const seam = createRileyHandler(
  { solver, teamrun, stats, model, substats, commit: WUWA_CALC_COMMIT, floor: { gear, context, status, unison, profile } },
  (message) => self.postMessage(message),
);

const riley = self.onmessage;
self.onmessage = (event: MessageEvent<MyBuildsMessage | AccountMessage | unknown>) => {
  const data = event.data as MyBuildsMessage | AccountMessage | null;
  if (data && typeof data === "object" && data.type === "mySubstats") {
    for (const name of data.clear ?? []) setMySubstat(name, null);
    for (const b of data.builds) setMySubstat(b.name, b.rolls.length ? customSubstats("My build", b.rolls) : null, b.key);
    return;
  }
  if (data && typeof data === "object" && data.type === "accountState") {
    setAccountState(data.entries, data.key);
    return;
  }
  if (seam(event.data)) return;
  riley?.call(self, event as MessageEvent);
};
