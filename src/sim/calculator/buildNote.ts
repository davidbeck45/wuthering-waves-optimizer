// Wuthering Tools+ — marks the calculator's note button while there is no note (batch 36): on a phone it is only the
// pencil then (calculator.css § 30). Ryan's button shows the note or "Add a build note" in the same element.
import { uiText } from "../../i18n/ui";

export const NOTE = "[data-test-workspace-build-notes-toggle]";
export const NO_NOTE = "data-plus-no-note";

export function markNoNote(root: ParentNode): void {
  for (const button of root.querySelectorAll(NOTE)) {
    button.toggleAttribute(NO_NOTE, button.textContent?.trim() === uiText("character.addNote"));
  }
}
