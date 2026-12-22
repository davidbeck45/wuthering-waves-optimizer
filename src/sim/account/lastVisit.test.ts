import { beforeEach, describe, expect, it } from "vitest";
import { LAST_VISIT_KEY, markVisit, visitBase } from "./lastVisit";

describe("the record seen on the last visit", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  it("a first visit has nothing to compare with", () => {
    expect(visitBase()).toBeNull();
    expect(visitBase()).toBeNull();
  });
  it("the next visit compares with the record seen last, and a reload in the same tab still does", () => {
    markVisit(1000);
    expect(visitBase()).toBe(1000);
    markVisit(2000); // the reload leaves the page first
    expect(visitBase()).toBe(1000);
    sessionStorage.clear(); // a new tab
    expect(visitBase()).toBe(2000);
  });
  it("a tab that stays open for days starts a new visit once the page was left for half an hour", () => {
    const t = Date.UTC(2026, 11, 21, 12);
    markVisit(1000, t);
    expect(visitBase(t)).toBe(1000);
    markVisit(2000, t + 60_000);
    expect(visitBase(t + 5 * 60_000)).toBe(1000);
    expect(visitBase(t + 3 * 3_600_000)).toBe(2000);
  });
  it("a first visit's tab compares too, the next day", () => {
    const t = Date.UTC(2026, 11, 21, 12);
    expect(visitBase(t)).toBeNull();
    markVisit(1000, t + 60_000);
    expect(visitBase(t + 24 * 3_600_000)).toBe(1000);
  });
  it("a broken value is no visit", () => {
    localStorage.setItem(LAST_VISIT_KEY, "soon");
    expect(visitBase()).toBeNull();
  });
});
