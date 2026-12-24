// Wuthering Tools+ — what plus does to Ryan's calculator while it is on screen (batch 31).
//
// `useCalculatorScreenLink` (../shell/calculatorScreen.ts), which Calculator.vue calls in its setup, starts this when
// the calculator mounts and stops it when it goes, so nothing here runs on another page. One observer serves all the
// parts; its callback runs before the browser paints, so what a part changes is never seen half done.
import { fitCardName, NAME } from "./buildCardName";
import { markNoNote, NOTE } from "./buildNote";
import { clampTexts } from "./clampTexts";
import { holdSheet, releaseSheet } from "./damageSheet";
import { nameEchoSets } from "./echoSetNames";
import { clearRank, markRank, PASSIVE, RANK } from "./passiveRank";
import { showVerdict, type BuildNow } from "./optimizerVerdict";

/** What is looked at again when only its words changed. */
const WORDS = [NAME, `${NOTE} > span`, RANK, `${PASSIVE} *`].join(", ");

export function startCalculatorScreen(build: () => BuildNow, doc: Document = document): () => void {
  if (typeof MutationObserver === "undefined") return () => {};
  const clamp = clampTexts(doc);
  const look = (): void => {
    clamp.scan();
    fitCardName(doc);
    markNoNote(doc);
    markRank(doc);
    nameEchoSets(doc);
    showVerdict(doc, build);
    holdSheet(doc);
  };
  // The headline figure counts up by changing one text per frame: only a new or removed element, a result's red or
  // green, or the words of a part below is a reason to look.
  const matters = (m: MutationRecord): boolean =>
    m.type === "attributes" ||
    [...m.addedNodes, ...m.removedNodes].some((n) => n instanceof Element) ||
    (m.target instanceof Element && m.target.matches(WORDS));
  const observer = new MutationObserver((changes) => {
    if (changes.some(matters)) look();
  });
  observer.observe(doc.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-delta-tone"] });
  // the build card's section is hidden until it is opened, and a hidden name has no width to measure
  const sizes = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => fitCardName(doc));
  const screens = doc.querySelector(".calculations__screens");
  if (screens) sizes?.observe(screens);
  look();
  return () => {
    observer.disconnect();
    sizes?.disconnect();
    clamp.stop();
    releaseSheet();
    clearRank();
  };
}
