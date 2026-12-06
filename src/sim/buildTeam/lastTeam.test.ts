import { describe, expect, it } from "vitest";
import { LAST_TEAM_KEY, lastOpenedTeam, rememberLastTeam } from "./useBuildTeam";

const area = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
};

describe("Build my team's last opened team (per tab)", () => {
  it("keeps the saved team this tab last planned, and reads it back", () => {
    const s = area();
    expect(lastOpenedTeam(s)).toBeNull();
    rememberLastTeam("team-a", s);
    rememberLastTeam("team-b", s);
    expect(s.m.get(LAST_TEAM_KEY)).toBe("team-b");
    expect(lastOpenedTeam(s)).toBe("team-b");
  });
  it("a refused storage keeps nothing and marks nothing, without throwing", () => {
    const refused = {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
    };
    expect(() => rememberLastTeam("team-a", refused)).not.toThrow();
    expect(lastOpenedTeam(refused)).toBeNull();
    expect(lastOpenedTeam(null)).toBeNull();
  });
});

describe("Delete your data", () => {
  it("removes the last opened team", async () => {
    const { deleteAccountData } = await import("../storage/deleteAccount");
    const session = new Map<string, string>([[LAST_TEAM_KEY, "team-a"]]);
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
    expect(session.has(LAST_TEAM_KEY)).toBe(false);
  });
});
