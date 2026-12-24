// The Tower plan keeps the player's own teams where they clear as much (batch 36): the fastest team took every floor.
import { describe, expect, it } from "vitest";
import { planAlternatives, planOwnFirst, planVigor, type PlanInput, type PlanOption } from "./vigorPlan";

const team = (id: string, seconds: number, crests: number, ...members: string[]): PlanOption => ({ id, seconds, crests, members });
const input = (...options: PlanOption[][]): PlanInput => ({ roster: [], stages: options.map((o, i) => ({ id: `f${i}`, cost: 5, timed: true, options: o })) });
const seats = (p: ReturnType<typeof planVigor>) => p.assignments.map((a) => a.option?.id ?? null);
const mine = (id: string): boolean => id.startsWith("my");

describe("planOwnFirst", () => {
  it("seats a saved team that earns the same crests, though another is faster", () => {
    const one = input([team("fast", 40, 3, "A", "B", "C"), team("my", 55, 3, "D", "E", "F")]);
    expect(seats(planVigor(one))).toEqual(["fast"]);
    expect(seats(planOwnFirst(one, mine))).toEqual(["my"]);
  });
  it("never gives up a crest for it, and still keeps the saved team on the floors where it costs none", () => {
    const two = input([team("fast", 40, 3, "A", "B", "C"), team("my1", 90, 2, "D", "E", "F")], [team("fast2", 40, 3, "G", "H", "I"), team("my2", 80, 3, "D", "E", "F")]);
    const plan = planOwnFirst(two, mine);
    expect(plan.crests).toBe(planVigor(two).crests);
    expect(seats(plan)).toEqual(["fast", "my2"]);
  });
  it("says what a floor costs without its team by the same rule, never a plan that is faster than the one shown", () => {
    const one = input([team("fast", 40, 3, "A", "B", "C"), team("my1", 55, 3, "D", "E", "F"), team("my2", 70, 3, "G", "H", "I")]);
    const planOf = (i: PlanInput) => planOwnFirst(i, mine);
    const plan = planOf(one);
    expect(planAlternatives(one, plan)[0]!.secondsDelta).toBe(-15); // by time alone
    const [alt] = planAlternatives(one, plan, planOf);
    expect(alt).toMatchObject({ crestDelta: 0, secondsDelta: 15 });
    expect(seats(alt!.plan)).toEqual(["my2"]);
  });
  it("without a saved team it is the plan as before", () => {
    const one = input([team("fast", 40, 3, "A", "B", "C"), team("slow", 55, 3, "D", "E", "F")]);
    expect(planOwnFirst(one, mine)).toEqual(planVigor(one));
  });
});
