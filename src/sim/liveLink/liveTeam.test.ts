// @vitest-environment node
// Wuthering Tools+: the live line's figures on Riley's real engine, for the made-up account of the assistant's tests. The
// "before" is the figure Energy check and Teams show for the team, an edit moves it, and where the edited piece is not
// on the engine's list there is a sentence and no percentage.
import { beforeAll, describe, expect, it } from "vitest";
import fixture from "../ai/__fixtures__/aiAccount.json";
import { parseExport } from "../cli/exportShape";
import { measureComposition } from "../energy/energyCheck";
import { engineOfHeadless } from "../energy/energyCli";
import { rileyHeadless } from "../engine/rileyNode";
import type { RileyAccount } from "../engine/rileyRun";
import { gearOf, type Gear } from "./gear";
import { accountWith, figureOf, notModelled, teamsOf, type Figure, type LiveAccount, type LiveEngine, type SavedTeam } from "./liveTeam";

/* eslint-disable @typescript-eslint/no-explicit-any, no-unused-vars -- plain store data; the parameters of function types */
const exp = parseExport(fixture, "aiAccount.json");
const account: LiveAccount = { characters: exp.characters as any, echoes: exp.inventory.echoes as any[], auto: false };
const team = exp.teams[0] as SavedTeam;
const worn = (): Gear => gearOf(account.characters.Aemeath, account.echoes);
const first = (gear: Gear): any => gear.worn[gear.record.echoes[0].echoId];

/** two of the five wear another set: no whole set is left */
const mixSets = (gear: Gear): void => [1, 3].forEach((slot) => (gear.worn[gear.record.echoes[slot].echoId].echoSet = "MidnightVeil"));

async function run(gear: Gear): Promise<{ account: RileyAccount; figure: Figure }> {
  const at = accountWith(gear, "Aemeath", team, account);
  const riley = await rileyHeadless(at);
  const engine: LiveEngine = { teamKeysFor: async (ids) => riley.teamKeysFor(ids), solveMine: async (keys) => riley.solveMine(keys), wornOf: async (solves) => riley.wornOf(solves) };
  return { account: at, figure: (await figureOf(engine, team, at))! };
}
let before: Awaited<ReturnType<typeof run>>;
beforeAll(async () => {
  before = await run(worn());
}, 60_000);

const edited = async (change: (gear: Gear) => void) => {
  const gear = worn();
  change(gear);
  const now = await run(gear);
  return { share: now.figure.row.total / before.figure.row.total - 1, text: notModelled("Aemeath", before, now) };
};

describe("the figure", () => {
  it("before the edit is the one Energy check shows", async () => {
    const riley = await rileyHeadless(exp);
    const energy = await measureComposition(engineOfHeadless(riley), team.characterIds as string[]);
    expect(before.figure.row.total).toBeGreaterThan(100_000);
    expect(before.figure.row.total).toBeCloseTo(energy.status === "ok" ? energy.energy.total : 0, 1);
  }, 60_000);

  it("moves with a substat, a sequence and a rank, and stands on what is worn", async () => {
    const substat = await edited((g) => {
      const echo = first(g);
      echo.echoSubStatsType1 = echo.echoSubStatsValue1 = null;
    });
    expect(substat.share).toBeLessThan(-0.005);
    expect(substat.text).toBe("");
    const s0 = await edited((g) => Object.values<any>(g.record.resonanceChains).forEach((node) => (node.isEnabled = false)));
    expect(s0.share).toBeLessThan(-0.3);
    expect(s0.text).toBe("");
    const r1 = await edited((g) => (g.record.weapons[g.record.weapon] = { ...g.record.weapons[g.record.weapon], refinement: "1" }));
    expect(r1.share).toBeLessThan(-0.05);
    expect(r1.text).toBe("");
  }, 60_000);
});

describe("the sequence the calculator's track shows", () => {
  const at = (off: RegExp): number => {
    const gear = worn();
    for (const [key, node] of Object.entries<any>(gear.record.resonanceChains)) if (off.test(key)) node.isEnabled = false;
    return accountWith(gear, "Aemeath", team, account).entries.Aemeath!.sequence;
  };
  it("is read after a press on S1, which leaves the other stance's variants on", () => {
    expect(at(/^$/)).toBe(6);
    // what the press writes in the stance Tune Rupture: the Fusion Burst entries of S2 and S6 stay on
    expect(at(/Node[2-6](?!.*FusionBurst)/)).toBe(1);
    expect(at(/Node[4-6](?!.*FusionBurst)/)).toBe(3);
  });
});

describe("a piece wuwa_calc has no entry for", () => {
  it("gets a sentence that names it", async () => {
    const noSet = await edited(mixSets);
    expect(noSet.text).toBe("wuwa_calc has no such set for Aemeath");
    const four = await edited((g) => {
      const slot = g.record.echoes[4];
      delete g.worn[slot.echoId];
      slot.echoId = null;
    });
    expect(four.text).toBe("wuwa_calc cannot run Aemeath with an empty echo slot");
    const bare = await edited((g) => {
      g.record.echoes = {};
      g.worn = {};
    });
    expect(bare.text).toBe("wuwa_calc cannot run Aemeath without echoes");
  }, 60_000);

  it("is said of the gear before the edit too: a percentage against a stand-in is no percentage", async () => {
    const gear = worn();
    mixSets(gear);
    expect(notModelled("Aemeath", await run(gear), before)).toBe("wuwa_calc could not count what Aemeath wore before");
  }, 60_000);
});

describe("whose team it is", () => {
  it("is any saved team of three with the resonator, not one with an empty slot", () => {
    const pair = { id: "pair", characterIds: ["Aemeath", "Mornye", null] };
    const other = { id: "other", characterIds: ["Augusta", "Mornye", "Lynae"] };
    expect(teamsOf("Aemeath", [pair, other, team], account).map((t) => t.team.id)).toEqual([team.id]);
    expect(teamsOf("Augusta", [pair, other, team], account).map((t) => t.team.id)).toEqual(["other"]);
  });
  it("knows a team that runs another build of the resonator", () => {
    const open = account.characters.Aemeath.activeBuildId;
    const second = { ...account, characters: { ...account.characters, Aemeath: { ...account.characters.Aemeath, builds: [...account.characters.Aemeath.builds, { ...account.characters.Aemeath.builds[0], id: "second", name: "Second" }] } } };
    const on = (id: string) => teamsOf("Aemeath", [{ ...team, buildIds: [id, null, null] }], second)[0]!.onOpenBuild;
    expect(on(open)).toBe(true);
    expect(on("second")).toBe(false);
  });
});
