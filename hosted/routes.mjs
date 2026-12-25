// Fetch adapter for the V6 route modules. The outer Worker owns transport
// security, origin checks, static files and the browser cookie boundary.
import { Buffer } from "node:buffer";
import { authRoutes, session, enabled } from "../market/auth.mjs";
import { assistRoutes } from "../market/assist.mjs";
import { formRoutes } from "../market/forms.mjs";
import { postRoutes } from "../market/posts.mjs";
import { guestRoutes } from "../market/guest.mjs";
import { publicRoutes } from "../market/public.mjs";
import { opsRoutes } from "../market/ops.mjs";
import { crmRoutes } from "../market/crm.mjs";
import { business } from "../market/business.mjs";
import { extras } from "../market/extras.mjs";
import { layout, heading, link, loadIcons } from "../market/ui.mjs";
import { hash, gate, need, edge, cookie, origin } from "../market/core.mjs";
import { drain } from "../market/services.mjs";
import { processPhoto } from "./photo.mjs";

function fields(params) {
  const out = Object.create(null);
  for (const [key, value] of params) {
    if (typeof value !== "string") continue;
    if (key in out) out[key] = [out[key], value].flat();
    else out[key] = value;
  }
  return out;
}
export function createHandler(icons) {
  if (icons) loadIcons(icons);
  const routes = [];
  const add =
    (method) =>
    (paths, ...handlers) => {
      for (const pattern of [paths].flat())
        routes.push({ method, parts: pattern.split("/"), handlers });
    };
  const app = { get: add("GET"), post: add("POST") };
  // The gateway and database enforce cross-instance rate limits.
  authRoutes(app, (r, s, next) => next());
  for (const install of [
    guestRoutes,
    assistRoutes,
    formRoutes,
    crmRoutes,
    opsRoutes,
    publicRoutes,
    business,
    extras,
  ])
    install(app);
  postRoutes(app, (r, s, next) => next(), processPhoto);
  return async function handle(request) {
    const path = request.headers.get("x-piik-path") || "/";
    const params = new URLSearchParams(
      request.headers.get("x-piik-query") || "",
    );
    const method = request.headers.get("x-piik-method");
    const r = {
      path,
      query: fields(params),
      params: {},
      body: {},
      headers: { cookie: request.headers.get("x-piik-session") || "" },
      ip: request.headers.get("x-piik-client"),
      active: [],
      community: [],
    };
    let result;
    const meta = { status: 200, type: "html" };
    const s = {
      cookie(name, value) {
        if (name === cookie) meta.cookie = value;
      },
      clearCookie(name) {
        if (name === cookie) meta.cookie = "";
      },
      attachment(file) {
        meta.file = file;
        return s;
      },
      type(type) {
        meta.type = type;
        return s;
      },
      redirect(status, to) {
        result = { ...meta, status, to };
      },
      send(body) {
        result = {
          ...meta,
          body: Buffer.isBuffer(body) ? body.toString("base64") : String(body),
        };
      },
      json(obj) {
        meta.type = "json";
        s.send(JSON.stringify(obj));
      },
    };
    try {
      const pieces = path.split("/");
      const handlers = routes
        .filter(
          (a) =>
            a.method === method &&
            a.parts.length === pieces.length &&
            a.parts.every((p, i) => {
              if (p.startsWith(":")) {
                r.params[p.slice(1)] = pieces[i];
                return !!pieces[i];
              }
              return p === pieces[i];
            }),
        )
        .flatMap((a) => a.handlers);
      need(handlers.length && path !== "/pdf.js", "Page unavailable.", 404);
      if (method === "POST") {
        need(
          enabled && request.headers.get("x-piik-origin") === origin,
          "Submissions are closed.",
          403,
        );
        const [allow] = await gate(
          (q) => q`select throttle(${hash("write:" + r.ip)},45,60) ok`,
        );
        need(allow.ok, "Too many requests.", 429);
        if (path === "/photo") {
          const form = await request.formData(),
            file = form.get("image");
          need(file && file.size <= 350000, "Choose a smaller file.", 413);
          r.file = {
            buffer: Buffer.from(await file.arrayBuffer()),
            mimetype: file.type,
          };
          r.body = fields(form);
        } else {
          const form = new URLSearchParams(await request.text());
          need(form.size <= 85, "Check form fields.", 400);
          r.body = fields(form);
        }
      }
      // A staging alias must stay in draft mode after the apex launches.
      if (!edge || request.headers.get("x-piik-origin") === origin)
        await session(r, s, () => {});
      if (edge && !enabled) {
        // Check the scoped database connection without opening closed markets.
        await gate((q) => q`select code from markets limit 1`);
      }
      for (const handler of handlers) {
        let next = false;
        await handler(r, s, () => {
          next = true;
        });
        if (!next) break;
      }
      need(result, "Service unavailable.", 503);
      if (edge && enabled && method === "POST")
        EdgeRuntime.waitUntil(drain().catch(() => {}));
      return result;
    } catch (error) {
      if (error.status === 401 && method === "GET")
        return { status: 303, to: "/signin" };
      const invalid = error.name === "ZodError" || error.code === "23505";
      const status = error.safe ? error.status : invalid ? 400 : 503;
      const msg = error.safe
        ? error.message
        : invalid
          ? "Check the details or sign in to your existing account."
          : "Service temporarily unavailable.";
      return {
        status,
        type: "html",
        body: layout(r, "Unable to continue", [
          heading(msg),
          link("/", "Home"),
        ]),
      };
    }
  };
}
