// @vitest-environment node
// Wuthering Tools+: a file that is gone is "not found" today, not for a year (api/gone.ts, vercel.json).
import type { IncomingMessage, ServerResponse } from "node:http";
import { describe, expect, it } from "vitest";
import handler from "../../api/gone";
import config from "../../vercel.json";

/** the first rewrite an address meets, as Vercel reads the list: only when no file has that path */
const rewriteOf = (path: string): string | undefined => config.rewrites.find((r) => new RegExp(`^${r.source}$`).test(path))?.destination;

describe("a file under /assets/ that is not there", () => {
  it("is answered 404, and no browser may keep the answer", () => {
    const headers: Record<string, string> = {};
    let body = "";
    const res = { statusCode: 200, setHeader: (k: string, v: string) => void (headers[k.toLowerCase()] = v), end: (text: string) => void (body = text) };
    handler({} as IncomingMessage, res as unknown as ServerResponse);
    expect(res.statusCode).toBe(404);
    expect(headers["cache-control"]).toBe("no-store");
    expect(body).toBe("Not found");
  });
  it("is what the function is asked for, and nothing else is", () => {
    expect(rewriteOf("/assets/TeamsView-Ab12cd34.js")).toBe("/api/gone");
    expect(rewriteOf("/assets/index-Ab12cd34.css")).toBe("/api/gone");
    expect(rewriteOf("/assets/init.js")).toBe("https://cloud.umami.is/script.js");
    expect(rewriteOf("/api/photos-album")).toBe("/api/$1");
    for (const page of ["/", "/teams", "/convene"]) expect(rewriteOf(page)).toBe("/");
  });
});
