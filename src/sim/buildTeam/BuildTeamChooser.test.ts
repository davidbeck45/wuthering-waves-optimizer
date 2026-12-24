// Wuthering Tools+: Back from a plan opened the chooser empty, so changing one of three meant choosing all three again.
import { cleanup, fireEvent, render } from "@testing-library/vue";
import { afterEach, expect, it, vi } from "vitest";
import BuildTeamChooser from "./BuildTeamChooser.vue";

vi.mock("vue-router", () => ({ useRouter: () => ({ push: () => {} }) }));
afterEach(cleanup);

const characters = { Aemeath: { weapon: "EverbrightPolestar" }, Mornye: { weapon: "StarfieldCalibrator" }, Lynae: { weapon: "SpectrumBlaster" } };
const open = (of: Record<string, unknown>) => {
  const { container, unmount } = render(BuildTeamChooser, { props: { teams: [], characters: of }, global: { stubs: { CharacterAvatar: true } } });
  return { selects: [...container.querySelectorAll("select")], unmount };
};

it("keeps the three chosen in this tab, except one that has no weapon any more", async () => {
  const first = open(characters);
  for (const [i, id] of ["Aemeath", "Mornye", "Lynae"].entries()) await fireEvent.update(first.selects[i]!, id);
  first.unmount();
  const back = open(characters);
  expect(back.selects.map((s) => s.value)).toEqual(["Aemeath", "Mornye", "Lynae"]);
  back.unmount();
  expect(open({ ...characters, Mornye: {} }).selects.map((s) => s.value)).toEqual(["Aemeath", "", "Lynae"]);
});

// It offered "Rover Aero (Female)" beside "Rover Aero (Male)", and either opened the plan of the male one.
it("offers one form of a Rover, the one the other pages count", async () => {
  const male = { RoverAeroMale: { weapon: "BloodpactsPledge", echoes: { 0: { echoId: "e1" } } } };
  const female = { RoverAeroFemale: { weapon: "EmeraldOfGenesis" } };
  const rovers = (selects: HTMLSelectElement[]) => [...selects[0]!.options].map((o) => o.value).filter((id) => /rover/i.test(id));
  const alone = open({ ...characters, ...female });
  expect(rovers(alone.selects)).toEqual(["RoverAeroFemale"]);
  await fireEvent.update(alone.selects[0]!, "RoverAeroFemale");
  alone.unmount();
  const both = open({ ...characters, ...female, ...male });
  expect(rovers(both.selects)).toEqual(["RoverAeroMale"]);
  expect(both.selects[0]!.value).toBe(""); // chosen before the other form was set up
});
