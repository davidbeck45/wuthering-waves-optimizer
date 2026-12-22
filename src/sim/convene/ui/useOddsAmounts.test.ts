import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/vue";
import { defineComponent, h, nextTick, ref } from "vue";
import { CONVENE_ODDS_KEY, decodeOdds, emptyOdds, withinLimit, writeOdds } from "../odds";
import { useOddsAmounts, type OddsRefs } from "./useOddsAmounts";

const makeRefs = (): OddsRefs => ({
  astrite: ref(0),
  lunite: ref(0),
  wishes: ref(0),
  days: ref(0),
  runsFantasies: ref(0),
  runsTower: ref(0),
  runsWastes: ref(0),
  subscription: ref(false),
  events: ref([]),
  topUps: ref([]),
});
/** one visit to the page: its fields start empty, as Ryan's do */
function visit() {
  const refs = makeRefs();
  let api!: ReturnType<typeof useOddsAmounts>;
  const { unmount } = render(
    defineComponent({
      setup() {
        api = useOddsAmounts(refs);
        return () => h("div");
      },
    }),
  );
  return { refs, api, unmount };
}

describe("the odds' fields", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("hold a number a player can have, and say so (160,000,000 Astrite froze the page for good)", () => {
    const { refs, api } = visit();
    refs.astrite.value = 160_000_000;
    expect(refs.astrite.value).toBe(999_999);
    expect(api.limited.value).toEqual({ field: "astrite", index: 0, text: "The odds take 0 to 999,999 here." });
    refs.astrite.value = 32_000;
    expect(refs.astrite.value).toBe(32_000);
    expect(api.limited.value).toBeNull();
    refs.lunite.value = -500;
    expect(refs.lunite.value).toBe(0);
    refs.wishes.value = 1e12;
    expect(refs.wishes.value).toBe(9_999);
    refs.days.value = 40_000;
    expect(refs.days.value).toBe(3_650);
    refs.events.value = [{ id: 1, name: "Anniversary", astrite: 5e9 }];
    expect(refs.events.value[0]!.astrite).toBe(999_999);
    refs.topUps.value = [{ id: 1, tierIndex: 0, quantity: 1e7, firstPurchaseBonus: false }];
    expect(refs.topUps.value[0]!.quantity).toBe(99);
  });

  it("drop the line under an event or a top-up once the amount fits, or its row is gone", () => {
    const { refs, api } = visit();
    refs.events.value = [{ id: 1, name: "Anniversary", astrite: 5e9 }];
    expect(api.limited.value?.field).toBe("event");
    refs.events.value[0]!.astrite = 800;
    expect(api.limited.value).toBeNull();
    refs.topUps.value = [{ id: 1, tierIndex: 0, quantity: 1e7, firstPurchaseBonus: false }];
    expect(api.limited.value?.field).toBe("topUp");
    refs.topUps.value = [];
    expect(api.limited.value).toBeNull();
  });

  it("pass a real amount and an empty field on exactly as typed", () => {
    for (const v of [0, 1, 160, 1234.5, 999_999]) expect(withinLimit(v, 999_999)).toBe(v);
    expect(withinLimit("", 999_999)).toBe("");
  });

  it("are filled in again at the next visit, and Clear empties them for good", async () => {
    const first = visit();
    first.refs.astrite.value = 32_000;
    first.refs.subscription.value = true;
    first.refs.events.value = [{ id: 1, name: "Anniversary", astrite: 800 }];
    first.refs.topUps.value = [{ id: 1, tierIndex: 2, quantity: 3, firstPurchaseBonus: true }];
    await nextTick();
    first.unmount(); // leaving at once still keeps it

    const second = visit();
    expect(second.refs.astrite.value).toBe(32_000);
    expect(second.refs.subscription.value).toBe(true);
    expect(second.refs.events.value).toMatchObject([{ name: "Anniversary", astrite: 800 }]);
    expect(second.refs.topUps.value).toMatchObject([{ tierIndex: 2, quantity: 3, firstPurchaseBonus: true }]);
    // the page counts its own new rows from 1
    expect([...second.refs.events.value, ...second.refs.topUps.value].every((r) => r.id < 0)).toBe(true);
    expect(second.api.typed.value).toBe(true);
    second.api.clear();
    await nextTick();
    vi.advanceTimersByTime(300);
    expect(second.api.typed.value).toBe(false);
    expect(localStorage.getItem(CONVENE_ODDS_KEY)).toBeNull();
    second.unmount();
    expect(visit().refs.astrite.value).toBe(0);
  });

  it("read a damaged record as nothing, and an amount past the limit as the limit", () => {
    for (const raw of ["", "nonsense", "null", "{}", '{"v":2,"astrite":5}', '{"v":1,"events":"x"}']) expect(decodeOdds(raw, 6)).toBeNull();
    expect(decodeOdds('{"v":1,"astrite":160000000,"topUps":[{"tierIndex":400,"quantity":2}]}', 6)).toMatchObject({ astrite: 999_999, topUps: [{ tierIndex: 5, quantity: 2 }] });
    const refusing = { getItem: () => null, removeItem: () => {}, setItem: () => { throw new Error("full"); } };
    expect(writeOdds({ ...emptyOdds(), astrite: 5 }, refusing)).toBe(false);
  });
});
