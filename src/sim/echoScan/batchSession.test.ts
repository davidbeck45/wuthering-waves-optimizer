// Wuthering Tools+: rows read from screenshots survive Ryan's duplicate review and leaving the page, and an album photo
// counts as imported only once its echo is in the inventory (batch 31, states-01 and states-07). The importer, the review
// and the stores are the real ones; only the reading of the screenshots is skipped.
import { createPinia, setActivePinia, type Pinia } from "pinia";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import CalculatorEchoImporter from "../../components/CalculatorEchoImporter.vue";
import PhoneEchoBatchParser from "./PhoneEchoBatchParser.vue";
import EchoDuplicateReviewList from "../../components/EchoDuplicateReviewList.vue";
import { useInventoryStore } from "../../stores/inventory";
import { newScanItem } from "./batchItems";
import { album, clearRows, guardUnload, hasRowsNotAdded, isScanning, items, loadImportedIds, rowsNotAdded } from "./batchSession";
import type { ScanRecord } from "./phoneEchoScan";
import { refusedStores } from "../storage/persistGuard";

const ALBUM = "alb";
const record = (value: string): ScanRecord =>
  ({ file: "x", echo: "SabercatProwler", echoName: "Sabercat Prowler", cost: 3, rank: 5, set: "SoundofTrueName", setSource: null, main: ["ATK", "30%"], subs: [["CritRate", value]], flags: [] }) as unknown as ScanRecord;
const row = (id: string, value: string) => newScanItem({ file: null, name: id, photo: { id, url: "" }, albumKey: ALBUM, status: "done", record: record(value), include: true });

