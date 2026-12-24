// Wuthering Tools+ Echo Lab page — the view model (filters, sort, the feed list, line colours) on a real best-owner
// result of the public test account, and the "re-roll first" rule the re-roll tab and the calculator panel share.
import { describe, expect, it } from "vitest";
import fixture from "./__fixtures__/echoLabAccount.json";
import { createLabSession, NEEDS_FIVE_ECHOES, type LabAccount } from "./core";
import { bestOwners, type BestOwnerResult } from "./bestOwner";
import { engineView } from "./engineView";
import { rerollAdvice, type LockPlan } from "./rerollAdvice";
import { MIN_PLAN_GAIN, pickRerollFirst, rerollOptionsFor } from "./rerollPick";
import { benchmarkMany } from "./pass";
import { menuEnergyRegen } from "../energy/energyHave";
import {
  noOwnerText,
  slotSentence,
  DEFAULT_FILTERS,
  activeFilterCount,
  echoCountText,
  echoName,
  leftOutNote,
  feedCaution,
  notComparedText,
  erFloorLine,
  applyFilters,
  feedGroups,
  feedListText,
  lineTier,
  reasonText,
  scoreBand,
  setLabel,
  setNames,
  sortRows,
  characterName,
  characterNames,
  progressName,
  verdictWord,
  showsVerdict,
  withoutBlanks,
  worthwhilePlan,
  gainPct,
  MAIN_LABELS,
} from "./echoLabView";

const account = fixture as unknown as LabAccount;
const quiet = { yieldMs: 0 };
const T = 60_000;

const plan = (gainPerTransducer: number, expectedGain = gainPerTransducer): LockPlan => ({
  locks: 4,
  lockedFields: [1, 2, 3, 4],
  rerolledFields: [5],
  cost: 1,
  method: "counted",
  pImprove: 0.5,
  expectedGain,
  expectedChange: 0,
  p10: 0,
  p50: 0,
  p90: 0,
  bestOf: [expectedGain],
  top: { gain: 0, lines: [], chance: 0 },
  gainPerTransducer,
  transducersPerSuccess: 2,
});

describe("echoCountText", () => {
  it("counts one echo as one", () => {
    expect([0, 1, 1267].map(echoCountText)).toEqual(["0 echoes", "1 echo", "1,267 echoes"]);
  });
});

describe("a resonator's name", () => {
  it("is the one every other plus page writes, and the roster's own name still finds it", () => {
    expect(characterName("RoverAeroMale")).toBe("Aero Rover");
    expect(characterName("YangyangXuanling")).toBe("Xuanling");
    expect(characterNames("YangyangXuanling")).toContain("Yangyang: Xuanling");
  });
  it("stands on a run's progress line in words: a resonator's or an echo's", () => {
    expect(progressName("RoverAeroFemale")).toBe("Aero Rover");
    expect(progressName("NightmareTambourinist")).toBe(echoName("NightmareTambourinist"));
    expect(echoName("NightmareTambourinist")).not.toBe("NightmareTambourinist");
  });
});

describe("withoutBlanks", () => {
  const result = (echoes: Array<string | null>): BestOwnerResult => ({ echoes: echoes.map((echo, i) => ({ echoId: `e${i}`, echo })) }) as unknown as BestOwnerResult;
  it("leaves the inventory's empty entries out, and hands an inventory without any back as it is", () => {
    expect(withoutBlanks(result(["Cruisewing", null, "Heron"])).echoes.map((e) => e.echoId)).toEqual(["e0", "e2"]);
    const whole = result(["Cruisewing"]);
    expect(withoutBlanks(whole)).toBe(whole);
  });
  it("keeps an echo that only lacks its name: a set, a main stat or a substat makes it a real one", () => {
    const rows = [{ echoId: "blank", echo: null, set: null, main: null, lines: 0 }, { echoId: "lines", echo: null, set: null, main: null, lines: 5 }, { echoId: "set", echo: null, set: "MoltenRift", main: null, lines: 0 }, { echoId: "main", echo: null, set: null, main: "ATK", lines: 0 }];
    expect(withoutBlanks({ echoes: rows } as unknown as BestOwnerResult).echoes.map((e) => e.echoId)).toEqual(["lines", "set", "main"]);
  });
});

