import { afterEach, describe, expect, it } from "vitest";
import { actionName, customisedAction, installActionDeleteGuard, type Ask } from "./actionDeleteGuard";

function card(withChip: boolean | "badge"): { root: HTMLElement; remove: HTMLButtonElement; deleted: () => number } {
  const root = document.createElement("div");
  root.className = "rotation__action";
  root.innerHTML = `
    <div class="rotation__action__info"><div class="name"><span class="rotation__action-drag-handle inline-flex items-center">⠿</span><div class="order badge">#1</div><span class="flex gap-2 items-center"> Basic   Attack Stage 1 </span></div></div>
    ${withChip === "badge" ? '<span class="badge badge-warning" data-test-rotation-action-sync-status="a1">Customized</span>' : ""}
    <span class="badge badge-ghost" data-test-rotation-action-sync-status="a0">Synced</span>
    ${withChip === true ? '<div class="rotation__action__unified-chips"><span data-test-rotation-action-unified-chip-custom>ATK%: 10</span></div>' : ""}
    <button type="button" data-test-rotation-action-remove>Delete</button>`;
  document.body.appendChild(root);
  const remove = root.querySelector("button")!;
  let count = 0;
  // Ryan's handler sits on the button itself (@click.stop)
  remove.addEventListener("click", (e) => {
    e.stopPropagation();
    count += 1;
  });
  return { root, remove, deleted: () => count };
}

const tick = () => new Promise((r) => setTimeout(r, 0));
let undo: () => void = () => {};
afterEach(() => {
  undo();
  document.body.innerHTML = "";
});

describe("rotation action delete guard", () => {
  it("knows a customised action and its name", () => {
    const plain = card(false);
    const custom = card(true);
    expect(customisedAction(plain.remove)).toBeNull();
    expect(customisedAction(custom.remove)).toBe(custom.root);
    expect(actionName(custom.root)).toBe("Basic Attack Stage 1");
    const overridden = card("badge");
    expect(customisedAction(overridden.remove)).toBe(overridden.root);
  });

  it("lets a plain action's Delete through at once", async () => {
    const asked: string[] = [];
    undo = installActionDeleteGuard(document, async () => (async (m) => (asked.push(m), true)) as Ask);
    const plain = card(false);
    plain.remove.click();
    await tick();
    expect(plain.deleted()).toBe(1);
    expect(asked).toEqual([]);
  });

  it("holds a customised action's Delete until the player confirms", async () => {
    const asked: string[] = [];
    let answer = false;
    undo = installActionDeleteGuard(document, async () => (async (m) => (asked.push(m), answer)) as Ask);
    const custom = card(true);
    custom.remove.click();
    await tick();
    expect(asked).toHaveLength(1);
    expect(asked[0]).toContain('"Basic Attack Stage 1"');
    expect(custom.deleted(), "cancelled: nothing deleted").toBe(0);
    answer = true;
    custom.remove.click();
    await tick();
    expect(custom.deleted(), "confirmed: deleted once").toBe(1);
    expect(asked).toHaveLength(2);
  });

  it("stops guarding after its undo", async () => {
    const asked: string[] = [];
    undo = installActionDeleteGuard(document, async () => (async (m) => (asked.push(m), false)) as Ask);
    undo();
    const custom = card(true);
    custom.remove.click();
    await tick();
    expect(custom.deleted()).toBe(1);
    expect(asked).toEqual([]);
  });
});
