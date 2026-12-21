import { describe, expect, it } from "vitest";
import { nextTick, ref } from "vue";
import { useEnemyStatusShown } from "./enemyStatusShown";

describe("a status set on a team's enemy is shown", () => {
  it("counts a set status as relevant, keeps it at 0 while the team is open, and forgets it on another team", async () => {
    const id = ref("a");
    const enemy = ref<Record<string, unknown>>({ glacioChafeStacks: 13, electroRageStacks: 2 });
    const shown = useEnemyStatusShown(() => id.value, () => enemy.value, () => ({ glacioChafe: false, aeroErosion: true, fusionBurst: false }));
    expect(shown.value).toEqual({ glacioChafe: true, electroFlare: true, aeroErosion: true, fusionBurst: false });
    enemy.value = { glacioChafeStacks: 0, electroRageStacks: 2 };
    await nextTick();
    expect(shown.value.glacioChafe).toBe(true);
    id.value = "b";
    enemy.value = {};
    await nextTick();
    expect(shown.value).toEqual({ glacioChafe: false, aeroErosion: true, fusionBurst: false });
  });
});
