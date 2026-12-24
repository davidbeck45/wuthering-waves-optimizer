// /account's one next step (batch 31): which of the lists' rows it shows, and that it shows the row's own figure.
import { describe, expect, it } from "vitest";
import { nextStepOf, type NextStepInput } from "./nextStep";
import type { OwnRow } from "./ownUpgrades";
import type { InvestItem } from "./investPlan";

const echoes = (id: string, own: number, team: number | null): OwnRow =>
  ({ id: `${id}:echoes`, kind: "echoes", characterId: id, title: "", todo: "", own, ownLabel: "own", ownDetail: null, team: team === null ? null : { teamName: "A · B + C", gain: team }, teamNote: null, figure: null, note: null, link: { label: "Open Build my team", to: `/build-team?only=${id}` } }) as unknown as OwnRow;
const energy = (id: string, short: string): OwnRow =>
  ({ id: `energy:${id}`, kind: "energy", characterId: id, title: `Needs ${short} more Energy Regen in A · B + C`, todo: "", own: null, ownLabel: "", ownDetail: null, team: null, teamNote: null, figure: { text: short, caption: "ER short" }, teamTitle: "A · B + C", note: null, link: { label: "Open Energy check", to: "/energy" }, alsoLink: { label: `Re-gear ${id}`, to: `/build-team?er=${id}` } }) as unknown as OwnRow;
const seq = (id: string, gain: number, team: number | null) => ({ id: `${id}:sequence:3`, characterId: id, kind: "sequence", from: "S2", to: "S3", label: "S3", gain, team: team === null ? null : { teamName: "A · B + C", gain: team } }) as unknown as InvestItem;
const base: NextStepInput = { rows: [], check: { state: "idle", done: 0, total: 0, label: "" }, items: null, rankingReady: true, planRunning: false, investBy: "team", echoes: { total: 9, equipped: 5 }, setUp: ["Aemeath"] };

