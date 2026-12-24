// Wuthering Tools+: what the live line knows (README, "Live team damage in the calculator"). It copies the open
// resonator's gear when the calculator opens them, waits for an edit, and asks wuwa_calc for their team before and after
// it. Nothing is asked, and the engine is not started, before the first edit. It writes nothing but an Undo.
import { computed, onBeforeUnmount, shallowRef, toRaw, watch } from "vue";
import { useCharacterStore } from "../../stores/character";
import { useInventoryStore } from "../../stores/inventory";
import { useTeamRotationsStore } from "../../stores/teamRotations";
import { rileyClient, type RileyClient } from "../engine/rileyClient";
import { warningLine, wornAccountKey, type RileyAccount } from "../engine/rileyRun";
import { accountAdoptions } from "../storage/crossTabSync";
import { autoTeamBuffs } from "../teamContext/autoTeamBuffs";
import { canTakeBack, editOf, gearOf, gearText, takeBack, type Edit, type EditStores, type Gear } from "./gear";
import { accountWith, figureOf, notModelled, teamsOf, type Figure, type LiveAccount, type LiveEngine, type SavedTeam } from "./liveTeam";

/** From the last keystroke of an edit to the question. With the answer's tenth of a second: a third of a second. */
export const SETTLE_MS = 200;
/** sessionStorage: the team open on Teams (TeamRotations.vue ACTIVE_TEAM_ID_KEY), else the one Build my team opened last
 *  (its LAST_TEAM_KEY, not imported: that module is the whole page's) */
export const OPENED_TEAM_KEYS = ["teamRotationsActiveTeamId", "wtplus:buildTeam:lastTeam"];

/** The question waits until the page has drawn the calculator's own answer to the edit: `work` runs in the next idle
 *  moment (at the latest after a second and a half), or at once in a browser without one. Returns what calls it off. */
function whenIdle(work: () => void): () => void {
  if (typeof requestIdleCallback !== "function") return work(), () => {};
  const id = requestIdleCallback(work, { timeout: 1500 });
  return () => cancelIdleCallback(id);
}

type Note = "noTeam" | "otherBuild" | "noRotation" | "noEngine";
export type LiveLine =
  | { kind: "working" }
  /** `text`: why no percentage may stand; "" where it does */
  | { kind: "team"; team: SavedTeam; before: number; now: number; text: string; otherRotation: boolean; warning: string; busy: boolean }
  /** nothing to compare: no saved team, a team on another build, an engine that did not start */
  | { kind: "note"; note: Note; team: SavedTeam | null };

/** Said once until the page is loaded again: a line that repeats itself at every edit is in the way. */
const saidOnce = new Set<string>();
export const forgetSaid = (): void => saidOnce.clear();

const lastOpened = (): string[] => {
  try {
    return OPENED_TEAM_KEYS.flatMap((key) => sessionStorage.getItem(key) ?? []);
  } catch {
    return [];
  }
};

const engineOf = (client: RileyClient, signal: AbortSignal): LiveEngine => ({
  teamKeysFor: (ids) => client.teamKeysFor(ids, signal),
  solveMine: (keys, account) => client.solveMine(keys, { account, signal }),
  wornOf: (solves, account) => client.wornOf(solves, { account, signal }),
});

interface Worn {
  gear: Gear;
  /** what wuwa_calc sees of it: two edits it cannot tell apart are no edit */
  key: string;
}

