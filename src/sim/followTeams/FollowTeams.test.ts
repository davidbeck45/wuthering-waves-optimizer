// The line of the teams that keep up by themselves (FollowTeams.vue, SyncNotice.vue, SyncQuestion.vue) and the mark on a
// team's card (TeamKeptMark.vue): which teams before the first rewrite, what is going on, why it did not work, where the
// keyboard is after a press, and the Undo that stays with the switch off.
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { nextTick } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useConfirm } from "../../composables/useConfirm";
import { setBeta } from "../beta/useBeta";
import SyncNotice from "../syncNotice/SyncNotice.vue";
import { syncState } from "../syncNotice/syncState";
import TeamKeptMark from "../teamsScreen/TeamKeptMark.vue";
import { followed, followNow, keepFollowing } from "./follow";
import { HISTORY_KEY, refreshHistory } from "./history";
import { oneAtATime } from "./runSync";
import { at, characterStore, fakeClient, openBrowser, preparedFor, savedTeam, teamStore } from "./testAccount";

let client = fakeClient();
vi.mock("../engine/rileyClient", () => ({ rileyClient: () => client }));
vi.mock("../rankings/importFromRankings", async (original) => ({
  ...(await original<typeof import("../rankings/importFromRankings")>()),
  prepareTracedTeam: vi.fn(async (traced: { key: string }) => preparedFor(traced.key, "New")),
}));

/* eslint-disable @typescript-eslint/no-explicit-any */
const byId = (id: string): any => teamStore().teams.find((t) => t.id === id);
const stubs = { RouterLink: { props: ["to"], template: "<a href='#'><slot /></a>" } };
let page: VueWrapper | null = null;
const text = (): string => page!.element.parentElement!.textContent!.replace(/\s+/g, " ");
const button = (name: string): HTMLButtonElement => [...document.querySelectorAll("button")].find((b) => b.textContent!.trim() === name)! as HTMLButtonElement;
const press = async (name: string): Promise<void> => {
  button(name).focus();
  button(name).click();
  await flushPromises();
};
const open = async (): Promise<void> => {
  page = mount(SyncNotice, { attachTo: document.body, props: { quiet: true }, global: { stubs } });
  await vi.waitFor(() => expect(document.querySelector("[data-test-follow-line]")).not.toBeNull());
};
const refuse = (keys: string[]): void => {
  const real = Storage.prototype.setItem;
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, k: string, v: string) {
    if (keys.includes(k)) throw new DOMException("full", "QuotaExceededError");
    real.call(this, k, v);
  });
};

