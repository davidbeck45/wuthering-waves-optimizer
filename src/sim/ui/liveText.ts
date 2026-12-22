// Wuthering Tools+ (batch 33) — a count or a percentage that changes many times a second while a page works.
//
// `el.textContent = "38 of 145"`, and a template's `<span>{{ … }}</span>` with it, take the old text out of the element
// and put a new one in. At every node taken out the browser goes over the site's `:has()` rules from the top of the page
// down and restyles all they could reach: about 280 elements on the Tier list, 2,200 on /rankings, for each team that
// lands. Changing the words of the text that is there costs nothing of the kind.
//
// The text is looked up at every write and never held on to: the browser's own page translation takes it out and puts
// elements in its place. A text that Vue holds (createTextVNode) went on being written where nobody sees it.

import type { Directive } from "vue";

export function writeText(el: Element, text: string): void {
  const node = el.firstChild;
  if (node?.nodeType !== Node.TEXT_NODE || node.nextSibling) el.textContent = text;
  else if ((node as Text).data !== text) (node as Text).data = text;
}

/** The same in a template: `<span v-live-text="words"></span>`, with nothing else in the element. */
export const vLiveText: Directive<Element, string> = {
  beforeMount: (el, { value }) => writeText(el, value),
  updated: (el, { value, oldValue }) => {
    if (value !== oldValue) writeText(el, value);
  },
};