describe("verdictWord", () => {
  it("says Equip on an echo that makes a build stronger, and the verdict on every other", () => {
    expect(verdictWord({ verdict: "keep", reason: "upgrade" })).toBe("Equip");
    expect(verdictWord({ verdict: "keep", reason: "worn" })).toBe("Keep");
    expect(verdictWord({ verdict: "spare", reason: "close" })).toBe("Spare");
    expect(verdictWord({ verdict: "feed", reason: "no-gain" })).toBe("Feed");
  });
  it("the filter goes by the word on the echo: Keep lists none that says Equip", () => {
    const equip = { verdict: "keep", reason: "upgrade" } as const;
    expect([showsVerdict(equip, "upgrade"), showsVerdict(equip, "keep"), showsVerdict(equip, "all")]).toEqual([true, false, true]);
    expect(showsVerdict({ verdict: "keep", reason: "worn" }, "keep")).toBe(true);
  });
});

describe("re-roll first (pickRerollFirst)", () => {
  it("picks the plan that pays most per Transducer, skips plans below the threshold, breaks ties by gain then slot", () => {
    expect(pickRerollFirst([])).toBeNull();
    expect(pickRerollFirst([{ slot: 0, recommended: null }])).toBeNull();
    expect(pickRerollFirst([{ slot: 1, recommended: plan(0.01, MIN_PLAN_GAIN / 2) }])).toBeNull();
    const advices = [
      { slot: 0, recommended: plan(0.002) },
      { slot: 1, recommended: plan(0.004, 0.004) },
      { slot: 2, recommended: plan(0.004, 0.006) },
      { slot: 3, recommended: plan(0.004, 0.006) },
    ];
    expect(pickRerollFirst(advices)?.slot).toBe(2);
    expect(worthwhilePlan(plan(0.01, MIN_PLAN_GAIN / 2))).toBeNull();
    expect(worthwhilePlan(plan(0.01))).not.toBeNull();
  });

  it("the calculator panel's engine view names the same echo as the re-roll tab's rule over every full echo", async () => {
    const session = createLabSession(account);
    const view = await engineView(session, "Galbrena", {}, quiet);
    expect(view.benchmark?.score).not.toBeNull();
    expect(view.substats.map((s) => s.gain)).toEqual([...view.substats.map((s) => s.gain)].sort((a, b) => b - a));
    const full = view.echoes.filter((e) => e.lines >= 5);
    expect(full.length).toBeGreaterThan(0);
    const advices = [];
    // no need known for Galbrena: the panel and the tab both keep every Energy Regen line (rerollOptionsFor)
    for (const e of full) advices.push(await rerollAdvice(createLabSession(account), "Galbrena", e.slot, rerollOptionsFor({}, "Galbrena"), quiet));
    const pick = pickRerollFirst(advices);
    expect(pick).not.toBeNull();
    for (const a of advices) for (const l of a.lines.filter((x) => x.key === "EnergyRegen")) expect(a.recommended?.rerolledFields ?? []).not.toContain(l.field);
    expect(view.rerollFirst?.slot).toBe(pick!.slot);
    expect(view.rerollFirst?.recommended).toEqual(pick!.recommended);

    // the panel's first step skips the advice entirely
    const light = await engineView(createLabSession(account), "Galbrena", { reroll: false }, quiet);
    expect(light.rerollFirst).toBeNull();
    expect(light.benchmark?.score).toBeCloseTo(view.benchmark!.score!, 9);
  }, T);
});

