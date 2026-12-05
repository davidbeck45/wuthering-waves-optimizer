import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ARMED_FOR_MS, installMenuTapGuard } from "./menuTapGuard";

describe("menuTapGuard: the press that closes an echo editor's menu on a phone does nothing else", () => {
  let uninstall: () => void;
  let clock = 0;
  let phone = true;
  let sheet: HTMLElement;
  let select: HTMLElement;
  let find: HTMLButtonElement;
  let pressed: ReturnType<typeof vi.fn<(event: Event) => void>>;

  const press = (el: Element): void => {
    el.dispatchEvent(new Event("pointerdown", { bubbles: true }));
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

  it("forgets the press after 1.5 s, a key or a cancelled touch", () => {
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
  });
});
