import { afterEach, describe, expect, it } from "vitest";
import { STOPPED_TEXT, finishedText, installOptimizerAnnounce } from "./optimizerAnnounce";

const flush = () => new Promise((r) => setTimeout(r, 0));
let undo: () => void = () => {};
afterEach(() => {
  undo();
  document.body.innerHTML = "";
});

function view(kind: "running" | "results"): HTMLElement {
  const el = document.createElement("div");
  if (kind === "running") el.setAttribute("data-test-optimizer-workspace-running", "");
  else {
    el.setAttribute("data-test-optimizer-workspace-results", "");
    el.innerHTML = `<div>Top 5 loadouts</div><div>Evaluated <span class="font-mono">13,240</span>\n loadouts in <span class="font-mono">0:05</span></div>`;
  }
  return el;
}

describe("optimizer finished announcement", () => {
  it("reads the count from the results view", () => {
    expect(finishedText(view("results"))).toBe("Optimizer finished: 13,240 loadouts checked");
    expect(finishedText(document.createElement("div"))).toBe("Optimizer finished");
  });

  it("reads the count in every language's word order and number style", () => {
    const line = (html: string) => Object.assign(document.createElement("div"), { innerHTML: `<div>${html}</div><button><span>1</span><span class="font-mono">86.309</span></button>` });
    const n = (s: string) => `<span class="font-mono">${s}</span>`;
    const said = "Optimizer finished: 13,240 loadouts checked";
    expect(finishedText(line(`${n("13.240")} Kombinationen in ${n("0:05")} bewertet`))).toBe(said);
    expect(finishedText(line(`${n("0:05")}で${n("13,240")}件の組み合わせを評価`))).toBe(said);
    expect(finishedText(line(`${n("13\u202f240")} combinaisons évaluées en ${n("1:00:05")}`))).toBe(said);
  });

  it("announces once when a run's results replace its running view, and only after a Run press", async () => {
    const said: string[] = [];
    undo = installOptimizerAnnounce(document, (t) => said.push(t));
    const host = document.createElement("main");
    document.body.appendChild(host);
    // results appearing without a press: silent
    host.appendChild(view("results"));
    await flush();
    expect(said).toEqual([]);
    const run = document.createElement("button");
    run.setAttribute("data-test-optimizer-workspace-optimize-btn", "");
    document.body.appendChild(run);
    run.click();
    // the old results are still there for a moment: not the end of this run
    host.appendChild(document.createElement("span"));
    await flush();
    expect(said).toEqual([]);
    host.innerHTML = "";
    host.appendChild(view("running"));
    await flush();
    host.innerHTML = "";
    host.appendChild(view("results"));
    await flush();
    expect(said).toEqual(["Optimizer finished: 13,240 loadouts checked"]);
    host.appendChild(document.createElement("span"));
    await flush();
    expect(said).toHaveLength(1);
  });

  it("says the run ended without results: Ryan's reason when none was found, stopped after Cancel or an error", async () => {
    const said: string[] = [];
    undo = installOptimizerAnnounce(document, (t) => said.push(t));
    const host = document.createElement("main");
    document.body.appendChild(host);
    const setup = (reason?: string) =>
      `${reason ? `<p data-test-optimizer-workspace-empty-reason> ${reason} </p>` : ""}<button data-test-optimizer-workspace-optimize-btn>Run Optimizer</button>`;
    for (const reason of ["No loadout fits these filters.", undefined]) {
      host.innerHTML = setup();
      (host.querySelector("button") as HTMLButtonElement).click();
      host.innerHTML = "";
      host.appendChild(view("running"));
      await flush();
      host.innerHTML = setup(reason);
      await flush();
      host.appendChild(document.createElement("span"));
      await flush();
    }
    expect(said).toEqual(["Optimizer finished: No loadout fits these filters.", STOPPED_TEXT]);
  });
});