describe("the calculator panel and the Echo Lab tabs agree under an Energy Regen need", () => {
  it(
    "the engine view's benchmark equals the benchmark tab's, and its re-roll pick equals the tab's ER-aware advice",
    async () => {
      const have = (await menuEnergyRegen("Galbrena", account.characters, account.echoes))!;
      const erNeeds = { Galbrena: have + 4, Zani: 150 };
      // the tab: one benchmark job for every built character with every need; the re-roll tab: one job per echo
      const tab = await benchmarkMany(createLabSession(account), ["Galbrena"], { erNeeds }, quiet);
      const view = await engineView(createLabSession(account), "Galbrena", { erNeeds }, quiet);
      const plain = await engineView(createLabSession(account), "Galbrena", {}, quiet);
      const bench = tab.results[0];
      expect(view.benchmark).toMatchObject({ score: bench.score, D: bench.D, R: bench.R, erNeed: bench.erNeed, erHave: bench.erHave });
      expect(view.benchmark!.erNeed).toBeCloseTo(have + 4, 9);
      expect(view.benchmark!.D).toBeCloseTo(plain.benchmark!.D * 0.96, 0); // 4 points short: damage × 0.96
      expect(plain.benchmark!.erNeed).toBeNull();

      expect(rerollOptionsFor(erNeeds, "Galbrena")).toEqual({ erNeed: have + 4 });
      // a character the energy check has no need for: their Energy Regen lines are kept, the app cannot tell
      expect(rerollOptionsFor(erNeeds, "Cartethyia")).toEqual({ keepUnknownEr: true });
      expect(rerollOptionsFor(null, "Galbrena")).toEqual({ keepUnknownEr: true });
      const advices = [];
      for (const e of view.echoes.filter((x) => x.lines >= 5)) advices.push(await rerollAdvice(createLabSession(account), "Galbrena", e.slot, rerollOptionsFor(erNeeds, "Galbrena"), quiet));
      const pick = pickRerollFirst(advices);
      expect(view.rerollFirst?.slot).toBe(pick?.slot);
      expect(view.rerollFirst?.recommended).toEqual(pick?.recommended);
      // no ER line the build needs is ever named as the line to re-roll
      expect(view.rerollFirst?.line?.key).not.toBe("EnergyRegen");
    },
    T,
  );
});

