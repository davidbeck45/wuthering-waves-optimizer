// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { parseRoster } from "./rosterAnswer";

const sec = (name: string, label: string, figure: string, on = false, href = "") =>
  `<div class="sec"><label class="c check"><input type="checkbox" data-name="${name}"${on ? " checked" : ""}></label>`
  + `<div class="c name res"><img class="icon" src="./images/${name}.webp"><span class="res-label">${label}</span></div>`
  + `<div class="c num total">${href ? `<a href="${href}">${figure}</a>` : figure}</div></div>`;
const none = `<div class="sec"><div class="c"></div><div class="c"></div><div class="c"></div></div>`;
const table = (rows: string[], head = "Neutral Score Gain", hint = "Neutral Matrix Score: 87,116") => {
  const app = document.createElement("div");
  app.innerHTML = `<div class="summary-label"><button class="resetlink">Reset Account</button><span class="hint">${hint}</span></div>`
    + `<div class="tgrid"><div class="trow thead"><div class="c num modehead">${head}</div></div>${rows.map((r) => `<div class="trow">${r}</div>`).join("")}</div>`;
  return app;
};

describe("Roster value's answer", () => {
  it("is the top three of each side, as the table prints them", () => {
    const a = parseRoster(table([
      sec("Qingxiao", "Qingxiao R1", "9,012", false, "./team#t=abc") + sec("Sigrika", "Sigrika R1", "10,879", true),
      sec("Hsin", "Hsin (Flare) R1", "5,708") + sec("Brant", "Brant R1", "5,440", true),
      sec("Jiyan", "Jiyan R1", "4,815") + none,
      sec("Iuno", "Iuno R1", "4,230") + none,
    ]))!;
    expect(a.mode).toBe("score");
    expect(a.total).toBe("87,116");
    expect(a.notOwned.map((p) => p.name)).toEqual(["Qingxiao", "Hsin", "Jiyan"]);
    expect(a.notOwned[0]).toEqual({ name: "Qingxiao", label: "Qingxiao R1", icon: "./images/Qingxiao.webp", figure: "9,012", team: "/rankings#t=abc" });
    expect(a.owned.map((p) => p.figure)).toEqual(["10,879", "5,440"]);
  });
  it("leaves out those who add nothing, and reads the other figure when the heading was switched", () => {
    const a = parseRoster(table([sec("Yuanwu", "Yuanwu S6", "0") + none], "Account DPR Gain", "Account DPR: 12,345,678"))!;
    expect(a).toEqual({ mode: "dpr", total: "12,345,678", notOwned: [], owned: [] });
  });
  it("is nothing before the table has resonators", () => {
    expect(parseRoster(table([]))).toBeNull();
  });
});
