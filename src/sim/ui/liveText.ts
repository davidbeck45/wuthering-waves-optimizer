// Wuthering Tools+ (batch 33) — a count or a percentage that changes many times a second while a page works.
//
// `el.textContent = "38 of 145"`, and a template's `<span>{{ … }}</span>` with it, take the old text out of the element
// and put a new one in. At every node taken out the browser goes over the site's `:has()` rules from the top of the page
// down and restyles all they could reach: about 280 elements on the Tier list, 2,200 on /rankings, for each team that
// lands. Changing the words of the text that is there costs nothing of the kind.

import { createTextVNode, type FunctionalComponent } from "vue";

export function writeText(el: Element, text: string): void {
  const node = el.firstChild;
  if (node?.nodeType !== Node.TEXT_NODE || node.nextSibling) el.textContent = text;
  else if ((node as Text).data !== text) (node as Text).data = text;
}

/** The same in a template: `<span><LiveText :text="words" /></span>`. A text of its own, which Vue changes in place. */
export const LiveText: FunctionalComponent<{ text: string }> = (props) => createTextVNode(props.text);
LiveText.props = ["text"];
