// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { installStaleCloseGuard } from "./staleClose";

/** The dialog a page listens to, as Ryan's templates do (`@close` on the <dialog> itself). */
const dialogWith = (heard: string[]): HTMLDialogElement => {
  document.body.innerHTML = "<dialog><button>Close</button></dialog>";
  const dialog = document.querySelector("dialog")!;
  dialog.addEventListener("close", () => heard.push("closed"));
  return dialog;
};

describe("a dialog's close report", () => {
  let stop = (): void => undefined;
  afterEach(() => {
    stop();
    document.body.innerHTML = "";
  });

  it("reaches the page when the dialog is closed, and not when it has been opened again meanwhile", () => {
    const heard: string[] = [];
    const dialog = dialogWith(heard);
    stop = installStaleCloseGuard();
    dialog.open = true;
    dialog.dispatchEvent(new Event("close")); // the report of the closing before this opening
    expect(heard).toEqual([]);
    dialog.open = false;
    dialog.dispatchEvent(new Event("close"));
    expect(heard).toEqual(["closed"]);
  });

  it("leaves a close event of anything that is no dialog alone", () => {
    const heard: string[] = [];
    document.body.innerHTML = `<div id="t" open></div>`;
    const other = document.getElementById("t")!;
    other.addEventListener("close", () => heard.push("closed"));
    stop = installStaleCloseGuard();
    other.dispatchEvent(new Event("close"));
    expect(heard).toEqual(["closed"]);
  });
});
