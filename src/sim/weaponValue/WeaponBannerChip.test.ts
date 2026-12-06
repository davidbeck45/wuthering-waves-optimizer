// Wuthering Tools+ — /weapons' banner chip asks for the banner feed with revalidation on every visit (one call for
// all the rows at once), also when another page already loaded the feed without it (batch 21, second check of f-pull).
import { describe, expect, it, vi } from "vitest";
import { shallowRef, ref } from "vue";
import { mount, flushPromises } from "@vue/test-utils";

const load = vi.fn(() => Promise.resolve());
const feed = shallowRef<unknown>(null);
vi.mock("../convene/ui/useConvene", () => ({
  useBannerFeed: () => ({ feed, banners: shallowRef([]), load }),
  useNow: () => ref(Date.now()),
}));

import WeaponBannerChip from "./WeaponBannerChip.vue";

const mountRows = (n: number) => Array.from({ length: n }, () => mount(WeaponBannerChip, { props: { weaponKey: "w" }, global: { stubs: { RouterLink: true } } }));

describe("WeaponBannerChip's feed load", () => {
  it("one revalidating load for a page of rows, and again on the next visit even when the feed is already held", async () => {
    mountRows(24);
    expect(load).toHaveBeenCalledTimes(1);
    expect(load).toHaveBeenLastCalledWith({ revalidate: true });
    await flushPromises();
    // another page (the account's Today strip) loaded the feed without revalidating; the next /weapons visit still asks
    feed.value = { banners: [] };
    mountRows(24);
    expect(load).toHaveBeenCalledTimes(2);
    expect(load).toHaveBeenLastCalledWith({ revalidate: true });
  });

  it("a failed load leaves no chip and no unhandled error, and the next visit tries again", async () => {
    load.mockClear();
    load.mockImplementationOnce(() => Promise.reject(new Error("offline")));
    const [w] = mountRows(1);
    await flushPromises();
    expect(w!.html()).not.toContain("On banner");
    mountRows(1);
    expect(load).toHaveBeenCalledTimes(2);
  });
});
