// Wuthering Tools+: Ryan's private sign-in (ADR 0064) and the assistant behind it (ADR 0065) belong to wutheringtools.com.
// This site has none of their server settings, so asking the server who is signed in, once per page load, would spend a
// function call and a phone's round trip on an answer that is always "nobody".
//
// Off (the default): the sign-in state is settled as "ready, not set up" without a request. `/login` calls load() itself
// and load() returns at once on a settled state, so that page says "Sign-in isn't set up on this site" without one too,
// and every entry that asks for a signed-in member stays hidden.
// On: build with VITE_SIGN_IN=1 (and give the server its settings, docs/src-api.md). Then it is Ryan's one request.
import { useAuth } from "../../composables/useAuth";

/** Set on `window` before the app runs, turns the sign-in on for that page: Ryan's own Cypress specs use it. */
export const SIGN_IN_WINDOW_FLAG = "__wtSignIn";

export function signInEnabled(
  flag: unknown = import.meta.env.VITE_SIGN_IN,
  win: unknown = typeof window === "undefined" ? undefined : window,
): boolean {
  return flag === "1" || (win as Record<string, unknown> | undefined)?.[SIGN_IN_WINDOW_FLAG] === true;
}

export function startSignIn(enabled = signInEnabled()): void {
  const auth = useAuth();
  if (enabled) void auth.load();
  else auth.status.value = "ready";
}
