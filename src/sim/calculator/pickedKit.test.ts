import { afterEach, describe, expect, it, vi } from "vitest";
import { useToast } from "../../composables/useToast";
import { kitMissingText, pickedKit } from "./pickedKit";

/** the guarded reload (perf/chunkReload.ts): on its way or not, and who is told when it is called off */
const reload = vi.hoisted(() => ({ coming: false, calledOff: [] as Array<() => void> }));
vi.mock("../perf/chunkReload", () => ({ reloadUnderWay: () => reload.coming, ifCalledOff: (then: () => void) => void reload.calledOff.push(then), dressed: (load: () => unknown) => load(), fetchLostStyles: () => undefined }));

const said = (): string[] => useToast().toasts.value.map((t) => t.message);
/** Anna is on the page, and the player picks someone else */
function anna() {
  const shown = { value: "Anna" };
  const makeActive = vi.fn();
  const kit = pickedKit(shown, makeActive);
  kit.came("Anna");
  return { shown, makeActive, kit };
}

describe("a resonator picked in the calculator whose file did not come", () => {
  afterEach(() => {
    Object.assign(reload, { coming: false, calledOff: [] });
    useToast().toasts.value = [];
  });

  it("goes back to the one whose kit is on the page, and says so: what was changed went to the other one's record", () => {
    const { shown, makeActive, kit } = anna();
    shown.value = "Camellya";
    kit.missing("Camellya");
    expect(shown.value).toBe("Anna");
    expect(makeActive.mock.calls).toEqual([["Anna"]]);
    expect(said()).toEqual(["Camellya could not load. Check your connection, then pick Camellya again."]);
  });

  it("goes back to the last one that did come, not to one that was picked in between and never arrived", () => {
    const { shown, kit } = anna();
    shown.value = "Camellya"; // still loading
    shown.value = "Lupa";
    kit.missing("Camellya");
    expect([shown.value, said()]).toEqual(["Lupa", []]);
    kit.missing("Lupa");
    expect(shown.value).toBe("Anna");
  });

  it("after a deploy the reload opens on the one picked; only when it is called off is the pick taken back", () => {
    const { shown, makeActive, kit } = anna();
    reload.coming = true;
    shown.value = "Camellya";
    kit.missing("Camellya");
    expect([shown.value, makeActive.mock.calls, said()]).toEqual(["Camellya", [["Camellya"]], []]);
    reload.calledOff.forEach((then) => then());
    expect(shown.value).toBe("Anna");
    expect(makeActive).toHaveBeenLastCalledWith("Anna");
    expect(said()).toHaveLength(1);
  });

  it("the first one of the visit has nobody to go back to, and offline it says what is missing", () => {
    const shown = { value: "RoverAeroMale" };
    pickedKit(shown, vi.fn()).missing("RoverAeroMale");
    expect([shown.value, said()]).toEqual(["RoverAeroMale", ["Aero Rover could not load. Check your connection, then reload the page."]]);
    expect(kitMissingText("Mornye", false, false)).toBe("Mornye needs a connection the first time, and you are offline.");
  });
});
