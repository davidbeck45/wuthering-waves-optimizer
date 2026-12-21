// Ryan's labels follow the chosen language (#784): a plus rule that finds one of Ryan's controls by its English
// aria-label or title stops matching the moment another language is picked. This fails on any such selector.
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const SIM = path.resolve(__dirname, "..");
const EN = path.resolve(__dirname, "../../i18n/ui/en");

type Messages = { [key: string]: string | Messages };
const values = (m: Messages): string[] => Object.values(m).flatMap((v) => (typeof v === "string" ? [v] : values(v)));
const english = new Set(fs.readdirSync(EN).flatMap((f) => values(JSON.parse(fs.readFileSync(path.join(EN, f), "utf8")) as Messages)));

function sources(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return sources(p);
    return /\.(css|ts|vue)$/.test(e.name) && !e.name.endsWith(".test.ts") ? [p] : [];
  });
}

describe("plus selectors on Ryan's controls", () => {
  it("name none of them by a label that is translated", () => {
    const found = sources(SIM).flatMap((file) =>
      [...fs.readFileSync(file, "utf8").matchAll(/\[(?:aria-label|title|placeholder|alt)[*^$~|]?=\\?["']([^"'\\]+)\\?["']\]/g)]
        .filter((m) => english.has(m[1]!))
        .map((m) => `${path.relative(SIM, file)}: ${m[0]}`),
    );
    expect(found).toEqual([]);
  });
});
