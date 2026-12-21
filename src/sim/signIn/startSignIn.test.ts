import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetAuthState, useAuth } from "../../composables/useAuth";
import { SIGN_IN_WINDOW_FLAG, signInEnabled, startSignIn } from "./startSignIn";

describe("Ryan's sign-in on Tools+", () => {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify({ configured: true, loggedIn: false }), {
    headers: { "content-type": "application/json" },
  }));

  beforeEach(() => {
    resetAuthState();
    fetchMock.mockClear();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    resetAuthState();
  });

  it("is off unless the build or the page says otherwise", () => {
    expect(signInEnabled(undefined, {})).toBe(false);
    expect(signInEnabled("", {})).toBe(false);
    expect(signInEnabled("0", {})).toBe(false);
    expect(signInEnabled("1", {})).toBe(true);
    expect(signInEnabled(undefined, { [SIGN_IN_WINDOW_FLAG]: true })).toBe(true);
  });

  it("off: settled as not set up, and the /login page's own load() asks nothing either", async () => {
    startSignIn(false);
    const auth = useAuth();
    expect(auth.status.value).toBe("ready");
    expect(auth.configured.value).toBe(false);
    expect(auth.isLoggedIn.value).toBe(false);
    await auth.load();
    expect(auth.status.value).toBe("ready");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("on: one request to the session endpoint, as Ryan wrote it", async () => {
    startSignIn(true);
    const auth = useAuth();
    await auth.load();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0 as never]).toBe("/api/auth/session");
    expect(auth.configured.value).toBe(true);
  });
});
