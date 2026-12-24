import { describe, expect, it } from "vitest";
import { CURRENT_TEAM_KEY, isLastTeam, lastTeam, rememberTeam, startOnLastTeam } from "./currentTeam";

const area = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
};
const TRIO = ["Aemeath", "Mornye", "Lynae"];
const teams = [{ id: "a", characterIds: TRIO }, { id: "b", characterIds: ["Cartethyia", "Ciaccona", "Chisa"] }];

describe("the team last looked at", () => {
  it("this tab's own comes before the browser's", () => {
    const tab = area();
    const browser = area();
    rememberTeam(TRIO, "a", [tab, browser]);
    rememberTeam(["Cartethyia", "Ciaccona", "Chisa"], "b", [area(), browser]);
    expect(lastTeam(teams, [tab, browser])).toEqual({ chars: TRIO, saved: "a" });
    expect(lastTeam(teams, [area(), browser])?.saved).toBe("b");
  });
  it("a saved team that is gone, or holds others now, is its three members", () => {
    const tab = area();
    rememberTeam(TRIO, "a", [tab]);
    expect(lastTeam([], [tab])).toEqual({ chars: TRIO, saved: null });
    expect(lastTeam([{ id: "a", characterIds: ["Zani", "Phoebe", "Chisa"] }], [tab])).toEqual({ chars: TRIO, saved: null });
  });
  it("two members are no team, a broken value and a refused storage read as none", () => {
    const tab = area();
    rememberTeam(["Aemeath", null, "Lynae"], "a", [tab]);
    expect(tab.m.size).toBe(0);
    tab.m.set(CURRENT_TEAM_KEY, "{");
    expect(lastTeam(teams, [tab])).toBeNull();
    const refused = {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
    };
    expect(() => rememberTeam(TRIO, "a", [refused])).not.toThrow();
    expect(lastTeam(teams, [refused, null])).toBeNull();
  });
  it("marks the row by the saved id, an unsaved one by its members in any order", () => {
    expect(isLastTeam({ chars: TRIO, saved: "b" }, teams[0]!)).toBe(false);
    expect(isLastTeam({ chars: TRIO, saved: null }, { id: "x", characterIds: ["Lynae", "Aemeath", "Mornye"] })).toBe(true);
  });
  it("a page opened without a team goes there; not when the list was asked for, nor after Back", () => {
    const sent: unknown[] = [];
    const router = { resolve: (p: string) => ({ path: p, query: {}, hash: "" }), replace: (to: unknown) => sent.push(to) } as never;
    const last = { chars: TRIO, saved: "a" };
    window.history.replaceState({ forward: "/x" }, "");
    expect(startOnLastTeam({ query: {} } as never, router, last, () => "/t")).toBe(false);
    window.history.replaceState({}, "");
    expect(startOnLastTeam({ query: { pick: "1" } } as never, router, last, () => "/t")).toBe(false);
    expect(startOnLastTeam({ query: {} } as never, router, null, () => "/t")).toBe(false);
    expect(startOnLastTeam({ query: {} } as never, router, last, () => "/t")).toBe(true);
    expect(sent).toHaveLength(1);
  });
});

describe("Delete your data", () => {
  it("removes the last opened team", async () => {
    const { deleteAccountData } = await import("../storage/deleteAccount");
    const session = new Map<string, string>([[CURRENT_TEAM_KEY, "team-a"]]);
    const store = {
      get length() {
        return session.size;
      },
      key: (i: number) => [...session.keys()][i] ?? null,
      getItem: (k: string) => session.get(k) ?? null,
      setItem: (k: string, v: string) => void session.set(k, v),
      removeItem: (k: string) => void session.delete(k),
      clear: () => session.clear(),
    } as Storage;
    deleteAccountData({ local: null, session: store, teams: null, results: { clear: async () => {} } as never, dropBackups: () => {}, onLeave: () => {} });
    expect(session.has(CURRENT_TEAM_KEY)).toBe(false);
  });
});
