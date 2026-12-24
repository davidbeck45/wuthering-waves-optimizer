import { describe, expect, it } from "vitest";
import { startsAtTop } from "./teamScroll";

const at = (path: string, query: Record<string, string> = {}, hash = "") => ({ path, query, hash });

describe("startsAtTop: which step of the router starts at the top", () => {
  it("is the step from a list to one of its teams, on every page that names a team this way", () => {
    expect(startsAtTop(at("/teams", { team: "a" }), at("/teams"))).toBe(true);
    expect(startsAtTop(at("/build-team", { team: "a", only: "Aemeath" }), at("/build-team"))).toBe(true);
    expect(startsAtTop(at("/rotation", {}, "#chars=Brant,Lupa,Anna"), at("/rotation"))).toBe(true);
    expect(startsAtTop(at("/rotation", {}, "#team=t404-0.0.0.s6.r4&subs=high"), at("/rotation", {}, "#subs=high"))).toBe(true);
  });

  it("is no other step on one page: back to the list, the next team, another query, a tab, a team opened over the list", () => {
    expect(startsAtTop(at("/teams"), at("/teams", { team: "a" }))).toBe(false);
    expect(startsAtTop(at("/teams", { team: "b" }), at("/teams", { team: "a" }))).toBe(false);
    expect(startsAtTop(at("/inventory", { tab: "presets" }), at("/inventory"))).toBe(false);
    expect(startsAtTop(at("/rotation", {}, "#chars=A,B,C&tab=timeline"), at("/rotation", {}, "#chars=A,B,C"))).toBe(false);
    // Team rankings opens its team in a window: the list underneath keeps its place
    expect(startsAtTop(at("/rankings", {}, "#team=t404"), at("/rankings", {}, "#m=Anna"))).toBe(false);
  });

  it("is the step from another page to a hash that holds values, not to a section of a guide", () => {
    expect(startsAtTop(at("/rotation", {}, "#chars=Brant,Lupa,Anna"), at("/endgame"))).toBe(true);
    expect(startsAtTop(at("/rankings", {}, "#team=t404"), at("/rotation", {}, "#chars=A,B,C"))).toBe(true);
    expect(startsAtTop(at("/scanners", {}, "#wavescan"), at("/teams"))).toBe(false);
    expect(startsAtTop(at("/settings", { section: "labs" }, "#beta-liveLink"), at("/"))).toBe(false);
    // no hash: the router's own rule already starts another page at its top
    expect(startsAtTop(at("/teams", { team: "a" }), at("/rankings"))).toBe(false);
  });
});
