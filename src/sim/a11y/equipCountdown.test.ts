// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { installEquipFocus, resetEquipFocus } from "./equipCountdown";
import { installAnnouncer } from "./announcer";

/** Ryan's OptimizerEquipButton as the DOM sees it: Equip, then (v-if) the pending row with Cancel in its place. */
function mount(doc: Document): HTMLElement {
  const box = doc.createElement("div");
  doc.body.appendChild(box);
  const showEquip = (): HTMLButtonElement => {
    box.innerHTML = "";
    const b = doc.createElement("button");
    b.setAttribute("data-test-optimizer-workspace-equip-btn", "");
    b.textContent = "Equip loadout";
    b.addEventListener("click", () => showPending());
    box.appendChild(b);
    return b;
  };
  const showPending = (): void => {
    box.innerHTML = "";
    const row = doc.createElement("div");
    row.setAttribute("data-test-loadout-equip-pending", "");
    const live = doc.createElement("span");
    live.textContent = "Equipping…";
    const cancel = doc.createElement("button");
    cancel.setAttribute("data-test-optimizer-workspace-equip-btn", "");
    cancel.setAttribute("data-test-loadout-equip-cancel", "");
    cancel.textContent = "Cancel";
    cancel.addEventListener("click", () => showEquip());
    row.append(live, cancel);
    box.appendChild(row);
  };
  showEquip();
  return box;
}

// past the announcer's 50 ms (it empties the region first, then writes the words)
const tick = () => new Promise((r) => setTimeout(r, 80));

describe("Ryan's 3-second Equip from the keyboard", () => {
  afterEach(() => {
    resetEquipFocus();
    document.body.innerHTML = "";
  });

  it("moves focus from Equip to the Cancel that replaced it, back to Equip after Cancel, and says each aloud", async () => {
    installAnnouncer(document);
    installEquipFocus(document);
    const box = mount(document);
    const equip = box.querySelector("button")!;
    equip.focus();
    equip.click();
    await tick();
    expect(document.activeElement?.hasAttribute("data-test-loadout-equip-cancel")).toBe(true);
    expect(document.getElementById("wt-announce-polite")?.textContent ?? "").toMatch(/Equipping this loadout in 3 seconds/);

    (document.activeElement as HTMLElement).click();
    await tick();
    expect(document.activeElement?.textContent).toBe("Equip loadout");
    expect(document.getElementById("wt-announce-polite")?.textContent).toBe("Equip cancelled.");
    expect(document.activeElement?.hasAttribute("data-test-loadout-equip-cancel")).toBe(false);
  });

  it("Escape on the countdown's Cancel stops the equip", async () => {
    installEquipFocus(document);
    const box = mount(document);
    const equip = box.querySelector("button")!;
    equip.focus();
    equip.click();
    await tick();
    const cancel = document.activeElement as HTMLElement;
    expect(cancel.hasAttribute("data-test-loadout-equip-cancel")).toBe(true);
    cancel.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    await tick();
    expect(box.querySelector("[data-test-loadout-equip-pending]")).toBeNull();
    expect(document.activeElement?.textContent).toBe("Equip loadout");
  });

  it("leaves focus alone when it did not fall to the page (a press that moved it somewhere on purpose)", async () => {
    installEquipFocus(document);
    const box = mount(document);
    const other = document.createElement("input");
    document.body.appendChild(other);
    box.querySelector("button")!.click();
    other.focus();
    await tick();
    expect(document.activeElement).toBe(other);
  });
});
