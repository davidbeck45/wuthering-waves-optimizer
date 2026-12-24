// Wuthering Tools+: the roster ranking on a real exported account (the
// Cartethyia optimizer fixture: full build, echoes, one saved rotation).
import { describe, expect, it } from "vitest";
import account from "./__fixtures__/cartethyiaAccount.json";
import { isSetUp, namesTeammateOutsideApp, nodeOf, rankRoster, rotationCandidates, refinementOf, sequenceOf, weaponOptionsFor, whatIf, withSequence, withWeapon, type RankProgressItem } from "./rankRoster";

describe("rank roster", () => {
  it("skips wuwa_calc loops played beside a teammate the app has no character for (a made-up one: Lily, until Ryan's 3.8)", async () => {
    expect(namesTeammateOutsideApp("Galbrena S6 Lux & Umbra R5 · Nobody + Qiuyuan · S6R5 (wuwa_calc)")).toBe(true);
    expect(namesTeammateOutsideApp("Galbrena S6 Lux & Umbra R5 · Lily + Qiuyuan · S6R5 (wuwa_calc)")).toBe(false); // released with 3.8 (Ryan #685)
    expect(namesTeammateOutsideApp("Sigrika S6R2 Solsworn Ciphers R2 · Mornye + Lucilla · S6R2 DPS · S1R1/S0R1 team (wuwa_calc)")).toBe(false);
    expect(namesTeammateOutsideApp("Ciaccona S0 Woodland Aria R1 · Aero Rover + Cartethyia · S6R5 DPS · S0R1 team (wuwa_calc)")).toBe(false);
    expect(namesTeammateOutsideApp("My own rotation")).toBe(false); // a typed name lists no teammates
    const names = (await rotationCandidates("Galbrena", {})).filter((c) => c.source === "wuwa_calc").map((c) => c.name);
    expect(names.length).toBeGreaterThan(0);
    expect(names.some((n) => namesTeammateOutsideApp(n))).toBe(false);
    expect((await rotationCandidates("Sigrika", {})).some((c) => namesTeammateOutsideApp(c.name))).toBe(false);
  });

  it("reads sequence and refinement off the stored character", () => {
    const c = account.characters.Cartethyia as Record<string, unknown>;
    expect(sequenceOf(c)).toBe(2);
    expect(refinementOf(c)).toBe(1); // the fixture stores no refinement
    expect(sequenceOf(undefined)).toBe(0);
    expect(isSetUp(c)).toBe(true);
    expect(nodeOf("SequenceNode4SacrificeMadeforSalvation")).toBe(4);
    expect(nodeOf("S6BBloomForYouThousandTimesOverDeepSlumberBuff")).toBe(6);
    expect(nodeOf("Sequence5Something")).toBe(5);
    expect(nodeOf("StatBonusCritRate1")).toBe(0);
    expect(sequenceOf({ resonanceChains: { S1SomewhereNoOneTravelled: { isEnabled: true }, S2CallingUpontheSilentRose: { isEnabled: false } } })).toBe(1);
    expect(isSetUp({})).toBe(false);
    expect(refinementOf({ weapon: "X", weapons: {} })).toBe(1);
  });

  it("ranks the character's own, curated and wuwa_calc rotations on her real build", async () => {
    const ranking = await rankRoster({ ...account.characters, Ghost: {}, NotACharacter: { weapon: "X" } }, account.echoes, [], { investment: true, yieldToUi: false });
    expect(ranking.characters).toHaveLength(1); // no weapon → not ranked; unknown character → skipped
    const [c] = ranking.characters;
    expect(c.id).toBe("Cartethyia");
    expect(c.name).toBe("Cartethyia");
    expect(c.rotationsEvaluated).toBeGreaterThan(3);
    expect(c.rotations.some((r) => r.source === "yours" && r.name === "Rexlent's Fleurdelys Rotation")).toBe(true);
    expect(c.rotations.some((r) => r.source === "wuwa_calc")).toBe(true);
    expect(c.rotations.some((r) => r.source === "curated")).toBe(true);
    expect(c.best?.avgDamage).toBeGreaterThan(100000);
    expect(c.best?.avgDamage).toBe(Math.max(...c.rotations.map((r) => r.avgDamage)));
    expect(c.errors).toEqual([]);
    // investment estimates: S2 → S3 and R1 → R5 must not lower the best rotation
    expect(c.nextSequence?.label).toBe("S3");
    expect(c.nextSequence?.gain ?? 0).toBeGreaterThanOrEqual(0);
    expect(c.refineFive?.label).toBe("R5");
    expect(c.refineFive?.gain ?? 0).toBeGreaterThan(0);
    // no teams: the fixture has no team rotations and no 3 owned characters for the presets
    expect(ranking.teams).toEqual([]);
    expect(ranking.enemy.enemyLevel).toBe(100);
    expect(c.bestRotation?.name).toBe(c.best?.name);
  });

  it("hands each finished character to onProgress and names Rover forms the way the roster does", async () => {
    const finished: RankProgressItem[] = [];
    const ranking = await rankRoster({ ...account.characters, RoverAeroMale: { weapon: "BloodpactsPledge" } }, account.echoes, [], {
      investment: false,
      yieldToUi: false,
      onProgress: (_done, _total, _label, item) => {
        if (item) finished.push(item);
      },
    });
    expect(finished.map((f) => f.kind)).toEqual(["character", "character"]);
    expect(finished.map((f) => f.rank)).toEqual(expect.arrayContaining(ranking.characters));
    expect(ranking.characters.find((c) => c.id === "RoverAeroMale")?.name).toBe("Rover Aero (Male)"); // was the kit's "RoverAeroFemale"
  });

  it("teams first gives the same finished ranking: only the order of what lands on the way differs", async () => {
    const characters = { ...account.characters, Ciaccona: { weapon: "WoodlandAria" }, Chisa: { weapon: "Kumokiri" } };
    const kinds = { usual: [] as string[], teamsFirst: [] as string[] };
    const rank = (teamsFirst: boolean) =>
      rankRoster(structuredClone(characters), structuredClone(account.echoes), [], { investment: true, yieldToUi: false, teamsFirst, onProgress: (_d, _t, _l, item) => { if (item) kinds[teamsFirst ? "teamsFirst" : "usual"].push(item.kind); } });
    const usual = await rank(false);
    const teamsFirst = await rank(true);
    // an action without an id gets a running number, and the time is the time
    const same = (r: typeof usual) => JSON.parse(JSON.stringify({ ...r, computedAt: "" }, (key, value) => (key === "id" && /^rr-/.test(value) ? "rr" : value)));
    expect(usual.teams.length).toBeGreaterThan(0);
    expect(same(teamsFirst)).toEqual(same(usual));
    expect([kinds.usual[0], kinds.usual.at(-1), kinds.teamsFirst[0], kinds.teamsFirst.at(-1)]).toEqual(["character", "team", "team", "character"]);
  }, 60_000);

  it("builds what-if copies: a sequence level, a weapon and a refinement", async () => {
    const c = account.characters.Cartethyia as Record<string, unknown>;
    const s6 = await withSequence("Cartethyia", c, 6);
    expect(sequenceOf(s6)).toBe(6);
    const s0 = await withSequence("Cartethyia", c, 0);
    expect(sequenceOf(s0)).toBe(0);
    expect(sequenceOf(await withSequence("Cartethyia", c, 2))).toBe(2); // already there: untouched
    expect(c).toEqual(account.characters.Cartethyia); // copies, never the stored character
    const r5 = withWeapon(c, null, 5);
    expect(refinementOf(r5)).toBe(5);
    expect(r5.weapon).toBe((c as { weapon: string }).weapon);
    const swapped = withWeapon(c, "SwordOfNight", 1);
    expect(swapped.weapon).toBe("SwordOfNight");
    expect(refinementOf(swapped)).toBe(1);
    const options = await weaponOptionsFor("Cartethyia");
    expect(options[0].rarity).toBe(5);
    expect(options.some((w) => w.key === (c as { weapon: string }).weapon)).toBe(true);
  });

  it("scores a hypothetical build on the best rotation", async () => {
    const ranking = await rankRoster(account.characters, account.echoes, [], { investment: false, yieldToUi: false });
    const [c] = ranking.characters;
    const same = await whatIf("Cartethyia", account.characters, account.echoes, c.bestRotation!, {});
    expect(same.avgDamage).toBeCloseTo(c.best!.avgDamage, 0);
    expect(same.gain).toBeCloseTo(0, 6);
    const better = await whatIf("Cartethyia", account.characters, account.echoes, c.bestRotation!, { sequence: 6, refinement: 5 });
    expect(better.label).toMatch(/^S6 · .* R5$/);
    expect(better.label).not.toMatch(/[a-z][A-Z]/); // the weapon's display name, not its registry key
    expect(better.base).toBeCloseTo(c.best!.avgDamage, 0);
    expect(better.avgDamage).toBeGreaterThan(same.avgDamage);
    expect(better.gain).toBeGreaterThan(0);
  });
});
