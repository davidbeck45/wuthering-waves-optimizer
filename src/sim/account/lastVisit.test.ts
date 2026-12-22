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
  it("a broken value is no visit", () => {
    localStorage.setItem(LAST_VISIT_KEY, "soon");
    expect(visitBase()).toBeNull();
  });
});
