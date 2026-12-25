export async function inbox(
  sql: any,
  input: {
    action: string;
    box: string;
    client: string;
    nickname?: string;
    topic?: string;
  },
) {
  const { action, box, client, nickname, topic } = input;
  if (
    !/^[a-f0-9]{64}$/.test(box) ||
    !/^[a-f0-9]{64}$/.test(client) ||
    !["read", "send", "withdraw"].includes(action)
  )
    return new Response(null, { status: 400 });
  if (
    action === "send" &&
    (!["Alex", "Sam", "Noor"].includes(nickname || "") ||
      !["Viewing", "Costs", "Availability"].includes(topic || ""))
  )
    return new Response(null, { status: 400 });
  return sql.begin(async (q: any) => {
    await q.unsafe("set local role piik_gate");
    await q.unsafe("set local search_path=piik,pg_catalog");
    if (action === "withdraw") {
      await q`delete from staging_mail where mailbox=${box}`;
      return Response.json({ withdrawn: true });
    }
    if (action === "send") {
      const [quota] =
        await q`select throttle('sandbox-global',120,3600) and throttle(${"box-" + client},8,900) ok`;
      if (!quota.ok) return new Response(null, { status: 429 });
      await q`delete from staging_mail where created<=now()-interval '24 hours'`;
      const rows =
        await q`insert into staging_mail(mailbox,nickname,topic) values(${box},${nickname},${topic}) on conflict do nothing returning topic`;
      if (!rows.length) return new Response(null, { status: 409 });
    }
    const [mail] =
      await q`select nickname,topic,reply from staging_mail where mailbox=${box} and created>now()-interval '24 hours'`;
    return Response.json({ mail: mail || null });
  });
}