beforeEach(() => {
  client = fakeClient();
  localStorage.clear();
  followed.value = null;
  for (const k of ["report", "undone", "undoRecord", "durations", "question", "syncError"] as const) syncState[k].value = null;
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };
  // jsdom lays nothing out
  vi.spyOn(HTMLElement.prototype, "getClientRects").mockReturnValue([{}] as never);
  openBrowser([savedTeam("old", "t1", { wuwaCalcCommit: "e95d4e6" }), savedTeam("mine", "t2", { name: "My main team (wuwa_calc)", wuwaCalcCommit: "e95d4e6" })], false);
  setBeta("followTeams", true);
});
afterEach(() => {
  page?.unmount();
  page = null;
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

describe("the question", () => {
  it("names the teams, each with a tick, before the first is rewritten; the one without a tick stays, also in the next browser", async () => {
    await open();
    expect(text()).toContain("2 teams from Team rankings: let them follow your account?");
    await press("Let them follow");
    expect(client.solves).toBe(0);
    const asked = document.querySelector("dialog")!;
    expect([...asked.querySelectorAll("li")].map((li) => li.textContent!.trim())).toEqual(["Aemeath · Lynae + Mornye", "My main team (wuwa_calc)"]);
    expect(asked.textContent).toContain("if you changed a team's actions, rotation time or enemy settings, untick it.");
    asked.querySelectorAll("input")[1]!.click();
    await nextTick();
    await press("Let 1 team follow");
    await vi.waitFor(() => expect(text()).toContain("Aemeath · Lynae + Mornye brought up to date: Team rankings' update of"));
    expect([byId("old").actions[0].key, byId("mine").actions[0].key, byId("mine").held]).toEqual(["New", "Old", "no"]);
  });

  it("Cancel changes nothing and leaves the question", async () => {
    await open();
    await press("Let them follow");
    await press("Cancel");
    expect(text()).toContain("let them follow your account?");
    expect(byId("old").held).toBeUndefined();
  });
});

describe("while it works, and after", () => {
  it("says so, offers no sync for the same teams, and keeps the keyboard's place through every step", async () => {
    let go = (): void => {};
    client = fakeClient(() => new Promise<void>((r) => (go = r)));
    await open();
    document.body.insertAdjacentHTML("beforeend", "<button>What comes next on the page</button>");
    await press("Let them follow");
    await press("Let 2 teams follow");
    await vi.waitFor(() => expect(text()).toContain("Bringing 2 teams up to date…"));
    expect(document.querySelector("[data-test-sync-notice]")).toBeNull();
    expect(document.activeElement?.hasAttribute("data-test-follow-teams"), "the line itself, it has no button now").toBe(true);
    await vi.waitFor(() => {
      go();
      expect(text()).toContain("2 teams brought up to date: Team rankings' update of");
    });
    await flushPromises();
    expect(document.activeElement?.textContent).toBe("Undo");
    await press("Undo");
    await vi.waitFor(() => expect(text()).toContain("2 teams put back. They stay so until you sync by hand."));
    await flushPromises();
    expect(document.activeElement?.textContent).toBe("Close");
    await press("Close");
    await vi.waitFor(() => expect(document.querySelector("[data-test-follow-teams]")).toBeNull());
    await flushPromises();
    expect(document.activeElement?.textContent).toBe("What comes next on the page");
  });

  it("a change of the account: the line names the team and why", async () => {
    openBrowser();
    setBeta("followTeams", true);
    characterStore().$patch((s: any) => void (s.characters.Aemeath = at(3)));
    await followNow({ client });
    await open();
    expect(text()).toContain("Aemeath · Lynae + Mornye brought up to date: Aemeath is S3 now.");
  });
});

describe("another sync at work", () => {
  it("says that nothing was changed, not that the teams were read again; the next page asks again", async () => {
    let release = (): void => {};
    const other = oneAtATime(() => new Promise<void>((resolve) => (release = resolve))); // in another tab
    await open();
    await press("Let them follow");
    await press("Let 2 teams follow");
    await vi.waitFor(() => expect(document.querySelector("[data-test-follow-line=said]")).not.toBeNull());
    expect(text()).toContain("Nothing was changed: another sync of your teams was at work");
    expect([byId("old").actions[0].key, byId("mine").actions[0].key]).toEqual(["Old", "Old"]);
    release();
    await other;
    await press("Close");
    page!.unmount();
    await open();
    expect(text()).toContain("let them follow your account?");
  });
});

describe("a full browser", () => {
  it("yes: says why and where to make room, offers nothing that would fail too, and asks again on the next page", async () => {
    refuse([HISTORY_KEY]);
    await open();
    await press("Let them follow");
    await press("Let 2 teams follow");
    await vi.waitFor(() => expect(text()).toContain("this browser's storage is full. Delete some versions in Build history to make room"));
    expect(text()).toContain("Nothing was changed");
    expect(document.querySelector("[data-test-follow-room]")).not.toBeNull();
    expect(document.querySelector("[data-test-sync-notice-go]")).toBeNull();
    expect(byId("old").actions[0].key).toBe("Old");
    await press("Close");
    expect(document.querySelector("[data-test-follow-teams]"), "not the question again").toBeNull();
    page!.unmount();
    await open();
    expect(text()).toContain("let them follow your account?");
  });

  it("no: holds for the visit, and says it could not be kept", async () => {
    refuse(["teamRotations"]);
    await open();
    await press("No, leave them");
    await vi.waitFor(() => expect(text()).toContain("They stay as they are for this visit."));
    await press("Close");
    expect(document.querySelector("[data-test-follow-teams]")).toBeNull();
    page!.unmount();
    const stop = keepFollowing(client);
    page = mount(SyncNotice, { attachTo: document.body, props: { quiet: true }, global: { stubs } });
    await flushPromises();
    await vi.dynamicImportSettled();
    expect(document.querySelector("[data-test-follow-teams]")).toBeNull();
    stop();
  });
});

describe("the mark on a team's card", () => {
  const mark = (): VueWrapper => (page = mount(TeamKeptMark, { props: { team: byId("a") }, global: { stubs } }));
  beforeEach(async () => {
    openBrowser([savedTeam("a", "t1", { name: "My main team, Aemeath · Lynae + Mornye (wuwa_calc)" }), savedTeam("b", "t2")]);
    setBeta("followTeams", true);
    characterStore().$patch((s: any) => void (s.characters.Aemeath = at(3)));
    await followNow({ client });
    setBeta("followTeams", false);
    refreshHistory();
  });

  it("keeps the promised Undo with the switch off, names the team as the player does, and is gone once undone", async () => {
    const card = mark();
    expect(card.text()).toMatch(/^Updated/);
    await card.get("button").trigger("click");
    const { confirmRequest, settle } = useConfirm() as any;
    expect(confirmRequest.value.title).toBe("My main team, Aemeath · Lynae + Mornye (wuwa_calc)");
    settle(true);
    await vi.waitFor(() => expect(byId("a").actions[0].key).toBe("Old"));
    await card.setProps({ team: byId("a") });
    expect(card.text()).toBe("");
  });

  it("says nothing else with the switch off", async () => {
    byId("a").duration = 77; // edited: no way back, and "Edited by you" is the beta's
    expect(mark().text()).toBe("");
  });
});
