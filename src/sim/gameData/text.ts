// Wuthering Tools+ — text and image addresses out of the game-data feed.
//
// The feed's strings are the game's own, markup included: `<span style="color:#f0744e">Fusion DMG</span>`, `<br>`,
// `<size=40>…</size>`, `{0}` placeholders already filled. This app shows them as TEXT — `plainText` strips every tag
// and decodes the few entities, and a page binds the result with `{{ }}`, never `v-html`: nothing the feed sends can
// become markup here.
//
// Images in the feed are absolute URLs on its own hosts. `assetUrl` lets exactly those through (https, one of the
// feed's own hosts, a path under /resource/) and gives null for anything else, so a changed or hostile answer cannot
// point an <img> at another origin.
import { GAME_DATA_ASSET_HOSTS } from "./client";

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

/** The feed's marked-up string as plain text: tags out, `<br>` and paragraph ends as `separator`, entities decoded,
 *  runs of spaces closed up. Anything that is no string is "". */
export function plainText(html: unknown, separator = " "): string {
  if (typeof html !== "string") return "";
  let bare = html.replace(/<\s*br\s*\/?\s*>|<\/\s*(p|div|li)\s*>/gi, "\u0000");
  // until nothing is left to take out: one pass over "<scr<script>ipt>" would put a tag together
  for (let before = ""; before !== bare; ) {
    before = bare;
    bare = bare.replace(/<[^<>]*>/g, "");
  }
  const text = bare
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, name: string) => {
      const n = name.toLowerCase();
      if (n.startsWith("#x")) return fromCode(parseInt(n.slice(2), 16), whole);
      if (n.startsWith("#")) return fromCode(parseInt(n.slice(1), 10), whole);
      return ENTITIES[n] ?? whole;
    })
    // an entity that spelled "<" or ">" is plain text now: the result is bound as text, never as markup
    .replace(/[ \t\r\f\v]+/g, " ");
  return text
    .split("\u0000")
    .map((part) => part.replace(/\s*\n\s*/g, " ").trim())
    .filter(Boolean)
    .join(separator)
    .trim();
}

function fromCode(code: number, fallback: string): string {
  // control characters and anything outside Unicode stay as they were written
  if (!Number.isFinite(code) || code < 32 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) return fallback;
  return String.fromCodePoint(code);
}

/** An image address from the feed, or null when it is not one of the feed's own. */
export function assetUrl(url: unknown): string | null {
  if (typeof url !== "string" || url.length > 400) return null;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || !GAME_DATA_ASSET_HOSTS.includes(u.hostname) || u.port || u.username || u.password) return null;
  if (!u.pathname.startsWith("/resource/")) return null;
  return u.href;
}
