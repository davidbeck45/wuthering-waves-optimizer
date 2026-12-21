import { describe, expect, it } from "vitest";
import { workFailure } from "./workFailure";

describe("workFailure", () => {
  it("says what failed and what to do, and keeps the raw message apart", () => {
    const f = workFailure("The energy check", new Error("The rankings engine worker failed: boom"), { online: true });
    expect(f).toEqual({ title: "The energy check could not run.", text: "Try again. If it keeps failing, reload the page.", action: "again", details: "The rankings engine worker failed: boom" });
    expect(`${f.title} ${f.text}`).not.toMatch(/worker|engine/);
  });
  it("asks for a reload when a file of the site did not arrive", () => {
    expect(workFailure("The plan", new TypeError("Failed to fetch dynamically imported module: https://x/y.js"), { online: true }).action).toBe("reload");
    expect(workFailure("The plan", "This tab is older than the site, so the optimizer cannot start here.", { online: true }).action).toBe("reload");
  });
  it("names the connection only when there is none", () => {
    expect(workFailure("The plan", null, { online: false }).text).toContain("offline");
    expect(workFailure("The plan", undefined, { online: true })).toMatchObject({ details: "", action: "again" });
  });
});
