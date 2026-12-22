// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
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
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = "";
  });

  /** Cancel as it is before the dialog's first frame: still hidden, so the browser refuses it the focus `times` times */
  const refuses = (dialog: HTMLElement, times: number) => {
    const cancel = dialog.querySelector<HTMLElement>(".modal-action > button:not(.me-auto)")!;
    const real = cancel.focus.bind(cancel);
    let calls = 0;
    cancel.focus = () => void (++calls > times && real());
    return { cancel, calls: () => calls };
  };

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

  it("tries Cancel again while the dialog is still hidden, and stops once it has the focus", () => {
    vi.useFakeTimers();
    const { cancel, calls } = refuses(open("Delete your data"), 3);
    dressConfirmDialog(document);
    expect(document.activeElement).toBe(document.body);
    vi.advanceTimersByTime(1000);
    expect(document.activeElement).toBe(cancel);
    expect(calls()).toBe(4);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("stops trying when a person moved the focus, when the question was closed, and after two seconds", () => {
    vi.useFakeTimers();
    let dialog = open("Delete your data");
    let tried = refuses(dialog, Infinity);
    dressConfirmDialog(document);
    const confirm = dialog.querySelector<HTMLElement>(".btn-error")!;
    confirm.focus();
    vi.advanceTimersByTime(5000);
    expect(document.activeElement).toBe(confirm);
    expect(tried.calls()).toBe(1);

    dialog = open("Delete your data");
    tried = refuses(dialog, Infinity);
    dressConfirmDialog(document);
    dialog.removeAttribute("open");
    vi.advanceTimersByTime(5000);
    expect(tried.calls()).toBe(1);

    tried = refuses(open("Delete your data"), Infinity);
    dressConfirmDialog(document);
    vi.advanceTimersByTime(5000);
    expect(tried.calls()).toBe(41);
    expect(vi.getTimerCount()).toBe(0);
  });
});
