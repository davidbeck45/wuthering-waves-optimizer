// Wuthering Tools+ — the phase card's own rules (MatrixPhaseCard.vue): the account's Matrix Buff holders first, a
// holder the app does not have counted and not named, and the planner's list against the game's said in plain words.
import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import MatrixPhaseCard from "./MatrixPhaseCard.vue";
import { decodeMatrixPhase, runningMatrixPhase, type MatrixPhaseDetail } from "./matrixPhase";
import { MATRIX_PHASES } from "../gameData/seasons";
import matrixList from "../gameData/__fixtures__/matrixPhases.json";
import phase9 from "./__fixtures__/matrixPhase9.json";

const p9 = decodeMatrixPhase(phase9)!;
const running = runningMatrixPhase(MATRIX_PHASES.decode(matrixList), { cycle: "Adversity Vanguard", fromVersion: "3.5", toVersion: "3.8" }, "3.8")!;

function card(opts: { detail?: MatrixPhaseDetail; owned?: string[]; known?: (k: string) => boolean; planner?: { modelled: string[]; none: string[] } | null } = {}) {
  const owned = opts.owned ?? [];
  return mount(MatrixPhaseCard, {
    props: {
      detail: opts.detail ?? p9,
      running,
      nameOf: (k: string) => k,
      isKnown: opts.known ?? (() => true),
      owns: (k: string) => owned.includes(k),
      planner: opts.planner === undefined ? { modelled: [], none: [] } : opts.planner,
      startOpen: false,
    },
  });
}

describe("MatrixPhaseCard", () => {
  it("lists the account's holders first, the game's text as text", () => {
    const w = card({ owned: ["Zhezhi", "Brant"] });
    const rows = w.findAll("[data-test-matrix-phase-buff]").map((r) => r.attributes("data-test-matrix-phase-buff"));
    expect(rows.slice(0, 2)).toEqual(["Brant", "Zhezhi"]);
    expect(rows).toHaveLength(12);
    expect(w.html()).not.toContain("<span style");
  });

  it("counts a holder the app does not have, and does not name them", () => {
    const w = card({ known: (k) => k !== "Phoebe" });
    expect(w.findAll("[data-test-matrix-phase-buff]")).toHaveLength(11);
    expect(w.find("[data-test-matrix-phase-unknown]").text()).toBe("1 resonator with a Matrix Buff the app does not have yet.");
    expect(w.text()).not.toContain("Phoebe");
  });

  it("says where the planner and the game's data differ, for the account's resonators only", () => {
    const w = card({ planner: { modelled: ["Lucy", "Jinhsi"], none: ["Phoebe", "Lynae"] } });
    expect(w.findAll("[data-test-matrix-phase-disagree-row]").map((r) => r.text())).toEqual([
      "The planner counts a Matrix Buff for Lucy; the game's data for this phase does not list one.",
      "The game's data gives Phoebe a Matrix Buff this phase; the planner counts none for them.",
    ]);
    // before a check there is nothing to set against
    expect(card({ planner: null }).find("[data-test-matrix-phase-disagree]").exists()).toBe(false);
  });

  it("an agent not on the account is said only once the roster is known", () => {
    expect(card({ planner: null }).find("[data-test-matrix-phase-agent]").text()).not.toContain("Not on your account");
    expect(card().find("[data-test-matrix-phase-agent]").text()).toContain("Not on your account");
    expect(card({ owned: ["Lucilla"] }).find("[data-test-matrix-phase-agent]").text()).not.toContain("Not on your account");
    expect(card({ detail: { ...p9, emergency: null } }).find("[data-test-matrix-phase-agent]").text()).toContain("names no single resonator");
  });

  it("marks nothing as the account's while the account is not known (before the check, or a check of an earlier account)", () => {
    const w = card({ owned: ["Zhezhi", "Lucilla"], planner: null });
    expect(w.text()).not.toContain("yours");
    expect(w.find("[data-test-matrix-phase-agent]").text()).not.toContain("Not on your account");
    // alphabetical, not the account's first
    expect(w.findAll("[data-test-matrix-phase-buff]")[0]!.attributes("data-test-matrix-phase-buff")).toBe("Brant");
  });

  it("says the plan takes only the Emergency Agent from the card, its Matrix Buffs being the simulator's own", () => {
    const t = card().text();
    expect(t).toContain("Phase 4 of 4 of this cycle, game version 3.8. The plan above takes only the Emergency Agent from here: its Matrix Buffs are the simulator's own");
    expect(t).not.toContain("as the game's data lists it");
  });
});