describe("the photo importer's rows", () => {
  let pinia: Pinia;
  let wrapper: VueWrapper;
  const inventory = () => (useInventoryStore() as unknown as { echoes: unknown[] }).echoes;
  const open = async () => {
    wrapper = mount(CalculatorEchoImporter, { props: { inventoryOnly: true }, global: { plugins: [pinia], stubs: { CalculatorEchoParser: true, teleport: true } } });
    await reopen();
  };
  const reopen = async () => {
    await (wrapper.vm as unknown as { triggerOpenModal(): Promise<void> }).triggerOpenModal();
    await flushPromises();
    await expect.poll(() => wrapper.findComponent(PhoneEchoBatchParser).exists(), { timeout: 5000 }).toBe(true);
  };
  const add = async () => {
    await wrapper.find("[data-test-phone-echo-batch-add]").trigger("click");
    await flushPromises();
  };
  const settled = async () => {
    await new Promise((r) => setTimeout(r, 5));
    await flushPromises();
  };

  beforeEach(() => {
    localStorage.clear();
    pinia = createPinia();
    setActivePinia(pinia);
    HTMLDialogElement.prototype.showModal ??= () => {};
    HTMLDialogElement.prototype.close ??= () => {};
    clearRows();
    album.value = { albumId: ALBUM, resolvedUrl: "u", photos: [] };
  });
  afterEach(() => wrapper?.unmount());

  /** ph1 is in the inventory already, ph2 is new */
  async function reviewOpen() {
    items.value = [row("ph1", "8.1%")];
    await open();
    await add();
    await settled();
    expect(inventory()).toHaveLength(1);
    expect([...loadImportedIds(ALBUM)]).toEqual(["ph1"]);
    localStorage.removeItem("wuthering-tools-plus.echoScan.albums");
    items.value = [row("ph1", "8.1%"), row("ph2", "9.3%")];
    await reopen();
    await add();
    expect(wrapper.findComponent(EchoDuplicateReviewList).exists()).toBe(true);
  }

  it("come back after Cancel in the duplicate review, and no photo is marked as imported", async () => {
    await reviewOpen();
    wrapper.findComponent(EchoDuplicateReviewList).vm.$emit("cancel");
    await settled();
    expect(inventory()).toHaveLength(1);
    expect(items.value.map((i) => [i.name, i.include])).toEqual([["ph1", true], ["ph2", true]]);
    await reopen();
    expect(wrapper.findAll("[data-test-phone-echo-batch-row]")).toHaveLength(2);
    expect([...loadImportedIds(ALBUM)]).toEqual([]);
    expect(hasRowsNotAdded()).toBe(true);
  }, 30000);

  it("count as not added only when the inventory does not hold that echo", async () => {
    await reviewOpen();
    wrapper.findComponent(EchoDuplicateReviewList).vm.$emit("cancel");
    await settled();
    expect(items.value).toHaveLength(2);
    expect(rowsNotAdded.value).toBe(1); // ph2: the inventory already holds ph1's echo
    wrapper.unmount(); // on any other page too
    items.value = [row("ph1", "8.1%")];
    await flushPromises();
    expect(rowsNotAdded.value).toBe(0);
    expect(hasRowsNotAdded()).toBe(false);
  }, 30000);

  it("count again when a row left out in the review is ticked after all", async () => {
    await reviewOpen();
    const review = wrapper.findComponent(EchoDuplicateReviewList);
    const list = review.props("items") as Array<{ selected: boolean }>;
    list[0]!.selected = true;
    list[1]!.selected = false;
    await flushPromises();
    review.vm.$emit("confirm");
    await settled();
    expect(rowsNotAdded.value).toBe(0);
    items.value[0]!.include = true;
    expect(rowsNotAdded.value).toBe(1);
  }, 30000);

  it("leave the table when they are added; the duplicate left out is done too, since the inventory holds it", async () => {
    await reviewOpen();
    wrapper.findComponent(EchoDuplicateReviewList).vm.$emit("confirm");
    await settled();
    expect(inventory()).toHaveLength(2);
    expect(items.value).toEqual([]);
    expect([...loadImportedIds(ALBUM)].sort()).toEqual(["ph1", "ph2"]);
    expect(hasRowsNotAdded()).toBe(false);
  }, 30000);

  it("do not count a photo as imported when the browser was too full to store its echo", async () => {
    items.value = [row("ph1", "8.1%")];
    await open();
    refusedStores.value = ["inventory"];
    try {
      await add();
      await settled();
      expect(inventory()).toHaveLength(1); // on this page only
      expect([...loadImportedIds(ALBUM)]).toEqual([]);
    } finally {
      refusedStores.value = [];
    }
  }, 30000);

  it("keep a new echo the player unticked in the review, unticked, with its photo not imported", async () => {
    await reviewOpen();
    const review = wrapper.findComponent(EchoDuplicateReviewList);
    const list = review.props("items") as Array<{ selected: boolean }>;
    list[0]!.selected = true; // the duplicate after all
    list[1]!.selected = false;
    await flushPromises();
    review.vm.$emit("confirm");
    await settled();
    expect(items.value.map((i) => [i.name, i.include])).toEqual([["ph2", false]]);
    expect([...loadImportedIds(ALBUM)]).toEqual(["ph1"]);
    expect(hasRowsNotAdded()).toBe(false);
  }, 30000);

  it("are still there after leaving the page", async () => {
    items.value = [row("ph1", "8.1%")];
    await open();
    wrapper.unmount();
    await open();
    expect(wrapper.findAll("[data-test-phone-echo-batch-row]")).toHaveLength(1);
  }, 30000);

  it("make a reload ask first, on any page, until they are added or cleared", () => {
    const stop = guardUnload();
    const asks = (): boolean => !window.dispatchEvent(new Event("beforeunload", { cancelable: true }));
    expect(asks()).toBe(false);
    items.value = [row("ph1", "8.1%")];
    expect(asks()).toBe(true);
    clearRows();
    expect(asks()).toBe(false);
    isScanning.value = true;
    expect(asks()).toBe(true);
    isScanning.value = false;
    expect(asks()).toBe(false);
    stop();
  });
});
