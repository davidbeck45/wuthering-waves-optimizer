// Wuthering Tools+ — the questions players ask most, in their words, each with the page here that answers it. No key and
// no request: the assistant lists them to someone who has no key, and the search reads a question typed in full by the
// words in it. The order is how often each came up in 494 questions under 30 videos (December 2026). Pure.

export interface PlainQuestion {
  ask: string;
  /** the page's name as the search and the menus show it */
  page: string;
  path: string;
  /** a word that makes a question this one */
  words: RegExp;
}

export const PLAIN_QUESTIONS: readonly PlainQuestion[] = [
  { ask: "Who should I pull?", page: "Pull advisor", path: "/convene?tab=advisor", words: /\b(pull(s|ed|ing)?|go for|skip|banners?|astrites?|summon)\b/ },
  { ask: "Is the signature weapon worth it?", page: "Weapon value", path: "/weapons", words: /\b(weapons?|signatures?|sig|refinements?|r[1-5])\b/ },
  { ask: "Who can stand in for a teammate?", page: "Team rankings", path: "/rankings", words: /\b(instead|replace(s|ment)?|teammates?|third (slot|member)|works? with|fits? with|pairs? with|alternatives?)\b/ },
  { ask: "Which echo set is best?", page: "Set lab", path: "/echo-lab?tab=sets", words: /\b(sets?|sonatas?)\b/ },
  { ask: "Is my build good enough?", page: "Build benchmark", path: "/echo-lab?tab=benchmark", words: /\b(good enough|builds?|crit ratio|substats?|stop farming)\b/ },
  { ask: "How much Energy Regen do I need?", page: "Energy check", path: "/energy", words: /\b(energy|er|recharge)\b/ },
  { ask: "What should I upgrade next?", page: "My account", path: "/account", words: /\b(upgrade|invest|improve|sequences?|priorit(y|ize))\b/ },
  { ask: "How do I play my team?", page: "Rotation cue cards", path: "/rotation", words: /\b(play|rotations?|combos?|buttons?|swap)\b/ },
  // answered by the search only: the assistant's list ends with the eighth
  { ask: "Which echoes can I feed?", page: "Echo Lab", path: "/echo-lab", words: /\b(feed|fodder|throw|trash|keep|echo(es)?)\b/ },
  { ask: "Can I clear the Tower?", page: "Tower of Adversity", path: "/endgame", words: /\b(tower|toa|abyss|clear|floors?|hazard)\b/ },
  { ask: "When does the Tower reset?", page: "Today", path: "/today", words: /\b(when|resets?|abyss|dail(y|ies)|weekl(y|ies)|resin|events?)\b/ },
  { ask: "What should I farm?", page: "Farm next", path: "/echo-lab?tab=farm", words: /\b(farm(ing)?|waveplates?|tacet)\b/ },
];
export const LISTED_QUESTIONS = PLAIN_QUESTIONS.slice(0, 8);

/** The pages that answer a question typed in full, best first and at most three: the one with the most of its words, then
 *  the more asked. A "why" is a question about the player's own figures, which only the assistant can answer. */
export function answersTo(text: string): PlainQuestion[] {
  const q = text.trim().toLowerCase();
  if (!/\s/.test(q) || /^why\b/.test(q)) return [];
  return PLAIN_QUESTIONS.map((p) => ({ p, hits: new Set(q.match(new RegExp(p.words, "g"))).size }))
    .filter((x) => x.hits > 0)
    .sort((a, b) => b.hits - a.hits)
    .slice(0, 3)
    .map((x) => x.p);
}
