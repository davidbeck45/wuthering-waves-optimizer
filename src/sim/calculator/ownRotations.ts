// Wuthering Tools+: whether the rotations the calculator holds are those of the character on screen (batch 31).
//
// Switching character mounts the rotations list again, and it hands its rotations over a moment later. A damage pass in
// between still holds the list of the character before: Calculator.vue found the saved headline ("Rotation:…") in no list,
// dropped it and took a single skill, and once the rotations came that skill was a valid choice and stayed. A few quick
// switches and back, and the bar read "Hush of a Thousand Voices 2,519,455" in place of the team rotation's 7,477,944
// until a reload. The headline is settled only on the character's own list; the pass after it arrives does that.

interface WithId { id?: unknown }

/** `held`: what the calculator has now. `saved`: what the account keeps for the character on screen. */
export function ownRotations(held: readonly WithId[], saved: readonly WithId[] | null | undefined): boolean {
  if (!saved?.length) return true; // nothing to wait for: a single skill is the right headline
  return held.some((rotation) => saved.some((own) => own.id === rotation.id));
}
