import { afterEach, describe, expect, it } from "vitest";
import { closeChromeDropdown, closePlusMenus, openChromeDropdown, openPlusMenu } from "./overlayBack";

describe("overlayBack: what Back closes in the chrome", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("finds an open Tools+ menu, and closes every one", () => {
    document.body.innerHTML = `<details class="plus-nav plus-nav--rail" open><summary>T</summary></details>
      <details class="plus-nav plus-nav--header" open><summary>T</summary></details>`;
    expect(openPlusMenu(document)).not.toBeNull();
    closePlusMenus(document);
    expect(openPlusMenu(document)).toBeNull();
    expect(document.querySelectorAll("details[open]")).toHaveLength(0);
  });

  it("a closed Tools+ menu is not open, even with focus on its summary (the classic bar's <details class=dropdown>)", () => {
    document.body.innerHTML = `<nav><details class="plus-nav dropdown"><summary tabindex="0">T</summary></details></nav>`;
    document.querySelector<HTMLElement>("summary")!.focus();
    expect(openPlusMenu(document)).toBeNull();
    expect(openChromeDropdown(document)).toBeNull();
  });

  it("a focus-driven dropdown in the chrome is open while focus is inside it, and closing blurs it", () => {
    document.body.innerHTML = `<nav data-test-nav-bottom-bar><div class="dropdown"><button id="more">More</button><ul class="dropdown-content"><li><a href="#x">x</a></li></ul></div></nav>`;
    expect(openChromeDropdown(document)).toBeNull();
    document.getElementById("more")!.focus();
    expect(openChromeDropdown(document)).not.toBeNull();
    closeChromeDropdown(document);
    expect(document.activeElement).toBe(document.body);
    expect(openChromeDropdown(document)).toBeNull();
  });

  it("the phone header's sections count; a dropdown inside a page does not", () => {
    document.body.innerHTML = `<header class="nav-phone-header"><div class="dropdown"><button id="h">≡</button></div></header>
      <main><div class="dropdown"><button id="p">Presets</button></div></main>`;
    document.getElementById("p")!.focus();
    expect(openChromeDropdown(document)).toBeNull();
    closeChromeDropdown(document);
    expect(document.activeElement?.id).toBe("p");
    document.getElementById("h")!.focus();
    expect(openChromeDropdown(document)?.parentElement?.className).toBe("nav-phone-header");
  });

  it("the classic bar's Language, Theme and … lists count too (the bar is a <div>, not a <nav>)", () => {
    document.body.innerHTML = `<div id="navbar-container"><div class="navbar"><div class="dropdown"><div tabindex="0" id="lang">L</div></div></div></div>`;
    document.getElementById("lang")!.focus();
    expect(openChromeDropdown(document)?.className).toBe("dropdown");
  });
});
