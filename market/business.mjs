import { access, data, gate, need, uuid, hash, price } from "./core.mjs";
import { url } from "./posts.mjs";
import { review } from "./ops.mjs";
import { lead, inbox, stages } from "./crm.mjs";
import { orgs } from "./forms.mjs";
import {
  h,
  link,
  btn,
  field,
  select,
  form,
  button,
  memo,
  hidden,
  check,
  panel,
  row,
  small,
  workspace,
  grid,
  heading,
  date,
  layout,
  totals,
} from "./ui.mjs";
const id = (x) => hidden("id", x.id);
export function business(app) {
  const route = (path, title, fn, staff = false) =>
    app.get(path, async (r, s) => {
      const u = access(r, true);
      need(!staff || u.staff);
      const content = await data(u, (q) => fn(q, u, r));
      s.send(layout(r, title, [workspace(r), heading(title), content]));
    });
  route("/team", "Agency workspace", async (q, u) => {
    const groups = await q`select * from organisations`;
    const cards = [];
    for (const g of groups) {
      const people = await q`select * from contacts(${g.id})`;
      const own = g.owner === u.id;
      cards.push(
        panel(g.name, [
          ...people.map((person) =>
            row(
              person.display,
              person.uid === g.owner
                ? "Owner"
                : own && [
                    small(
                      "/team",
                      { member: person.uid, org: g.id, remove: "yes" },
                      "Revoke",
                    ),
                    h`<details><summary>Transfer ownership</summary>${form("/team", [hidden("org", g.id), hidden("member", person.uid), field("transfer", "Type TRANSFER to give this person control")], "Transfer")}</details>`,
                  ],
            ),
          ),
          own &&
            form(
              "/team",
              [
                hidden("org", g.id),
                hidden("invite", "yes"),
                field("email", "Recipient email", "", "email", true),
                select("role", "Access", ["member", "manager"]),
              ],
              "Get invitation code",
            ),
          own &&
            h`<details><summary>Close agency</summary>${form("/team", [hidden("org", g.id), field("close", "Type CLOSE to delete this portfolio and CRM")], "Close permanently")}</details>`,
        ]),
      );
    }
    return [
      h`<p>Organisation members share the agency portfolio and CRM. Managers can also delete agency leads. Only owners invite people, revoke access and transfer ownership.</p>`,
      grid(
        [
          ...cards,
          panel(
            "New organisation",
            form(
              "/team",
              [field("name", "Organisation name"), hidden("create", "yes")],
              "Create",
            ),
          ),
          panel(
            "Join an organisation",
            form(
              "/team",
              [field("code", "Invitation code"), hidden("accept", "yes")],
              "Join",
            ),
          ),
        ],
        "two",
      ),
    ];
  });
  route("/crm", "Private CRM", async (q, u, r) => {
    const rows =
      await q`select * from leads where controls(owner,org) order by updated desc limit 300`;
    const tasks =
      await q`select * from work where due is not null and not done order by due limit 50`;
    const stage = r.query.stage || "";
    return [
      row(
        link("/crm.csv", "Download pipeline CSV"),
        link("/account", "Edit response template"),
      ),
      h`<details class="panel"><summary>Add a lead</summary>${form("/manual", [orgs(await q`select * from organisations`), field("label", "Lead name"), field("preference", "Permitted contact method"), field("source", "Source and lawful basis"), check("authority", "I can store these details for up to 90 days.")], "Add lead")}</details>`,
      row(
        link("/crm", "All"),
        ...stages.map((x) =>
          link(
            "/crm?stage=" + encodeURIComponent(x),
            x + " (" + rows.filter((l) => l.stage === x).length + ")",
          ),
        ),
      ),
      rows.length
        ? grid(
            rows
              .filter((l) => !stage || l.stage === stage)
              .map((l) =>
                panel(l.label, [l.stage, link(inbox(l.id), "Open lead →")]),
              ),
          )
        : panel(
            "No leads yet",
            "Enquiries about your properties and services will arrive here.",
          ),
      panel(
        "Upcoming appointments & tasks",
        tasks.length
          ? tasks.map((t) =>
              link(
                inbox(t.lead),
                t.kind +
                  " · " +
                  t.due.toISOString().slice(0, 16) +
                  " UTC · " +
                  t.body,
              ),
            )
          : "There are no outstanding tasks.",
      ),
    ];
  });
  route("/inbox", "Inbox", async (q) => {
    const rows =
      await q`select l.*,(case when customer=me() then last_sender!=me() and (customer_seen is null or customer_seen<updated) else last_sender=customer and (agent_seen is null or agent_seen<updated) end) unread,(select body from messages where lead=l.id order by created desc limit 1) latest from leads l where customer is not null order by updated desc limit 150`;
    return rows.length
      ? grid(
          rows.map((l) =>
            panel(link(inbox(l.id), (l.unread ? "New · " : "") + l.label), [
              h`<p>${l.latest}</p>`,
              date(l.updated),
            ]),
          ),
        )
      : "Your private conversations will appear here.";
  });
  route("/inbox/:id", "Conversation", async (q, u, r) => {
    const l = await lead(q, r.params.id);
    await q`update leads set ${l.agent ? q`agent_seen=now()` : q`customer_seen=now()`} where id=${l.id}`;
    const messages =
      await q`select * from messages where lead=${l.id} order by created desc limit 150`;
    const [pref] = await q`select * from preferences`;
    const notes = l.agent
      ? await q`select * from work where lead=${l.id} order by created desc limit 100`
      : [];
    const people =
      l.org && l.agent ? await q`select * from contacts(${l.org})` : [];
    return h`<div class="columns"><div class="stack">${panel(l.label, [
      l.offer &&
        link("/property/" + l.offer, "Open proposed property · " + l.choice),
      ...messages
        .reverse()
        .map(
          (m) =>
            h`<div class="bubble ${m.owner === u.id ? "mine" : ""}"><small>${m.owner === u.id ? "You" : "Participant"} · ${date(m.created)}</small><p class="preserve">${m.body}</p></div>`,
        ),
      l.customer &&
        form(
          "/reply",
          [
            id(l),
            memo("body", "Reply"),
            pref?.template &&
              h`<button type="button" class="light" data-template="${pref.template}">Insert saved template</button>`,
          ],
          "Send reply",
        ),
      link("/report", "Report a concern"),
    ])}</div>
 ${
   l.agent &&
   h`<aside class="stack">${panel("Pipeline", [l.preference, l.source, l.expires && "Remove by " + date(l.expires), form("/lead", [id(l), select("stage", "Stage", stages, l.stage), people.length > 0 && select("assignee", "Assigned to", { "": "Unassigned", ...Object.fromEntries(people.map((x) => [x.uid, x.display])) }, l.assignee)], "Update lead"), small("/lead", { id: l.id, remove: "yes" }, "Delete record & conversation", "danger")])}
 ${panel("Private notes & calendar", [
   ...notes.map((t) =>
     row(
       t.kind,
       t.body,
       t.due && t.due.toISOString().slice(0, 16) + " UTC",
       t.done
         ? "Completed"
         : t.due && small("/work", { id: l.id, done: t.id }, "Complete"),
     ),
   ),
   form(
     "/work",
     [
       id(l),
       select("kind", "Activity", ["Note", "Task", "Viewing", "Appointment"]),
       memo("body", "Private details", "", 700),
       field(
         "due",
         "Date & time in UTC for tasks and visits",
         "",
         "datetime-local",
       ),
     ],
     "Save activity",
   ),
 ])}</aside>`
 }</div>`;
  });
  route("/offers", "Compare offers", async (q) => {
    const rows =
      await q`select l.id lid,l.choice,p.*,a.title request,a.city target,a.price budget,a.details wants from leads l join posts p on p.id=l.offer join posts a on a.id=l.post where l.customer=me() and live(p) order by (l.choice='Shortlisted') desc,l.updated desc limit 60`;
    if (!rows.length) return btn("/new/request", "Post a request");
    return grid(
      rows.map((p) =>
        panel(link(url(p), p.title), [
          h`<small>For ${p.request} · ${p.choice}</small><b>${price(p.price, p.currency)} · ${p.period}</b><p>${p.city} · ${p.city === p.target ? "Same town" : "Check distance to " + p.target} · ${Number(p.price) <= Number(p.budget) ? "Within budget" : "Above budget"} · ${p.category}</p><p>Area match · ${p.wants.size && p.details.size && p.wants.unit === p.details.unit ? (Number(p.details.size) >= Number(p.wants.size) ? "Meets minimum" : "Below minimum") : "Unknown"}. Confirm availability, access and use directly.</p>`,
          totals(p),
          form(
            "/choice",
            [
              hidden("id", p.lid),
              select(
                "choice",
                "Your decision",
                ["Open", "Shortlisted", "Accepted", "Declined"],
                p.choice,
              ),
            ],
            "Update shortlist",
          ),
          link(inbox(p.lid), "Discuss offer"),
        ]),
      ),
      "two",
    );
  });
  route(
    "/admin",
    "Control centre",
    async (q, u, r) => {
      const filter = r.query.filter || "pending";
      const posts =
        await q`select p.*,(select count(*) from posts d where d.id!=p.id and lower(d.title)=lower(p.title) and city=p.city) duplicates from posts p where status=${filter} order by updated limit 60`;
      const checks =
        await q`select c.* from checks c join posts p on c.post=p.id and c.revision=p.revision where decision='pending' limit 60`;
      const reports =
        await q`select * from reports order by (state='Open') desc,created desc limit 60`;
      const sources =
        await q`select batch,publisher,count(*) n from sources where available group by batch,publisher limit 50`;
      const [stats] =
        await q`select count(*) filter(where kind='listing') native,count(*) filter(where kind='external') external,count(distinct owner) contributors from posts p where live(p)`;
      const [storage] =
        await q`select coalesce(sum(octet_length(data)),0) used,(select cap from entitlements where key='bytes') cap from photos`;
      const jobs = await q`select * from jobs order by created desc limit 4`;
      const log = await q`select * from audit order by created desc limit 20`;
      const [quota] = await q`select * from quota_status()`;
      const [activity] = await q`select * from activity`;
      const suspended = await gate(
        (g) => g`select id from accounts where suspended limit 50`,
      );
      return [
        h`<p class="${Number(quota.mb) >= 300 ? "notice" : ""}">Database · ${quota.mb} MB, new submissions pause at 390 MB · ${quota.accounts_used} accounts · ${quota.posts_today} submissions today</p><p>${stats.native} native listings · ${stats.external} references · ${stats.contributors} contributors · ${activity.leads} enquiries · ${activity.replies} answered · ${activity.stale} expiring</p><p class="${storage.used / storage.cap > 0.8 ? "notice" : ""}">Photos · ${storage.used} of ${storage.cap} bytes · ${jobs.length ? jobs.map((j) => j.name + " " + j.state + " " + date(j.created)).join(" / ") : "No maintenance runs recorded"}</p>`,
        row(
          ...["pending", "published", "removed", "rejected", "expired"].map(
            (x) => link("/admin?filter=" + x, x),
          ),
        ),
        grid(
          posts.map((p) =>
            panel(p.title, [
              p.kind + " · " + p.market + " · " + p.city,
              p.duplicates !== "0" && "Possible duplicate",
              link("/admin/review/" + p.id, "Review current revision"),
            ]),
          ),
        ),
        h`<h2>Private guest requests</h2>`,
        grid(
          (
            await q`select * from private_requests order by received limit 50`
          ).map((item) =>
            panel(item.purpose + " · " + item.market, [
              h`<p>${item.message}</p><p>${item.display_name} · ${item.contact} (unverified)</p><small>Private · expires ${date(item.expires)}</small>`,
              form("/resolve-request", [id(item)], "Resolve and delete"),
            ]),
          ),
        ),
        h`<h2>Reports, appeals & privacy requests</h2>`,
        grid(
          reports.map((x) =>
            panel(x.kind + " · " + x.state, [
              x.detail,
              x.post && link("/admin/review/" + x.post, "Inspect content"),
              form(
                "/moderate",
                [
                  id(x),
                  hidden(
                    "action",
                    x.state === "Open" ? "Resolve report" : "Reopen report",
                  ),
                  field("reason", "Reply and reason"),
                ],
                x.state === "Open" ? "Resolve" : "Reopen",
              ),
            ]),
          ),
        ),
        h`<h2>Evidence</h2>`,
        grid(
          checks.map((c) =>
            panel(c.scope, [
              link("/admin/review/" + c.post, "Review submission"),
              c.issuer,
              c.reference,
              form(
                "/moderate",
                [
                  id(c),
                  select("action", "Finding", [
                    "Unable to confirm",
                    "Checked",
                    "Rejected",
                  ]),
                  field("expires", "Review expiry", "", "date", true),
                  field("reason", "Reason"),
                ],
                "Record decision",
              ),
            ]),
          ),
        ),
        ...suspended.map((a) =>
          form(
            "/suspension",
            [
              id(a),
              field("reason", "Reason to restore account " + a.id.slice(0, 8)),
            ],
            "Restore account",
          ),
        ),
        panel("Source permissions", [
          form(
            "/import-preview",
            memo("raw", "Approved CSV or JSON", "", 58000),
            "Preview import",
          ),
          ...sources.map((x) =>
            row(
              x.publisher + " · " + x.n,
              small("/rollback", { batch: x.batch }, "Withdraw batch"),
            ),
          ),
        ]),
        panel(
          "Recent actions",
          log.map(
            (a) =>
              h`<small>${date(a.created)} · ${a.action} · ${a.subject?.slice(0, 8)} · ${a.reason}</small>`,
          ),
        ),
      ];
    },
    true,
  );
  route(
    "/admin/review/:id",
    "Review submission",
    async (q, u, r) => {
      const [p] = await q`select * from posts where id=${uuid(r.params.id)}`;
      need(p);
      const photos = await q`select id from photos where post=${p.id}`;
      const [source] = await q`select * from sources where id=${p.source}`;
      return [
        panel(p.title, [
          p.description,
          p.category,
          price(p.price, p.currency),
          p.city,
          JSON.stringify(p.details),
          source && JSON.stringify(source),
          ...photos.map(
            (f) => h`<img src="/image/${f.id}" alt="Submitted media">`,
          ),
        ]),
        form(
          "/moderate",
          [
            id(p),
            hidden("revision", p.revision),
            select("action", "Decision", [
              "Reject",
              "Approve",
              "Remove",
              "Reopen",
            ]),
            field("reason", "Reason code and explanation"),
          ],
          "Record decision",
        ),
        p.owner &&
          form(
            "/suspension",
            [
              hidden("id", p.owner),
              field("reason", "Reason to change account access"),
            ],
            "Toggle author suspension",
          ),
      ];
    },
    true,
  );
  app.post("/import-preview", async (r, s) => {
    const u = access(r, true);
    need(u.staff);
    const rows = await data(u, (q) => review(q, r.body.raw));
    s.send(
      layout(r, "Review import", [
        heading("Review import"),
        ...rows.map((x) => panel(x.post.title, JSON.stringify(x))),
        form(
          "/import",
          [hidden("raw", r.body.raw), hidden("confirm", hash(r.body.raw))],
          "Queue for review",
        ),
      ]),
    );
  });
}
