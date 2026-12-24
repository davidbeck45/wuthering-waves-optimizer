// Wuthering Tools+: which sequence a stored resonator is at (batch 36). Pure and without imports: the palette and Today
// ask before any engine code is on the page.
//
// The app stores no sequence. It stores the buffs of the Resonance Chain, each on or off, and the calculator's track
// shows the level they add up to. Two things the keys alone do not say:
//   - Mortefi's and Danjin's Sequence 5 are numbered in a way of their own, so at S5 both read as S4.
//   - A kit with two stances has some of its buffs once for each, and the track shows and switches those of the stance
//     in play. A press on S1 leaves the other stance's on, and Aemeath lowered to S1 still read as S6 on every page:
//     363,552 DPS where S1 makes 170,871.
// `sequence.test.ts` presses every level of every resonator in every stance, as the track does, and compares.

export interface StoredSequence {
  resonanceChains?: Record<string, { isEnabled?: unknown } | undefined> | null;
  activeStance?: unknown;
  buffs?: Record<string, { isEnabled?: unknown } | undefined> | null;
}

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
  for (const [key, value] of Object.entries(record?.resonanceChains ?? {})) {
    const node = nodeOf(key);
    if (!node) continue;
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
