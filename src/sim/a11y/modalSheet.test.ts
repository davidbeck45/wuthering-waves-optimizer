// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h, nextTick, ref, Teleport } from "vue";
import { mount } from "@vue/test-utils";
import { openModalSheet, openSheetCount, outside, tabbables, useModalSheet } from "./modalSheet";

function page(): { opener: HTMLButtonElement; app: HTMLElement; sheet: HTMLElement } {
  document.body.innerHTML = `
    <div id="app">
      <header><button id="opener">Options</button></header>
      <main><p>page</p><a href="#x" id="link">link</a>
        <div id="sheet" role="dialog" aria-label="Options">
          <h2>Options</h2>
          <button id="a">A</button>
          <input id="b" />
          <button id="c" disabled>C</button>
          <button id="d">D</button>
        </div>
      </main>
    </div>
    <div id="wt-announce-polite" role="status"></div>
    <div id="toasts"><button>toast</button></div>`;
  return {
    opener: document.getElementById("opener") as HTMLButtonElement,
    app: document.getElementById("app") as HTMLElement,
    sheet: document.getElementById("sheet") as HTMLElement,
  };
}

const key = (k: string, init: KeyboardEventInit = {}, target: EventTarget = document.activeElement ?? document.body): KeyboardEvent => {
  const event = new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(event);
  return event;
};
const inertOnes = (): string[] => Array.from(document.querySelectorAll("[inert]")).map((el) => el.id || el.tagName.toLowerCase());

afterEach(() => {
  document.body.innerHTML = "";
  expect(openSheetCount()).toBe(0); // every test releases what it opened
});

