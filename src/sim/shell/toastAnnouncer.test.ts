import { describe, expect, it, vi } from "vitest";
import { nextTick, ref } from "vue";
import type { ToastItem } from "../../composables/useToast";
import { installToastAnnouncer, joinToasts } from "./toastAnnouncer";

const toast = (id: number, message: string, variant: ToastItem["variant"] = "info"): ToastItem => ({ id, message, variant, duration: 4000 });

describe("toastAnnouncer: every toast is said to a screen reader once", () => {
  it("says a new toast politely, and an error urgently", async () => {
    const list = ref<ToastItem[]>([]);
    const say = vi.fn();
    installToastAnnouncer(list, say);
    list.value.push(toast(0, "Backup saved"));
    await nextTick();
    expect(say).toHaveBeenLastCalledWith("Backup saved.");
    list.value.push(toast(1, "The file could not be read.", "error"));
    await nextTick();
    expect(say).toHaveBeenLastCalledWith("The file could not be read.", true);
    expect(say).toHaveBeenCalledTimes(2);
  });

  it("says nothing again on a dismiss, nor for toasts already up when it starts", async () => {
    const list = ref<ToastItem[]>([toast(4, "Old")]);
    const say = vi.fn();
    installToastAnnouncer(list, say);
    list.value = [];
    await nextTick();
    expect(say).not.toHaveBeenCalled();
    list.value.push(toast(5, "Copied"));
    await nextTick();
    list.value = list.value.filter((t) => t.id !== 5);
    await nextTick();
    expect(say).toHaveBeenCalledTimes(1);
  });

  it("toasts that arrive together are one line, errors apart", async () => {
    const list = ref<ToastItem[]>([]);
    const say = vi.fn();
    installToastAnnouncer(list, say);
    list.value.push(toast(0, "Saved"), toast(1, "Copied!"), toast(2, "Storage is full", "error"));
    await nextTick();
    expect(say).toHaveBeenCalledWith("Storage is full.", true);
    expect(say).toHaveBeenCalledWith("Saved. Copied!");
  });

  it("stops when asked", async () => {
    const list = ref<ToastItem[]>([]);
    const say = vi.fn();
    const stop = installToastAnnouncer(list, say);
    stop();
    list.value.push(toast(0, "Saved"));
    await nextTick();
    expect(say).not.toHaveBeenCalled();
  });

  it("joinToasts drops empty words and keeps a line's own end", () => {
    expect(joinToasts(["  ", "Done…", "Ready"])).toBe("Done… Ready.");
  });
});
