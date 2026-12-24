// Wuthering Tools+ — a build's loop as the steps a player presses. Riley's table holds a loop as a list of cast names
// ("Forte Skill - Pyre of Desire ×1"), each once, where it first comes, with how often the whole loop has it. Among them
// are three kinds of entry that are no press of the resonator's own, and no player knows their names:
//   - "Dash Marker" / "Jump Marker": where the loop cancels or takes off. Which press it cancels is not in the table, so
//     the steps leave them out and say that the loop has them; the cue card has the timing.
//   - one Echo cast per main echo any build of theirs may carry, each behind its own condition: a build carries one, so
//     they are one step, "Echo Skill".
//   - "… Resolver": a press whose form depends on a state (Phoebe's stance). It is that press.
// Pure. kits.test.ts holds every loop of the shipped table against `castOf`: a name it does not know fails there.

export interface LoopStep {
  /** the button in the game's words: "Resonance Skill" */
  press: string;
  /** its enhanced (Forte Circuit) form */
  forte: boolean;
  /** what it casts, in order: "Crescent Moon Waltz 2 to 4"; empty for the Echo Skill */
  moves: Array<{ name: string; times: number }>;
}

export interface LoopSteps {
  steps: LoopStep[];
  dashes: boolean;
  jumps: boolean;
}

type Cast = { kind: "press"; press: string; forte: boolean; move: string } | { kind: "echo"; echo: string } | { kind: "dash" } | { kind: "jump" };

const PRESS: Record<string, string> = {
  Basic: "Basic Attack",
  Heavy: "Heavy Attack",
  "Mid-air": "Mid-air Attack",
  Skill: "Resonance Skill",
  Liberation: "Resonance Liberation",
  Intro: "Intro Skill",
  Outro: "Outro Skill",
};
/** The presses Riley's table names without their button: what each resolves to in Riley's kits. */
const NAMED: Record<string, [button: string, move: string]> = {
  "Seraphic Duet Resolver": ["Forte Skill", "Seraphic Duet"],
  "Death Knell Resolver": ["Liberation", "Death Knell"],
  "Fatal Finale Resolver": ["Liberation", "Fatal Finale"],
  "Woven Fairytale Resolver": ["Forte Heavy", "Woven Fairytale"],
  "Mountain Roamer Resolver": ["Skill", "Mountain Roamer"],
  "Multi-threading Resolver": ["Heavy", "Multi-threading"],
  "Liberation Resolver": ["Liberation", ""],
  "Starflash Resolver": ["Forte Heavy", "Starflash"],
  "Elucidated Resolver": ["Basic", "Elucidated"],
  "Schemata of Runes Resolver": ["Forte Heavy", "Schemata of Runes"],
  Lib: ["Liberation", ""],
  Intro: ["Intro", ""],
  "Double Intro": ["Intro", "Double Intro"],
};
/** what the engine adds to a move's name for itself: the sequence or the outcome a variant belongs to, a hit count */
const INNER = / (?:\((?:S\d(?: Fail)?|Success|Follow-Up|Skill|Ground|End)\)|x\d+)$/;

/** One cast name of the table (without its count) as the press it is; null for a name nobody taught this file. */
export function castOf(name: string): Cast | null {
  if (name === "Dash Marker") return { kind: "dash" };
  if (name === "Jump Marker") return { kind: "jump" };
  if (name.startsWith("Echo - ")) return { kind: "echo", echo: name.slice(7) };
  const at = name.indexOf(" - ");
  const [button, move] = NAMED[name] ?? (at < 0 ? [name, ""] : [name.slice(0, at), name.slice(at + 3)]);
  const forte = button.startsWith("Forte ");
  const press = PRESS[forte ? button.slice(6) : button];
  return press ? { kind: "press", press, forte, move: move.replace(INNER, "") } : null;
}

const parse = (cast: string): { name: string; times: number } => {
  const m = /^(.+) ×(\d+)$/.exec(cast);
  return m ? { name: m[1]!, times: Number(m[2]) } : { name: cast, times: 1 };
};

/** "Nightmare: Impermanence Heron" / "Lampylumen Myriad 2" / "Reminiscence: Suhsin (Hsin)" are read as one echo's name */
const sameEcho = (cast: string, main: string): boolean => cast.replace(/ (?:\d|\([^)]*\))$/, "") === main;

