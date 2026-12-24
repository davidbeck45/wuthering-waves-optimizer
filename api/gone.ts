// Wuthering Tools+ — Vercel function: the answer for a file under /assets/ this deployment does not have (vercel.json
// sends it here; a file that is there never comes this way).
//
// Everything under /assets/ may be kept for a year, and Vercel says so on its own "not found" too. A tab left open
// across a deploy asks for a file of the build before, and the browser then kept that "not found" for a year: once the
// file is back (a rollback, a reverted commit) it was never asked for again, and that page stayed dead until the cache
// was cleared (measured on 2026-12-24). A function's Cache-Control goes before the one in vercel.json.
import type { IncomingMessage, ServerResponse } from "node:http";

export default function handler(_req: IncomingMessage, res: ServerResponse): void {
  res.statusCode = 404;
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  res.end("Not found");
}
