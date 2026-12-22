import { createApp, defineComponent, nextTick, ref } from "vue";
import { beforeEach, describe, expect, it } from "vitest";
import { useToast } from "../../composables/useToast";
import { WITHOUT_WEAPON, useWeaponWarning } from "./weaponWarning";

const said = (): string[] => useToast().toasts.value.map((t) => t.message);

function mount(): { character: ReturnType<typeof ref<string>>; weaponIn: ReturnType<typeof ref<boolean>>; say: () => void; leave: () => void } {
  const character = ref("Cartethyia");
  const weaponIn = ref(false);
  let say = (): void => {};
  const app = createApp(
    defineComponent({
      setup() {
        say = useWeaponWarning(character, weaponIn);
        return () => null;
      },
    }),
  );
  app.mount(document.createElement("div"));
  return { character, weaponIn, say: () => say(), leave: () => app.unmount() };
}

describe("the warning over a damage without its weapon", () => {
  beforeEach(() => (useToast().toasts.value = []));

  it("goes when another resonator is opened, and leaves other messages alone", async () => {
    const page = mount();
    useToast().showToast("Saved.", "success", 60000);
    page.say();
    expect(said()).toEqual(["Saved.", WITHOUT_WEAPON]);
    page.character.value = "Encore";
    await nextTick();
    expect(said()).toEqual(["Saved."]);
    page.leave();
  });

  it("goes when the weapon arrives after all", async () => {
    const page = mount();
    page.say();
    page.weaponIn.value = true;
    await nextTick();
    expect(said()).toEqual([]);
    page.leave();
  });

  it("does not follow the player to the next page", () => {
    const page = mount();
    page.say();
    page.leave();
    expect(said()).toEqual([]);
  });
});
