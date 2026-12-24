// Wuthering Tools+ — a weapon's passive marks the figure of the rank you have (batch 36).
//
// The game's text prints all five ranks, "12%/15%/18%/21%/24%". The browser's highlight registry paints a stretch of
// text without a tag around it, so what Vue wrote (and what a page translation changed) stays as it is. A browser
// without the registry shows the text as before. The colours: calculator.css § 31.
export const RANK = "[data-test-workspace-weapon-refinement-value]";
export const PASSIVE = "[data-test-workspace-weapon-passives] [data-test-weapon-passive]";
const NAME = "plus-rank";
/** What is marked now: the page changes often while a player types, and the same marks are not painted again. */
let marked: Range[] = [];
const FIVE = /(?<![\d./]|\/\s)\d+(?:[.,]\d+)?%?(?:\s*\/\s*\d+(?:[.,]\d+)?%?){4}(?![\d%]|\s*\/)/g;

/** Where the figure of `rank` (1 to 5) stands in each run of five in `text`. */
export function rankSpans(text: string, rank: number): Array<[number, number]> {
  if (!(rank >= 1 && rank <= 5)) return [];
  return [...text.matchAll(FIVE)].map((run) => {
    const figure = [...run[0].matchAll(/[^/\s]+/g)][rank - 1]!;
    const from = run.index + figure.index;
    return [from, from + figure[0].length];
  });
}

export function markRank(doc: Document): void {
  const highlights = (globalThis as { CSS?: { highlights?: HighlightRegistry } }).CSS?.highlights;
  if (!highlights) return;
  const rank = Number(doc.querySelector(RANK)?.textContent?.replace(/\D/g, ""));
  const ranges: Range[] = [];
  for (const passive of doc.querySelectorAll(PASSIVE)) {
    const texts = doc.createTreeWalker(passive, NodeFilter.SHOW_TEXT);
    while (texts.nextNode()) {
      const node = texts.currentNode as Text;
      for (const [from, to] of rankSpans(node.data, rank)) {
        const range = doc.createRange();
        range.setStart(node, from);
        range.setEnd(node, to);
        ranges.push(range);
      }
    }
  }
  const same = (r: Range, i: number): boolean => r.startContainer === marked[i].startContainer && r.startOffset === marked[i].startOffset && r.endOffset === marked[i].endOffset;
  if (ranges.length === marked.length && ranges.every(same)) return;
  marked = ranges;
  if (ranges.length) highlights.set(NAME, new Highlight(...ranges));
  else highlights.delete(NAME);
}

/** Takes the marks away with the page: the registry belongs to the document and would keep them. */
export function clearRank(): void {
  marked = [];
  (globalThis as { CSS?: { highlights?: HighlightRegistry } }).CSS?.highlights?.delete(NAME);
}
