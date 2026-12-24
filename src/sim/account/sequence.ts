// Wuthering Tools+: which sequence a stored resonator is at (batch 36). Pure and without imports: the palette and Today
// ask before any engine code is on the page.
//
// The app stores no sequence. It stores the buffs of the Resonance Chain, each on or off, and the calculator's track
// shows the level they add up to. Three things the keys alone do not say:
//   - Mortefi's and Danjin's Sequence 5 are numbered in a way of their own, so at S5 both read as S4.
//   - A kit with two stances has some of its buffs once for each, and the track shows and switches those of the stance
//     in play. A press on S1 leaves the other stance's on, and Aemeath lowered to S1 still read as S6 on every page:
//     363,552 DPS where S1 makes 170,871.
//   - A buff the kit no longer has stays on in the store, and no press reaches it (GONE_KEYS).
// The writing half, a build put at another sequence, is sequenceWrite.ts.
// `sequence.test.ts` presses every level of every resonator in every stance, as the track does, and compares.

export interface StoredSequence {
  resonanceChains?: Record<string, { isEnabled?: unknown } | undefined> | null;
  activeStance?: unknown;
  buffs?: Record<string, { isEnabled?: unknown } | undefined> | null;
}

/** The keys Ryan's kits had once and have no longer: renamed, or folded into the node's other buff. The calculator's
 *  track does not switch them, so one that was on stays on in the store: Phrolova lowered to S1 read as S2, by an S2 effect
 *  taken out in July 2025. The history of the kits' resonanceChains.ts files lists them. */
export const GONE_KEYS: ReadonlySet<string> = new Set(
  (
    "S1OnASecretPathNoOneKnows|S1OnASecretPathNoOneKnowsFlat|S1OnASecretPathNoOneKnowsStacks|" +
    "S2CallingfortheFragranceoftheSilentFlower|S3AThornisBetterThanaThousandFlowerSeedsATK|" +
    "S3AThornisBetterThanaThousandFlowerSeedsLiberation|S4ItsRootsContinueIntoEternity|" +
    "S5PuttheInfiniteinthePalmofYourHand|S6Blooming orYouThousandsofTimes|" +
    "S6Blooming orYouThousandsofTimesDeepSlumberBuff|S6Blooming orYouThousandsofTimesDeepSlumberEternalFlowerBuff|" +
    "SequenceNode1Anatomy|SequenceNode1BeautyorDeathBrillianceFadesintoWithering|SequenceNode1Brushwork|" +
    "SequenceNode1StainedinScorchedEarthCritDMG|SequenceNode1StainedinScorchedEarthExtraElectroBuff|" +
    "SequenceNode1TheDrearyGreyFloodsintotheShipsCabin|SequenceNode1WarmLightandBedsideWishes|SequenceNode2Anatomy|" +
    "SequenceNode2ARopeTiedtoaLifeBeyondAftersound|SequenceNode2NightsGiftandRefusalDmgBonus|" +
    "SequenceNode2NightsGiftandRefusalHealing|SequenceNode2SilenceandDeathDecayBecomesRebirth|" +
    "SequenceNode2SilenceandDeathDecayBecomesRebirthAboveAll|SequenceNode2SlumberingMoonlight|" +
    "SequenceNode2TheSeafireStoneFlickerswithFaintLight|SequenceNode2TheSeafireStoneFlickerswithFaintLightMax|" +
    "SequenceNode2WuWuLogisticsHasReceivedthePackage|SequenceNode3Across the Confusion of the Long Night|" +
    "SequenceNode3ExpressDeliveryinTransit|SequenceNode3ObserveCarefullyMeasurewithHand|SequenceNode3Resemblence|" +
    "SequenceNode3StepForwardEleganceinProgression|SequenceNode4AdventureLetsgo!|" +
    "SequenceNode4AutumnMountainsIChantTogether|SequenceNode4CountlessRareTreasuresGatheredintheBox|SequenceNode4Hue|" +
    "SequenceNode4TheLightsareBeingDeliveredtoYou|SequenceNode4WithOldRainaHymnofBitterWine|SequenceNode5|" +
    "SequenceNode5APBrokenPathtoHell|SequenceNode5EternalIdylltoLastinSummer|SequenceNode5ProperStructuring|" +
    "SequenceNode5RebuildthePromisedLandOnStage|SequenceNode5Resolution|SequenceNode5SacrificedGains1|" +
    "SequenceNode5SacrificedGains2|SequenceNode5SalutingtheNightPastTodayandThatMoment|" +
    "SequenceNode5TheExpressHasBeenSuccessfullySignedFor|SequenceNode6ComesSpringwhenChillExhausts2|" +
    "SequenceNode6EngravedinRadiantLightCrownofWills|SequenceNode6FlyonGoldenWings|SequenceNode6GiveaFiveStarPraise|" +
    "SequenceNode6Giv MeAFivestarRating|SequenceNode6ImitationandInheritance|" +
    "SequenceNode6IRemaintheSameAttheEndoftheCurtain|SequenceNode6ScentsofMortalLife|" +
    "SequenceNode6StayingTrueToThisSpledidRealm"
  ).split("|"),
);

