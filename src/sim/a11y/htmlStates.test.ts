// Wuthering Tools+: a state said by a class on <html> is written in one file and styled in others, so a rename in one of
// them breaks nothing that fails (batch 36, code-05 and code-06).
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { nextTick, ref } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NAV_TUCKED_CLASS } from "../nav/navTucked";

const read = (f: string): string => readFileSync(resolve(__dirname, "../../..", f), "utf8");
const collapsed = ref(false);
vi.mock("../../composables/useScrollCollapse", () => ({ useScrollCollapse: () => ({ isCollapsed: collapsed }) }));
vi.mock("vue-router", async (load) => ({ ...(await load<typeof import("vue-router")>()), useRoute: () => ({ path: "/today", query: {} }), useRouter: () => ({ push: vi.fn(), resolve: vi.fn() }) }));

describe("Ryan's bottom bar slides away", () => {
  beforeEach(() => setActivePinia(createPinia()));
  afterEach(() => {
    collapsed.value = false;
    document.documentElement.className = "";
  });

  it("NavBottomBar.vue says so with the class navTucked.ts looks for", () => {
    const tucked = /const TUCKED = "([^"]+)"/.exec(read("src/sim/nav/navTucked.ts"))![1]!;
    const bar = read("src/components/navigation/NavBottomBar.vue");
    expect(bar, "Ryan renamed the class of the tucked bar: src/sim/nav/navTucked.ts reads it").toContain(`:class="{ '${tucked}': isTucked }"`);
    expect(bar).toContain('class="nav-bottom-bar ');
  });

  it("<html> says it while the real bar, with our menu in it, is away", async () => {
    const { default: NavBottomBar } = await import("../../components/navigation/NavBottomBar.vue");
    const page = mount(NavBottomBar, { props: { curPage: "today" }, global: { stubs: { RouterLink: true, NavUtilityMenu: true, NavIcon: true } }, attachTo: document.body });
    const said = (): boolean => document.documentElement.classList.contains(NAV_TUCKED_CLASS);
    expect(said()).toBe(false);
    collapsed.value = true;
    await nextTick();
    await vi.waitFor(() => expect(said(), "PlusNavMenu.vue calls followNavTucked for the bottom bar").toBe(true));
    collapsed.value = false;
    await vi.waitFor(() => expect(said()).toBe(false));
    collapsed.value = true;
    await vi.waitFor(() => expect(said()).toBe(true));
    page.unmount();
    expect(said()).toBe(false);
  }, 20_000);

  it("and the pages' own bars drop with it", () => {
    for (const f of ["src/sim/phone.css", "src/sim/ui/screens/convene.css"]) expect(read(f), f).toMatch(new RegExp(`html\\.${NAV_TUCKED_CLASS}\\b[^{]*\\{`));
  });
});

it("an open Ask sheet: the panel says it, and both places that put a toast know the word", () => {
  const said = /const ASK_SHEET_CLASS = "([^"]+)"/.exec(read("src/sim/ai/ui/AssistantPanel.vue"))?.[1];
  expect(said, "AssistantPanel.vue names the class").toBeTruthy();
  expect(read("src/sim/ai/ui/AssistantPanel.vue")).toContain("classList.toggle(ASK_SHEET_CLASS, sheet)");
  expect(read("src/sim/phone.css"), "phone.css § 15: the toast above the sheet").toMatch(new RegExp(`html\\.${said}\\b[^{]*\\.toast[^{]*\\{`));
  expect(read("src/sim/ui/screens/shell.css"), "shell.css: a toast at the foot of the page only without the sheet").toMatch(new RegExp(`html:not\\(\\.${said}\\)[^{]*\\.toast[^{]*\\{`));
});
