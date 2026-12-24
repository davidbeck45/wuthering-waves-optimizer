// Wuthering Tools+: the class on <html> that follows Ryan's bottom bar (phone.css § 16).
import { afterEach, describe, expect, it } from "vitest";
import { NAV_TUCKED_CLASS, followNavTucked } from "./navTucked";

const root = document.documentElement;
const tucked = (): boolean => root.classList.contains(NAV_TUCKED_CLASS);
const bar = (): { nav: HTMLElement; item: HTMLElement } => {
  const nav = document.createElement("nav");
  nav.className = "nav-bottom-bar";
  nav.innerHTML = "<details></details>";
  document.body.append(nav);
  return { nav, item: nav.firstElementChild as HTMLElement };
};

afterEach(() => {
  document.body.innerHTML = "";
  root.classList.remove(NAV_TUCKED_CLASS);
});

describe("the phone's bottom bar, said on <html>", () => {
  it("is there while the bar is slid away, and goes with the bar", async () => {
    const { nav, item } = bar();
    const stop = followNavTucked(item);
    expect(tucked()).toBe(false);
    nav.classList.add("nav-bottom-bar--tucked");
    await Promise.resolve();
    expect(tucked()).toBe(true);
    nav.classList.remove("nav-bottom-bar--tucked");
    await Promise.resolve();
    expect(tucked()).toBe(false);
    nav.classList.add("nav-bottom-bar--tucked");
    await Promise.resolve();
    stop();
    expect(tucked()).toBe(false);
    nav.classList.remove("nav-bottom-bar--tucked");
    nav.classList.add("nav-bottom-bar--tucked");
    await Promise.resolve();
    expect(tucked(), "a bar that left says nothing more").toBe(false);
  });

  it("the bar that leaves does not speak for the one that came before it left", async () => {
    const old = bar();
    const stopOld = followNavTucked(old.item);
    old.nav.classList.add("nav-bottom-bar--tucked");
    await Promise.resolve();
    const next = bar();
    const stopNext = followNavTucked(next.item);
    expect(tucked(), "the new page starts with its bar up").toBe(false);
    next.nav.classList.add("nav-bottom-bar--tucked");
    await Promise.resolve();
    stopOld();
    expect(tucked()).toBe(true);
    stopNext();
    old.nav.remove();
    next.nav.remove();
  });

  it("does nothing outside a bottom bar (the rail and the classic bar mount the same menu)", () => {
    document.body.innerHTML = "<nav class='nav-rail'><details></details></nav>";
    const stop = followNavTucked(document.querySelector("details"));
    expect(tucked()).toBe(false);
    stop();
    followNavTucked(null)();
    expect(tucked()).toBe(false);
  });
});
