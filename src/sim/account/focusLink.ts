// Wuthering Tools+ — /account?focus=<resonator>: whose drawer the link opens, or the sentence for someone this browser
// holds no build of (batch 31, states-13: the link opened nothing and said nothing). Pure.
import { characterShortName } from "../display/names";
import { sameKit } from "../rankings/rileyNames";

export function focusTarget(focus: unknown, cardIds: readonly string[]): { open: string | null; note: string } {
  // no card yet: the account is still being read, the same link is looked at again when it is in
  if (typeof focus !== "string" || !focus || !cardIds.length) return { open: null, note: "" };
  // a hand-written link may spell the name in small letters, as /kit/aemeath does
  // …and a bookmark, or someone else's link, a Rover's other form
  const open = cardIds.find((id) => id === focus) ?? cardIds.find((id) => id.toLowerCase() === focus.toLowerCase()) ?? cardIds.find((id) => sameKit(id, focus));
  if (open) return { open, note: "" };
  return { open: null, note: `${characterShortName(focus) || "That resonator"} is not in this browser's account.` };
}
