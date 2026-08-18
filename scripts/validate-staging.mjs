import nextEnvironment from "@next/env";
import { createClient } from "@supabase/supabase-js";

const { loadEnvConfig } = nextEnvironment;
loadEnvConfig(process.cwd());

const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
const tournamentSlug = process.env.MOVIFEST_TOURNAMENT_SLUG?.trim() || "movifest-2k26-3v3-open";
const directorCredentials = {
  email: process.env.MOVIFEST_REHEARSAL_DIRECTOR_EMAIL?.trim(),
  password: process.env.MOVIFEST_REHEARSAL_DIRECTOR_PASSWORD,
};
const scorekeeperCredentials = {
  email: process.env.MOVIFEST_REHEARSAL_SCOREKEEPER_EMAIL?.trim(),
  password: process.env.MOVIFEST_REHEARSAL_SCOREKEEPER_PASSWORD,
};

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

  for (const table of ["prediction_settings", "player_access_credentials", "player_prediction_sessions", "prediction_matches", "predictions", "prediction_admin_audit_events"]) {
    const { error } = await client.from(table).select("*").limit(1);
    record(`anonymous ${table} storage is private`, Boolean(error), error ? "denied" : "unexpectedly readable");
  }

  const { data: predictionFeed, error: predictionFeedError } = await client.rpc("get_prediction_public_feed", { tournament_slug: tournamentSlug });
  record("anonymous public Pick'em feed is available", !predictionFeedError && Boolean(predictionFeed), predictionFeedError ? "failed" : "passed");
  const publicPredictionText = JSON.stringify(predictionFeed ?? {});
  record(
    "public Pick'em feed leaks no private identity fields",
    !/email|accessCode|codeHint|actorId|playerId/i.test(publicPredictionText),
    /email|accessCode|codeHint|actorId|playerId/i.test(publicPredictionText) ? "private key found" : "passed",
  );
  const { error: invalidCodeError } = await client.rpc("claim_player_prediction_access", {
    tournament_slug: tournamentSlug,
    access_code: "M26-0000-0000-0000",
  });
  record("invalid player access code is rejected", Boolean(invalidCodeError), invalidCodeError ? "denied" : "unexpectedly accepted");
  const { error: forgedPickError } = await client.rpc("submit_player_prediction", {
    session_token: "0".repeat(64),
    target_match_id: "00000000-0000-4000-8000-000000007008",
    selected_team_id: "00000000-0000-4000-8000-000000005004",
  });
  record("forged player session cannot submit a pick", Boolean(forgedPickError), forgedPickError ? "denied" : "unexpectedly accepted");

  if (!directorCredentials.email || !directorCredentials.password || !scorekeeperCredentials.email || !scorekeeperCredentials.password) {
    record("named staging roles configured for M3 authorization validation", false, "missing ignored MOVIFEST_REHEARSAL_* credentials");
  } else {
    const staffClient = () => createClient(url, publishableKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
    const directorClient = staffClient();
    const scorekeeperClient = staffClient();
    const [{ error: directorLoginError }, { error: scorekeeperLoginError }] = await Promise.all([
      directorClient.auth.signInWithPassword(directorCredentials),
      scorekeeperClient.auth.signInWithPassword(scorekeeperCredentials),
    ]);
    record("Director staging identity authenticates", !directorLoginError, directorLoginError ? "failed" : "passed");
    record("Scorekeeper staging identity authenticates", !scorekeeperLoginError, scorekeeperLoginError ? "failed" : "passed");

    const [{ data: dashboard, error: dashboardError }, { error: scorekeeperDashboardError }, { error: outsideTournamentError }] = await Promise.all([
      directorClient.rpc("get_prediction_admin_dashboard", { target_tournament_id: tournament.id }),
      scorekeeperClient.rpc("get_prediction_admin_dashboard", { target_tournament_id: tournament.id }),
      directorClient.rpc("get_prediction_admin_dashboard", { target_tournament_id: "ffffffff-ffff-4fff-8fff-ffffffffffff" }),
    ]);
    record("Director can access tournament-scoped prediction tools", !dashboardError && Boolean(dashboard), dashboardError ? "failed" : "passed");
    record("Scorekeeper cannot access Director prediction tools", Boolean(scorekeeperDashboardError), scorekeeperDashboardError ? "denied" : "unexpectedly allowed");
    record("Director receives no prediction authority outside assigned tournament", Boolean(outsideTournamentError), outsideTournamentError ? "denied" : "unexpectedly allowed");

    const { error: scorekeeperProvisionError } = await scorekeeperClient.rpc("provision_player_access_code", {
      target_tournament_id: tournament.id,
      target_player_id: "00000000-0000-4000-8000-000000006024",
      reason: "Hosted scorekeeper escalation validation",
    });
    record("Scorekeeper cannot provision player codes", Boolean(scorekeeperProvisionError), scorekeeperProvisionError ? "denied" : "unexpectedly allowed");

    const [{ error: directorRawError }, { error: scorekeeperRawError }] = await Promise.all([
      directorClient.from("player_access_credentials").select("id").limit(1),
      scorekeeperClient.from("predictions").select("id").limit(1),
    ]);
    record("Director has no raw access-code table privilege", Boolean(directorRawError), directorRawError ? "denied" : "unexpectedly readable");
    record("Scorekeeper has no raw prediction table privilege", Boolean(scorekeeperRawError), scorekeeperRawError ? "denied" : "unexpectedly readable");

    const firstProvision = await directorClient.rpc("provision_player_access_code", {
      target_tournament_id: tournament.id,
      target_player_id: "00000000-0000-4000-8000-000000006024",
      reason: "Hosted M3 initial access validation",
    });
    const secondProvision = await directorClient.rpc("provision_player_access_code", {
      target_tournament_id: tournament.id,
      target_player_id: "00000000-0000-4000-8000-000000006024",
      reason: "Hosted M3 regeneration validation",
    });
    const firstCode = firstProvision.data?.accessCode;
    const activeCode = secondProvision.data?.accessCode;
    record("Director can provision and regenerate a one-time player code", !firstProvision.error && !secondProvision.error && typeof activeCode === "string", firstProvision.error || secondProvision.error ? "failed" : "passed");

    const oldClaim = typeof firstCode === "string" ? await client.rpc("claim_player_prediction_access", { tournament_slug: tournamentSlug, access_code: firstCode }) : { error: new Error("missing fixture") };
    record("code regeneration invalidates the previous code", Boolean(oldClaim.error), oldClaim.error ? "denied" : "unexpectedly accepted");
    const activeClaim = typeof activeCode === "string" ? await client.rpc("claim_player_prediction_access", { tournament_slug: tournamentSlug, access_code: activeCode }) : { data: null, error: new Error("missing fixture") };
    const playerSessionToken = activeClaim.data?.sessionToken;
    record("regenerated code claims its player identity", !activeClaim.error && typeof playerSessionToken === "string", activeClaim.error ? "failed" : "passed");

    const { data: openMatch } = await client.from("matches").select("id,status").eq("id", "00000000-0000-4000-8000-000000007008").maybeSingle();
    const { data: openParticipants } = await client.from("match_participants").select("team_id").eq("match_id", "00000000-0000-4000-8000-000000007008").order("side", { ascending: false });
    if (typeof playerSessionToken === "string" && openMatch && ["scheduled", "ready"].includes(openMatch.status) && openParticipants?.length === 2) {
      const firstPick = await client.rpc("submit_player_prediction", { session_token: playerSessionToken, target_match_id: openMatch.id, selected_team_id: openParticipants[0].team_id });
      const changedPick = await client.rpc("submit_player_prediction", { session_token: playerSessionToken, target_match_id: openMatch.id, selected_team_id: openParticipants[1].team_id });
      const ownFeed = await client.rpc("get_player_prediction_feed", { tournament_slug: tournamentSlug, session_token: playerSessionToken });
      const ownMatches = Array.isArray(ownFeed.data?.picks) ? ownFeed.data.picks.filter((pick) => pick.matchId === openMatch.id) : [];
      record("valid player creates and changes a pick before lock", !firstPick.error && !changedPick.error && ownMatches.length === 1 && ownMatches[0].selectedTeamId === openParticipants[1].team_id, firstPick.error || changedPick.error ? "failed" : "passed");
    } else {
      record("valid player creates and changes a pick before lock", false, "scheduled staging fixture unavailable");
    }

    if (typeof playerSessionToken === "string") {
      const lockedPick = await client.rpc("submit_player_prediction", { session_token: playerSessionToken, target_match_id: "00000000-0000-4000-8000-000000007007", selected_team_id: "00000000-0000-4000-8000-000000005003" });
      record("player pick is rejected after authoritative match start", Boolean(lockedPick.error), lockedPick.error ? "denied" : "unexpectedly accepted");
    } else {
      record("player pick is rejected after authoritative match start", false, "player session unavailable");
    }
  }

  console.table(results);
  if (results.some((result) => !result.passed)) process.exitCode = 1;
}
