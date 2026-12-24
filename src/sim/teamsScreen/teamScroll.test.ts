import { describe, expect, it } from "vitest";
import { opensTeam } from "./teamScroll";

const at = (path: string, query: Record<string, string> = {}) => ({ path, query });

describe("opensTeam: which step of the router starts at the top", () => {
  it("is the step from a list to one of its teams, on every page that names a team this way", () => {
    expect(opensTeam(at("/teams", { team: "a" }), at("/teams"))).toBe(true);
    expect(opensTeam(at("/build-team", { team: "a", only: "Aemeath" }), at("/build-team"))).toBe(true);
  });

  it("is no other step: back to the list, the next team, another query, another page", () => {
    expect(opensTeam(at("/teams"), at("/teams", { team: "a" }))).toBe(false);
    expect(opensTeam(at("/teams", { team: "b" }), at("/teams", { team: "a" }))).toBe(false);
    expect(opensTeam(at("/inventory", { tab: "presets" }), at("/inventory"))).toBe(false);
    expect(opensTeam(at("/teams", { team: "a" }), at("/rankings"))).toBe(false);
  });
});
