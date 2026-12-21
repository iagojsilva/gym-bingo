// Prints the app's event logs from the last two weeks, newest first: sign-ins and errors, then shares.
// Needs the production Upstash credentials in the environment:
//   npx vercel env pull .env.production.local --environment=production
//   node --env-file=.env.production.local scripts/events.mjs [how many, default 50]

const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
if (!url || !token) {
  console.error("Set KV_REST_API_URL and KV_REST_API_TOKEN (see the comment at the top of this file).");
  process.exit(1);
}

const limit = Number(process.argv[2] ?? 50);

async function list(key) {
  const res = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(["LRANGE", key, 0, limit - 1]),
  });
  if (!res.ok) throw new Error(`Upstash ${res.status}`);
  return ((await res.json()).result ?? []).map((e) => JSON.parse(e));
}

function print(heading, events) {
  console.log(`== ${heading} ==`);
  if (events.length === 0) console.log("None yet.");
  for (const e of events) {
    const when = new Date(e.t).toLocaleString("en-GB", { dateStyle: "short", timeStyle: "medium" });
    const extra = [e.status && `HTTP ${e.status}`, e.ms != null && `${(e.ms / 1000).toFixed(1)}s`, e.detail]
      .filter(Boolean)
      .join(" · ");
    console.log(`${when}  ${e.kind.padEnd(16)} ${extra}`);
  }
  const counts = Object.groupBy(events, (e) => (e.kind === "share" ? e.detail.split(" · ")[1] : e.kind));
  const summary = Object.entries(counts).map(([k, v]) => `${k} ${v.length}`).join(", ");
  console.log(`${events.length} shown${summary ? `: ${summary}` : ""}\n`);
}

print("Sign-ins and errors", await list("log:events"));
print("Shares", await list("log:shares"));