export function useLiveLink(character: () => string, options: { client?: RileyClient; onUndo?: () => void } = {}) {
  const characterStore = useCharacterStore();
  const inventoryStore = useInventoryStore();
  const teamStore = useTeamRotationsStore();
  const line = shallowRef<LiveLine | null>(null);
  const edits = shallowRef<Array<{ before: Worn; edit: Edit }>>([]);

  const record = () => (characterStore.characters as Record<string, Record<string, unknown>>)[character()];
  const buildId = () => String(record()?.activeBuildId ?? "");
  const readGear = (): Gear => gearOf(record(), inventoryStore.echoes as unknown[]);
  const accountNow = (): LiveAccount => ({ characters: toRaw(characterStore.characters), echoes: toRaw(inventoryStore.echoes), auto: autoTeamBuffs.value });
  const savedTeams = (): SavedTeam[] => (teamStore.teams ?? []) as SavedTeam[];

  const wornOf = (gear: Gear): Worn => {
    const alone: SavedTeam = { id: "", characterIds: [character()] };
    return { gear, key: wornAccountKey(accountWith(gear, character(), alone, { ...accountNow(), characters: { [character()]: toRaw(record()) ?? {} } })) };
  };

  let opened: Worn;
  let last: Worn;
  let teamId: string | null = null;
  /** an edit on its way to `settle`: called, it is called off */
  let waiting: (() => void) | null = null;
  let running: AbortController | null = null;
  let adopted = accountAdoptions.value;

  const quiet = (): void => {
    waiting?.();
    waiting = null;
    running?.abort();
    running = null;
  };
  const open = (): void => {
    quiet();
    opened = last = wornOf(readGear());
    teamId = null;
    edits.value = [];
    line.value = null;
  };

  const noteId = (note: Note): string => (note === "noEngine" ? note : `${note}|${character()}`);
  const sayOnce = (note: Note, team: SavedTeam | null = null): void => {
    const id = noteId(note);
    line.value = saidOnce.has(id) ? null : { kind: "note", note, team };
    saidOnce.add(id);
  };

  /** The team the line follows: the one already followed, the one last opened, else the strongest on the gear before. */
  async function chooseTeam(engine: LiveEngine, account: LiveAccount): Promise<{ team: SavedTeam; before: { account: RileyAccount; figure: Figure } } | null> {
    const mine = teamsOf(character(), savedTeams(), account);
    if (!mine.length) return sayOnce("noTeam"), null;
    const playable = mine.filter((t) => t.onOpenBuild).map((t) => t.team);
    if (!playable.length) return sayOnce("otherBuild", mine[0]!.team), null;
    const first = [teamId, ...lastOpened()].flatMap((id) => playable.find((t) => String(t.id) === id) ?? [])[0];
    let best: { team: SavedTeam; before: { account: RileyAccount; figure: Figure } } | null = null;
    for (const team of first ? [first, ...playable.filter((t) => t !== first)] : playable) {
      const at = accountWith(opened.gear, character(), team, account);
      const figure = await figureOf(engine, team, at);
      if (figure && (!best || figure.row.total > best.before.figure.row.total)) best = { team, before: { account: at, figure } };
      if (best && team === first) break;
    }
    if (!best) sayOnce("noRotation", playable[0]!);
    return best;
  }

  async function compare(): Promise<void> {
    running?.abort();
    const { signal } = (running = new AbortController());
    const shown = line.value;
    // where the last edit ended without a figure, the next one does not announce that it is trying again
    const silent = (["noEngine", "noRotation"] as const).some((note) => saidOnce.has(noteId(note)));
    line.value = shown?.kind === "team" ? { ...shown, busy: true } : silent ? null : { kind: "working" };
    const account = accountNow();
    const gear = last.gear;
    try {
      const engine = engineOf(options.client ?? rileyClient(), signal);
      const chosen = await chooseTeam(engine, account);
      if (signal.aborted || !chosen) return;
      const { team, before } = chosen;
      teamId = String(team.id);
      const at = accountWith(gear, character(), team, account);
      const figure = await figureOf(engine, team, at);
      if (signal.aborted) return;
      if (!figure) {
        line.value = { kind: "team", team, before: before.figure.row.total, now: 0, text: "wuwa_calc has no rotation for this team after the change", otherRotation: false, warning: "", busy: false };
        return;
      }
      const now = { account: at, figure };
      const { warning, warningFloor } = figure.row;
      line.value = {
        kind: "team",
        team,
        before: before.figure.row.total,
        now: figure.row.total,
        text: notModelled(character(), before, now),
        otherRotation: figure.teamKey !== before.figure.teamKey,
        warning: warning && !before.figure.row.warning ? warningLine(warning, warningFloor) : "",
        busy: false,
      };
    } catch {
      // the engine did not load or fell over (`figureOf` answers null for a team it refuses): one word, and the
      // calculator goes on as it is
      if (!signal.aborted) sayOnce("noEngine");
    }
  }

  /** The stores came to rest: is what stands there an edit? */
  function settle(): void {
    waiting = null;
    const worn = wornOf(readGear());
    if (adopted !== accountAdoptions.value) {
      adopted = accountAdoptions.value;
      // another tab's edit is not one of this visit, and nothing here may take it back
      if (worn.key !== last.key) return open();
    }
    if (worn.key === last.key) {
      last = worn;
      return;
    }
    edits.value = [...edits.value, { before: last, edit: editOf(last.gear, worn.gear) }];
    last = worn;
    follow();
  }

  function follow(): void {
    if (last.key !== opened.key) return void compare();
    // back where it was, by hand or by Undo
    quiet();
    edits.value = [];
    line.value = null;
  }

  const lastEdit = computed(() => edits.value[edits.value.length - 1] ?? null);
  const canUndo = computed(() => !!lastEdit.value && canTakeBack(lastEdit.value.edit, inventoryStore.echoes as unknown[]));

  function undo(): void {
    if (waiting) {
      waiting();
      settle(); // an edit still on its way is the last one
    }
    const step = lastEdit.value;
    if (!step || !canUndo.value) return;
    takeBack({ character: characterStore, inventory: inventoryStore } as unknown as EditStores, character(), step.edit);
    edits.value = edits.value.slice(0, -1);
    last = wornOf(readGear());
    options.onUndo?.();
    follow();
  }

  open();
  watch(
    () => [character(), buildId()].join("|"),
    () => open(),
    { flush: "post" },
  );
  watch(
    () => gearText(record(), inventoryStore.echoes as unknown[]),
    () => {
      waiting?.();
      const timer = setTimeout(() => (waiting = whenIdle(settle)), SETTLE_MS);
      waiting = () => clearTimeout(timer);
    },
    { flush: "post" },
  );
  // the team followed was deleted, or its members or builds changed
  watch(
    () => JSON.stringify(savedTeams().map((t) => [t.id, t.characterIds, t.buildIds])),
    () => {
      if (line.value) void compare();
    },
    { flush: "post" },
  );
  onBeforeUnmount(quiet);

  /** Until the next edit: an answer still on its way is not one, and would put the line back. */
  function hide(): void {
    running?.abort();
    line.value = null;
  }

  return { line, canUndo, undo, hide };
}
