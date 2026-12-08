// Wuthering Tools+ — the game-data feed's shared layer: the client (two hosts, timeouts, the feed's own error body),
// the cache (stale-while-revalidate, what is kept and what is dropped), the season lists and their release guard, and
// the text / image helpers. Every answer here is one the feed really gave on 2026-12-07 (__fixtures__), or a broken
// form of one. No test reaches the network.
import { describe, expect, it, vi } from "vitest";
import { defineComponent, h, nextTick, ref } from "vue";
import { mount } from "@vue/test-utils";
import { GAME_DATA_HOSTS, GAME_DATA_MESSAGES, GameDataError, feedError, gameGet } from "./client";
import { DAY_MS, GAME_DATA_MAX_CHARS, GAME_DATA_PREFIX, clearGameData, gameDataKey, loadGameResource, readHeld, writeHeld, type GameDataStorage, type GameResource } from "./cache";
import {
  GATEWAY_CYCLES,
  MATRIX_PHASES,
  TOA_SEASONS,
  WASTES_SEASONS,
  currentWindow,
  hasBegun,
  nextWindow,
  serverMs,
  startedWindows,
  type SeasonWindow,
} from "./seasons";
import { assetUrl, plainText } from "./text";
import { useGameResource } from "./useGameResource";
import toaList from "./__fixtures__/toaSeasons.json";
import wastesList from "./__fixtures__/wastesSeasons.json";
import gatewayList from "./__fixtures__/gatewayCycles.json";
import matrixList from "./__fixtures__/matrixPhases.json";
import notFound from "./__fixtures__/notFound.json";

/* ------------------------------------------------------------------------------------------- doubles */

const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** A fetch that answers by URL and writes down what it was asked. */
function fakeFetch(answer: (url: string, init?: RequestInit) => Response | Promise<Response>) {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const impl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    calls.push({ url, init });
    return answer(url, init);
  }) as typeof fetch;
  return { impl, calls };
}

/** localStorage as a Map; `full` makes every write throw (a full or private store). */
function fakeStorage(seed: Record<string, string> = {}) {
  const map = new Map<string, string>(Object.entries(seed));
  const storage: GameDataStorage & { map: Map<string, string>; full: boolean } = {
    map,
    full: false,
    getItem: (k) => map.get(k) ?? null,
    setItem(k, v) {
      if (storage.full) throw new Error("QuotaExceededError");
      map.set(k, v);
    },
    removeItem: (k) => void map.delete(k),
    key: (i) => [...map.keys()][i] ?? null,
    get length() {
      return map.size;
    },
  };
  return storage;
}