/** The move that goes on from another: "Crescent Moon Waltz 2" then "Crescent Moon Waltz 3" is one chain. */
function chainOnto(last: { name: string; times: number }, next: { name: string; times: number }): string | null {
  const a = /^(.*?)(\d+)(?: to (\d+))?$/.exec(last.name);
  const b = /^(.*?)(\d+)$/.exec(next.name);
  if (!a || !b || a[1] !== b[1] || last.times !== next.times || Number(a[3] ?? a[2]) + 1 !== Number(b[2])) return null;
  return `${a[1]}${a[2]} to ${b[2]}`;
}

/** The loop as steps: adjacent casts of one button are one step. `mainEcho`: the echo the build carries, whose place in
 *  the loop the one Echo Skill step takes (the first echo's where the table does not list it). */
export function loopSteps(casts: readonly string[], mainEcho = ""): LoopSteps {
  const out: LoopSteps = { steps: [], dashes: false, jumps: false };
  const rows = casts.map((c) => ({ ...parse(c), cast: castOf(parse(c).name) }));
  const echoes = rows.filter((r) => r.cast?.kind === "echo");
  const echo = echoes.find((r) => sameEcho((r.cast as { echo: string }).echo, mainEcho)) ?? echoes[0];
  for (const row of rows) {
    const { cast, name, times } = row;
    if (cast?.kind === "dash") out.dashes = true;
    else if (cast?.kind === "jump") out.jumps = true;
    else if (cast?.kind === "echo") {
      if (row === echo) out.steps.push({ press: "Echo Skill", forte: false, moves: times > 1 ? [{ name: "", times }] : [] });
    } else {
      const press = cast?.press ?? name;
      const forte = cast?.forte ?? false;
      const move = { name: (cast?.move ?? "").replace(/^Attack (?=\d)/, "stage "), times };
      const last = out.steps.at(-1);
      if (last?.press !== press || last.forte !== forte) {
        out.steps.push({ press, forte, moves: [move] });
        continue;
      }
      const before = last.moves.at(-1)!;
      const chain = chainOnto(before, move);
      if (chain) before.name = chain;
      else if (before.name === move.name) before.times += times;
      else last.moves.push(move);
    }
  }
  return out;
}

/** What a step casts: "Crescent Moon Waltz 2 to 3 ×2", "Heavy Slash: Daybreak, Dawning, Nightfall" (one family's name once). */
export function movesText(step: LoopStep): string {
  const family = (name: string): string => /^.+?: /.exec(name)?.[0] ?? "";
  return step.moves
    .map((m, i) => {
      const same = i > 0 && family(m.name) !== "" && family(m.name) === family(step.moves[i - 1]!.name);
      return [same ? m.name.slice(family(m.name).length) : m.name, m.times > 1 ? `×${m.times}` : ""].filter(Boolean).join(" ");
    })
    .filter(Boolean)
    .join(", ");
}

/** Casts in one line, for what a sequence adds or drops: "Resonance Skill (Additive Color)"; "" when none is a press. */
export const castsText = (casts: readonly string[]): string =>
  loopSteps(casts)
    .steps.map((s) => (movesText(s) ? `${s.press} (${movesText(s)})` : s.press))
    .join(", ");

/** One cast as a player would name it: "Resonance Skill (Additive Color)", an echo by its name. */
export function castLabel(name: string): string {
  const cast = castOf(name);
  return cast?.kind === "echo" ? cast.echo.replace(/ \([^)]*\)$/, "") : castsText([name]) || name;
}

/** The table's note on the opener ("opener: adds Basic - A 1 ×1, drops Jump Marker ×1; first visit: …") in the same words. */
export function openerText(note: string): string {
  return note
    .split("; ")
    .flatMap((part) => {
      const [, where, body] = /^(.+?): (.+)$/.exec(part) ?? [];
      if (!where || !body) return [part];
      const lists: Record<string, string[]> = { adds: [], drops: [] };
      let into = "";
      for (const m of body.matchAll(/(?:(adds|drops) )?(.+?) ×(\d+)(?:, |$)/g)) {
        into = m[1] ?? into;
        if (m[2] !== "Swap") lists[into]?.push(`${m[2]} ×${m[3]}`);
      }
      const said = Object.entries(lists).flatMap(([verb, casts]) => (castsText(casts) ? [`${verb} ${castsText(casts)}`] : []));
      return said.length ? [`${where.replace(/ \(position 3\)$/, ", third on the field")}: ${said.join(", ")}`] : [];
    })
    .join("; ");
}

/** What the steps leave out, in one line, or "" when the loop has neither. */
export function movementText(s: Pick<LoopSteps, "dashes" | "jumps">): string {
  const what = [s.dashes ? "dashes" : "", s.jumps ? "jumps" : ""].filter(Boolean).join(" and ");
  return what ? `The loop also has ${what} between these.` : "";
}