describe("openModalSheet", () => {
  it("focuses the first control, makes the rest of the page inert and keeps the announcer audible", () => {
    const { opener, sheet } = page();
    opener.focus();
    const handle = openModalSheet(sheet, vi.fn());
    expect(document.activeElement?.id).toBe("a");
    expect(inertOnes().sort()).toEqual(["header", "p", "link", "toasts"].sort());
    expect(document.getElementById("wt-announce-polite")!.hasAttribute("inert")).toBe(false);
    expect(sheet.closest("[inert]")).toBeNull();
    handle.release();
    expect(inertOnes()).toEqual([]);
    expect(document.activeElement).toBe(opener);
  });

  it("Escape from anywhere calls close; the event goes no further", () => {
    const { opener, sheet } = page();
    opener.focus();
    const close = vi.fn();
    const handle = openModalSheet(sheet, close);
    const outer = vi.fn();
    window.addEventListener("keydown", outer);
    document.body.focus();
    const event = key("Escape", {}, document.body);
    expect(close).toHaveBeenCalledTimes(1);
    expect(event.defaultPrevented).toBe(true);
    expect(outer).not.toHaveBeenCalled();
    window.removeEventListener("keydown", outer);
    handle.release();
    key("Escape", {}, document.body);
    expect(close).toHaveBeenCalledTimes(1); // released: no listener left
  });

  it("an Escape a control inside already handled (defaultPrevented) does not close the sheet", () => {
    const { sheet } = page();
    const close = vi.fn();
    const handle = openModalSheet(sheet, close);
    document.getElementById("b")!.addEventListener("keydown", (e) => e.preventDefault());
    key("Escape", {}, document.getElementById("b")!);
    expect(close).not.toHaveBeenCalled();
    handle.release();
  });

  it("Tab and Shift+Tab wrap inside the panel and skip disabled controls", () => {
    const { sheet } = page();
    const handle = openModalSheet(sheet, vi.fn());
    expect(tabbables(sheet).map((el) => el.id)).toEqual(["a", "b", "d"]);
    document.getElementById("d")!.focus();
    expect(key("Tab").defaultPrevented).toBe(true);
    expect(document.activeElement?.id).toBe("a");
    expect(key("Tab", { shiftKey: true }).defaultPrevented).toBe(true);
    expect(document.activeElement?.id).toBe("d");
    // in the middle the browser moves focus itself
    document.getElementById("a")!.focus();
    expect(key("Tab").defaultPrevented).toBe(false);
    // focus that got outside comes back in
    document.body.focus();
    key("Tab", {}, document.body);
    expect(document.activeElement?.id).toBe("a");
    handle.release();
  });

  it("a panel with no control takes focus itself, and loses the tabindex it was given on release", () => {
    document.body.innerHTML = `<button id="o">o</button><div id="s"><p>only text</p></div>`;
    const s = document.getElementById("s")!;
    document.getElementById("o")!.focus();
    const handle = openModalSheet(s, vi.fn());
    expect(document.activeElement).toBe(s);
    expect(s.getAttribute("tabindex")).toBe("-1");
    handle.release();
    expect(s.hasAttribute("tabindex")).toBe(false);
    expect(document.activeElement?.id).toBe("o");
  });

  it("takes [autofocus] or initialFocus first", () => {
    const { sheet } = page();
    document.getElementById("d")!.setAttribute("data-autofocus", "");
    let handle = openModalSheet(sheet, vi.fn());
    expect(document.activeElement?.id).toBe("d");
    handle.release();
    handle = openModalSheet(sheet, vi.fn(), { initialFocus: () => document.getElementById("b") });
    expect(document.activeElement?.id).toBe("b");
    handle.release();
  });

  it("never touches an element that was inert already", () => {
    const { sheet } = page();
    document.getElementById("toasts")!.setAttribute("inert", "");
    const handle = openModalSheet(sheet, vi.fn());
    handle.release();
    expect(document.getElementById("toasts")!.hasAttribute("inert")).toBe(true);
  });

  it("does not steal focus back when the reader moved it elsewhere before closing", () => {
    const { opener, sheet } = page();
    opener.focus();
    const handle = openModalSheet(sheet, vi.fn());
    handle.release();
    document.getElementById("link")!.focus();
    // a second open and release with focus on a live outside element after release keeps it there
    const h2 = openModalSheet(sheet, vi.fn());
    handle.release(); // twice is harmless
    h2.release();
    expect(document.activeElement?.id).toBe("link");
  });

  it("an opener that left the page falls back to fallbackFocus", () => {
    const { opener, sheet } = page();
    opener.focus();
    const handle = openModalSheet(sheet, vi.fn(), { fallbackFocus: () => document.getElementById("link") });
    opener.remove();
    handle.release();
    expect(document.activeElement?.id).toBe("link");
  });

  it("works on a panel teleported to <body>", () => {
    const { opener } = page();
    const panel = document.createElement("div");
    panel.innerHTML = `<button id="t">t</button>`;
    document.body.appendChild(panel);
    opener.focus();
    const handle = openModalSheet(panel, vi.fn());
    expect(document.activeElement?.id).toBe("t");
    expect(document.getElementById("app")!.hasAttribute("inert")).toBe(true);
    expect(panel.hasAttribute("inert")).toBe(false);
    handle.release();
    expect(document.getElementById("app")!.hasAttribute("inert")).toBe(false);
    expect(document.activeElement).toBe(opener);
  });

  it("two sheets stack: the top one is live, closing it brings the lower one back with its focus", () => {
    const { opener, sheet } = page();
    const upper = document.createElement("div");
    upper.innerHTML = `<button id="u">u</button>`;
    document.body.appendChild(upper);
    opener.focus();
    const closeLower = vi.fn();
    const closeUpper = vi.fn();
    const lower = openModalSheet(sheet, closeLower);
    document.getElementById("d")!.focus(); // the control in the lower sheet that opens the upper one
    const top = openModalSheet(upper, closeUpper);
    expect(document.activeElement?.id).toBe("u");
    expect(document.getElementById("app")!.hasAttribute("inert")).toBe(true); // the lower sheet too
    key("Escape");
    expect(closeUpper).toHaveBeenCalledTimes(1);
    expect(closeLower).not.toHaveBeenCalled();
    top.release();
    expect(document.getElementById("app")!.hasAttribute("inert")).toBe(false);
    expect(sheet.closest("[inert]")).toBeNull();
    expect(document.querySelector("header")!.hasAttribute("inert")).toBe(true);
    expect(document.activeElement?.id).toBe("d");
    key("Escape");
    expect(closeLower).toHaveBeenCalledTimes(1);
    lower.release();
    expect(inertOnes()).toEqual([]);
    expect(document.activeElement).toBe(opener);
  });

  it("closing the lower sheet first leaves the upper one modal", () => {
    const { sheet } = page();
    const upper = document.createElement("div");
    upper.innerHTML = `<button id="u">u</button>`;
    document.body.appendChild(upper);
    const lower = openModalSheet(sheet, vi.fn());
    const top = openModalSheet(upper, vi.fn());
    lower.release();
    expect(document.getElementById("app")!.hasAttribute("inert")).toBe(true);
    expect(document.activeElement?.id).toBe("u");
    top.release();
    expect(inertOnes()).toEqual([]);
  });

  it("a dialog that opens after the sheet, outside it, is lifted out of the inert page and keeps its Escape", async () => {
    const { sheet } = page();
    const dialog = document.createElement("dialog");
    dialog.innerHTML = `<button id="ok">OK</button>`;
    document.getElementById("toasts")!.appendChild(dialog);
    const close = vi.fn();
    const handle = openModalSheet(sheet, close);
    expect(document.getElementById("toasts")!.hasAttribute("inert")).toBe(true);
    dialog.setAttribute("open", "");
    await new Promise((r) => setTimeout(r, 0)); // the MutationObserver
    expect(dialog.closest("[inert]")).toBeNull();
    expect(document.getElementById("toasts")!.hasAttribute("inert")).toBe(false);
    document.getElementById("ok")!.focus();
    key("Escape");
    expect(close).not.toHaveBeenCalled();
    key("Tab");
    expect(document.activeElement?.id).toBe("ok"); // the dialog's own Tab, not the sheet's
    dialog.removeAttribute("open");
    await new Promise((r) => setTimeout(r, 0));
    expect(document.getElementById("toasts")!.hasAttribute("inert")).toBe(true);
    handle.release();
  });

  it("a modal dialog open before the sheet lies over it and stays live (Ask's settings, the phone turned and turned back)", () => {
    const { sheet } = page();
    const [modal, plain] = ["settings", "plain"].map((id) => {
      const dialog = document.createElement("dialog");
      dialog.id = id;
      dialog.innerHTML = `<button id="${id}-x">x</button>`;
      dialog.setAttribute("open", "");
      document.getElementById("toasts")!.appendChild(dialog);
      return dialog;
    });
    // jsdom knows neither showModal() nor :modal
    const all = document.querySelectorAll.bind(document);
    const asked = vi.spyOn(document, "querySelectorAll").mockImplementation(((s: string) => (s === "dialog:modal" ? [modal] : all(s))) as never);
    const close = vi.fn();
    const handle = openModalSheet(sheet, close);
    expect([modal.closest("[inert]"), plain.closest("[inert]") === plain]).toEqual([null, true]);
    document.getElementById("settings-x")!.focus();
    key("Escape");
    expect(close, "its Escape is its own").not.toHaveBeenCalled();
    handle.release();

    // a sheet inside a dialog: the dialog under that one stays under
    const inner = document.createElement("div");
    inner.innerHTML = "<button>in</button>";
    plain.appendChild(inner);
    const second = openModalSheet(inner, close);
    expect(modal.closest("[inert]")).toBe(modal);
    second.release();
    asked.mockRestore();
  });

  it("a sheet the window's new width hides is closed: it was gone from view and the page behind it answered no press", () => {
    const win = document.defaultView as unknown as { ResizeObserver?: unknown };
    const had = win.ResizeObserver;
    let look: () => void = () => {};
    win.ResizeObserver = class {
      constructor(changed: () => void) {
        look = changed;
      }
      observe(): void {}
      disconnect(): void {
        look = () => {};
      }
    };
    document.body.innerHTML = `<main><button>page</button></main><div id="p"><button>in</button></div>`;
    const panel = document.getElementById("p")!;
    let shown = false;
    panel.getClientRects = () => (shown ? [{}] : []) as unknown as DOMRectList;
    let closed = 0;
    const handle = openModalSheet(panel, () => {
      closed++;
      handle.release();
    });
    look(); // not laid out yet
    expect(closed).toBe(0);
    shown = true;
    look();
    expect([closed, document.querySelector("main")!.hasAttribute("inert")]).toEqual([0, true]);
    shown = false;
    look();
    expect([closed, document.querySelector("main")!.hasAttribute("inert")]).toEqual([1, false]);
    look(); // let go of: nobody looks any more
    expect(closed).toBe(1);
    win.ResizeObserver = had;
  });

  it("outside() keeps every ancestor of what it keeps", () => {
    const { sheet } = page();
    const names = outside(document, [sheet]).map((el) => el.id || el.tagName.toLowerCase());
    expect(names.sort()).toEqual(["header", "p", "link", "wt-announce-polite", "toasts"].sort());
  });
});

