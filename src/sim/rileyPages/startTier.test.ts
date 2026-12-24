// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { rememberTier } from "../rankings/tierMemory";
import { COST_CODE } from "../kits/kits";
import { RILEY_TIERS } from "../rankings/filterChips";
import { solvesKept, startHash } from "./startTier";

const KEY = "a1.b2";
const kept = (bits: string, key = KEY, subs = "") => JSON.stringify({ solves: { [`t12|mine.${key}|${bits}${subs}`]: { picks: [] } } });
const PLAIN = "000000,000000,000000";
const MATRIX = "000000,m000000,000000";

describe("which investment Tier list and Roster value open on", () => {
  beforeEach(() => localStorage.clear());
  it("a first visit starts nothing unasked: Riley's S0R1, the address left alone", () => {
    expect(startHash("tierlist", "", KEY, null)).toBeNull();
    expect(startHash("value", "", KEY, null)).toBeNull();
  });
  it("My account, or a tier, picked on any of the three pages is kept", () => {
    rememberTier("mine");
    expect(startHash("tierlist", "", KEY, null)).toBe("#tc=mine");
    rememberTier("s6r5");
    expect(startHash("value", "", KEY, kept(MATRIX))).toBe("#tc=s6r5");
    rememberTier("");
    expect(startHash("value", "", KEY, kept(MATRIX))).toBeNull();
  });
  it("a link that says what to show opens as written", () => {
    rememberTier("mine");
    expect(startHash("tierlist", "#tc=r0", KEY, null)).toBeNull();
    expect(startHash("tierlist", "#mx=true", KEY, null)).toBeNull();
  });
  it("My account where this page's teams are kept for this account, never without an account", () => {
    expect(startHash("tierlist", "", KEY, kept(PLAIN))).toBe("#tc=mine");
    expect(startHash("value", "", KEY, kept(MATRIX))).toBe("#tc=mine");
    rememberTier("mine");
    expect(startHash("value", "", "", null)).toBeNull();
  });
  it("a link to My account with nobody set up opens on a tier and keeps the rest of the link", () => {
    expect(startHash("tierlist", "#tc=mine", "", null)).toBe("");
    expect(startHash("tierlist", "#tc=mine&dps=true", "", null)).toBe("#dps=true");
    expect(startHash("tierlist", "#tc=mine", KEY, null)).toBeNull();
  });
  it("another account's teams, another substat setting or the other page's Matrix setting are not this page's", () => {
    expect(solvesKept("tierlist", KEY, kept(PLAIN, "a1xb2"))).toBe(false);
    expect(solvesKept("tierlist", KEY, kept(PLAIN, KEY, "|mine"))).toBe(false);
    expect(solvesKept("tierlist", KEY, kept(MATRIX))).toBe(false);
    expect(solvesKept("value", KEY, kept(PLAIN))).toBe(false);
  });
  it("the list of tiers is Riley's own, each with its Team Cost", () => {
    expect(RILEY_TIERS.map((t) => t.code).sort()).toEqual(Object.values(COST_CODE).sort());
  });
});
