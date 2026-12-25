import { Buffer } from "node:buffer";
import { hash } from "../market/core.mjs";
import { createHandler } from "./routes.mjs";
import icons from "./icons.mjs";
globalThis.Buffer ??= Buffer;
const handle = createHandler(icons);
Deno.serve(async (request) => {
  if (
    request.method !== "POST" ||
    hash(request.headers.get("x-piik-key") || "") !== "MARKET_DIGEST"
  )
    return new Response(null, { status: 404 });
  try {
    return Response.json(await handle(request), {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch {
    return new Response(null, { status: 503 });
  }
});
