// The box on /share that takes a card: "Drop a card image here … or paste one with Ctrl+V" is for a mouse and a keyboard, a
// finger gets "Choose a card image from your photos or files". A tablet is as wide as a small window, so the pointer decides
// (no spec can: Cypress's browser has a mouse at every width).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const vue = readFileSync("src/sim/share/ShareView.vue", "utf8");
const words = (cls: string): string => [...vue.matchAll(new RegExp(`<span class="${cls}">([^<]*)</span>`, "g"))].map((m) => m[1]).join(" ");

describe("the paste box's words", () => {
  it("speaks of dropping and Ctrl+V to a mouse only", () => {
    expect(words("share-page__mouse")).toBe("Drop a card image here or choose a file, or paste one with Ctrl+V");
    expect(words("share-page__finger")).toBe("Choose a card image from your photos or files");
  });
  it("a finger gets its words at every width, a narrow window too", () => {
    const rule = vue.match(/@media ([^{]+)\{\s*\.share-page__mouse \{\s*display: none;/)?.[1]?.trim();
    expect(rule).toBe("(max-width: 639.98px), (pointer: coarse)");
  });
});
