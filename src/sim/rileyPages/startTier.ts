// Wuthering Tools+: which investment Tier list and Roster value open on when the address says none. One choice for the
// three pages (rankings/tierMemory.ts): the tier last picked on any of them. Never picked: My account where this browser
// still holds the teams worked out for the account as it is, so the first screen does not wait; else Riley's S0R1.
import { TIER_KEY } from "../rankings/tierMemory";
import type { RileyPageKind } from "./controller";

/** Whether `solves` (Riley's `wuwa.solves.v1`) holds this page's teams at the account `key`: the Tier list reads them
 *  without Matrix Buffs, Roster value with every one on (an `m` before a member's bits, solver.ts `bestKey`). */
export function solvesKept(kind: RileyPageKind, key: string, solves: string | null): boolean {
  if (!key || !solves) return false;
  const at = `\\|mine\\.${key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\|`;
  return new RegExp(kind === "value" ? `${at}(?:[01]{6},)*m[01]{6}` : `${at}[01]{6}(?:,[01]{6})*"`).test(solves);
}

/** The hash to open on, or null to leave the address alone. `key` is the account's, "" with nobody set up: a link to My
 *  account opens on a tier then, as there is no account to show and no switch to leave it by. */
export function startHash(kind: RileyPageKind, hash: string, key: string, solves: string | null): string | null {
  if (!key && /(^#|&)tc=mine(&|$)/.test(hash)) {
    const rest = new URLSearchParams(hash.slice(1));
    rest.delete("tc");
    return rest.size ? `#${rest}` : "";
  }
  if (hash.replace(/^#/, "")) return null;
  // the tier alone: the substats Team rankings opens My account on are that page's own
  const code = pickedTier() ?? (solvesKept(kind, key, solves) ? "mine" : "");
  return /^[a-z0-9]+$/i.test(code) && (code !== "mine" || key) ? `#tc=${code}` : null;
}

function pickedTier(): string | null {
  try {
    return localStorage.getItem(TIER_KEY);
  } catch {
    return null;
  }
}