describe("the inventory verdict view model", () => {
  let cached: BestOwnerResult | null = null;
  const result = async (): Promise<BestOwnerResult> => (cached ??= await bestOwners(createLabSession(account), {}, quiet));

  it("filters by verdict, cost, worn and search, and counts the active filters", async () => {
    const { echoes } = await result();
    expect(applyFilters(echoes, DEFAULT_FILTERS)).toHaveLength(echoes.length);
    expect(activeFilterCount(DEFAULT_FILTERS)).toBe(0);
    for (const verdict of ["keep", "spare", "feed"] as const) {
      const rows = applyFilters(echoes, { ...DEFAULT_FILTERS, verdict });
      expect(rows.every((r) => r.verdict === verdict)).toBe(true);
      expect(rows).toHaveLength(echoes.filter((r) => r.verdict === verdict && r.reason !== "upgrade").length);
    }
    const worn = applyFilters(echoes, { ...DEFAULT_FILTERS, worn: "worn" });
    const free = applyFilters(echoes, { ...DEFAULT_FILTERS, worn: "free" });
    expect(worn.length + free.length).toBe(echoes.length);
    expect(worn.every((r) => r.wornBy.length > 0)).toBe(true);
    const cost4 = applyFilters(echoes, { ...DEFAULT_FILTERS, cost: 4 });
    expect(cost4.length).toBeGreaterThan(0);
    expect(cost4.every((r) => r.cost === 4)).toBe(true);
    expect(activeFilterCount({ ...DEFAULT_FILTERS, cost: 4, search: "  " })).toBe(1);
    expect(applyFilters(echoes, { ...DEFAULT_FILTERS, search: "no such echo anywhere" })).toHaveLength(0);
    // a resonator's name finds the echoes that name them: best for, an upgrade for, worn by
    const who = echoes.find((e) => e.best)!.best!.characterId;
    const named = applyFilters(echoes, { ...DEFAULT_FILTERS, search: characterName(who).toUpperCase() });
    expect(named.length).toBeGreaterThan(0);
    expect(named.length).toBeLessThan(echoes.length);
    for (const e of named) expect([e.best?.characterId, ...e.upgradeFor, ...e.wornBy.map((w) => w.characterId)]).toContain(who);
  }, T);

  it("sorts by best gain (biggest first), by verdict, and reverses", async () => {
    const { echoes } = await result();
    const gains = sortRows(echoes, "gain").map((r) => r.best?.gain ?? -Infinity);
    expect(gains).toEqual([...gains].sort((a, b) => b - a));
    const order = { keep: 0, spare: 1, feed: 2 };
    const verdicts = sortRows(echoes, "verdict").map((r) => order[r.verdict]);
    expect(verdicts).toEqual([...verdicts].sort((a, b) => a - b));
    expect(sortRows(echoes, "gain", true).map((r) => r.echoId)).toEqual(sortRows(echoes, "gain").map((r) => r.echoId).reverse());
  }, T);

  it("groups the feed verdicts the way the game filters echoes (Sonata, Cost, Main Stat)", async () => {
    const { echoes } = await result();
    const groups = feedGroups(echoes);
    const feeds = echoes.filter((r) => r.verdict === "feed");
    expect(feeds.length).toBeGreaterThan(0);
    expect(groups.reduce((n, g) => n + g.count, 0)).toBe(feeds.length);
    for (const g of groups) {
      for (const id of g.echoIds) {
        const row = echoes.find((r) => r.echoId === id)!;
        expect([row.verdict, row.cost, row.set, row.main]).toEqual(["feed", g.cost, g.set, g.main]);
      }
    }
    expect(groups.map((g) => g.count)).toEqual([...groups.map((g) => g.count)].sort((a, b) => b - a));
    const text = feedListText(groups);
    expect(text.split("\n")).toHaveLength(groups.length + 1);
    expect(text).toContain(`${feeds.length} echo`);
    for (const row of echoes) expect(reasonText(row)).toMatch(/\S/);
  }, T);

  it("names a Sonata as the game writes it and finds it by either name", async () => {
    expect(setLabel("HavocEclipse")).toBe("Sun-sinking Eclipse");
    expect(setNames("HavocEclipse")).toEqual(["Sun-sinking Eclipse", "Havoc Eclipse"]);
    expect(setNames("MoonlitClouds")).toEqual([setLabel("MoonlitClouds")]);
    const { echoes } = await result();
    // one row moved onto the Havoc set: the search finds it by the in-game and the calculator name alike
    const row = { ...echoes[0], set: "HavocEclipse" };
    for (const search of ["Sun-sinking", "sun-sinking eclipse", "Havoc Eclipse"]) expect(applyFilters([row], { ...DEFAULT_FILTERS, search })).toHaveLength(1);
    expect(feedListText([{ cost: 3, set: "HavocEclipse", main: "Havoc", count: 2, echoIds: ["a", "b"] }])).toContain("2 × Cost 3 · Sun-sinking Eclipse · Havoc DMG main");
  }, T);

  it("says a build's Energy Regen against its need in one plain sentence", () => {
    expect(erFloorLine(null, 110.8)).toBeNull();
    expect(erFloorLine(115.2, 110.8)).toEqual({ text: "Energy Regen 110.8% of the 115.2% its team needs: 4.4 short, so its damage counts about 4.4% lower.", short: true });
    expect(erFloorLine(115.2, 125)).toEqual({ text: "Energy Regen 125.0% meets the 115.2% its team needs.", short: false });
    expect(erFloorLine(115.2, null)?.short).toBe(false);
  });

  it("colours a line by its worth against one expected roll of the build's best substat", () => {
    const perPoint = { CritRate: 0.01, CritDMG: 0.005, DEF_FLAT: 0 };
    expect(lineTier(perPoint, "CritRate", 7.5).tier).toBe("great"); // the best substat at its expectation
    expect(lineTier(perPoint, "CritDMG", 6).tier).toBe("good");
    expect(lineTier(perPoint, "CritRate", 0.5).tier).toBe("weak");
    expect(lineTier(perPoint, "DEF_FLAT", 60).tier).toBe("dead");
    expect(lineTier(null, "CritRate", 7.5).tier).toBe("good"); // no build to price it on: neutral
    expect([0.2, 0.7, 1, 1.5].map(scoreBand)).toEqual(["low", "fair", "good", "great"]);
  });
});

