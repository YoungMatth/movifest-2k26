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

  for (const table of ["shooting_contests", "shooting_rounds", "shooting_participants", "shooting_round_entries", "shooting_runs", "shooting_command_receipts", "shooting_audit_events"]) {
    const { error } = await client.from(table).select("*").limit(1);
    record(`anonymous ${table} storage is private`, Boolean(error), error ? "denied" : "unexpectedly readable");
  }
  await expectCount("shooting_public_updates", 3, (query) => query.eq("tournament_id", tournament.id));
  const { data: shootingFeed, error: shootingFeedError } = await client.rpc("get_shooting_public_feed", { tournament_slug: tournamentSlug });
  record("anonymous public 3PT feed is available", !shootingFeedError && Boolean(shootingFeed?.featured), shootingFeedError ? "failed" : "passed");
  const publicShootingText = JSON.stringify(shootingFeed ?? {});
  record(
    "public 3PT feed leaks no staff, audit, receipt, or hidden scoring configuration",
    !/actorId|email|idempotency|scoreBreakdown|scoringConfig|commandReceipt/i.test(publicShootingText),
    /actorId|email|idempotency|scoreBreakdown|scoringConfig|commandReceipt/i.test(publicShootingText) ? "private key found" : "passed",
  );
  record(
    "public 3PT feed preserves explicit tied state",
    publicShootingText.includes('"qualificationState":"tied"'),
    publicShootingText.includes('"qualificationState":"tied"') ? "passed" : "missing tie fixture",
  );
  record(
    "private scoring-validation contests do not leak into public 3PT feed",
    !publicShootingText.includes("COMMAND VALIDATION · PRIVATE"),
    publicShootingText.includes("COMMAND VALIDATION · PRIVATE") ? "private fixture leaked" : "passed",
  );
  const { error: anonymousShootingCommandError } = await client.rpc("execute_shooting_command", {
    p_contest_id: "00000000-0000-4000-8000-000000009001",
    p_command_type: "select_current_run",
    p_expected_revision: 12,
    p_idempotency_key: crypto.randomUUID(),
    p_payload: { roundEntryId: "00000000-0000-4000-8000-000000009410" },
  });
  record("anonymous and Pick'em player contexts cannot modify 3PT state", Boolean(anonymousShootingCommandError), anonymousShootingCommandError ? "denied" : "unexpectedly allowed");
  const { error: anonymousShootingOrderError } = await client.rpc("reorder_shooting_participant", {
    p_contest_id: "00000000-0000-4000-8000-000000009006",
    p_participant_id: "00000000-0000-4000-8000-000000009213",
    p_new_order: 2,
    p_expected_revision: 1,
    p_idempotency_key: crypto.randomUUID(),
  });
  record("anonymous contexts cannot reorder 3PT shooters", Boolean(anonymousShootingOrderError), anonymousShootingOrderError ? "denied" : "unexpectedly allowed");
  const { error: anonymousShootingStateError } = await client.rpc("get_shooting_staff_contest_state", { target_contest_id: "00000000-0000-4000-8000-000000009001" });
  record("hidden 3PT scoring configuration is staff-only", Boolean(anonymousShootingStateError), anonymousShootingStateError ? "denied" : "unexpectedly readable");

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

    const [{ data: shootingDirectorDashboard, error: shootingDirectorError }, { data: shootingScorekeeperDashboard, error: shootingScorekeeperError }, { error: shootingOutsideError }] = await Promise.all([
      directorClient.rpc("get_shooting_admin_dashboard", { target_tournament_id: tournament.id }),
      scorekeeperClient.rpc("get_shooting_admin_dashboard", { target_tournament_id: tournament.id }),
      directorClient.rpc("get_shooting_admin_dashboard", { target_tournament_id: "ffffffff-ffff-4fff-8fff-ffffffffffff" }),
    ]);
    record("Director can access tournament-scoped 3PT configuration", !shootingDirectorError && shootingDirectorDashboard?.role === "director", shootingDirectorError ? "failed" : "passed");
    record("Scorekeeper can access the scoped 3PT operator feed", !shootingScorekeeperError && shootingScorekeeperDashboard?.role === "scorekeeper", shootingScorekeeperError ? "failed" : "passed");
    record("Director receives no 3PT authority outside the assigned tournament", Boolean(shootingOutsideError), shootingOutsideError ? "denied" : "unexpectedly allowed");
    const [{ error: directorShootingRawError }, { error: scorekeeperShootingRawError }] = await Promise.all([
      directorClient.from("shooting_command_receipts").select("id").limit(1),
      scorekeeperClient.from("shooting_runs").select("id").limit(1),
    ]);
    record("Director has no raw 3PT command-receipt privilege", Boolean(directorShootingRawError), directorShootingRawError ? "denied" : "unexpectedly readable");
    record("Scorekeeper has no raw 3PT run-table privilege", Boolean(scorekeeperShootingRawError), scorekeeperShootingRawError ? "denied" : "unexpectedly readable");

    async function contestState(contestId) {
      return directorClient.rpc("get_shooting_staff_contest_state", { target_contest_id: contestId });
    }
    async function shootingCommand(commandClient, contestId, revision, commandType, payload, key = crypto.randomUUID()) {
      return commandClient.rpc("execute_shooting_command", {
        p_contest_id: contestId,
        p_command_type: commandType,
        p_expected_revision: revision,
        p_idempotency_key: key,
        p_payload: payload,
      });
    }

    const orderContestId = "00000000-0000-4000-8000-000000009006";
    const orderedParticipantId = "00000000-0000-4000-8000-000000009213";
    const orderInitialResult = await contestState(orderContestId);
    const orderInitial = orderInitialResult.data;
    const originalParticipant = orderInitial?.participants?.find((participant) => participant.id === orderedParticipantId);
    const displacedParticipant = orderInitial?.participants?.find((participant) => participant.id !== orderedParticipantId);
    const requestedOrder = originalParticipant?.sortOrder === 1 ? 2 : 1;
    const orderKey = crypto.randomUUID();
    const scorekeeperOrder = orderInitial ? await scorekeeperClient.rpc("reorder_shooting_participant", {
      p_contest_id: orderContestId,
      p_participant_id: orderedParticipantId,
      p_new_order: requestedOrder,
      p_expected_revision: orderInitial.revision,
      p_idempotency_key: crypto.randomUUID(),
    }) : { error: new Error("missing order fixture") };
    record("Scorekeeper cannot reorder the 3PT start list", Boolean(scorekeeperOrder.error), scorekeeperOrder.error ? "denied" : "unexpectedly allowed");
    const directorOrder = orderInitial ? await directorClient.rpc("reorder_shooting_participant", {
      p_contest_id: orderContestId,
      p_participant_id: orderedParticipantId,
      p_new_order: requestedOrder,
      p_expected_revision: orderInitial.revision,
      p_idempotency_key: orderKey,
    }) : { error: new Error("missing order fixture"), data: null };
    const duplicateOrder = orderInitial ? await directorClient.rpc("reorder_shooting_participant", {
      p_contest_id: orderContestId,
      p_participant_id: orderedParticipantId,
      p_new_order: requestedOrder,
      p_expected_revision: orderInitial.revision,
      p_idempotency_key: orderKey,
    }) : { error: new Error("missing order fixture"), data: null };
    record("Director can atomically reorder the 3PT start list", !directorOrder.error, directorOrder.error ? "failed" : "passed");
    record("3PT start-list reordering is idempotent for an exact retry", !duplicateOrder.error && duplicateOrder.data?.revision === directorOrder.data?.revision, duplicateOrder.error ? "failed" : "passed");
    const orderAfterResult = await contestState(orderContestId);
    const reorderedParticipant = orderAfterResult.data?.participants?.find((participant) => participant.id === orderedParticipantId);
    const swappedParticipant = orderAfterResult.data?.participants?.find((participant) => participant.id === displacedParticipant?.id);
    record(
      "3PT start-list reordering swaps occupied positions without duplicates",
      reorderedParticipant?.sortOrder === requestedOrder && swappedParticipant?.sortOrder === originalParticipant?.sortOrder,
      reorderedParticipant && swappedParticipant ? `${reorderedParticipant.sortOrder}/${swappedParticipant.sortOrder}` : "missing fixture",
    );

    const simpleContestId = "00000000-0000-4000-8000-000000009004";
    const simpleEntryId = "00000000-0000-4000-8000-000000009415";
    let simpleStateResult = await contestState(simpleContestId);
    const simpleInitial = simpleStateResult.data;
    const simpleCreate = simpleInitial ? await shootingCommand(directorClient, simpleContestId, simpleInitial.revision, "create_tiebreak_run", { roundEntryId: simpleEntryId, reason: "Hosted simple-mode score validation" }) : { error: new Error("missing state") };
    simpleStateResult = await contestState(simpleContestId);
    const simpleAfterCreate = simpleStateResult.data;
    const simpleSelect = simpleAfterCreate ? await shootingCommand(scorekeeperClient, simpleContestId, simpleAfterCreate.revision, "select_current_run", { roundEntryId: simpleEntryId }) : { error: new Error("missing state") };
    simpleStateResult = await contestState(simpleContestId);
    const simpleSelectedState = simpleStateResult.data;
    const simpleRun = simpleSelectedState?.runs?.find((run) => run.status === "live");
    const simpleSubmitKey = crypto.randomUUID();
    const simpleSubmit = simpleRun ? await shootingCommand(scorekeeperClient, simpleContestId, simpleSelectedState.revision, "submit_run", { runId: simpleRun.id, score: 7, scoreBreakdown: { units: [] }, reason: "" }, simpleSubmitKey) : { error: new Error("missing live run") };
    const simpleDuplicate = simpleRun ? await shootingCommand(scorekeeperClient, simpleContestId, simpleSelectedState.revision, "submit_run", { runId: simpleRun.id, score: 7, scoreBreakdown: { units: [] }, reason: "" }, simpleSubmitKey) : { error: new Error("missing live run") };
    record("Scorekeeper can select and submit a normal SIMPLE 3PT run", !simpleCreate.error && !simpleSelect.error && !simpleSubmit.error, simpleCreate.error || simpleSelect.error || simpleSubmit.error ? "failed" : "passed");
    record("3PT run submission is idempotent for an exact command retry", !simpleDuplicate.error && simpleDuplicate.data?.revision === simpleSubmit.data?.revision, simpleDuplicate.error ? "failed" : "passed");

    simpleStateResult = await contestState(simpleContestId);
    const simpleCompleteState = simpleStateResult.data;
    const scorekeeperCorrection = simpleRun && simpleCompleteState ? await shootingCommand(scorekeeperClient, simpleContestId, simpleCompleteState.revision, "correct_run", { runId: simpleRun.id, score: 7, scoreBreakdown: { units: [] }, reason: "Hosted unauthorized correction check" }) : { error: new Error("missing run") };
    record("Scorekeeper cannot correct a completed 3PT score", Boolean(scorekeeperCorrection.error), scorekeeperCorrection.error ? "denied" : "unexpectedly allowed");
    const directorCorrection = simpleRun && simpleCompleteState ? await shootingCommand(directorClient, simpleContestId, simpleCompleteState.revision, "correct_run", { runId: simpleRun.id, score: 7, scoreBreakdown: { units: [] }, reason: "Hosted Director score correction validation" }) : { error: new Error("missing run") };
    record("Director can perform a reasoned 3PT score correction", !directorCorrection.error, directorCorrection.error ? "failed" : "passed");
    simpleStateResult = await contestState(simpleContestId);
    const simpleCorrectedState = simpleStateResult.data;
    const simpleRoundId = simpleCorrectedState?.rounds?.[0]?.id;
    const simpleComplete = simpleRoundId && simpleCorrectedState ? await shootingCommand(directorClient, simpleContestId, simpleCorrectedState.revision, "complete_round", { roundId: simpleRoundId, reason: "" }) : { error: new Error("missing round") };
    record("Director can complete a fully scored 3PT round", !simpleComplete.error, simpleComplete.error ? "failed" : "passed");

    const detailedContestId = "00000000-0000-4000-8000-000000009005";
    const detailedEntryId = "00000000-0000-4000-8000-000000009416";
    let detailedStateResult = await contestState(detailedContestId);
    const detailedInitial = detailedStateResult.data;
    const detailedCreate = detailedInitial ? await shootingCommand(directorClient, detailedContestId, detailedInitial.revision, "create_tiebreak_run", { roundEntryId: detailedEntryId, reason: "Hosted detailed-mode score validation" }) : { error: new Error("missing state") };
    detailedStateResult = await contestState(detailedContestId);
    const detailedAfterCreate = detailedStateResult.data;
    const detailedSelect = detailedAfterCreate ? await shootingCommand(scorekeeperClient, detailedContestId, detailedAfterCreate.revision, "select_current_run", { roundEntryId: detailedEntryId }) : { error: new Error("missing state") };
    detailedStateResult = await contestState(detailedContestId);
    const detailedSelected = detailedStateResult.data;
    const detailedRun = detailedSelected?.runs?.find((run) => run.status === "live");
    const detailedSubmit = detailedRun ? await shootingCommand(scorekeeperClient, detailedContestId, detailedSelected.revision, "submit_run", {
      runId: detailedRun.id,
      score: 0,
      scoreBreakdown: { units: [{ id: "left", made: 2, bonusMade: 1 }, { id: "right", made: 2, bonusMade: 0 }] },
      reason: "",
    }) : { error: new Error("missing live run") };
    record("Scorekeeper can submit a server-calculated DETAILED 3PT run", !detailedCreate.error && !detailedSelect.error && !detailedSubmit.error, detailedCreate.error || detailedSelect.error || detailedSubmit.error ? "failed" : "passed");
    detailedStateResult = await contestState(detailedContestId);
    const detailedScoredState = detailedStateResult.data;
    const savedDetailedRun = detailedScoredState?.runs?.find((run) => run.id === detailedRun?.id);
    record("detailed 3PT total is calculated from configured units", savedDetailedRun?.score === 8, savedDetailedRun?.score ?? "missing");
    const detailedRoundId = detailedScoredState?.rounds?.[0]?.id;
    if (detailedRoundId && detailedScoredState) await shootingCommand(directorClient, detailedContestId, detailedScoredState.revision, "complete_round", { roundId: detailedRoundId, reason: "" });

    const latestMainState = await contestState("00000000-0000-4000-8000-000000009001");
    const completedMainRun = latestMainState.data?.runs?.find((run) => run.status === "complete");
    const scorekeeperOverride = completedMainRun && latestMainState.data ? await shootingCommand(scorekeeperClient, "00000000-0000-4000-8000-000000009001", latestMainState.data.revision, "correct_run", { runId: completedMainRun.id, score: completedMainRun.score, scoreBreakdown: { units: [] }, reason: "Hosted role boundary validation" }) : { error: new Error("missing run") };
    record("Scorekeeper cannot perform Director overrides on the public contest", Boolean(scorekeeperOverride.error), scorekeeperOverride.error ? "denied" : "unexpectedly allowed");
    const { error: auditMutationError } = await directorClient.from("shooting_audit_events").update({ reason: "tampered" }).eq("contest_id", simpleContestId);
    record("3PT audit history is immutable to staff clients", Boolean(auditMutationError), auditMutationError ? "denied" : "unexpectedly mutable");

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