const ODD_KEYS: Record<string, number> = { SequenceNodeFuneraryQuartet: 5, SequenceNode51: 5, SequenceNode52: 5 };

/** The sequence node a chain entry belongs to: keys read "SequenceNode3…", "Sequence3…" or "S3…" (0 when none). */
export function nodeOf(key: string): number {
  const m = /^(?:SequenceNode|Sequence|S)([1-6])(?![0-9])/.exec(key);
  return m ? Number(m[1]) : (ODD_KEYS[key] ?? 0);
}

/** How a chain entry ends that belongs to one stance, and that stance. Of the two a kit has, its first stands first here. */
const STANCE_ENDS: ReadonlyArray<readonly [string, string]> = [
  ["FusionBurst", "Fusion Burst"],
  ["FusionBurstRes", "Fusion Burst"],
  ["TuneRupture", "Tune Rupture"],
  ["AdditiveColor", "Tune Rupture"],
  ["TuneStrain", "Tune Strain"],
  ["Unison", "Unison"],
  ["ElectroFlare", "Electro Flare"],
  ["GlacioChafe", "Glacio Chafe"],
  ["Echo", "Echo"],
  ["Absolution", "Absolution"],
  ["Confession", "Confession"],
];

/** The stance a chain entry belongs to, null for one that counts in both. */
export const stanceOfKey = (key: string): string | null => STANCE_ENDS.find(([end]) => key.endsWith(end))?.[1] ?? null;

/** The stance in play, as the app decides it (`calculator/stances.ts` resolveActiveStance) but from the build alone. */
function stanceOf(record: StoredSequence, named: ReadonlySet<string>): string | null {
  if (typeof record.activeStance === "string" && record.activeStance) return record.activeStance;
  const kit = [...new Set(STANCE_ENDS.map(([, stance]) => stance))].filter((stance) => named.has(stance));
  const on = Object.entries(record.buffs ?? {}).flatMap(([key, buff]) => (buff?.isEnabled ? [key] : []));
  return kit.find((stance) => on.includes(stance)) ?? kit.find((stance) => on.some((key) => key.endsWith(stance.replace(" ", "")))) ?? kit[0] ?? null;
}

/** The highest sequence node with a buff on (0 when none). A buff of the stance not in play does not count, and one of
 *  the stance in play counts from the node below it on: left on by a press made in the other stance, it stands alone. */
export function sequenceOf(record: StoredSequence | null | undefined): number {
  const plain = new Set<number>();
  const bound: Array<{ node: number; stance: string }> = [];
  const named = new Set<string>();
  const entries = Object.entries(record?.resonanceChains ?? {});
  const kept = new Set(entries.flatMap(([key]) => (GONE_KEYS.has(key) ? [] : [nodeOf(key)])));
  for (const [key, value] of entries) {
    const node = nodeOf(key);
    // a key the kit no longer has speaks for its node only in a build stored before the node got its present one
    if (!node || (GONE_KEYS.has(key) && kept.has(node))) continue;
    const stance = stanceOfKey(key);
    if (stance) named.add(stance);
    if (!value?.isEnabled) continue;
    if (stance) bound.push({ node, stance });
    else plain.add(node);
  }
  if (bound.length) {
    const inPlay = stanceOf(record!, named);
    for (const { node } of bound.filter((b) => b.stance === inPlay).sort((a, b) => a.node - b.node)) {
      if (node === 1 || plain.has(node - 1)) plain.add(node);
    }
  }
  return Math.max(0, ...plain);
}
