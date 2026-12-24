// Types for skittle-scope.mjs, which src/sim/engine/contract.test.ts reads (the type check covers src/ and what it imports).
export const ROOT: string;
export function liftedFrom(source: string): string[];
export function makeScope(lifted: string[]): (selector: string) => string;