describe("a link to a character the tab can't show", () => {
  it("says who was asked for, why they are out, and who is on screen", () => {
    expect(leftOutNote("Aemeath", "Sigrika", [{ id: "Aemeath", reason: "needs five echoes to compare against" }])).toBe("Aemeath can't be shown here (needs five echoes to compare against). Showing Sigrika instead.");
  });

  it("has a reason for someone the pass never looked at, and no one to name when nobody is on screen", () => {
    expect(leftOutNote("Chisa", "Zani", [])).toBe("Chisa can't be shown here (no build with a weapon and five echoes). Showing Zani instead.");
    expect(leftOutNote("Chisa", null, [])).toBe("Chisa can't be shown here (no build with a weapon and five echoes).");
  });
});

describe("who was not compared (notComparedText)", () => {
  it("gives a reason once, however many share it", () => {
    const five = (id: string) => ({ id, reason: NEEDS_FIVE_ECHOES });
    expect(notComparedText([five("Lily")])).toBe("Not compared: Lily (needs five echoes to compare against).");
    expect(notComparedText([five("Lily"), { id: "Verina", reason: "no weapon" }, five("Zhezhi"), five("Phoebe")])).toBe(
      "Not compared: Lily, Zhezhi and Phoebe (each needs five echoes to compare against); Verina (no weapon).",
    );
  });
});

describe("the feed list says who was not counted (feedCaution)", () => {
  // A resonator pulled today has a weapon and fewer than five echoes. The lab cannot compare against that build, so it
  // leaves it out, and an echo only that resonator could use reads Feed: seen with Lily at four echoes, where an HP%
  // Flower of Tinged Yearning 1-cost with Energy Regen, Crit and Heavy Attack lines went on the feed list.
  it("names a set-up character with fewer than five echoes on the list their echoes land on", () => {
    expect(feedCaution([{ id: "Lily", reason: NEEDS_FIVE_ECHOES }])).toBe(
      "Not counted: Lily, who wears fewer than five echoes. An echo only Lily could use can be on this list, so check before you feed it.",
    );
    expect(feedCaution([{ id: "Lily", reason: NEEDS_FIVE_ECHOES }, { id: "Zhezhi", reason: NEEDS_FIVE_ECHOES }])).toBe(
      "Not counted: Lily and Zhezhi, who wear fewer than five echoes. An echo only one of them could use can be on this list, so check before you feed it.",
    );
  });

  it("says nothing when every set-up character was compared, or was left out for another reason", () => {
    expect(feedCaution([])).toBeNull();
    // no rotation scores, a kit that did not load: no echo is being held back from such a build by the lab's rule
    expect(feedCaution([{ id: "Lily", reason: "no rotation scores on this build" }])).toBeNull();
  });

  it("is the reason the engine itself gives a build with an empty slot", async () => {
    const account = JSON.parse(JSON.stringify(fixture)) as LabAccount;
    const id = Object.keys(account.characters).find((key) => Object.values((account.characters[key] as { echoes?: Record<string, { echoId?: string; echo?: string }> }).echoes ?? {}).filter((e) => e?.echoId || e?.echo).length === 5)!;
    (account.characters[id] as { echoes: Record<string, unknown> }).echoes["4"] = {};
    const result = await bestOwners(createLabSession(account));
    expect(result.skipped).toContainEqual({ id, reason: NEEDS_FIVE_ECHOES });
    expect(feedCaution(result.skipped)).toContain("fewer than five echoes");
  }, 60_000);
});

