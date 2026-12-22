// Wuthering Tools+ — on a phone a skill text on the calculator shows two lines and a "Show all" (batch 31, ryan-03).
//
// The Character and Team Buffs sections print every skill text in full: 12 and 15 phone screens, with the switches
// and stacks a player came for between them. Below 768 px each text is cut to two lines by calculator.css § 13, and
// a text that is really cut gets a button of its own under it. The card around a Team Buffs text is itself a press
// that switches the buff, so the button keeps its press to itself. The whole text stays in the page: a screen reader
// reads it as before.
//
// A text is measured when its box changes (a ResizeObserver): when its section opens, the phone turns, the words
// change. That runs before the browser paints, so nothing jumps.

export const TEXTS = [
  ".screen--character .leading-relaxed.opacity-70",
  "[data-test-team-buffs-buff-row] .leading-relaxed > .opacity-70",
].join(", ");
/** On a text: "on" while cut to two lines, "open" once the player asked for all of it. No attribute: left alone. */
export const CLAMP = "data-plus-clamp";
export const MORE = "plus-clamp__more";
export const PHONE = "(max-width: 767px)";

const moreOf = (text: Element): HTMLButtonElement | null => {
  const next = text.nextElementSibling;
  return next instanceof HTMLButtonElement && next.classList.contains(MORE) ? next : null;
};

function label(button: HTMLButtonElement, text: Element, open: boolean): void {
  button.textContent = open ? "Show less" : "Show all";
  button.setAttribute("aria-expanded", String(open));
  const title = text.parentElement?.querySelector("h4, .font-semibold")?.textContent?.replace(/\s+/g, " ").trim();
  if (title) button.setAttribute("aria-label", `${button.textContent}: ${title}`);
}

function addMore(text: Element): void {
  const button = text.ownerDocument.createElement("button");
  button.type = "button";
  button.className = MORE;
  label(button, text, false);
  button.addEventListener("click", (event) => {
    event.stopPropagation();
    const open = text.getAttribute(CLAMP) !== "open";
    text.setAttribute(CLAMP, open ? "open" : "on");
    label(button, text, open);
  });
  text.after(button);
}

/** Gives a cut text its button, and takes it from one that fits. */
export function measure(text: Element): void {
  if (text.getAttribute(CLAMP) !== "on" || !text.clientHeight) return; // open, or its section is not showing
  const cut = text.scrollHeight - text.clientHeight > 2;
  const more = moreOf(text);
  if (cut && !more) addMore(text);
  else if (!cut) more?.remove();
}

export interface TextClamp {
  /** look for texts that came since */
  scan: () => void;
  stop: () => void;
}

export function clampTexts(root: ParentNode, view: Window & typeof globalThis = window): TextClamp {
  const phone = view.matchMedia?.(PHONE);
  if (!phone || typeof view.ResizeObserver === "undefined") return { scan: () => {}, stop: () => {} };
  const sizes = new view.ResizeObserver((entries) => entries.forEach((e) => measure(e.target)));
  const scan = (): void => {
    if (!phone.matches) return;
    for (const text of root.querySelectorAll(TEXTS)) {
      if (text.hasAttribute(CLAMP)) continue;
      text.setAttribute(CLAMP, "on");
      sizes.observe(text);
    }
  };
  const clear = (): void => {
    sizes.disconnect();
    for (const text of root.querySelectorAll(`[${CLAMP}]`)) {
      moreOf(text)?.remove();
      text.removeAttribute(CLAMP);
    }
  };
  const onWidth = (): void => (phone.matches ? scan() : clear());
  phone.addEventListener("change", onWidth);
  scan();
  return {
    scan,
    stop: () => {
      phone.removeEventListener("change", onWidth);
      clear();
    },
  };
}
