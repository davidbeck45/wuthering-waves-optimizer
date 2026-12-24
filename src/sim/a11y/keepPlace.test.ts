import { afterEach, describe, expect, it } from "vitest";
import { nextTick } from "vue";
import { focusPlace, keepPlace } from "./keepPlace";

const $ = (sel: string): HTMLElement => document.querySelector<HTMLElement>(sel)!;
const at = (): string => document.activeElement?.id || document.activeElement?.tagName || "";
const list = (n: number): void => {
  document.body.innerHTML = `<h2 id="head">Teams</h2><input id="field"><div class="dropdown"><div id="opens" tabindex="0"></div></div>
    <ol>${Array.from({ length: n }, (_, i) => `<li><a id="name${i}" href="#">T</a><button id="out${i}">Rule out</button></li>`).join("")}</ol>`;
};
const ruleOut = (i: number) => () => $(`#out${i}`).closest("li")!.remove();
const spares = () => [$("#head")];
afterEach(() => (document.body.innerHTML = ""));

describe("a press that takes its own control away", () => {
  it("goes on from what stands in the same place of the list, else from the last one", async () => {
    list(3);
    $("#out1").focus();
    await keepPlace(ruleOut(1), spares);
    expect(at()).toBe("name2");
    $("#out2").focus();
    await keepPlace(ruleOut(2), spares);
    expect(at()).toBe("name0");
  });

  it("goes to the heading when the list is gone with it", async () => {
    list(1);
    $("#out0").focus();
    await keepPlace(() => $("ol").remove(), spares);
    expect(at()).toBe("head");
    expect($("#head").getAttribute("tabindex"), "by code only, no stop of its own").toBe("-1");
  });

  it("leaves focus alone where the control stays, where another took it, and where nothing had it", async () => {
    list(2);
    $("#out0").focus();
    await keepPlace(() => {}, spares);
    expect(at()).toBe("out0");
    await keepPlace(() => {
      ruleOut(0)();
      void nextTick(() => $("#field").focus());
    }, spares);
    expect(at()).toBe("field");
    $("#field").blur();
    await keepPlace(() => {}, spares);
    expect(at()).toBe("BODY");
  });

  it("takes the first spare that can hold it: not one that left, is switched off, or opens on focus", async () => {
    list(1);
    const gone = document.createElement("button");
    const off = document.createElement("button");
    off.disabled = true;
    document.body.append(off);
    $("#out0").focus();
    await keepPlace(() => $("ol").remove(), () => [null, gone, off, $("#opens"), $("#head")]);
    expect(at()).toBe("head");
    expect(focusPlace(gone)).toBe(false);
  });
});