describe("nextStepOf", () => {
  it("an account without a single echo is asked for echoes, not to look for better ones it owns", () => {
    const none = { ...base, echoes: { total: 0, equipped: 0 } };
    expect(nextStepOf(none)).toMatchObject({ kind: "add", title: "Add your echoes", to: "/inventory", button: "Open Inventory" });
    expect(nextStepOf({ ...none, rankingReady: false, energyBusy: true }).kind).toBe("add");
  });

  it("one to four echoes, all worn: more are needed, there is nothing better to find among them", () => {
    expect(nextStepOf({ ...base, echoes: { total: 1, equipped: 1 } })).toMatchObject({ kind: "add", title: "Add more echoes", to: "/inventory" });
    // a full build, or one echo still in the inventory: the echo check has something to do
    expect(nextStepOf({ ...base, echoes: { total: 5, equipped: 5 } }).kind).toBe("check");
    expect(nextStepOf({ ...base, echoes: { total: 4, equipped: 3 } }).kind).toBe("check");
  });

  it("echoes in the inventory and nobody who wears one: gear the strongest resonator", () => {
    const step = nextStepOf({ ...base, echoes: { total: 6, equipped: 0 }, setUp: ["Chisa", "Mornye"] });
    expect(step).toMatchObject({ kind: "gear", characterId: "Chisa", title: "Chisa wears no echoes yet", text: "Picked from the 6 echoes in your inventory", to: { path: "/build-team", query: { members: "Chisa", only: "Chisa" } }, button: "Gear Chisa" });
    // once anybody wears some, the echo check is the step, as before
    expect(nextStepOf({ ...base, setUp: ["Chisa", "Mornye"] }).kind).toBe("check");
  });

  it("a free re-gear comes first, the largest team gain of them, with the row's own figure and link", () => {
    const step = nextStepOf({ ...base, check: { ...base.check, state: "done" }, rows: [energy("Mornye", "8.0%"), echoes("Chisa", 0.3, 0.01), echoes("Lynae", 0.05, 0.042)], items: [seq("Aemeath", 0.5, 0.4)] });
    expect(step).toMatchObject({ kind: "echoes", characterId: "Lynae", gain: { text: "+4.2%", of: "team damage" }, to: "/build-team?only=Lynae" });
  });

  it("never proposes a re-gear that lowers the figure", () => {
    expect(nextStepOf({ ...base, check: { ...base.check, state: "done" }, rows: [echoes("Lynae", -0.02, -0.01)], items: [seq("Aemeath", 0.5, 0.4)] }).kind).toBe("invest");
  });

  it("then the largest Energy Regen shortfall, one press from the re-gear for that team", () => {
    const step = nextStepOf({ ...base, rows: [energy("Mornye", "8.0%"), energy("Suisui", "12.5%")] });
    expect(step).toMatchObject({ kind: "energy", characterId: "Suisui", text: "12.5% short for A · B + C", to: "/build-team?er=Suisui", gain: null });
  });

  it("someone who wears no echoes comes before a larger shortfall, in those words", () => {
    const bare: OwnRow = { ...energy("Mornye", "8.0%"), title: "Wears no echoes yet", noEchoes: true, alsoLink: { label: "Gear Mornye", to: "/build-team?er=Mornye" } };
    expect(nextStepOf({ ...base, rows: [energy("Suisui", "12.5%"), bare] })).toMatchObject({ kind: "energy", characterId: "Mornye", title: "Mornye wears no echoes yet", text: "8.0% Energy Regen short for A · B + C", button: "Gear Mornye" });
  });

  it("holds one waiting step while the teams' Energy Regen is measured, and never a button that changes under the finger", () => {
    const busy = { ...base, energyBusy: true };
    expect(nextStepOf({ ...busy, rows: [energy("Mornye", "8.0%")] })).toMatchObject({ kind: "wait", button: null });
    expect(nextStepOf(busy)).toMatchObject({ kind: "wait", button: null });
    // a free re-gear is first whatever the energy check says
    expect(nextStepOf({ ...busy, check: { ...base.check, state: "done" }, rows: [echoes("Lynae", 0.05, 0.042)] }).kind).toBe("echoes");
  });

  it("offers the echo check beside an Energy Regen step while nobody has run it", () => {
    const rows = [energy("Mornye", "8.0%")];
    expect(nextStepOf({ ...base, rows }).offerCheck).toBe(true);
    expect(nextStepOf({ ...base, rows, check: { ...base.check, state: "done" } }).offerCheck).toBe(false);
    expect(nextStepOf({ ...base, rows, rankingReady: false }).offerCheck).toBe(false);
  });

  it("then the echo check nobody has run, and the best paid step once it has", () => {
    expect(nextStepOf({ ...base, items: [seq("Aemeath", 0.5, 0.4)] })).toMatchObject({ kind: "check", button: "Check my echoes" });
    const done = { ...base, check: { ...base.check, state: "done" as const }, items: [seq("Chisa", 0.9, 0.1), seq("Aemeath", 0.5, 0.4)] };
    expect(nextStepOf(done)).toMatchObject({ kind: "invest", characterId: "Aemeath", gain: { text: "+40.0%", of: "team damage" } });
    expect(nextStepOf({ ...done, investBy: "own" })).toMatchObject({ characterId: "Chisa", gain: { text: "+90.0%", of: "own damage" } });
  });

  it("says it waits while the account is scored, and offers no button for it", () => {
    expect(nextStepOf({ ...base, rankingReady: false })).toMatchObject({ kind: "wait", button: null });
    expect(nextStepOf({ ...base, check: { state: "running", done: 3, total: 24, label: "Chisa" } })).toMatchObject({ kind: "checking", text: "Chisa, 3 of 24 resonators done", button: null });
  });

  it("a scoring that failed is not a wait: nothing is coming until it is started again", () => {
    expect(nextStepOf({ ...base, rankingReady: false, failed: true })).toMatchObject({ kind: "failed", button: null });
    expect(nextStepOf({ ...base, check: { ...base.check, state: "done" }, items: null, failed: true })).toMatchObject({ kind: "failed", button: null });
  });

  it("never proposes a paid step that adds nothing", () => {
    expect(nextStepOf({ ...base, check: { ...base.check, state: "done" }, items: [seq("Aemeath", -0.01, -0.02)] }).kind).toBe("done");
  });

  it("an account with nothing left says so", () => {
    expect(nextStepOf({ ...base, check: { ...base.check, state: "done" }, items: [] })).toMatchObject({ kind: "done", button: null });
  });
});
