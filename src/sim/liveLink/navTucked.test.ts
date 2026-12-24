// Wuthering Tools+: the live line follows Ryan's bottom bar without the class whose rule slows the whole calculator.
import { afterEach, describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { mount } from "@vue/test-utils";
import { nextTick, ref } from "vue";
import { useNavTucked } from "./navTucked";

afterEach(() => (document.body.innerHTML = ""));

describe("the line and the phone's bottom bar", () => {
  it("is tucked while the bar is slid away, and forgets it when the line goes", async () => {
    document.body.innerHTML = '<nav class="nav-bottom-bar"></nav>';
    const nav = document.querySelector("nav")!;
    const show = ref(true);
    const page = mount({ template: '<p v-if="show" ref="bar" :data-tucked="tucked">x</p>', setup: () => { const bar = ref(null); return { bar, show, tucked: useNavTucked(bar) }; } });
    const tucked = () => page.find("p").attributes("data-tucked");
    await nextTick();
    expect(tucked()).toBe("false");
    nav.classList.add("nav-bottom-bar--tucked");
    await Promise.resolve();
    await nextTick();
    expect(tucked()).toBe("true");
    show.value = false;
    await nextTick();
    nav.classList.remove("nav-bottom-bar--tucked");
    show.value = true;
    await nextTick();
    await nextTick();
    expect(tucked()).toBe("false");
    page.unmount();
  });

  it("does not wear `wt-plus-bar`: `html:has(…) .wt-plus-bar` made every edit's own answer come later", () => {
    const files = readdirSync(__dirname).filter((f) => f.endsWith(".vue"));
    for (const f of files) expect(readFileSync(join(__dirname, f), "utf8"), f).not.toMatch(/class="[^"]*wt-plus-bar/);
  });
});
