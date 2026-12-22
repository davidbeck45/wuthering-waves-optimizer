import { describe, expect, it } from "vitest";
import { VIEWS_KEY, canonHash, changeViews, parseViews, viewMatches, withView, withoutView, type SavedView } from "./savedViews";

describe("viewMatches: which saved /rankings view is on screen", () => {
  it("ignores the order Riley writes the parameters in and a team page's own", () => {
    expect(canonHash("#tc=mine&own=0&r=Cartethyia")).toBe("own=0&r=Cartethyia&tc=mine");
    expect(viewMatches("#tc=mine&own=0", "#own=0&tc=mine&t=daVoFU2Egjkg")).toBe(true);
    expect(viewMatches("#tc=mine&own=0", "#own=0&tc=mine&team=t25-0.0.0.s0.r0")).toBe(true);
  });

  it("reads a view saved before his level filters as the settled one", () => {
    expect(viewMatches("#tc=s6r5&r=Cartethyia", "#r=CartethyiaS6&tc=s6r5")).toBe(true);
    expect(viewMatches("#r=Cartethyia,Ciaccona", "#r=CartethyiaS0,CiacconaS0")).toBe(true);
    expect(viewMatches("#x=Lupa&tc=s6r5", "#tc=s6r5&x=LupaS6")).toBe(true);
    // his c37c7f4 settles to the tier's build
    expect(viewMatches("#tc=s6r5&r=Cartethyia", "#r=CartethyiaS6R5&tc=s6r5")).toBe(true);
    expect(viewMatches("#r=Cartethyia", "#r=CartethyiaR1")).toBe(true);
    expect(viewMatches("#r=Cartethyia", "#r=CartethyiaS2+Cosmic+Ripples+R3")).toBe(true);
    expect(viewMatches("#r=Lupa", "#r=LupaS6R5,Mornye")).toBe(false);
    // two builds where the tier's upgrade goes to one main DPS (costTags.ts)
    expect(viewMatches("#tc=s6r5ms2&r=Phrolova", "#r=PhrolovaS2R1,PhrolovaS6R5&tc=s6r5ms2")).toBe(true);
    expect(viewMatches("#tc=s6r5ms2&r=Phrolova,Sigrika", "#r=PhrolovaS2R1,PhrolovaS6R5,SigrikaS6R5&tc=s6r5ms2")).toBe(true);
    expect(viewMatches("#tc=s6r5ms2&r=Phrolova", "#r=PhrolovaS2R1,SigrikaS6R5&tc=s6r5ms2")).toBe(false);
    expect(viewMatches("#tc=s6r5ms2&r=Phrolova,Sigrika", "#r=PhrolovaS2R1,PhrolovaS6R5&tc=s6r5ms2")).toBe(false);
    // a bare name that is itself one of the two builds (S0R1 DPS · R0 supports), in either order, saved bare or settled
    expect(viewMatches("#tc=r1m&r=Phrolova", "#r=Phrolova,PhrolovaR1&tc=r1m")).toBe(true);
    expect(viewMatches("#tc=r1m&x=Phrolova", "#tc=r1m&x=PhrolovaR1,Phrolova")).toBe(true);
    expect(viewMatches("#tc=r1m&r=Phrolova,PhrolovaR1", "#r=PhrolovaR1,Phrolova&tc=r1m")).toBe(true);
    // one build shown, the other hidden, is its own view
    expect(viewMatches("#tc=s6r5ms2&r=PhrolovaS2R1&x=PhrolovaS6R5", "#r=PhrolovaS2R1,PhrolovaS6R5&tc=s6r5ms2")).toBe(false);
    expect(viewMatches("#tc=s6r5ms2&r=PhrolovaS2R1", "#r=PhrolovaS2R1,PhrolovaS6R5&tc=s6r5ms2")).toBe(false);
  });

  it("reads a view saved with builds as the bare chip his 1cf521c writes", () => {
    // since his 1cf521c a chip is the bare resonator in a role, and the page writes it bare whatever the view saved
    expect(viewMatches("#tc=s6r5m&m=CalcharoS6", "#m=Calcharo&tc=s6r5m")).toBe(true);
    expect(viewMatches("#tc=s6r5ms2&r=PhrolovaS2R1,PhrolovaS6R5", "#r=Phrolova&tc=s6r5ms2")).toBe(true);
    expect(viewMatches("#tc=s2m&m=Sigrika%20R1", "#m=Sigrika&tc=s2m")).toBe(true);
    // a build the view picked beside the chip reads back with its cost chip (`c=`): another parameter, another view
    expect(viewMatches("#tc=s6r5&m=CalcharoS2", "#m=Calcharo&tc=s6r5")).toBe(true);
    expect(viewMatches("#tc=s6r5&m=Calcharo", "#c=CalcharoS2&m=Calcharo&tc=s6r5")).toBe(false);
    expect(viewMatches("#m=Calcharo", "#m=Cartethyia")).toBe(false);
  });

  it("reads a With (sub) view saved before batch 26 (no role mark) as the page that puts rl=1 back", () => {
    // production d22f5b35 saves a With (sub) chip as `#r=CiacconaR1&tc=s2m`; this head opens it as below
    expect(viewMatches("#r=CiacconaR1&tc=s2m", "#r=Ciaccona&tc=s2m&rl=1")).toBe(true);
    expect(viewMatches("#r=Ciaccona&rl=1&tc=s2m", "#r=Ciaccona&tc=s2m&rl=1")).toBe(true);
    // a Main DPS view is not a With (sub) one
    expect(viewMatches("#m=Ciaccona&tc=s2m", "#r=Ciaccona&tc=s2m&rl=1")).toBe(false);
  });

  it("keeps different views apart", () => {
    expect(viewMatches("#tc=s6r5&r=CartethyiaS6", "#tc=s6r5&r=CartethyiaS0")).toBe(false);
    expect(viewMatches("#tc=s6r5&r=Cartethyia", "#tc=r1&r=CartethyiaS0")).toBe(false);
    expect(viewMatches("#tc=s6r5&r=Lupa", "#tc=s6r5&r=LupaS6&x=Mornye")).toBe(false);
    expect(viewMatches("#wr=Cartethyia", "#wr=CartethyiaS6")).toBe(false);
    expect(viewMatches("#r=Car", "#r=CartethyiaS6")).toBe(false);
    expect(viewMatches("", "#tc=s6r5")).toBe(false);
    expect(viewMatches("", "")).toBe(true);
  });
});

describe("two open tabs and one list of saved views (states-02)", () => {
  const box = () => {
    const data = new Map<string, string>();
    return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
  };
  const A = { name: "mine A", hash: "#tc=mine" }, B = { name: "mine B", hash: "#tc=s6r5" };

  it("keeps the view the other tab saved after this one opened", () => {
    const store = box();
    // both tabs opened on an empty list
    const tab1: SavedView[] = [], tab2: SavedView[] = [];
    changeViews(withView(A), tab1, store);
    expect(changeViews(withView(B), tab2, store)).toEqual([A, B]);
    expect(parseViews(store.getItem(VIEWS_KEY))).toEqual([A, B]);
    // forgetting one in the first tab, which never saw B, leaves B
    expect(changeViews(withoutView("mine A"), [A], store)).toEqual([B]);
  });

  it("goes on with the page's own list where the browser refuses storage", () => {
    const refusing = { getItem: () => { throw new Error("no"); }, setItem: () => { throw new Error("no"); } };
    expect(changeViews(withView(B), [A], refusing)).toEqual([A, B]);
    expect(parseViews("not json")).toEqual([]);
  });
});
