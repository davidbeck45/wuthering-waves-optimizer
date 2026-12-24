// Wuthering Tools+ — the optimizer's echo sets have names (batch 36): Ryan's buttons are pictures whose only words are
// the set's key ("TrailblazingStar"). The title is the tooltip, and calculator.css § 32 writes it beside a chosen set.
import { echoSetLabelMap } from "../../echoes/stats";
import { setDisplayName } from "../../i18n/displayNames";

const KEY = "data-test-optimizer-workspace-echo-set";

export function nameEchoSets(root: ParentNode): void {
  for (const button of root.querySelectorAll<HTMLElement>(`[${KEY}]`)) {
    const key = button.getAttribute(KEY)!;
    const name = setDisplayName(key, echoSetLabelMap[key] ?? "");
    if (!name || button.title === name) continue;
    button.title = name;
    button.setAttribute("aria-label", name);
  }
}
