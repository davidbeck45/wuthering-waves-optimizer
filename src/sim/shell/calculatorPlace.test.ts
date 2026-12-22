import { createPinia, setActivePinia } from "pinia";
import { createApp, defineComponent, h, nextTick, ref, type App } from "vue";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { useCharacterStore } from "../../stores/character";
import { PLACE_KEY, readPlace, useCalculatorPlace } from "./calculatorPlace";

const KNOWN = ["character", "echoes", "optimizer"];
let app: App | null = null;

async function mount(addressed = false, screen = "character") {
  const cur = ref(screen);
  const panel = document.createElement("div");
  panel.className = "calculations__screens";
  document.body.append(panel);
  app = createApp(
    defineComponent({
      setup() {
        useCalculatorPlace((s) => (cur.value = s), cur, KNOWN, addressed);
        return () => h("div");
      },
    }),
  );
  app.mount(document.createElement("div"));
  await nextTick();
  return { cur, panel };
}
const leave = (): void => {
  app?.unmount();
  app = null;
};
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe("the calculator's remembered place", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    useCharacterStore().$patch({ activeCharacter: "Zani" } as never);
    sessionStorage.clear();
    document.body.innerHTML = "";
  });
  afterEach(leave);

  it("reopens the section and its scroll", async () => {
    const first = await mount();
    first.cur.value = "echoes";
    first.panel.scrollTop = 640;
    first.panel.dispatchEvent(new Event("scroll"));
    leave();
    document.body.innerHTML = "";
    const second = await mount();
    expect(second.cur.value).toBe("echoes");
    await wait(120);
    expect(second.panel.scrollTop).toBe(640);
  });

  it("still knows the scroll when the calculator is thrown away and mounted again at once", async () => {
    sessionStorage.setItem(PLACE_KEY, JSON.stringify({ screen: "echoes", character: "Zani", page: 0, panel: 640 }));
    await mount();
    leave();
    document.body.innerHTML = "";
    const { panel } = await mount();
    await wait(120);
    expect(panel.scrollTop).toBe(640);
  });

  it("starts the section at its top for another character", async () => {
    sessionStorage.setItem(PLACE_KEY, JSON.stringify({ screen: "echoes", character: "Aemeath", page: 0, panel: 640 }));
    const { cur, panel } = await mount();
    expect(cur.value).toBe("echoes");
    await wait(120);
    expect(panel.scrollTop).toBe(0);
  });

  it("lets a link's section win, and an unknown or phone-only one open nothing", async () => {
    sessionStorage.setItem(PLACE_KEY, JSON.stringify({ screen: "echoes", character: "Zani", page: 0, panel: 0 }));
    expect((await mount(true, "optimizer")).cur.value).toBe("optimizer");
    leave();
    for (const screen of ["nope", "results"]) {
      sessionStorage.setItem(PLACE_KEY, JSON.stringify({ screen }));
      expect((await mount()).cur.value).toBe("character");
      leave();
    }
  });

  it("remembers a link's section when it is the one the calculator starts on", async () => {
    sessionStorage.setItem(PLACE_KEY, JSON.stringify({ screen: "echoes", character: "Zani", page: 0, panel: 640 }));
    await mount(true, "character");
    leave();
    document.body.innerHTML = "";
    expect((await mount()).cur.value).toBe("character");
  });

  it("stops putting the scroll back when the player takes over", async () => {
    sessionStorage.setItem(PLACE_KEY, JSON.stringify({ screen: "echoes", character: "Zani", page: 0, panel: 640 }));
    const { panel } = await mount();
    window.dispatchEvent(new Event("wheel"));
    panel.scrollTop = 0;
    await wait(120);
    expect(panel.scrollTop).toBe(0);
  });

  it("reads nothing from a broken record", () => {
    expect(readPlace("{")).toBeNull();
    expect(readPlace("null")).toBeNull();
    expect(readPlace('{"screen":"echoes","page":-4}')).toEqual({ screen: "echoes", character: "", page: 0, panel: 0 });
  });
});
