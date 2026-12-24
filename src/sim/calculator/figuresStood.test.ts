import { describe, expect, it } from "vitest";
import { effectScope, ref } from "vue";
import { useFiguresStood } from "./figuresStood";

describe("the calculator's stat chips", () => {
  it("wait for the first figures, and never again", () => {
    const loading = ref(true);
    const scope = effectScope();
    const stood = scope.run(() => useFiguresStood(() => loading.value))!;
    expect(stood.value, "no kit, no weapon: ATK 450 is nobody's").toBe(false);
    loading.value = false;
    expect(stood.value).toBe(true);
    loading.value = true; // another resonator: the headline settles again, the chips show what is there
    expect(stood.value).toBe(true);
    scope.stop();
  });
});
