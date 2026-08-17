import nextEnvironment from "@next/env";
import { createClient } from "@supabase/supabase-js";

const { loadEnvConfig } = nextEnvironment;
loadEnvConfig(process.cwd());

const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
const tournamentSlug = process.env.MOVIFEST_TOURNAMENT_SLUG?.trim() || "movifest-2k26-3v3-open";

if (!url || !publishableKey) {
  throw new Error("Staging validation requires the public Supabase URL and publishable key.");
}

const client = createClient(url, publishableKey, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});
const results = [];

function record(name, passed, observed) {
  results.push({ name, passed, observed });
}

async function expectCount(table, expected, configure = (query) => query) {
  const query = configure(client.from(table).select("*", { count: "exact", head: true }));
  const { count, error } = await query;
  record(`public ${table} count`, !error && count === expected, error ? "query denied" : count);
}

async function deniedUpdate(table, id, values, name) {
  const { data, error } = await client.from(table).update(values).eq("id", id).select("id");
  record(name, Boolean(error) || !data || data.length === 0, error ? "denied" : `${data?.length ?? 0} rows changed`);
}

const { data: tournament, error: tournamentError } = await client
  .from("tournaments")
  .select("id")
  .eq("slug", tournamentSlug)
  .eq("is_published", true)
  .maybeSingle();

record("anonymous published tournament read", !tournamentError && Boolean(tournament), tournamentError ? "failed" : "passed");
if (!tournament) {
  console.table(results);
  process.exitCode = 1;
} else {
  await expectCount("groups", 2, (query) => query.eq("tournament_id", tournament.id));
  await expectCount("teams", 8, (query) => query.eq("tournament_id", tournament.id));
  await expectCount("players", 24, (query) => query.eq("tournament_id", tournament.id));
  await expectCount("team_roster_entries", 24, (query) => query.eq("tournament_id", tournament.id));
  await expectCount("matches", 11, (query) => query.eq("tournament_id", tournament.id));
  await expectCount("match_participants", 22, (query) => query.eq("tournament_id", tournament.id));
  await expectCount("standings", 8, (query) => query.eq("tournament_id", tournament.id));
  await expectCount("sponsors", 4, (query) => query.eq("tournament_id", tournament.id));

  const { data: liveMatch, error: liveMatchError } = await client
    .from("matches")
    .select("started_at,clock_updated_at")
    .eq("tournament_id", tournament.id)
    .eq("status", "live")
    .maybeSingle();
  record(
    "staging live clock is stable before event day",
    !liveMatchError && Boolean(liveMatch) && liveMatch.started_at === liveMatch.clock_updated_at,
    liveMatchError || !liveMatch ? "failed" : "passed",
  );

  const [{ data: match }, { data: participant }, { data: team }, { data: player }, { data: sponsor }] = await Promise.all([
    client.from("matches").select("id,round_label,version").eq("tournament_id", tournament.id).limit(1).maybeSingle(),
    client.from("match_participants").select("id,score").eq("tournament_id", tournament.id).limit(1).maybeSingle(),
    client.from("teams").select("id,city").eq("tournament_id", tournament.id).limit(1).maybeSingle(),
    client.from("players").select("id,city").eq("tournament_id", tournament.id).limit(1).maybeSingle(),
    client.from("sponsors").select("id,name").eq("tournament_id", tournament.id).limit(1).maybeSingle(),
  ]);

  if (!match || !participant || !team || !player || !sponsor) {
    record("anonymous write fixtures available", false, "incomplete public relationships");
  } else {
    await deniedUpdate("matches", match.id, { round_label: match.round_label }, "anonymous match write denied");
    await deniedUpdate("match_participants", participant.id, { score: participant.score + 1 }, "anonymous score update denied");
    await deniedUpdate("teams", team.id, { city: team.city }, "anonymous team update denied");
    await deniedUpdate("players", player.id, { city: player.city }, "anonymous player update denied");
    await deniedUpdate("sponsors", sponsor.id, { name: sponsor.name }, "anonymous sponsor update denied");
  }

  const { count: privateTournamentCount, error: privateTournamentError } = await client
    .from("tournaments")
    .select("*", { count: "exact", head: true })
    .eq("is_published", false);
  record("private tournament does not leak", !privateTournamentError && privateTournamentCount === 0, privateTournamentError ? "failed" : privateTournamentCount);

  const { error: membershipError } = await client.from("tournament_memberships").select("id").limit(1);
  record("staff membership data is not anonymous", Boolean(membershipError), membershipError ? "denied" : "unexpectedly readable");

  const { error: auditError } = await client.from("match_audit_events").select("id").limit(1);
  record("scoring audit is not anonymous", Boolean(auditError), auditError ? "denied" : "unexpectedly readable");

  const { error: receiptError } = await client.from("match_command_receipts").select("idempotency_key").limit(1);
  record("idempotency receipts are server-internal", Boolean(receiptError), receiptError ? "denied" : "unexpectedly readable");

  const { error: commandError } = await client.rpc("execute_match_command", {
    p_match_id: match?.id ?? "00000000-0000-0000-0000-000000000000",
    p_command_type: "add_points",
    p_expected_revision: match?.version ?? 1,
    p_idempotency_key: crypto.randomUUID(),
  });
  record("anonymous scoring RPC is denied", Boolean(commandError), commandError ? "denied" : "unexpectedly callable");

  const { error: internalStateError } = await client.rpc("match_scoring_state", {
    target_match_id: match?.id ?? "00000000-0000-0000-0000-000000000000",
  });
  record("internal scoring-state function is denied", Boolean(internalStateError), internalStateError ? "denied" : "unexpectedly callable");

  console.table(results);
  if (results.some((result) => !result.passed)) process.exitCode = 1;
}
