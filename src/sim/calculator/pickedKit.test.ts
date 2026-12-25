import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { createPinia, defineStore } from "pinia";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent, ref, watch, type Ref } from "vue";
import { useToast } from "../../composables/useToast";
import { failedPage } from "../perf/pageLoad";
import { fileBusy } from "../shell/routeProgress";
import { calculatorRun, kitMissingText, pickedKit } from "./pickedKit";

/** the guarded reload (perf/chunkReload.ts): on its way or not, and who is told when it is called off */
const reload = vi.hoisted(() => ({ coming: false, calledOff: [] as Array<() => void> }));
vi.mock("../perf/chunkReload", () => ({ reloadUnderWay: () => reload.coming, ifCalledOff: (then: () => void) => void reload.calledOff.push(then), dressed: (load: () => unknown) => load(), fetchLostStyles: () => undefined }));

const said = (): string[] => useToast().toasts.value.map((t) => t.message);
let page: VueWrapper | null = null;

/** a store of the kind the app has, as far as a pick goes */
const theStore = defineStore("character", {
  state: () => ({ activeCharacter: "" }),
  actions: {
    setActiveCharacter(key: string) {
      this.activeCharacter = key;
    },
  },
});

/** The calculator as far as a pick goes: Ryan's watcher follows the store, and `shown` loads what it names. */
function calculator(first = "Anna") {
  const files = new Map<string, { come: () => Promise<unknown>; fail: () => Promise<unknown> }>();
  const stored: string[] = [];
  const store = Object.assign(theStore(createPinia()), { $persist: () => void stored.push(store.activeCharacter) });
  store.activeCharacter = first;
  const load = vi.fn((key: string) => {
    const file = new Promise<unknown>((resolve, reject) => files.set(key, { come: () => (resolve({ kit: key }), flushPromises()), fail: () => (reject(new TypeError("Failed to fetch")), flushPromises()) }));
    return file;
  });
  const shown = ref(first);
  let kit!: ReturnType<typeof pickedKit>;
  page = mount(
    defineComponent({
      setup() {
        kit = pickedKit(shown as Ref<string>, store, load);
        watch(() => store.activeCharacter, (key) => key !== shown.value && kit.pick(key));
        return () => null;
      },
    }),
  );
  const at = (): string[] => [shown.value, store.activeCharacter];
  return { shown, store, stored, load, files, kit, at };
}
/** Anna is on the page */
function anna() {
  const c = calculator();
  c.kit.came("Anna");
  return c;
}

