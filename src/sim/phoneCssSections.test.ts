// phone.css is one numbered section per screen or sync, appended at the end (CONTEXT of every batch: "add at the very
// end, under a numbered section comment of your own"). A section written twice is two copies of the same rules: the
// next person edits one copy and the other still wins or still loses, depending on order.
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const css = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), "phone.css"), "utf8");

describe("phone.css sections", () => {
  it("numbers each top-level section once", () => {
    const numbers = [...css.matchAll(/^ {3}(\d+)\. /gm)].map((m) => Number(m[1]));
    const twice = numbers.filter((n, i) => numbers.indexOf(n) !== i);
    expect(twice, "section numbers that head more than one block").toEqual([]);
  });

  it("holds no rule block twice word for word", () => {
    // a rule block = a selector line through its closing brace, inside or outside @media
    const blocks = [...css.matchAll(/^ {2}[^\s/@}][^{\n]*\{[^}]*\}/gm)].map((m) => m[0].replace(/\s+/g, " "));
    const twice = [...new Set(blocks.filter((b, i) => blocks.indexOf(b) !== i))];
    expect(twice).toEqual([]);
  });
});
