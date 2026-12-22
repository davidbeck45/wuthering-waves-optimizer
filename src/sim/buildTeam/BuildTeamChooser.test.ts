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
