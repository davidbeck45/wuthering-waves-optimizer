import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ARMED_FOR_MS, LIFT_GRACE_MS, installMenuTapGuard } from "./menuTapGuard";

describe("menuTapGuard: the press that closes an echo editor's menu on a phone does nothing else", () => {
  let uninstall: () => void;
  let clock = 0;
  let phone = true;
  let sheet: HTMLElement;
  let select: HTMLElement;
  let find: HTMLButtonElement;
  let pressed: ReturnType<typeof vi.fn<(event: Event) => void>>;

  /** a pointer event with its finger's id (jsdom has no PointerEvent) */
  const pointer = (type: string, id: number): Event => Object.assign(new Event(type, { bubbles: true }), { pointerId: id });
  const press = (el: Element, id = 1): void => {
    el.dispatchEvent(pointer("pointerdown", id));
  };
  const lift = (el: Element, id = 1): void => {
    el.dispatchEvent(pointer("pointerup", id));
  };
  const click = (el: Element): void => {
    el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
  };

  beforeEach(() => {
    clock = 0;
    phone = true;
    document.body.innerHTML = `
      <div class="echo-edit-panel" data-test-echo-edit-panel>
        <button data-test-echo-edit-find>Find</button>
        <div class="app-rich-select dropdown dropdown-open"><div data-test-rich-select-menu><button>Crit Rate</button></div></div>
      </div>`;
    sheet = document.querySelector("[data-test-echo-edit-panel]")!;
    select = sheet.querySelector(".app-rich-select")!;
    find = sheet.querySelector("[data-test-echo-edit-find]")!;
    pressed = vi.fn<(event: Event) => void>();
    find.addEventListener("click", pressed);
    window.matchMedia = ((query: string) => ({
      matches: phone,
      media: query,
    })) as unknown as typeof window.matchMedia;
    uninstall = installMenuTapGuard(window, () => clock);
  });
  afterEach(() => uninstall());

  it("eats the click after a press on the dim (the editor itself) while a menu is open", () => {
    press(sheet);
    select.classList.remove("dropdown-open"); // his handler closed it on the press
    clock = 300;
    click(find); // the lift lands on Find, now that the dim is gone
    expect(pressed).not.toHaveBeenCalled();
    // only that one: the next tap is a tap
    press(find);
    click(find);
    expect(pressed).toHaveBeenCalledTimes(1);
  });

  it("lets a long press's click be eaten too, up to 1.5 s", () => {
    press(sheet);
    clock = ARMED_FOR_MS;
    click(find);
    expect(pressed).not.toHaveBeenCalled();
  });

  it("goes by the lift once it sees one: a press held past 1.5 s is still that press, and its click is eaten", () => {
    press(sheet);
    select.classList.remove("dropdown-open");
    clock = 4000; // a slowed machine's finger (the red of 2026-12-06 was this, at 1.7 s)
    lift(find);
    clock = 4010;
    click(find);
    expect(pressed).not.toHaveBeenCalled();
    // and that was the one: the next tap is a tap
    press(find);
    lift(find);
    click(find);
    expect(pressed).toHaveBeenCalledTimes(1);
  });

  it("waits 0.7 s after the lift for its click, no longer: a later click is not this press's", () => {
    press(sheet);
    clock = 1000;
    lift(find);
    clock = 1000 + LIFT_GRACE_MS; // 1.7 s after the press: past the old rule, inside this one
    click(find);
    expect(pressed).not.toHaveBeenCalled();

    clock = 5000;
    press(sheet);
    clock = 5200;
    lift(find);
    clock = 5200 + LIFT_GRACE_MS + 1; // 0.9 s after the press: inside the old rule, past this one
    click(find); // no lift of its own before it: a click made by code, or by a screen reader
    expect(pressed).toHaveBeenCalledTimes(1);
  });

  it("takes a second press on the dim as a press of its own, and only the pressing finger's lift as the lift", () => {
    press(sheet);
    clock = 100;
    lift(find);
    clock = 300;
    press(sheet); // the menu is still open in this fixture: armed again, the first lift forgotten
    clock = 3000;
    lift(find);
    clock = 3010;
    click(find);
    expect(pressed).not.toHaveBeenCalled();

    // a second finger already down lifts first: the wait starts at the pressing finger's own lift
    clock = 10000;
    press(sheet, 1);
    clock = 10100;
    lift(find, 2);
    clock = 12000;
    lift(find, 1);
    clock = 12010;
    click(find);
    expect(pressed).not.toHaveBeenCalled();
  });

  it("hears nothing once it is taken off the window", () => {
    uninstall();
    press(sheet);
    lift(find);
    click(find);
    expect(pressed).toHaveBeenCalledTimes(1);
  });

  it("forgets the press after 1.5 s with no lift seen, a key or a cancelled touch", () => {
    press(sheet);
    clock = ARMED_FOR_MS + 1;
    click(find);
    expect(pressed).toHaveBeenCalledTimes(1);

    press(sheet);
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
    click(find);
    expect(pressed).toHaveBeenCalledTimes(2);

    press(sheet);
    sheet.dispatchEvent(new Event("pointercancel", { bubbles: true }));
    click(find);
    expect(pressed).toHaveBeenCalledTimes(3);

    // a key after the lift ends it too
    press(sheet);
    lift(find);
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
    click(find);
    expect(pressed).toHaveBeenCalledTimes(4);
  });

  it("leaves a press inside the menu, a press with no menu open and a wide screen alone", () => {
    press(select.querySelector("button")!);
    click(find);
    expect(pressed).toHaveBeenCalledTimes(1);

    select.classList.remove("dropdown-open");
    press(sheet);
    click(find);
    expect(pressed).toHaveBeenCalledTimes(2);

    select.classList.add("dropdown-open");
    phone = false;
    press(sheet);
    click(find);
    expect(pressed).toHaveBeenCalledTimes(3);
  });

  it("guards an expanded echo tile of the calculator the same way", () => {
    document.body.innerHTML = `
      <div class="echo__tile card" data-test-echo-item="1">
        <button data-test-echo-edit-rank="2">2★</button>
        <div class="app-rich-select dropdown dropdown-open"></div>
      </div>`;
    const tile = document.querySelector("[data-test-echo-item]")!;
    const rank = vi.fn<(event: Event) => void>();
    tile.querySelector("button")!.addEventListener("click", rank);
    press(tile);
    click(tile.querySelector("button")!);
    expect(rank).not.toHaveBeenCalled();
    // the red of 2026-12-06: the finger down 1.7 s on the dim over Rank, then its lift and click
    press(tile);
    clock = 1700;
    lift(tile.querySelector("button")!);
    click(tile.querySelector("button")!);
    expect(rank).not.toHaveBeenCalled();
  });
});
