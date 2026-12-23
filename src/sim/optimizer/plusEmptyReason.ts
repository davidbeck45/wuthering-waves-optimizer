// Wuthering Tools+: the reasons a run ends without rows that only Tools+ gives (calculator/optimizer.ts). Since
// #784 both optimizer screens read a reason as `optimizer.empty.<reason>` from Ryan's language files, which do not
// have these: the player read "optimizer.empty.worker-failed". They stay plus's own English, in every language.
import { OPTIMIZER_EMPTY_REASON_MESSAGES, type OptimizerEmptyReason } from "../../calculator/optimizer";

const PLUS: readonly OptimizerEmptyReason[] = ["no-target", "no-main-echo", "main-echo-worn", "main-echo-ignored", "build-switched", "worker-failed"];

export const plusEmptyReason = (reason: OptimizerEmptyReason): string | null => (PLUS.includes(reason) ? OPTIMIZER_EMPTY_REASON_MESSAGES[reason] : null);
