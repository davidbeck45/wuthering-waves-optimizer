// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { dressConfirmDialog } from "./confirmDialog";

const open = (title: string): HTMLElement => {
  // ConfirmDialog.vue's markup
  document.body.innerHTML = `<dialog open class="modal confirm-dialog"><form class="modal-backdrop"><button>close</button></form>
    <div class="modal-box">${title ? `<h3>${title}</h3>` : ""}<p>It cannot be undone.</p>
    <div class="modal-action"><button class="btn me-auto">Discard</button><button class="btn">Cancel</button><button class="btn btn-error">Delete</button></div></div></dialog>`;
  return document.querySelector("dialog")!;
};
const nameOf = (el: HTMLElement) => document.getElementById(el.getAttribute("aria-labelledby") ?? "")?.textContent;

describe("the confirm question", () => {
  afterEach(() => (document.body.innerHTML = ""));

  it("moves the focus from the backdrop to Cancel, takes its heading as its name and hides the backdrop", () => {
    const dialog = open("Delete this version?");
    const backdrop = dialog.querySelector<HTMLElement>(".modal-backdrop button")!;
    backdrop.focus();
    dressConfirmDialog(document);
    expect(document.activeElement?.textContent).toBe("Cancel");
    expect(nameOf(dialog)).toBe("Delete this version?");
    expect(backdrop.getAttribute("tabindex")).toBe("-1");
  });

  it("is named by its message without a heading, and leaves a focus a person moved", () => {
    const dialog = open("");
    const confirm = dialog.querySelector<HTMLElement>(".btn-error")!;
    confirm.focus();
    dressConfirmDialog(document);
    expect(document.activeElement).toBe(confirm);
    expect(nameOf(dialog)).toBe("It cannot be undone.");
    expect(dialog.hasAttribute("aria-describedby")).toBe(false);
  });
});
