// @vitest-environment node
// Wuthering Tools+: a team imported through the solver worker's message is the team imported on /rankings (batch 36). The
// page hands the importer Riley's own run; every other page asks the worker, which sends the run as plain data. Same run,
// same picks, on Riley's real engine: the prepared team must be equal to the last field, also after a trip through JSON.
import { beforeAll, describe, expect, it } from "vitest";
import { createRileyClient, type RileyClient, type WorkerLike } from "../engine/rileyClient";
import { loadRileyEngine } from "../engine/rileyNode";
import { traceLive, type RileyAccount, type RileyEngine } from "../engine/rileyRun";
import { createRileyHandler } from "../engine/rileyWorker";
import { prepareTeamImport, prepareTracedTeam } from "./importFromRankings";

let E: RileyEngine;
let client: RileyClient;
const held = (sequence: number, weapon: string, refine: number) => ({ sequence, weapon, refine, owned: true });
// made up: three states no account file is needed for
const account: RileyAccount = {
  key: "test",
  buildsKey: "test",
  builds: [],
  entries: {
    Aemeath: held(6, "Everbright Polestar", 5),
    Mornye: held(0, "Starfield Calibrator", 1),
    Lynae: held(6, "Spectrum Blaster", 1),
    Cartethyia: held(6, "Defier's Thorn", 1),
    Ciaccona: held(0, "Woodland Aria", 1),
    Chisa: held(2, "Kumokiri", 1),
  },
};

beforeAll(async () => {
  E = await loadRileyEngine();
  client = createRileyClient({
    solvers: 1,
    createWorker: () => {
      const w: WorkerLike = { postMessage: (m) => void handle(m), terminate: () => {}, onmessage: null, onerror: null };
      // what a structured clone and more keeps: the message is plain data
      const handle = createRileyHandler(E, (m) => w.onmessage?.({ data: JSON.parse(JSON.stringify(m)) }));
      return w;
    },
  });
}, 60_000);

describe("a run read in the worker", () => {
  for (const team of [
    ["Aemeath", "Mornye", "Lynae"],
    ["Cartethyia", "Ciaccona", "Chisa"],
  ])
    it(`imports ${team.join(" · ")} as the page does`, async () => {
      const best = (await client.bestFor(team, { account }))!;
      const sent = await client.importRun(best.teamKey, best.best!.picks, { account });
      const viaMessage = await prepareTracedTeam(sent, "mine");
      const onPage = await prepareTeamImport({ ...E, subs: "mine" }, traceLive(E, best.teamKey, best.best!.picks, { account }).run);
      expect(viaMessage).toEqual(onPage);
      expect(viaMessage.actions.length).toBeGreaterThan(10);
      // a phone copies this between two threads: well under a tenth of a second's work
      expect(JSON.stringify(sent).length).toBeLessThan(150_000);
    }, 60_000);

  it("refuses picks that no longer fit, and a team the list does not have", async () => {
    await expect(client.importRun("t999999", [], { account })).rejects.toThrow(/no team/);
    const best = (await client.bestFor(["Aemeath", "Mornye", "Lynae"], { account }))!;
    await expect(client.importRun(best.teamKey, best.best!.picks.slice(1), { account })).rejects.toMatchObject({ reason: "stalePicks" });
  }, 30_000);
});