describe("useModalSheet", () => {
  const Sheet = defineComponent({
    props: { teleport: Boolean },
    setup(props) {
      const open = ref(false);
      const panel = ref<HTMLElement | null>(null);
      const closes = ref(0);
      useModalSheet(panel, open, () => {
        closes.value++;
        open.value = false;
      });
      return () =>
        h("div", [
          h("button", { id: "open", onClick: () => (open.value = true) }, "Options"),
          h("span", { id: "closes" }, String(closes.value)),
          open.value
            ? h(Teleport, { to: "body", disabled: !props.teleport }, [
                h("div", { ref: panel, id: "panel", role: "dialog" }, [h("button", { id: "first" }, "first"), h("button", { id: "close", onClick: () => (open.value = false) }, "Close")]),
              ])
            : null,
        ]);
    },
  });

  it.each([false, true])("opens, traps, closes on Escape and gives focus back (teleported: %s)", async (teleport) => {
    const wrapper = mount(Sheet, { props: { teleport }, attachTo: document.body });
    const opener = document.getElementById("open") as HTMLButtonElement;
    opener.focus();
    opener.click();
    await nextTick();
    await nextTick();
    expect(document.activeElement?.id).toBe("first");
    expect(opener.closest("[inert]")).not.toBeNull();
    key("Escape");
    await nextTick();
    await nextTick();
    expect(document.getElementById("closes")!.textContent).toBe("1");
    expect(document.getElementById("panel")).toBeNull();
    expect(document.querySelectorAll("[inert]").length).toBe(0);
    expect(document.activeElement).toBe(opener);
    wrapper.unmount();
  });

  it("unmounting while open undoes everything", async () => {
    const wrapper = mount(Sheet, { attachTo: document.body });
    (document.getElementById("open") as HTMLButtonElement).click();
    await nextTick();
    await nextTick();
    expect(openSheetCount()).toBe(1);
    wrapper.unmount();
    expect(openSheetCount()).toBe(0);
    expect(document.querySelectorAll("[inert]").length).toBe(0);
  });
});
