// @vitest-environment node
// "Unreleased resonators" against Riley's real engine (vendor/wuwa_calc, loaded the way the CLI loads it). Under
// `mine` the switch registers the unreleased resonators as owned, guests of the account (unreleased.ts
// `registerAccount`), so "teams I can field" lists their teams beside the ones the account fields without them. The
// stand-ins for an unreleased resonator are resonators an account lacks, so the test outlives Anna's and Lucielle's
// release.
import { beforeAll, describe, expect, it } from "vitest";
import { SYNTHETIC_ACCOUNT } from "../engine/__fixtures__/syntheticAccount";
import { rileyHeadless, type HeadlessRiley } from "../engine/rileyNode";
import { registerAccount, UNRELEASED_ENTRY, withUnreleasedOwned } from "./unreleased";

/* eslint-disable @typescript-eslint/no-explicit-any */
let h: HeadlessRiley;
let solver: any;
let model: any;
beforeAll(async () => {
  h = await rileyHeadless(SYNTHETIC_ACCOUNT);
  solver = h.engine.solver;
  model = h.engine.model;
}, 120_000);

const nameOf = (m: any): string => m.loadout.resonator.name;
const teamKeys = (): string[] => Object.getOwnPropertyNames(model.TEAMS);
const fields = (key: string, name: string): boolean => (model.TEAMS[key] as any[]).some((m) => nameOf(m) === name);
const lacks = (m: any): boolean => !solver.accountOf(m)?.owned;

describe("an unreleased resonator as a guest of the account (the switch at My account)", () => {
  it("adds their teams to his fieldable list under the same account key, and takes them out again", () => {
    const { entries, key } = SYNTHETIC_ACCOUNT;
    registerAccount(solver, model, entries, key);
    const tag = solver.costTag("mine");
    const before = new Set<string>(model.fieldablePrimaries());
    expect(before.size).toBeGreaterThan(0);
    // a resonator the account lacks, on a team whose other two it has
    const team = teamKeys().find((k) => (model.TEAMS[k] as any[]).filter(lacks).length === 1)!;
    expect(team, "a team one resonator short").toBeTruthy();
    const member = (model.TEAMS[team] as any[]).find(lacks);
    const who = nameOf(member);
    expect([...before].some((k) => fields(k, who))).toBe(false);
    // what a resonator the account lacks runs at, before
    const ran = { weapon: solver.accountWeapon(member), approximated: solver.weaponApproximated(member) };

    // told the plain way, his list still answers for the account as it was: it keeps its answer per account key
    solver.setAccountState(withUnreleasedOwned(entries, [who]), key);
    expect([...model.fieldablePrimaries()].some((k: string) => fields(k, who))).toBe(false);

    // the switch on: his list answers afresh although the account's key (what every kept solve carries) is the same
    registerAccount(solver, model, entries, key, [who]);
    expect(solver.costTag("mine")).toBe(tag);
    const after = new Set<string>(model.fieldablePrimaries());
    expect([...after].some((k) => fields(k, who))).toBe(true);
    for (const k of before) expect(after.has(k), `${k} still stands`).toBe(true);
    for (const k of after) {
      expect((model.TEAMS[k] as any[]).every((m) => solver.accountOf(m)?.owned), k).toBe(true);
      if (!before.has(k)) expect(fields(k, who), `${k} is new, so it fields the guest`).toBe(true);
    }
    // the guest runs at what they ran at as a resonator the account lacks: the same weapon pick, so the same solve
    expect({ weapon: solver.accountWeapon(member), approximated: solver.weaponApproximated(member) }).toEqual(ran);

    // off again
    registerAccount(solver, model, entries, key);
    expect([...model.fieldablePrimaries()].sort()).toEqual([...before].sort());
  });

  it("a guest's team stands beside the team the account fields without them, never in its place", () => {
    // His rule stands one team per support group: the ones his list names if the account owns all three, else the
    // first it owns. So a resonator simply counted as owned can take a stand-in's place (the Mornye-less account lost
    // Shorekeeper / Lynae / Aemeath to Lucielle's team). Every pair "the account lacks A and B" where owning A plainly
    // would do that is run here with A as a guest instead.
    const names = [...new Set(teamKeys().flatMap((k) => (model.TEAMS[k] as any[]).map(nameOf)))];
    const owning = (lack: string[]): Record<string, unknown> =>
      Object.fromEntries(names.map((n) => [n, lack.includes(n) ? { ...UNRELEASED_ENTRY, owned: false } : { ...UNRELEASED_ENTRY }]));
    let n = 0;
    // his list for an account, asked the plain way under a key of its own (one pass over his teams)
    const plain = (lack: string[]): Set<string> => {
      solver.setAccountState(owning(lack), `pair${n++}`);
      return new Set<string>(model.fieldablePrimaries());
    };
    const lackingOne = new Map(names.map((b) => [b, plain([b])]));
    let cases = 0;
    names.forEach((a, i) => {
      for (const b of names.slice(i + 1)) {
        const without = plain([a, b]);
        // either of the two as the guest, the other as the gap in the account
        for (const [guest, gap] of [[a, b], [b, a]] as const) {
          const plainlyOwned = lackingOne.get(gap)!;
          if ([...without].every((k) => plainlyOwned.has(k))) continue;
          cases++;
          registerAccount(solver, model, owning([a, b]) as any, `pair${n++}`, [guest]);
          const asGuest = new Set<string>(model.fieldablePrimaries());
          // asked again, the same answer: what registerAccount added is in the list he keeps
          expect([...model.fieldablePrimaries()].sort()).toEqual([...asGuest].sort());
          for (const k of without) expect(asGuest.has(k), `${k} stands with ${guest} as a guest (the account lacks ${gap})`).toBe(true);
          for (const k of asGuest) if (!without.has(k)) expect(fields(k, guest), `${k} is new, so it fields ${guest}`).toBe(true);
          expect([...asGuest].sort(), `every team ${guest} adds when owned is added as a guest too`).toEqual([...new Set([...without, ...plainlyOwned])].sort());
        }
      }
    });
    expect(cases, "pairs where plain ownership would take a team away").toBeGreaterThan(0);
    registerAccount(solver, model, SYNTHETIC_ACCOUNT.entries, SYNTHETIC_ACCOUNT.key);
  }, 30_000);
});
