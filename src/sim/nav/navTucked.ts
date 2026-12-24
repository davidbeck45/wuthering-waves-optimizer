// Wuthering Tools+: says on <html> that Ryan's bottom bar on a phone is slid away, for what a page pins above it (the
// `wt-plus-bar` rule in phone.css § 16, the Pulls page's total in ui/screens/convene.css): that drops to the screen's
// edge with the bar. `html:has(.nav-bottom-bar--tucked) …` said the same until batch 36, and while such a bar was on the
// page every element the page added or dropped had the whole page styled again. This watches one attribute.

/** the class on <html> while the bar is away */
export const NAV_TUCKED_CLASS = "wt-nav-tucked";
const TUCKED = "nav-bottom-bar--tucked";

/** Follows the bottom bar `item` stands in; returns the stop. Two bars can be mounted while one page gives way to the
 *  next, so the one that leaves asks for the other's state in place of taking the class away. */
export function followNavTucked(item: Element | null | undefined): () => void {
  const bar = item?.closest(".nav-bottom-bar");
  if (!bar) return () => {};
  const root = document.documentElement;
  const seen = new MutationObserver(() => root.classList.toggle(NAV_TUCKED_CLASS, bar.classList.contains(TUCKED)));
  seen.observe(bar, { attributes: true, attributeFilter: ["class"] });
  root.classList.toggle(NAV_TUCKED_CLASS, bar.classList.contains(TUCKED));
  return () => {
    seen.disconnect();
    root.classList.toggle(NAV_TUCKED_CLASS, [...document.querySelectorAll(`.${TUCKED}`)].some((other) => other !== bar));
  };
}