describe("a worn echo nobody else gains from (noOwnerText, slotSentence)", () => {
  const worn = { characterId: "Cartethyia", slot: 0, stale: false };
  it("reads best where it is with its wearer, never No slot", () => {
    expect(noOwnerText({ wornBy: [worn], legalOwners: 0 })).toBe("Best where it is");
    expect(slotSentence({ wornBy: [worn], legalOwners: 0 })).toBe("Worn by Cartethyia (main echo). No other built resonator can slot it.");
    expect(slotSentence({ wornBy: [{ ...worn, slot: 3 }], legalOwners: 2 })).toBe("Worn by Cartethyia (slot 4). 2 other built resonators can slot it.");
  });
  it("keeps No slot for an echo nobody wears, and for a stale entry or a saved build", () => {
    expect(noOwnerText({ wornBy: [], legalOwners: 0 })).toBe("No slot");
    expect(noOwnerText({ wornBy: [], legalOwners: 2 })).toBe("—");
    expect(noOwnerText({ wornBy: [{ ...worn, stale: true }], legalOwners: 0 })).toBe("No slot");
    expect(noOwnerText({ wornBy: [{ ...worn, build: { id: "b", name: "Plan" } }], legalOwners: 0 })).toBe("No slot");
    expect(slotSentence({ wornBy: [], legalOwners: 0 })).toBe("No built resonator can slot it today.");
    expect(slotSentence({ wornBy: [], legalOwners: 1 })).toBe("1 built resonator can slot it.");
  });
});

describe("the verdict list's order and its lists", () => {
  const row = (echoId: string, gain: number, over: object = {}): any => ({ echoId, best: { gain }, verdict: "keep", reason: "worn", wornBy: [], upgradeFor: [], ...over });
  it("newest first reads the inventory's order from its end, whatever was filtered out", () => {
    const rows = [row("old", 0.5), row("mid", 0.1), row("new", -0.2)];
    expect(sortRows(rows, "newest").map((r) => r.echoId)).toEqual(["new", "mid", "old"]);
    expect(sortRows([rows[0]!, rows[2]!], "newest").map((r) => r.echoId)).toEqual(["new", "old"]);
  });
  it("Equip and Keep each list the echoes that say so", () => {
    const rows = [row("a", 0.1, { reason: "upgrade" }), row("b", 0), row("c", -0.1, { verdict: "feed", reason: "no-gain" })];
    const show = (verdict: any): string[] => applyFilters(rows, { ...DEFAULT_FILTERS, verdict }).map((r) => r.echoId);
    expect(show("upgrade")).toEqual(["a"]);
    expect(show("keep")).toEqual(["b"]);
    expect(show("feed")).toEqual(["c"]);
  });
});

describe("how a gain and a main stat are written (batch 36)", () => {
  it("a gain has one decimal, and two only under 0.1 %", () => {
    expect(gainPct(0.11694)).toBe("+11.7%");
    expect(gainPct(-0.0131)).toBe("−1.3%");
    expect(gainPct(0.001)).toBe("+0.1%");
    expect(gainPct(0.00097), "it stood as +0.10% beside +0.4%").toBe("+0.1%");
    expect(gainPct(0.00094)).toBe("+0.09%");
    expect(gainPct(-0.0004)).toBe("−0.04%");
    expect(gainPct(0)).toBe("±0.0%");
  });
  it("a main stat is written as everywhere else on the site", () => {
    expect([MAIN_LABELS.ATK, MAIN_LABELS.HP, MAIN_LABELS.DEF, MAIN_LABELS.CritRate]).toEqual(["ATK%", "HP%", "DEF%", "Crit Rate"]);
  });
});
