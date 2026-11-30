// Wuthering Tools+: a stock loop's press that Riley's run cuts before all its hits land is pressed at the share that
// landed ("× 0.40 (cut at its cancel frame)" in the loop's description). That share must be what the calculator deals,
// also on a row the kit's own buffs raise: Galbrena's Seraphic Execution carries Hellfire Absolution (+85 %) and S6
// (+60 %) as multiplier buffs, which a cut written as a talentModifierMultiply was ADDED to (0.76 of the whole press
// where 0.40 landed). A small synthetic build: public kit data, no player's account.
import { describe, expect, it } from "vitest";
import { calcCharacterRotationDamage } from "../../calculator/characterRotation";
import { RANKING_ENEMY, weaponOptionsFor } from "../myRankings/rankRoster";
import { loadWuwaCalcRotationPresets } from "./index";

const CUT_RE = /([^;:]+?) = (\w+) × ([0-9.]+) \(cut at its cancel frame\)/g;

async function galbrena(): Promise<Record<string, any>> {
  const weapon = (await weaponOptionsFor("Galbrena"))[0]!.key;
  const chains = ["SequenceNode1HeartofDefianceEverAblaze", "SequenceNode2HellboundDiveofFireandAbyss", "SequenceNode3HuntersBloodOathRekindled",
    "SequenceNode4CarryForthThisFadingSpark", "SequenceNode5ThoughLightFadesTormentConsumes", "SequenceNode6IRemainWhoIamEternalMyFlame"];
  return {
    Galbrena: {
      characterLevel: "90", weapon, weapons: { [weapon]: { refinement: "1" } },
      talents: { basic: 10, skill: 10, forte: 10, liberation: 10, intro: 10 },
      buffs: { HellfireAbsolution: { isEnabled: true }, BurningDrive: { isEnabled: true } },
      resonanceChains: Object.fromEntries(chains.map((k) => [k, { isEnabled: true }])),
    },
  };
}

describe("a cut press deals the share that landed", () => {
  it("Galbrena's cut Seraphic Execution deals the printed share of the whole press, with the kit's multiplier buffs on", async () => {
    const characters = await galbrena();
    const presets = (await loadWuwaCalcRotationPresets("Galbrena")).filter((p) => /cut at its cancel frame/.test(p.description ?? ""));
    expect(presets.length).toBeGreaterThan(0);
    let checked = 0;
    for (const preset of presets) {
      const shares = new Map([...(preset.description ?? "").matchAll(CUT_RE)].map((m) => [m[2]!, Number(m[3])]));
      const actions = (preset.data.actions as any[]).map((a, i) => ({ ...a, id: `a${i}` }));
      const run = (acts: any[]) => calcCharacterRotationDamage({ id: "r", name: preset.name, duration: null, actions: acts } as any, null,
        "Galbrena", characters, RANKING_ENEMY, []);
      const cut = await run(actions);
      const whole = await run(actions.map((a) => ({ ...a, buffs: [] })));
      for (const a of actions.filter((x) => x.buffs?.length)) {
        const share = shares.get(a.key);
        expect(share, `${preset.name}: ${a.key} is cut but the description names no share`).toBeDefined();
        const x = cut.attacks.find((t: any) => t.id === a.id)!.damage.avgDamage;
        const y = whole.attacks.find((t: any) => t.id === a.id)!.damage.avgDamage;
        expect(y, `${preset.name}: ${a.key} deals damage`).toBeGreaterThan(0);
        // the description rounds the share to two places
        expect(Math.abs(x / y - share!), `${preset.name}: ${a.key} deals ${(x / y).toFixed(4)} of the whole press, the description says × ${share}`).toBeLessThan(0.006);
        checked += 1;
      }
    }
    expect(checked).toBeGreaterThan(0);
  }, 60_000);
});
