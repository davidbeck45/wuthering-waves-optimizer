// Wuthering Tools+: scripts/skittle-scope.mjs, the scoping scripts/skittle-sync.mjs writes src/sim/skittle.css with.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { liftedFrom, makeScope } from "./skittle-scope.mjs";

const LIFTED = ["ctxmenu", "pickbox", "pop", "teamcopy", "loading", "barpop"];

describe("skittle-sync scope(): Riley's sheet under .skittle-root, what he floats on <body> kept global", () => {
  const scope = makeScope(LIFTED);

  it("writes his [popover] reset for exactly what his layer.ts lifts, at zero weight", () => {
    expect(scope("[popover]")).toBe(
      ":where(.ctxmenu, #ctxmenu, .pickbox, #pickbox, .pop, #pop, .teamcopy, #teamcopy, .loading, #loading, .barpop, #barpop)[popover]",
    );
    // with no ORDER read there is nothing to name: the sync stops rather than ship the browser's popover look
    expect(() => makeScope([])("[popover]")).toThrow(/no layer.ts ORDER/);
  });

  it("keeps what he appends to <body> global and scopes the rest under the page and every floating host", () => {
    for (const s of [".pop", ".pop.dpr td", ".ctxmenu .ctxitem", ".barpop[hidden]", ".pickbox", ".copymenu .ctxitem", "#loading .status-text", "body.coldrag *"]) {
      expect(scope(s)).toBe(s);
    }
    expect(scope(":root")).toBe(".skittle-root");
    expect(scope("html")).toBe(".skittle-root");
    expect(scope("body .x")).toBe(".skittle-root .x");
    expect(scope(".rtable .c")).toBe(
      ".skittle-root .rtable .c, .pop .rtable .c, .ctxmenu .rtable .c, .copymenu .rtable .c, :where(body > #loading) .rtable .c",
    );
  });

  it("reads the lifted kinds from his layer.ts as it is in the submodule", () => {
    const source = readFileSync("vendor/wuwa_calc/src/page/layer.ts", "utf8");
    expect(liftedFrom(source)).toEqual(LIFTED);
    expect(liftedFrom("export const nothing = 1;")).toEqual([]);
  });
});
