import { describe, expect, it } from "vitest";
import { paletteWithCommands } from "./paletteCommands";
import { CORE_PAGES, SECTION_PAGES, rankPalette, type PaletteSources } from "./paletteItems";
import { LISTED_QUESTIONS, PLAIN_QUESTIONS, answersTo } from "./plainQuestions";
import { PLUS_PAGES } from "./plusPages";

const pages = [...CORE_PAGES, ...PLUS_PAGES, ...SECTION_PAGES];
const sources: PaletteSources = { hasRoute: () => true, characters: [{ key: "Aemeath", name: "Aemeath", setUp: true }], teams: [], themeStyle: "dark", classicUi: false, aiKeySet: false, aiChat: false, mod: "Ctrl" };
const first = (q: string) => answersTo(q)[0]?.page;

describe("the questions players ask most", () => {
  it("each names a page the search lists, by the name it has there", () => {
    for (const q of PLAIN_QUESTIONS) expect(pages.find((p) => p.path === q.path)?.title, q.ask).toBe(q.page);
    expect(LISTED_QUESTIONS).toHaveLength(8);
  });

  it("each is answered by its own page when typed as it stands", () => {
    for (const q of PLAIN_QUESTIONS) expect(first(q.ask), q.ask).toBe(q.page);
  });

  it("questions players really wrote find their page", () => {
    const asked: Array<[string, string]> = [
      ["Who should I pull, Mornye or Anna?", "Pull advisor"],
      ["should i go for ameaths1 or denia s3?", "Pull advisor"],
      ["I have 200 pulls what should i do?", "Pull advisor"],
      ["you don't really need to pull her signature weapon, right?", "Weapon value"],
      ["would Cantarella's sig be good for her?", "Weapon value"],
      ["I don't have Mornye, can I use denia or lynae instead?", "Team rankings"],
      ["how much er does cartethyia need", "Energy check"],
      ["so does energy recharge affect concerto energy?", "Energy check"],
      ["is this build good enough or should i keep going", "Build benchmark"],
    ];
    for (const [q, page] of asked) expect(first(q), q).toBe(page);
  });

  it("a word alone, a why and a question about something else name no page", () => {
    for (const q of ["pull", "why is my team lower than riley's?", "why does my weapon do nothing", "what is the meaning of life", ""]) expect(answersTo(q), q).toEqual([]);
  });
});

describe("the search with a question typed in full", () => {
  const items = paletteWithCommands(sources);
  const top = (q: string, keyless: boolean) => rankPalette(q, items, { keyless }).slice(0, 2).map((i) => (i.group === "ask" ? "ask" : (i.run as { path: string }).path));

  it("without a key the page comes before Ask Claude, which could only ask for one", () => {
    expect(top("which set should aemeath wear", true)).toEqual(["/echo-lab?tab=sets", "ask"]);
    expect(top("who should i pull, mornye or anna?", true)[0]).toBe("/convene?tab=advisor");
  });

  it("with a key Ask Claude stays first and the page follows", () => {
    expect(top("which set should aemeath wear", false)).toEqual(["ask", "/echo-lab?tab=sets"]);
  });

  it("a why goes to Claude either way, and no page is listed twice", () => {
    expect(rankPalette("why is my team so low", items, { keyless: true })[0]?.group).toBe("ask");
    const keys = rankPalette("which set should aemeath wear", items, { keyless: true }).map((i) => i.key);
    expect(new Set(keys).size).toBe(keys.length);
  });
});
