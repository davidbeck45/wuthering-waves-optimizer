import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import RankingsSolving from "../rankings/RankingsSolving.vue";
import { rankingsSolving } from "../rankings/controller";
import RunStatus from "./RunStatus.vue";
import { writeText } from "./liveText";

/** What a change did to an element: nodes put in or taken out (dear, see liveText.ts), and texts changed in place. */
async function changes(el: Element, change: () => unknown): Promise<{ nodes: number; texts: number }> {
  const seen: MutationRecord[] = [];
  const watch = new MutationObserver((list) => { seen.push(...list); });
  watch.observe(el, { childList: true, characterData: true, subtree: true });
  await change();
  seen.push(...watch.takeRecords());
  watch.disconnect();
  return { nodes: seen.filter((r) => r.type === "childList").length, texts: seen.filter((r) => r.type === "characterData").length };
}

describe("a text that changes many times a second", () => {
  it("writeText changes the words in place, writes nothing for the same words, and fills an empty element", async () => {
    const el = document.createElement("span");
    writeText(el, "0 of 145");
    expect(el.textContent).toBe("0 of 145");
    expect(await changes(el, () => writeText(el, "1 of 145"))).toEqual({ nodes: 0, texts: 1 });
    expect(await changes(el, () => writeText(el, "1 of 145"))).toEqual({ nodes: 0, texts: 0 });
    expect(el.textContent).toBe("1 of 145");
    el.innerHTML = "<b>2</b> of 145";
    writeText(el, "3 of 145");
    expect(el.innerHTML).toBe("3 of 145");
  });

  it("the page header's chip counts in place", async () => {
    const w = mount(RunStatus, { props: { state: "working", busyVerb: "Working out teams", done: 1, total: 145 } });
    expect(w.get(".plus-status__text").text()).toBe("Working out teams 1 of 145");
    expect(await changes(w.element, () => w.setProps({ done: 2 }))).toEqual({ nodes: 0, texts: 1 });
    expect(w.get(".plus-status__text").text()).toBe("Working out teams 2 of 145");
    w.unmount();
  });

  it("goes on counting on a page the browser translates, which puts elements of its own in the text's place", async () => {
    const w = mount(RunStatus, { props: { state: "working", busyVerb: "Working out teams", done: 1, total: 145 } });
    const el = w.get(".plus-status__text").element;
    const translate = (words: string): void => { el.innerHTML = `<font><font>${words}</font></font>`; };
    translate("Equipos calculados: 1 de 145");
    await w.setProps({ done: 2 });
    expect(el.textContent).toBe("Working out teams 2 of 145");
    translate("Equipos calculados: 2 de 145");
    await w.setProps({ title: "another title, the same words" });
    expect(el.textContent, "words that did not change stay translated").toBe("Equipos calculados: 2 de 145");
    await w.setProps({ state: "changed" });
    expect(w.get(".plus-status__text").text()).toBe("Your account changed");
    w.unmount();
  });

  it("so does the line over the phone's cards on /rankings", async () => {
    rankingsSolving.value = { done: 1, total: 145, mine: true };
    const w = mount(RankingsSolving);
    expect(w.text()).toContain("1 of 145");
    expect(await changes(w.element, async () => { rankingsSolving.value = { done: 2, total: 145, mine: true }; await w.vm.$nextTick(); })).toEqual({ nodes: 0, texts: 1 });
    expect(w.text()).toBe("Working out teams at your account: 2 of 145");
    w.unmount();
    rankingsSolving.value = null;
  });
});
