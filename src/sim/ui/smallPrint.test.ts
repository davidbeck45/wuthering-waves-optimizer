// Wuthering Tools+ (batch 36, shell 9): no new small print. The kit's smallest size is --plus-fs-micro, 0.72rem (11.5 px).
// Every place in src/sim that writes a smaller one, by file, as it stood on 2026-12-24. A file may lose some, none may
// gain one: write `var(--plus-fs-micro)`. When you take the last one out of a file, take its line out here too.
// Riley's stylesheet (skittle.css) is generated and left out; sizes in `em` or `vw` follow their surroundings.
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const SIM = resolve(__dirname, "..");
const FLOOR = 0.72;

const ALLOWED: Record<string, number> = {
  "a11y/a11y.css": 3,
  "account/AccountCharacterCard.vue": 16,
  "account/AccountCharacterDrawer.vue": 10,
  "account/AccountInvest.vue": 8,
  "account/AccountOwnUpgrades.vue": 6,
  "account/AccountView.vue": 2,
  "ai/ui/AssistantAnswer.vue": 1,
  "ai/ui/AssistantPanel.vue": 3,
  "ai/ui/AssistantToolRow.vue": 4,
  "ai/ui/MarkdownView.ts": 1,
  "anatomy/AnatomySheet.vue": 1,
  "buildHistory/buildHistory.css": 2,
  "buildTeam/BuildTeamEchoTile.vue": 4,
  "convene/ui/ConveneAdvisorTab.vue": 2,
  "convene/ui/ConveneBannersTab.vue": 1,
  "convene/ui/ConveneItemIcon.vue": 2,
  "convene/ui/ConvenePoolCard.vue": 5,
  "convene/ui/ConvenePullsTab.vue": 4,
  "echoLab/EchoLabBenchmark.vue": 2,
  "echoLab/EchoLabEcho.vue": 2,
  "echoLab/EchoLabEngineView.vue": 4,
  "echoLab/EchoLabFarm.vue": 1,
  "echoLab/EchoLabPlan.vue": 1,
  "echoLab/EchoLabRerollAdvice.vue": 2,
  "echoLab/EchoLabSets.vue": 1,
  "echoLab/EchoLabTransducers.vue": 1,
  "echoLab/EchoLabTransducersSpare.vue": 1,
  "echoLab/EchoLabTune.vue": 2,
  "echoLab/EchoLabVerdicts.vue": 1,
  "echoLab/echoLab.css": 1,
  "echoPlan/SonataCard.vue": 3,
  "echoPlan/echoPlan.css": 1,
  "endgame/ToaCalibrate.vue": 2,
  "endgame/ToaFloorCard.vue": 6,
  "endgame/ToaPlan.vue": 4,
  "energy/EnergyCharacterFloor.vue": 1,
  "energy/EnergyMeter.vue": 1,
  "energy/energy.css": 2,
  "inventoryQuality/inventoryQuality.css": 1,
  "levels/LevelsWorth.vue": 7,
  "materials/MaterialsCostToMax.vue": 4,
  "myRankings/MyRankingsCharacters.vue": 1,
  "nav/PlusNavMenu.vue": 2,
  "nav/PlusRailAsk.vue": 1,
  "numbersLog/NumbersMoveRow.vue": 1,
  "numbersLog/NumbersMoved.vue": 2,
  "numbersLog/NumbersTrends.vue": 1,
  "numbersLog/TrendChart.vue": 2,
  "phone-tables.css": 1,
  "phone.css": 6,
  "rankings/RankingsAccountBar.vue": 1,
  "rankings/RankingsCards.vue": 5,
  "rankings/RankingsMemberStrip.vue": 3,
  "rankings/RankingsRotationList.vue": 1,
  "rankings/RotationPress.vue": 1,
  "rileyPages/TierBoard.vue": 4,
  "rotation/BuffUptimeTable.vue": 2,
  "rotation/CumulativeStrip.vue": 2,
  "rotation/GanttSvg.vue": 2,
  "rotation/SpanStrip.vue": 2,
  "rotation/TimelinePhone.vue": 7,
  "share/TeamCard.vue": 2,
  "shell/CommandPalette.vue": 1,
  "shell/NotFoundView.vue": 1,
  "shell/PlusShell.vue": 1,
  "today/TodayCard.vue": 1,
  "today/today.css": 3,
  "today/ui/TodayAccountCard.vue": 1,
  "today/ui/TodayTimeline.vue": 2,
  "today/ui/TodayWaveplatesCard.vue": 2,
  "ui/screens/calculator.css": 2,
  "ui/screens/teams.css": 1,
  "wavescan/WavescanNewEchoes.vue": 1,
  "weaponValue/SelectorChooser.vue": 6,
  "weaponValue/WeaponValueBar.vue": 5,
  "weaponValue/WeaponValueDetail.vue": 6,
  "weaponValue/WeaponValueView.vue": 3,
};

/** The sizes under the floor, in rem, that a file writes: `font-size`, and Tailwind's `text-[11px]`. */
function smallSizes(source: string): number[] {
  const text = source.replace(/\/\*[\s\S]*?\*\//g, "");
  const written = [...text.matchAll(/font-size:\s*(?:min\(|clamp\()?\s*([\d.]+)(px|rem)|\btext-\[([\d.]+)(px|rem)\]/g)];
  return written
    .map(([, size, unit, twSize, twUnit]) => Number(size ?? twSize) / ((unit ?? twUnit) === "px" ? 16 : 1))
    .filter((rem) => rem > 0 && Math.round(rem * 100) / 100 < FLOOR);
}

const counts = new Map(
  readdirSync(SIM, { recursive: true, encoding: "utf8" })
    .filter((file) => /\.(css|vue|ts)$/.test(file) && !file.endsWith(".test.ts") && file !== "skittle.css")
    .map((file) => [file.replaceAll("\\", "/"), smallSizes(readFileSync(join(SIM, file), "utf8")).length] as const)
    .filter(([, count]) => count > 0),
);

describe("small print in Tools+", () => {
  it("gets no new size under 0.72rem", () => {
    const more = [...counts].filter(([file, count]) => count > (ALLOWED[file] ?? 0)).map(([file, count]) => `${file}: ${count}, allowed ${ALLOWED[file] ?? 0}`);
    expect(more, "write var(--plus-fs-micro)").toEqual([]);
  });

  it("the scan reads every way a size is written, and passes the kit's own", () => {
    expect(smallSizes("a { font-size: 0.7rem } b { font-size: 11px } c { font-size: min(0.65rem, 3vw) }")).toEqual([0.7, 0.6875, 0.65]);
    expect(smallSizes('<p class="mt-1 text-[10px] max-sm:text-[.65rem]">')).toEqual([0.625, 0.65]);
    expect(smallSizes("/* font-size: 9px */ a { font-size: 0.72rem } b { font-size: 11.5px } c { font-size: var(--plus-fs-micro) } d { font-size: 0 }")).toEqual([]);
  });
});