/** A never-answering fetch that still honours its abort signal, as the browser's does. */
const hang = (_url: string, init?: RequestInit): Promise<Response> =>
  new Promise((_, reject) => init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError"))));

const V2 = GAME_DATA_HOSTS[0]!;
const OLD = GAME_DATA_HOSTS[1]!;

/* -------------------------------------------------------------------------------------------- client */

describe("gameGet", () => {
  it("asks the current host for <host>/en/<path>, with no cookies and no header of its own", async () => {
    const f = fakeFetch(() => json({ ok: 1 }));
    await expect(gameGet("toa/43", { fetchImpl: f.impl })).resolves.toEqual({ ok: 1 });
    expect(f.calls).toHaveLength(1);
    expect(f.calls[0]!.url).toBe(`${V2}/en/toa/43`);
    expect(f.calls[0]!.init?.credentials).toBe("omit");
    expect(f.calls[0]!.init?.headers).toBeUndefined();
    expect(f.calls[0]!.init?.method).toBeUndefined();
  });

  it("asks the older host when the current one fails: a network error, a 5xx, an outage page", async () => {
    for (const first of [() => Promise.reject(new TypeError("Failed to fetch")), () => json({ oops: 1 }, 503), () => new Response("<html>522</html>", { status: 522 })]) {
      const f = fakeFetch((url) => (url.startsWith(V2) ? first() : json([1, 2])));
      await expect(gameGet("whiwa", { fetchImpl: f.impl })).resolves.toEqual([1, 2]);
      expect(f.calls.map((c) => c.url)).toEqual([`${V2}/en/whiwa`, `${OLD}/en/whiwa`]);
    }
  });

  it("gives a slow host its time, then asks the next", async () => {
    const f = fakeFetch((url, init) => (url.startsWith(V2) ? hang(url, init) : json({ late: false })));
    await expect(gameGet("toa", { fetchImpl: f.impl, timeoutMs: 20 })).resolves.toEqual({ late: false });
    expect(f.calls).toHaveLength(2);
  });

  it("is offline when no host answers in time", async () => {
    const f = fakeFetch(hang);
    await expect(gameGet("toa", { fetchImpl: f.impl, timeoutMs: 10 })).rejects.toMatchObject({ reason: "offline" });
    expect(f.calls).toHaveLength(2);
  });

  it("reads the feed's own error body as a failure, whatever the HTTP status", async () => {
    expect(feedError(notFound)).toEqual({ status: 404, message: "New content data not found" });
    expect(feedError({ seasons: [] })).toBeNull();
    expect(feedError([{ error: true }])).toBeNull();
    // both hosts say it does not exist
    const gone = fakeFetch(() => json(notFound, 404));
    await expect(gameGet("new", { fetchImpl: gone.impl })).rejects.toMatchObject({ reason: "missing" });
    expect(gone.calls).toHaveLength(2);
    // an error body under a 200 is still an error
    const lying = fakeFetch(() => json({ error: true, statusCode: 500, message: "boom" }));
    await expect(gameGet("toa", { fetchImpl: lying.impl })).rejects.toMatchObject({ reason: "offline" });
  });

  it("reports the most specific thing any host said", async () => {
    const f = fakeFetch((url) => (url.startsWith(V2) ? json(notFound, 404) : Promise.reject(new TypeError("down"))));
    await expect(gameGet("toa/99", { fetchImpl: f.impl })).rejects.toMatchObject({ reason: "missing" });
    const g = fakeFetch((url) => (url.startsWith(V2) ? new Response("not json", { status: 200 }) : Promise.reject(new TypeError("down"))));
    await expect(gameGet("toa", { fetchImpl: g.impl })).rejects.toMatchObject({ reason: "malformed" });
  });

  it("stops at the caller's abort and asks no further host", async () => {
    const ctrl = new AbortController();
    const f = fakeFetch((url, init) => {
      queueMicrotask(() => ctrl.abort());
      return hang(url, init);
    });
    await expect(gameGet("toa", { fetchImpl: f.impl, signal: ctrl.signal })).rejects.toMatchObject({ reason: "aborted" });
    expect(f.calls).toHaveLength(1);
    const before = fakeFetch(() => json(1));
    await expect(gameGet("toa", { fetchImpl: before.impl, signal: ctrl.signal })).rejects.toMatchObject({ reason: "aborted" });
    expect(before.calls).toHaveLength(0);
  });

  it("takes a route and an id, nothing that could reach another address", async () => {
    const f = fakeFetch(() => json(1));
    for (const bad of ["", "toa?x=1", "../secrets", "toa/43/../../x", "https://example.com/x", "toa//43", "toa/43#frag", "a/b/c/d", "toa/4 3", "TOA"]) {
      await expect(gameGet(bad, { fetchImpl: f.impl })).rejects.toMatchObject({ reason: "malformed" });
    }
    expect(f.calls).toHaveLength(0);
    await expect(gameGet("/fotg/buffpool/", { fetchImpl: f.impl })).resolves.toBe(1);
    expect(f.calls[0]!.url).toBe(`${V2}/en/fotg/buffpool`);
  });

  it("never reaches the network from a unit test that passed no fetch", async () => {
    const real = vi.spyOn(globalThis, "fetch");
    await expect(gameGet("toa")).rejects.toMatchObject({ reason: "offline" });
    expect(real).not.toHaveBeenCalled();
    real.mockRestore();
  });

  it("has a message for every failure, none naming the feed's site", () => {
    for (const m of Object.values(GAME_DATA_MESSAGES)) expect(m).not.toMatch(/encore|datamine/i);
    expect(new GameDataError("missing", "x").name).toBe("GameDataError");
  });
});

/* --------------------------------------------------------------------------------------------- cache */

const NOW = Date.UTC(2026, 11, 7, 12);

describe("the cache", () => {
  it("fetches once, stores the decoded form, and serves it without the network inside the TTL", async () => {
    const storage = fakeStorage();
    const f = fakeFetch(() => json(toaList));
    const first = loadGameResource(TOA_SEASONS, { fetchImpl: f.impl, storage, now: NOW });
    expect(first.held).toMatchObject({ data: null, source: "none", stale: true });
    const got = await first.refreshed!;
    expect(got).toMatchObject({ source: "network", stale: false, error: null, fetchedAt: NOW });
    expect(got.data!.map((s) => s.id)).toEqual([39, 40, 41, 42, 43]);
    // what is stored is the small decoded form, not the feed's answer: no "current" flag, no "finish"
    const stored = storage.map.get(gameDataKey("toa:seasons"))!;
    expect(stored).not.toContain("current");
    expect(stored).not.toContain("finish");
    expect(JSON.parse(stored)).toMatchObject({ v: 1, fetchedAt: NOW });

    const second = loadGameResource(TOA_SEASONS, { fetchImpl: f.impl, storage, now: NOW + DAY_MS - 1 });
    expect(second.refreshed).toBeNull();
    expect(second.held).toMatchObject({ source: "cache", stale: false });
    expect(second.held.data).toEqual(got.data);
    expect(f.calls).toHaveLength(1);

    const third = loadGameResource(TOA_SEASONS, { fetchImpl: f.impl, storage, now: NOW + DAY_MS + 1 });
    expect(third.held).toMatchObject({ source: "cache", stale: true });
    expect(third.refreshed).not.toBeNull();
    await third.refreshed;
    expect(f.calls).toHaveLength(2);
  });

  it("keeps the held copy, marked stale with a message, when the feed can't be read", async () => {
    const storage = fakeStorage();
    await loadGameResource(TOA_SEASONS, { fetchImpl: fakeFetch(() => json(toaList)).impl, storage, now: NOW }).refreshed;
    const down = fakeFetch(() => Promise.reject(new TypeError("offline")));
    const later = loadGameResource(TOA_SEASONS, { fetchImpl: down.impl, storage, now: NOW + 3 * DAY_MS });
    const got = await later.refreshed!;
    expect(got).toMatchObject({ source: "cache", stale: true, error: GAME_DATA_MESSAGES.offline, fetchedAt: NOW });
    expect(got.data!.at(-1)!.id).toBe(43);
    // and with nothing held: no data, the message
    const empty = await loadGameResource(TOA_SEASONS, { fetchImpl: down.impl, storage: fakeStorage(), now: NOW }).refreshed!;
    expect(empty).toMatchObject({ data: null, source: "none", error: GAME_DATA_MESSAGES.offline });
  });

  it("does not store or show an answer its decoder refuses", async () => {
    const storage = fakeStorage();
    for (const body of [{ seasons: "soon" }, { seasons: [] }, [], "x", null, { seasons: [{ id: "43", start: "2026-12-07", finish: "2027-01-04" }] }]) {
      const got = await loadGameResource(TOA_SEASONS, { fetchImpl: fakeFetch(() => json(body)).impl, storage, now: NOW }).refreshed!;
      expect(got).toMatchObject({ data: null, error: GAME_DATA_MESSAGES.malformed });
    }
    expect(storage.map.size).toBe(0);
    // a decoder that throws is a refusal too
    const thrower: GameResource<number> = { name: "t:throws", path: "toa", ttlMs: 1, decode: () => { throw new Error("no"); }, revive: () => null };
    const got = await loadGameResource(thrower, { fetchImpl: fakeFetch(() => json(1)).impl, storage, now: NOW }).refreshed!;
    expect(got.error).toBe(GAME_DATA_MESSAGES.malformed);
  });

  it("still serves the visit when the storage is full, missing or throws on read", async () => {
    const full = fakeStorage();
    full.full = true;
    const got = await loadGameResource(TOA_SEASONS, { fetchImpl: fakeFetch(() => json(toaList)).impl, storage: full, now: NOW }).refreshed!;
    expect(got.data).toHaveLength(5);
    expect(full.map.size).toBe(0);
    const none = await loadGameResource(TOA_SEASONS, { fetchImpl: fakeFetch(() => json(toaList)).impl, storage: null, now: NOW }).refreshed!;
    expect(none.data).toHaveLength(5);
    const broken: GameDataStorage = { getItem: () => { throw new Error("SecurityError"); }, setItem: () => { throw new Error("SecurityError"); } };
    expect(readHeld(TOA_SEASONS, { storage: broken, now: NOW })).toMatchObject({ data: null, source: "none" });
    expect(writeHeld(TOA_SEASONS, [], NOW, broken)).toBe(false);
  });

  it("drops a stored entry that is not what it wrote", () => {
    const key = gameDataKey("toa:seasons");
    const good = { v: 1, fetchedAt: NOW, data: [{ id: 43, name: "Season 43", start: "2026-12-07", end: "2027-01-04" }] };
    expect(readHeld(TOA_SEASONS, { storage: fakeStorage({ [key]: JSON.stringify(good) }), now: NOW }).data).toHaveLength(1);
    const bad = [
      "{not json",
      JSON.stringify({ ...good, v: 2 }),
      JSON.stringify({ ...good, fetchedAt: "yesterday" }),
      JSON.stringify({ ...good, data: [{ id: 43, name: "S", start: "2026-12-07", end: "2026-12-07" }] }),
      JSON.stringify({ ...good, data: [{ id: 43, name: "S", start: "soon", end: "2027-01-04" }] }),
      JSON.stringify({ ...good, data: { seasons: [] } }),
      JSON.stringify({ ...good, data: [] }),
      "null",
    ];
    for (const raw of bad) expect(readHeld(TOA_SEASONS, { storage: fakeStorage({ [key]: raw }), now: NOW })).toMatchObject({ data: null, source: "none" });
  });

  it("does not trust an entry dated after now by more than a day (a clock set back)", () => {
    const key = gameDataKey("toa:seasons");
    const entry = (fetchedAt: number) => JSON.stringify({ v: 1, fetchedAt, data: [{ id: 43, name: "Season 43", start: "2026-12-07", end: "2027-01-04" }] });
    expect(readHeld(TOA_SEASONS, { storage: fakeStorage({ [key]: entry(NOW + 3_600_000) }), now: NOW }).stale).toBe(false);
    expect(readHeld(TOA_SEASONS, { storage: fakeStorage({ [key]: entry(NOW + 30 * DAY_MS) }), now: NOW }).stale).toBe(true);
  });

  it("does not store an entry over the size cap, and keeps only a family's newest entries", () => {
    const storage = fakeStorage();
    const big: GameResource<string> = { name: "t:big", path: "toa", ttlMs: DAY_MS, decode: () => null, revive: (s) => (typeof s === "string" ? s : null) };
    expect(writeHeld(big, "x".repeat(GAME_DATA_MAX_CHARS), NOW, storage)).toBe(false);
    expect(storage.map.size).toBe(0);

    const season = (n: number): GameResource<number> => ({ name: `t:${n}`, path: `toa/${n}`, ttlMs: DAY_MS, family: "t", keep: 2, decode: () => n, revive: (s) => (typeof s === "number" ? s : null) });
    storage.setItem("wtplus:endgame:check", "mine");
    storage.setItem(gameDataKey("other:1"), JSON.stringify({ v: 1, fetchedAt: 1, family: "other", data: 1 }));
    expect(writeHeld(season(41), 41, NOW, storage)).toBe(true);
    expect(writeHeld(season(42), 42, NOW + 1, storage)).toBe(true);
    expect(writeHeld(season(43), 43, NOW + 2, storage)).toBe(true);
    expect([...storage.map.keys()].sort()).toEqual(["wtplus:endgame:check", gameDataKey("other:1"), gameDataKey("t:42"), gameDataKey("t:43")].sort());
    // writing an old one again keeps it (it is the newest write) and drops the oldest other
    expect(writeHeld(season(41), 41, NOW + 3, storage)).toBe(true);
    expect(storage.map.has(gameDataKey("t:42"))).toBe(false);
    expect(storage.map.has(gameDataKey("t:43"))).toBe(true);
  });

  it("shares one request between two readers of the same resource", async () => {
    let release!: (r: Response) => void;
    const f = fakeFetch(() => new Promise<Response>((resolve) => (release = resolve)));
    const storage = fakeStorage();
    const a = loadGameResource(WASTES_SEASONS, { fetchImpl: f.impl, storage, now: NOW });
    const b = loadGameResource(WASTES_SEASONS, { fetchImpl: f.impl, storage, now: NOW });
    await Promise.resolve();
    expect(f.calls).toHaveLength(1);
    release(json(wastesList));
    const [ra, rb] = await Promise.all([a.refreshed!, b.refreshed!]);
    expect(ra.data).toEqual(rb.data);
    // the next stale read asks again: nothing is held for ever
    await loadGameResource(WASTES_SEASONS, { fetchImpl: fakeFetch(() => json(wastesList)).impl, storage, now: NOW, force: true }).refreshed;
  });

  it("clears its own entries and nothing else", () => {
    const storage = fakeStorage({ "wtplus:endgame:check": "mine", [gameDataKey("toa:seasons")]: "x", [gameDataKey("toa:43")]: "y" });
    expect(clearGameData(storage)).toBe(2);
    expect([...storage.map.keys()]).toEqual(["wtplus:endgame:check"]);
    expect(() => gameDataKey("bad name")).toThrow();
    expect(gameDataKey("toa:43").startsWith(GAME_DATA_PREFIX)).toBe(true);
  });
});

/* ------------------------------------------------------------------------------------------ seasons */

describe("the season lists", () => {
  const toa = TOA_SEASONS.decode(toaList)!;
  const wastes = WASTES_SEASONS.decode(wastesList)!;
  const gateway = GATEWAY_CYCLES.decode(gatewayList)!;
  const matrix = MATRIX_PHASES.decode(matrixList)!;

  it("reads the feed's four lists", () => {
    expect(toa.at(-1)).toEqual({ id: 43, name: "Season 43", start: "2026-12-07", end: "2027-01-04" });
    expect(toa.at(-2)).toEqual({ id: 42, name: "Season 42", start: "2026-11-09", end: "2026-12-07" });
    expect(wastes.at(-1)).toEqual({ id: 25, name: "Season 25", start: "2026-12-21", end: "2027-01-18" });
    expect(wastes.at(-2)).toMatchObject({ id: 24, start: "2026-11-23", end: "2026-12-21" });
    expect(gateway.at(-1)).toEqual({ id: 3806, name: "", start: "2026-12-21", end: "2026-12-28" });
    expect(matrix).toHaveLength(9);
    expect(matrix.at(-1)).toEqual({ id: 9, name: "S2 Phase 4", cycleId: 2, cycle: "Adversity Vanguard", endVersion: "3.8", modes: ["Stability Accords", "Singularity Expansion"] });
    expect(matrix[0]).toMatchObject({ id: 1, name: "Cycle 1", cycleId: 0, cycle: "", endVersion: "" });
  });

  it("gives back what it stores", () => {
    for (const [res, data] of [[TOA_SEASONS, toa], [WASTES_SEASONS, wastes], [GATEWAY_CYCLES, gateway]] as const) expect(res.revive(JSON.parse(JSON.stringify(data)))).toEqual(data);
    expect(MATRIX_PHASES.revive(JSON.parse(JSON.stringify(matrix)))).toEqual(matrix);
    expect(MATRIX_PHASES.revive([{ id: 9, name: "S2 Phase 4" }])).toBeNull();
    expect(MATRIX_PHASES.revive([])).toBeNull();
  });

  it("leaves out rows that are no window and refuses a list with none", () => {
    const mixed = { seasons: [null, 7, { id: 0, start: "2026-12-07", finish: "2027-01-04" }, { id: 44, start: "2027-01-04", finish: "2027-02-01", name: 12 }, { id: 44, start: "2027-02-01", finish: "2027-03-01" }, { id: 45, start: "2027-13-40", finish: "2027-14-01" }, { id: 46, start: "2027-03-01", finish: "2027-02-01" }] };
    expect(TOA_SEASONS.decode(mixed)).toEqual([{ id: 44, name: "", start: "2027-01-04", end: "2027-02-01" }]);
    expect(TOA_SEASONS.decode({ seasons: [{ id: 1 }] })).toBeNull();
    expect(WASTES_SEASONS.decode({ seasons: toaList.seasons })).toBeNull();
    expect(MATRIX_PHASES.decode([{ Season: 1 }, { Name: "x" }])).toBeNull();
    // a name longer than a label is cut, never trusted as is
    expect(TOA_SEASONS.decode({ seasons: [{ id: 50, name: "x".repeat(500), start: "2027-06-01", finish: "2027-06-29" }] })![0]!.name).toHaveLength(80);
  });

  it("keeps a bounded list: the newest seasons, whatever the feed's history", () => {
    const long = { seasons: Array.from({ length: 60 }, (_, i) => ({ id: i + 1, name: `Season ${i + 1}`, start: `20${String(20 + Math.floor(i / 12)).padStart(2, "0")}-${String((i % 12) + 1).padStart(2, "0")}-01`, finish: `20${String(20 + Math.floor(i / 12)).padStart(2, "0")}-${String((i % 12) + 1).padStart(2, "0")}-28` })) };
    const got = TOA_SEASONS.decode(long)!;
    expect(got).toHaveLength(8);
    expect(got.at(-1)!.id).toBe(60);
  });

  it("releases a season at the reset hour of its start date on the player's server clock", () => {
    // Asia (UTC+8): Season 43 begins 2026-12-07 04:00 server time = 2026-12-06 20:00 UTC
    const asiaStart = serverMs("2026-12-07", 4, 8);
    expect(asiaStart).toBe(Date.UTC(2026, 11, 6, 20));
    expect(currentWindow(toa, asiaStart - 1, 8)!.id).toBe(42);
    expect(currentWindow(toa, asiaStart, 8)!.id).toBe(43);
    // America (UTC−5): the same season begins 13 hours later; in between it is 42 there and 43 in Asia
    const usStart = serverMs("2026-12-07", 4, -5);
    expect(usStart - asiaStart).toBe(13 * 3_600_000);
    expect(currentWindow(toa, asiaStart + 3_600_000, -5)!.id).toBe(42);
    expect(currentWindow(toa, usStart, -5)!.id).toBe(43);
    expect(startedWindows(toa, usStart - 1, -5).map((s) => s.id)).toEqual([39, 40, 41, 42]);
    expect(hasBegun(toa.at(-1)!, usStart - 1, -5)).toBe(false);
    expect(hasBegun(toa.at(-1)!, usStart, -5)).toBe(true);
  });

  it("ignores the feed's own current flag", () => {
    // on 2026-12-07 the feed still flagged Season 42 (Tower) and the week of 11-09 (Gateway) as current
    expect((toaList.seasons.find((s) => s.current) as { id: number }).id).toBe(42);
    expect(currentWindow(toa, Date.UTC(2026, 11, 7, 12), 8)!.id).toBe(43);
    expect((gatewayList.find((s) => s.current) as { Id: number }).Id).toBe(3706);
    expect(currentWindow(gateway, Date.UTC(2026, 11, 7, 12), 8)!.id).toBe(3804);
  });

  it("names the next window for a countdown, and nothing past the list's end", () => {
    const at = Date.UTC(2026, 11, 7, 12);
    expect(nextWindow(wastes, at, 8)!.id).toBe(25);
    expect(currentWindow(wastes, at, 8)!.id).toBe(24);
    expect(nextWindow(toa, at, 8)).toBeNull();
    const after: SeasonWindow[] = toa;
    expect(currentWindow(after, Date.UTC(2027, 1, 1), 8)).toBeNull();
    expect(startedWindows(after, Date.UTC(2027, 1, 1), 8).at(-1)!.id).toBe(43);
    expect(currentWindow([], at, 8)).toBeNull();
  });
});

/* --------------------------------------------------------------------------------------------- text */

describe("text and images from the feed", () => {
  it("turns the game's marked-up strings into plain text", () => {
    expect(plainText('Enemy <span style="color:#f0744e">Aero RES</span> decreases by 10%')).toBe("Enemy Aero RES decreases by 10%");
    expect(plainText("Crit. DMG is increased by 25%.<br>When a Resonator triggers Unison Response…")).toBe("Crit. DMG is increased by 25%. When a Resonator triggers Unison Response…");
    expect(plainText("a<br/>b<BR >c", "\n")).toBe("a\nb\nc");
    expect(plainText("<size=40>Big</size> &amp; <color=#fff>bright</color>&nbsp;&lt;3 &#39;ok&#39; &#x41;")).toBe("Big & bright <3 'ok' A");
    expect(plainText("  two   spaces \n and a line  ")).toBe("two spaces and a line");
    expect(plainText(null)).toBe("");
    expect(plainText(12)).toBe("");
  });

  it("takes every tag out, one hidden inside another too", () => {
    expect(plainText('<img src=x onerror="alert(1)">')).toBe("");
    expect(plainText("<script>alert(1)</script>")).toBe("alert(1)");
    expect(plainText('<a href="javascript:alert(1)">x</a>')).toBe("x");
    expect(plainText("<scr<script>ipt>alert(1)</scr</script>ipt>")).toBe("alert(1)");
    expect(plainText("<<b>i>mg src=x onerror=alert(1)>")).toBe("mg src=x onerror=alert(1)>");
    // an entity that spells a tag comes out as those characters: text, which a page binds with {{ }} — it is never
    // handed to v-html, so it is never parsed
    const spelled = plainText("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(spelled).toBe("<script>alert(1)</script>");
    const el = document.createElement("div");
    el.textContent = spelled;
    expect(el.children).toHaveLength(0);
    expect(plainText("&#0;&#8;&#xD800;&bogus;")).toBe("&#0;&#8;&#xD800;&bogus;");
  });

  it("lets through only the feed's own images", () => {
    const ok = "https://api-v2.encore.moe/resource/Data/Game/Aki/UI/UIResources/Common/Image/IconMonsterHead/T_IconMonsterHead_326_UI.webp";
    expect(assetUrl(ok)).toBe(ok);
    expect(assetUrl("https://api.encore.moe/resource/Data/x.webp")).toBe("https://api.encore.moe/resource/Data/x.webp");
    expect(assetUrl("https://s3-storage-api.encore.moe/resource/Data/x.webp")).toBe("https://s3-storage-api.encore.moe/resource/Data/x.webp");
    for (const bad of [
      "http://api-v2.encore.moe/resource/x.webp",
      "https://evil.example/resource/x.webp",
      "https://api-v2.encore.moe.evil.example/resource/x.webp",
      "https://user:pw@api-v2.encore.moe/resource/x.webp",
      "https://api-v2.encore.moe:8443/resource/x.webp",
      "https://api-v2.encore.moe/api/en/toa",
      "javascript:alert(1)",
      "data:image/png;base64,AAAA",
      "/resource/x.webp",
      "",
      null,
      42,
      `https://api-v2.encore.moe/resource/${"x".repeat(500)}`,
    ])
      expect(assetUrl(bad)).toBeNull();
  });
});

/* ---------------------------------------------------------------------------------- in a component */

describe("useGameResource", () => {
  // a fetch's answer is read over several turns of the event loop: wait for real ones, then for Vue's own
  const flush = async () => {
    for (let i = 0; i < 4; i++) await new Promise((resolve) => setTimeout(resolve, 0));
    await nextTick();
  };

  it("paints what is held, asks the feed when that is stale, and keeps the held copy on a failure", async () => {
    const storage = fakeStorage();
    writeHeld(TOA_SEASONS, TOA_SEASONS.decode(toaList)!.slice(0, 4), Date.now() - 2 * DAY_MS, storage);
    let answer: () => Response | Promise<Response> = () => json(toaList);
    const f = fakeFetch(() => answer());
    let state!: ReturnType<typeof useGameResource<SeasonWindow[]>>;
    const wrapper = mount(
      defineComponent({
        setup() {
          state = useGameResource(TOA_SEASONS, { fetchImpl: f.impl, storage });
          return () => h("div", state.data.value?.map((s) => s.id).join(",") ?? "none");
        },
      }),
    );
    // the held copy first, before any answer
    expect(wrapper.text()).toBe("39,40,41,42");
    expect(state.held.value.stale).toBe(true);
    await flush();
    expect(wrapper.text()).toBe("39,40,41,42,43");
    expect(state.held.value).toMatchObject({ source: "network", stale: false, error: null });
    expect(state.loading.value).toBe(false);
    expect(f.calls).toHaveLength(1);

    answer = () => Promise.reject(new TypeError("offline"));
    await state.refresh(true);
    await flush();
    expect(wrapper.text()).toBe("39,40,41,42,43");
    expect(state.held.value.error).toBe(GAME_DATA_MESSAGES.offline);
    wrapper.unmount();
  });

  it("asks for nothing while its resource is null, and follows it when it changes", async () => {
    const storage = fakeStorage();
    const f = fakeFetch((url) => json(url.endsWith("/whiwa") ? wastesList : toaList));
    const which = ref<"none" | "toa" | "wastes">("none");
    let state!: ReturnType<typeof useGameResource<SeasonWindow[]>>;
    const wrapper = mount(
      defineComponent({
        setup() {
          state = useGameResource(() => (which.value === "toa" ? TOA_SEASONS : which.value === "wastes" ? WASTES_SEASONS : null), { fetchImpl: f.impl, storage });
          return () => h("div", String(state.data.value?.at(-1)?.id ?? "none"));
        },
      }),
    );
    await flush();
    expect(f.calls).toHaveLength(0);
    expect(wrapper.text()).toBe("none");
    which.value = "toa";
    await flush();
    expect(wrapper.text()).toBe("43");
    which.value = "wastes";
    await flush();
    expect(wrapper.text()).toBe("25");
    which.value = "none";
    await flush();
    expect(wrapper.text()).toBe("none");
    expect(f.calls.map((c) => c.url.split("/").pop())).toEqual(["toa", "whiwa"]);
    wrapper.unmount();
  });

  it("does not write a component's state after it is gone, and still fills the cache", async () => {
    const storage = fakeStorage();
    let release!: (r: Response) => void;
    const f = fakeFetch(() => new Promise<Response>((resolve) => (release = resolve)));
    let state!: ReturnType<typeof useGameResource<SeasonWindow[]>>;
    const wrapper = mount(
      defineComponent({
        setup() {
          state = useGameResource(TOA_SEASONS, { fetchImpl: f.impl, storage });
          return () => h("div");
        },
      }),
    );
    await flush();
    expect(state.loading.value).toBe(true);
    wrapper.unmount();
    release(json(toaList));
    await flush();
    expect(state.held.value.data).toBeNull();
    expect(readHeld(TOA_SEASONS, { storage }).data).toHaveLength(5);
  });
});
