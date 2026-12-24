// A stand-in for `rileyClient().wornOf` in tests with a made-up engine: the player wears what the solver would pick.
import type { MineSolve } from "../rileyRun";

export const wornAsSolved = async (solves: readonly MineSolve[]): Promise<MineSolve[]> => solves.map((s) => (s.best ? { ...s, worn: { ...s.best, off: (s.best.members ?? []).map(() => []) } } : s));