describe("a resonator picked in the calculator", () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] }));
  afterEach(() => {
    page?.unmount();
    page = null;
    Object.assign(reload, { coming: false, calledOff: [] });
    useToast().toasts.value = [];
    failedPage.value = null;
    vi.useRealTimers();
  });

  const goes = (): boolean => window.dispatchEvent(new Event("pagehide"));

  it("the page stays on the one it shows until the file is here, with the bar at the top, and goes over in one step", async () => {
    const { kit, files, at } = anna();
    kit.pick("Camellya");
    expect(at()).toEqual(["Anna", "Anna"]);
    expect(fileBusy.value, "a file that is there already never flashes the bar").toBe(false);
    vi.advanceTimersByTime(150);
    expect(fileBusy.value).toBe(true);
    await files.get("Camellya")!.come();
    expect(at()[0]).toBe("Camellya");
    expect(fileBusy.value).toBe(false);
    expect(said()).toEqual([]);
  });

  it("a pick through the search has moved the store already: it is put back for the wait, for the page reads that one's buffs", async () => {
    const { store, files, at, kit } = anna();
    store.setActiveCharacter("Lupa");
    await flushPromises();
    expect(at()).toEqual(["Anna", "Anna"]);
    expect(kit.waits.value, "the classic picker is built afresh on the one that stays").toBe(1);
    store.setActiveCharacter("Lupa"); // pressed once more: the same wait
    await flushPromises();
    expect([at(), kit.waits.value]).toEqual([["Anna", "Anna"], 1]);
    await files.get("Lupa")!.come();
    expect(at()[0]).toBe("Lupa");
  });

  it("Optimize pressed during the wait is for the one picked: handed over once, as the page goes over", async () => {
    const { kit, files, at } = anna();
    const press = vi.fn();
    expect(kit.afterwards(press), "nothing is on its way: the press is made at once").toBe(false);
    kit.pick("Ciaccona");
    expect([kit.afterwards(vi.fn()), kit.afterwards(press)], "two presses are one").toEqual([true, true]);
    kit.pick("Ciaccona"); // picked once more: the same wait
    await files.get("Ciaccona")!.come();
    expect([at()[0], press.mock.calls.length], "its page is not read yet").toEqual(["Ciaccona", 0]);
    kit.came("Ciaccona");
    kit.came("Ciaccona");
    expect(press).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["taken back", async (c: ReturnType<typeof anna>) => c.kit.pick("Anna")],
    ["left for another", async (c: ReturnType<typeof anna>) => (c.kit.pick("Shorekeeper"), c.files.get("Shorekeeper")!.come())],
    ["whose file does not come", async (c: ReturnType<typeof anna>) => c.files.get("Cartethyia")!.fail()],
  ])("a press meant for a pick %s is not made on another page", async (_, end) => {
    const c = anna();
    const press = vi.fn();
    c.kit.pick("Cartethyia");
    c.kit.afterwards(press);
    await end(c);
    c.kit.came(c.shown.value);
    expect(press).not.toHaveBeenCalled();
  });

  it("one whose file came before is there at the press", async () => {
    const { kit, files, at, load } = anna();
    kit.pick("Mornye");
    await files.get("Mornye")!.come();
    kit.came("Mornye");
    kit.pick("Anna");
    expect(at()[0]).toBe("Anna");
    kit.pick("Mornye");
    expect(at()[0]).toBe("Mornye");
    expect(load.mock.calls.map(([key]) => key)).toEqual(["Mornye"]);
  });

  it("a file that does not come changes nothing, and the player hears why", async () => {
    const { kit, files, at } = anna();
    kit.pick("Danjin");
    vi.advanceTimersByTime(150);
    await files.get("Danjin")!.fail();
    expect(at()).toEqual(["Anna", "Anna"]);
    expect(said()).toEqual(["Danjin could not load. Check your connection, then pick Danjin again."]);
    expect(fileBusy.value).toBe(false);
    kit.pick("Danjin");
    await files.get("Danjin")!.fail();
    expect(said()[1], "some browsers keep it as failed until a reload").toBe("Danjin could not load again. Reload the page, then pick Danjin once more.");
    kit.pick("Danjin");
    await files.get("Danjin")!.come();
    expect(at()[0]).toBe("Danjin");
    expect(kitMissingText("RoverAeroMale", false)).toBe("Aero Rover needs a connection the first time, and you are offline.");
  });

  it("the pick made last is the one that counts, also when it is the one on the page", async () => {
    const { kit, files, at } = anna();
    kit.pick("Jinhsi");
    kit.pick("Zani");
    await files.get("Jinhsi")!.come();
    expect(at()[0]).toBe("Anna");
    await files.get("Zani")!.come();
    expect(at()[0]).toBe("Zani");
    kit.came("Zani");
    kit.pick("Brant");
    kit.pick("Zani");
    await files.get("Brant")!.fail();
    expect([at()[0], said()]).toEqual(["Zani", []]);
  });

  it("the one on the page, pressed in the search during a wait, takes the pick back: the store names it already", async () => {
    const { store, files, at } = anna();
    store.setActiveCharacter("Changli");
    await flushPromises();
    vi.advanceTimersByTime(150);
    expect([at(), fileBusy.value]).toEqual([["Anna", "Anna"], true]);
    store.setActiveCharacter("Anna");
    await flushPromises();
    expect(fileBusy.value, "nothing is on its way any more").toBe(false);
    await files.get("Changli")!.come();
    expect([at(), said()]).toEqual([["Anna", "Anna"], []]);
  });

  it("one picked, left for another and picked again has one answer, not two that contradict each other", async () => {
    const { kit, load, at } = anna();
    const fail: Array<() => void> = [];
    load.mockImplementation(() => new Promise((_, reject) => void fail.push(() => reject(new TypeError("Failed to fetch")))));
    kit.pick("Jiyan");
    kit.pick("Lingyang");
    kit.pick("Jiyan");
    fail.forEach((no) => no());
    await flushPromises();
    expect(said()).toEqual(["Jiyan could not load. Check your connection, then pick Jiyan again."]);
    expect(at()).toEqual(["Anna", "Anna"]);
  });

  it.each([
    ["the builds", "Taoqi", "dialog", "open"],
    ["the phone's sheet with the level", "Mortefi", "div", "data-test-command-sheet"],
  ])("a dialog opened during the wait keeps its resonator (%s): the page goes over once it is closed", async (_, who, tag, mark) => {
    const { kit, files, at } = anna();
    kit.pick(who);
    const builds = document.body.appendChild(document.createElement(tag));
    builds.setAttribute(mark, "");
    await files.get(who)!.come();
    vi.advanceTimersByTime(3000);
    expect(at(), "what is saved in it goes into the record of the one it was opened for").toEqual(["Anna", "Anna"]);
    expect(fileBusy.value, "the file is here").toBe(false);
    builds.remove();
    vi.advanceTimersByTime(150);
    expect(at()[0]).toBe(who);
  });

  it("a page that goes during the wait opens on the one picked: reloaded by hand, or after a deploy with a second pick on its way", async () => {
    const { kit, stored, at, store } = anna();
    kit.pick("Xiangliyao");
    goes();
    await flushPromises();
    expect([at()[1], stored]).toEqual(["Xiangliyao", ["Xiangliyao"]]);
    kit.pick("Chixia"); // too late, the page is gone
    expect(store.activeCharacter).toBe("Xiangliyao");
    window.dispatchEvent(new Event("pageshow")); // the browser kept it, and shows it again
    expect(at()).toEqual(["Anna", "Anna"]);
    page!.unmount();

    const after = anna();
    after.kit.pick("Sanhua");
    reload.coming = true;
    await after.files.get("Sanhua")!.fail();
    after.kit.pick("Baizhi"); // its file has not answered when the page goes
    goes();
    await flushPromises();
    expect([after.at()[1], after.stored]).toEqual(["Baizhi", ["Baizhi"]]);
  });

  it("after a deploy the reload opens on the one picked, and until the page goes it is the old one's whole", async () => {
    const { kit, files, at, stored } = anna();
    kit.pick("Encore");
    reload.coming = true;
    await files.get("Encore")!.fail();
    vi.advanceTimersByTime(150);
    expect(at()).toEqual(["Anna", "Anna"]);
    expect(fileBusy.value, "the wait goes on").toBe(true);
    expect(said()).toEqual([]);
    goes();
    await flushPromises(); // the store's followers still run: one of them put the old one back
    expect([at()[1], stored]).toEqual(["Encore", ["Encore"]]);
  });

  it("a reload that is called off leaves the page as it was, and says why", async () => {
    const { kit, files, at, stored } = anna();
    kit.pick("Iuno");
    reload.coming = true;
    await files.get("Iuno")!.fail();
    reload.coming = false;
    reload.calledOff.forEach((then) => then());
    await flushPromises();
    expect([said().length, fileBusy.value]).toEqual([1, false]);
    goes(); // the tab is closed later
    expect([at(), stored]).toEqual([["Anna", "Anna"], []]);
  });

  it("another one picked while the reload is on its way is the one it opens on", async () => {
    const { kit, files, at, stored } = anna();
    kit.pick("Buling");
    reload.coming = true;
    await files.get("Buling")!.fail();
    kit.pick("Qiuyuan");
    await files.get("Qiuyuan")!.fail();
    goes();
    await flushPromises();
    expect([at()[1], stored]).toEqual(["Qiuyuan", ["Qiuyuan"]]);
  });

  it("a calculator the player has left moves nothing any more", async () => {
    for (const end of ["come", "fail"] as const) {
      const { kit, files, at, store } = anna();
      const who = end === "come" ? "Phoebe" : "Roccia";
      kit.pick(who);
      vi.advanceTimersByTime(150);
      page!.unmount();
      expect(fileBusy.value).toBe(false);
      store.setActiveCharacter("Chisa"); // opened from another page since
      await files.get(who)![end]();
      expect([at(), said(), kit.left()]).toEqual([["Anna", "Chisa"], [], true]);
    }
  });

  it("another page opened during the wait keeps the pick: the calculator opens on it next, and not over one named since", async () => {
    const one = anna();
    one.kit.pick("Jianxin");
    page!.unmount();
    expect(one.at(), "as on a reload").toEqual(["Anna", "Jianxin"]);

    const two = anna();
    two.kit.pick("Lynae");
    reload.coming = true;
    await two.files.get("Lynae")!.fail(); // gone since a deploy, the reload is on its way
    page!.unmount();
    expect(two.at()).toEqual(["Anna", "Lynae"]);
    reload.coming = false;

    const three = anna();
    three.kit.pick("Lumi");
    three.store.setActiveCharacter("Zani"); // by the link that opens the other page
    page!.unmount();
    expect(three.at()[1]).toBe("Zani");
  });

  it("the first one of a visit has nobody to stay on: the page says so, and is built afresh once the file is here", async () => {
    const offline = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    const { kit, files } = calculator("Verina");
    const run = calculatorRun.value;
    kit.missing("Verina"); // its own load, in the calculator's watcher
    expect(failedPage.value).toMatchObject({ title: "Verina", first: false, offline: true, times: 1 });
    expect(said()).toEqual([]);
    let done = failedPage.value!.again!();
    await files.get("Verina")!.fail();
    await done;
    expect([failedPage.value?.times, calculatorRun.value - run]).toEqual([2, 0]);
    offline.mockRestore();
    done = failedPage.value!.again!();
    await files.get("Verina")!.come();
    await done;
    expect([failedPage.value, calculatorRun.value - run]).toEqual([null, 1]);
  });

  it("the first one's file on its way has the bar too, until it is here, missing, or the page is left", () => {
    const one = calculator("Youhu");
    vi.advanceTimersByTime(150);
    expect(fileBusy.value, "half a page, and no word that the rest is coming").toBe(true);
    one.kit.came("Youhu");
    vi.advanceTimersByTime(1000);
    expect(fileBusy.value).toBe(false);
    page!.unmount();

    const two = calculator("Cantarella");
    vi.advanceTimersByTime(150);
    two.kit.missing("Cantarella");
    vi.advanceTimersByTime(1000);
    expect(fileBusy.value, "the line says it").toBe(false);
    two.kit.pick("Carlotta");
    vi.advanceTimersByTime(150);
    expect(fileBusy.value, "another one in its place").toBe(true);
    page!.unmount();
    expect(fileBusy.value, "left").toBe(false);
  });

  it("the calculator opened again on a resonator whose file came before shows no bar (it flashed while the page was built)", () => {
    calculator("Zhezhi").kit.came("Zhezhi");
    page!.unmount();
    const again = calculator("Zhezhi");
    vi.advanceTimersByTime(1000);
    expect(fileBusy.value).toBe(false);
    again.kit.pick("Anna"); // opened from another page on Anna meanwhile, and that file is here as well
    vi.advanceTimersByTime(1000);
    expect(fileBusy.value).toBe(false);
  });

  it("the first one picked again asks again", async () => {
    const { kit, files, at, load } = calculator("Yinlin");
    const run = calculatorRun.value;
    kit.pick("Yinlin");
    expect(load, "its file is still on the way").not.toHaveBeenCalled();
    kit.missing("Yinlin");
    kit.pick("Yinlin");
    await files.get("Yinlin")!.come();
    expect(calculatorRun.value - run).toBe(1);
    expect(at()[0]).toBe("Yinlin");
  });

  it("the first one missing and its line closed: the connection brings it, and so does the search", async () => {
    const offline = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    const one = calculator("Yuanwu");
    const run = calculatorRun.value;
    one.kit.missing("Yuanwu");
    failedPage.value = null; // closed
    offline.mockReturnValue(true);
    window.dispatchEvent(new Event("online"));
    await one.files.get("Yuanwu")!.come();
    expect(calculatorRun.value - run).toBe(1);
    page!.unmount();

    const two = calculator("Aalto");
    two.kit.missing("Aalto");
    failedPage.value = null;
    two.store.setActiveCharacter("Aalto"); // the store names it already
    await two.files.get("Aalto")!.come();
    expect(calculatorRun.value - run).toBe(2);
    offline.mockRestore();
  });

  it("another one picked in the place of a first that is missing opens, and nothing speaks of the first any more", async () => {
    const { kit, files, at } = calculator("Calcharo");
    const run = calculatorRun.value;
    kit.missing("Calcharo");
    const again = failedPage.value!.again!();
    kit.pick("Changli");
    expect([at()[0], failedPage.value]).toEqual(["Changli", null]);
    kit.missing("Changli");
    expect(failedPage.value, "its own first failure").toMatchObject({ title: "Changli", times: 1 });
    await files.get("Calcharo")!.come();
    await again;
    expect([failedPage.value?.title, calculatorRun.value - run]).toEqual(["Changli", 0]);
    kit.came("Changli");
    expect(failedPage.value).toBeNull();
  });
});
