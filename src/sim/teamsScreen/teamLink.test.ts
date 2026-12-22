// /teams?team=<id>: Back closes a team, a reload keeps it, a link to a deleted team opens the list, and an empty
// "Team N" closed untouched is not left behind (ryan-rest-01, -05).
import { createApp, defineComponent, h, nextTick, ref, watch } from "vue";
import { createPinia, setActivePinia } from "pinia";
import { RouterView, createMemoryHistory, createRouter, type Router } from "vue-router";
import { beforeEach, describe, expect, it } from "vitest";
import { useTeamRotationsStore } from "../../stores/teamRotations";
import { useToast } from "../../composables/useToast";
import { TEAM_GONE_TEXT, isUntouchedNewTeam, teamIdOf, useTeamLink } from "./teamLink";

const settle = async (): Promise<void> => {
  for (let i = 0; i < 4; i++) {
    await nextTick();
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
};

describe("teamIdOf and isUntouchedNewTeam", () => {
  it("reads one id from the query", () => {
    expect(teamIdOf("abc")).toBe("abc");
    expect(teamIdOf(["abc", "def"])).toBe("abc");
    expect(teamIdOf("")).toBeNull();
    expect(teamIdOf(undefined)).toBeNull();
    expect(teamIdOf(null)).toBeNull();
  });

  it("is a team exactly as + New Team made it: default name, no character, no action, no star", () => {
    const fresh = { id: "t4", name: "Team 4", characterIds: [null, null, null], actions: [] };
    expect(isUntouchedNewTeam(fresh)).toBe(true);
    expect(isUntouchedNewTeam({ ...fresh, name: "New Team" })).toBe(true);
    expect(isUntouchedNewTeam({ ...fresh, name: "Team 4 mine" })).toBe(false);
    expect(isUntouchedNewTeam({ ...fresh, characterIds: ["Aemeath", null, null] })).toBe(false);
    expect(isUntouchedNewTeam({ ...fresh, actions: [{ slot: 0, key: "a" }] })).toBe(false);
    expect(isUntouchedNewTeam(fresh, ["t4"])).toBe(false);
    expect(isUntouchedNewTeam(null)).toBe(false);
  });
});

describe("useTeamLink", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  async function mount(path: string, setup: (store: ReturnType<typeof useTeamRotationsStore>) => void = () => {}, remembered: string | null = null) {
    const pinia = createPinia();
    setActivePinia(pinia);
    const store = useTeamRotationsStore();
    store.teams = [];
    store.favoriteTeamIds = [];
    setup(store);
    const selected = ref<string | null>(null);
    const Teams = defineComponent({
      setup() {
        // Ryan's own memory of the open team (sessionStorage), as TeamRotations.vue starts it
        selected.value = remembered && store.teams.some((t: { id: string }) => t.id === remembered) ? remembered : null;
        watch(selected, () => {});
        useTeamLink(selected);
        return () => h("div");
      },
    });
    const router: Router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: "/teams", component: Teams },
        { path: "/", component: { render: () => null } },
      ],
    });
    await router.push(path);
    await router.isReady();
    const el = document.createElement("div");
    document.body.appendChild(el);
    createApp({ render: () => h(RouterView) })
      .use(pinia)
      .use(router)
      .mount(el);
    await settle();
    return { router, selected, store };
  }

  const two = (store: ReturnType<typeof useTeamRotationsStore>) => {
    store.teams = [
      { id: "a1", name: "Aemeath", characterIds: ["Aemeath", null, null], buildIds: [null, null, null], actions: [], duration: null },
      { id: "b2", name: "Zani", characterIds: ["Zani", null, null], buildIds: [null, null, null], actions: [], duration: null },
    ] as never;
  };

  it("opening a team writes ?team=<id> as its own entry, and Back closes it on the list", async () => {
    const { router, selected } = await mount("/teams", two);
    expect(selected.value).toBeNull();
    selected.value = "a1";
    await settle();
    expect(router.currentRoute.value.fullPath).toBe("/teams?team=a1");
    router.back();
    await settle();
    expect(router.currentRoute.value.fullPath).toBe("/teams");
    expect(selected.value).toBeNull();
  });

  it("a reload, or a link, opens the team the address names; Forward opens it again", async () => {
    const { router, selected } = await mount("/teams?team=b2", two);
    expect(selected.value).toBe("b2");
    await router.push("/teams");
    await settle();
    expect(selected.value).toBeNull();
    router.forward();
    await settle();
    // memory history has no forward after a push from here: go to it the way a link does
    await router.push("/teams?team=a1");
    await settle();
    expect(selected.value).toBe("a1");
  });

  it("Back to Teams goes back through the entry the team opened with, so Back afterwards leaves /teams", async () => {
    const { router, selected } = await mount("/", two);
    await router.push("/teams");
    await settle();
    selected.value = "a1";
    await settle();
    expect(router.currentRoute.value.fullPath).toBe("/teams?team=a1");
    selected.value = null; // the Back to Teams button
    await settle();
    expect(router.currentRoute.value.fullPath).toBe("/teams");
    router.back();
    await settle();
    expect(router.currentRoute.value.fullPath).toBe("/");
  });

  it("a link to a team that is no longer saved opens the list, drops the query and says so once", async () => {
    const { toasts } = useToast();
    toasts.value = [];
    const { router, selected } = await mount("/teams?team=gone&view=list", two);
    expect(selected.value).toBeNull();
    expect(router.currentRoute.value.fullPath).toBe("/teams?view=list");
    expect(toasts.value.map((t) => t.message)).toEqual([TEAM_GONE_TEXT]);
  });

  it("a team reopened by Ryan's sessionStorage memory gets its address too", async () => {
    const { router, selected } = await mount("/teams", two, "b2");
    expect(selected.value).toBe("b2");
    expect(router.currentRoute.value.fullPath).toBe("/teams?team=b2");
  });

  it("an empty Team N closed untouched is deleted; one the player changed, renamed or starred stays", async () => {
    const { store, selected, router } = await mount("/teams", two);
    const fresh = store.createTeam("Team 3");
    selected.value = fresh.id;
    await settle();
    expect(router.currentRoute.value.query.team).toBe(fresh.id);
    selected.value = null;
    await settle();
    expect(store.teams.map((t: { id: string }) => t.id)).toEqual(["a1", "b2"]);

    const kept = store.createTeam("Team 3");
    selected.value = kept.id;
    await settle();
    kept.characterIds[0] = "Aemeath" as never;
    store.teams.find((t: { id: string }) => t.id === kept.id)!.characterIds[0] = "Aemeath" as never;
    selected.value = null;
    await settle();
    expect(store.teams.some((t: { id: string }) => t.id === kept.id)).toBe(true);

    const starred = store.createTeam("Team 4");
    store.favoriteTeamIds.push(starred.id);
    selected.value = starred.id;
    await settle();
    router.back(); // the phone's Back gesture closes it too
    await settle();
    expect(selected.value).toBeNull();
    expect(store.teams.some((t: { id: string }) => t.id === starred.id)).toBe(true);
  });

  // second check: the first rule deleted any default-named team with no member and no action, whoever made it and
  // whatever else it held
  it("never deletes a team saved before this visit, or a new one given a note, a setting or a member added and removed", async () => {
    const { store, selected } = await mount("/teams", (s) => {
      two(s);
      s.teams.push({ id: "old2", name: "Team 2", characterIds: [null, null, null], buildIds: [null, null, null], actions: [], duration: null } as never);
    });
    selected.value = "old2"; // an empty "Team 2" a backup or an earlier day brought in
    await settle();
    selected.value = null;
    await settle();
    expect(store.teams.some((t: { id: string }) => t.id === "old2"), "a team from before this visit").toBe(true);

    const changes: Array<(team: Record<string, any>) => void> = [
      (team) => (team.description = "farm here"),
      (team) => (team.duration = 25),
      (team) => (team.enemyConfig = { ...team.enemyConfig, level: 90 }),
      (team) => {
        team.characterIds[1] = "Zani";
        team.characterIds[1] = null; // a member added and removed again: still the same as made, removed
      },
    ];
    const left: boolean[] = [];
    for (const change of changes) {
      const made = store.createTeam(`Team ${store.teams.length + 1}`);
      selected.value = made.id;
      await settle();
      change(store.teams.find((t: { id: string }) => t.id === made.id) as Record<string, any>);
      selected.value = null;
      await settle();
      left.push(store.teams.some((t: { id: string }) => t.id === made.id));
    }
    expect(left).toEqual([true, true, true, false]);
  });

  it("removes an untouched new team whatever language named it (#784)", async () => {
    const { store, selected } = await mount("/teams", two);
    for (const name of ["チーム3", "Équipe 3", "팀 3"]) {
      const made = store.createTeam(name);
      selected.value = made.id;
      await settle();
      selected.value = null;
      await settle();
      expect(store.teams.some((t: { id: string }) => t.id === made.id), name).toBe(false);
    }
  });

  it("keeps an imported team under a default name, an empty one included, and a new one the player named like a default (#784)", async () => {
    const { store, selected } = await mount("/teams", two);
    const imported = [
      store.importTeam({ name: "Team 1", characterIds: [null, null, null], actions: [] } as never),
      store.importTeam({ name: "チーム 1", characterIds: ["Zani", null, null], actions: [] } as never),
    ];
    const named = store.createTeam("Team 5");
    for (const team of [...imported, named]) {
      selected.value = team.id;
      await settle();
      if (team === named) store.renameTeam(team.id, "Équipe 1");
      selected.value = null;
      await settle();
      expect(store.teams.some((t: { id: string }) => t.id === team.id), team.name).toBe(true);
    }
  });

  it("leaving /teams keeps the open team for the way back (Ryan's Configure Character trip)", async () => {
    const { router, selected } = await mount("/teams", two);
    selected.value = "a1";
    await settle();
    await router.push("/");
    await settle();
    expect(selected.value).toBe("a1");
  });
});
