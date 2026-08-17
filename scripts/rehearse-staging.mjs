import nextEnvironment from "@next/env";
import { createClient } from "@supabase/supabase-js";

const { loadEnvConfig } = nextEnvironment;
loadEnvConfig(process.cwd());

const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
const tournamentSlug = process.env.MOVIFEST_TOURNAMENT_SLUG?.trim() || "movifest-2k26-3v3-open";
const matchId = process.env.MOVIFEST_REHEARSAL_MATCH_ID?.trim() || "00000000-0000-4000-8000-000000007006";
const directorCredentials = {
  email: process.env.MOVIFEST_REHEARSAL_DIRECTOR_EMAIL?.trim(),
  password: process.env.MOVIFEST_REHEARSAL_DIRECTOR_PASSWORD,
};
const scorekeeperCredentials = {
  email: process.env.MOVIFEST_REHEARSAL_SCOREKEEPER_EMAIL?.trim(),
  password: process.env.MOVIFEST_REHEARSAL_SCOREKEEPER_PASSWORD,
};

if (!url || !publishableKey) throw new Error("M2C rehearsal requires the public Supabase URL and publishable key.");
if (!directorCredentials.email || !directorCredentials.password || !scorekeeperCredentials.email || !scorekeeperCredentials.password) {
  throw new Error("Add the four MOVIFEST_REHEARSAL_* account values to ignored .env.local before running the hosted rehearsal.");
}

function client() {
  return createClient(url, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

const publicClient = client();
let directorClient = client();
let scorekeeperClient = client();
const results = [];
const realtimeRevisions = [];
let realtimeChannel;

function record(name, passed, observed) {
  results.push({ name, passed, observed });
  if (!passed) throw new Error(`${name}: ${observed}`);
}

function delay(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function signIn(target, credentials, label) {
  const { data, error } = await target.auth.signInWithPassword(credentials);
  record(`${label} password authentication`, !error && Boolean(data.user), error ? "failed" : "passed");
  return data.user;
}

async function readMatch(target = publicClient) {
  const [{ data: match, error: matchError }, { data: participants, error: participantError }] = await Promise.all([
    target.from("matches").select("id,tournament_id,group_id,round_label,status,duration_seconds,remaining_seconds,started_at,clock_updated_at,paused_at,overtime_started_at,ended_at,winner_team_id,version").eq("id", matchId).maybeSingle(),
    target.from("match_participants").select("side,team_id,score,team_fouls,overtime_points").eq("match_id", matchId).order("side", { ascending: false }),
  ]);
  if (matchError || participantError || !match || !participants || participants.length !== 2) {
    throw new Error("The staging rehearsal match could not be read through its intended RLS context.");
  }
  return {
    match,
    home: participants.find((participant) => participant.side === "home"),
    away: participants.find((participant) => participant.side === "away"),
  };
}

async function waitForPublicRevision(revision, timeoutMs = 6000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const state = await readMatch();
    if (state.match.version >= revision) return { state, latencyMs: Date.now() - started };
    await delay(100);
  }
  throw new Error(`Public state did not converge to revision ${revision}.`);
}

async function subscribeRealtime() {
  realtimeChannel = publicClient
    .channel(`m2c-rehearsal:${matchId}:${crypto.randomUUID()}`)
    .on(
      "postgres_changes",
      { event: "UPDATE", schema: "public", table: "matches", filter: `id=eq.${matchId}` },
      (payload) => {
        const revision = Number(payload.new?.version);
        if (Number.isInteger(revision)) realtimeRevisions.push(revision);
      },
    );

  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Realtime subscription timed out.")), 8000);
    realtimeChannel.subscribe((status) => {
      if (status === "SUBSCRIBED") {
        clearTimeout(timer);
        resolve();
      }
      if (["CHANNEL_ERROR", "TIMED_OUT", "CLOSED"].includes(status)) {
        clearTimeout(timer);
        reject(new Error(`Realtime subscription failed with ${status}.`));
      }
    });
  });

  // A SUBSCRIBED acknowledgement can arrive just before the replication
  // stream is ready to deliver the first row change. Keep the rehearsal
  // deterministic by allowing that hand-off to settle before START.
  await delay(350);
}

async function unsubscribeRealtime() {
  if (!realtimeChannel) return;
  await publicClient.removeChannel(realtimeChannel);
  realtimeChannel = undefined;
}

async function waitForRealtimeRevision(revision, timeoutMs = 6000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (realtimeRevisions.some((value) => value >= revision)) return Date.now() - started;
    await delay(50);
  }
  throw new Error(`Realtime did not signal revision ${revision}.`);
}

async function execute(target, command, expectedRevision, options = {}, expectRealtime = true) {
  const input = {
    p_match_id: matchId,
    p_command_type: command,
    p_expected_revision: expectedRevision,
    p_idempotency_key: options.idempotencyKey || crypto.randomUUID(),
    ...(options.teamId ? { p_team_id: options.teamId } : {}),
    ...(options.amount !== undefined ? { p_amount: options.amount } : {}),
    ...(options.targetStatus ? { p_target_status: options.targetStatus } : {}),
    ...(options.reason ? { p_reason: options.reason } : {}),
  };
  const { data, error } = await target.rpc("execute_match_command", input);
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
  const revision = Number(data?.revision);
  if (!Number.isInteger(revision)) throw new Error(`${command} returned no committed revision.`);
  const publicResult = await waitForPublicRevision(revision);
  const realtimeLatencyMs = expectRealtime ? await waitForRealtimeRevision(revision) : undefined;
  record(
    `${command} committed at revision ${revision}`,
    publicResult.state.match.version === revision,
    expectRealtime ? `public ${publicResult.latencyMs}ms / realtime ${realtimeLatencyMs}ms` : `public ${publicResult.latencyMs}ms`,
  );
  return { data, input, revision, state: publicResult.state };
}

async function expectRpcDenied(target, input, expectedCode, expectedMarker, label) {
  const before = await readMatch();
  const { error } = await target.rpc("execute_match_command", input);
  const after = await readMatch();
  const errorCode = error?.code;
  const errorMessage = error?.message || "";
  const intendedDenial = Boolean(error) && (errorCode === expectedCode || errorMessage.includes(expectedMarker));
  record(
    label,
    intendedDenial && after.match.version === before.match.version,
    error ? `${errorCode || "no SQLSTATE"} / ${errorMessage}; revision ${after.match.version}` : "unexpected success",
  );
}

async function membershipFor(target, profileId) {
  return target
    .from("tournament_memberships")
    .select("tournament_id,profile_id,role,is_active")
    .eq("profile_id", profileId);
}

const directorUser = await signIn(directorClient, directorCredentials, "director");
const scorekeeperUser = await signIn(scorekeeperClient, scorekeeperCredentials, "scorekeeper");

const { data: tournament, error: tournamentError } = await publicClient
  .from("tournaments")
  .select("id,slug")
  .eq("slug", tournamentSlug)
  .eq("is_published", true)
  .maybeSingle();
record("published staging tournament resolved", !tournamentError && Boolean(tournament), tournamentError ? "failed" : tournamentSlug);

const [{ data: directorMemberships, error: directorMembershipError }, { data: scorekeeperMemberships, error: scorekeeperMembershipError }] = await Promise.all([
  membershipFor(directorClient, directorUser.id),
  membershipFor(scorekeeperClient, scorekeeperUser.id),
]);
record(
  "director membership is tournament-scoped",
  !directorMembershipError && directorMemberships?.length === 1 && directorMemberships[0].tournament_id === tournament.id && directorMemberships[0].role === "director" && directorMemberships[0].is_active,
  directorMembershipError ? "denied" : `${directorMemberships?.length ?? 0} visible self memberships`,
);
record(
  "scorekeeper membership is tournament-scoped",
  !scorekeeperMembershipError && scorekeeperMemberships?.length === 1 && scorekeeperMemberships[0].tournament_id === tournament.id && scorekeeperMemberships[0].role === "scorekeeper" && scorekeeperMemberships[0].is_active,
  scorekeeperMembershipError ? "denied" : `${scorekeeperMemberships?.length ?? 0} visible self memberships`,
);

const initial = await readMatch();
record("dedicated fixture is unmistakably staging-only", initial.match.round_label === "STAGING REHEARSAL · NOT A REAL RESULT", initial.match.round_label);
record(
  "dedicated fixture starts from a clean READY state",
  initial.match.status === "ready" && initial.match.version === 1 && initial.home?.score === 0 && initial.away?.score === 0,
  `${initial.match.status}; revision ${initial.match.version}; ${initial.home?.score}–${initial.away?.score}`,
);

const rawLabel = initial.match.round_label;
const { data: rawWriteData, error: rawWriteError } = await scorekeeperClient
  .from("matches")
  .update({ round_label: rawLabel })
  .eq("id", matchId)
  .select("id");
record("scorekeeper has no raw match mutation privilege", Boolean(rawWriteError) || !rawWriteData?.length, rawWriteError ? "denied" : `${rawWriteData?.length ?? 0} rows`);

await subscribeRealtime();

let revision = 1;
let result = await execute(scorekeeperClient, "start", revision);
revision = result.revision;
record("START stores authoritative timing anchors", result.state.match.status === "live" && Boolean(result.state.match.started_at) && Boolean(result.state.match.clock_updated_at), result.state.match.status);

await delay(1100);
result = await execute(scorekeeperClient, "add_points", revision, { teamId: initial.home.team_id, amount: 1 });
revision = result.revision;
record("+1 updates only the intended team", result.state.home.score === 1 && result.state.away.score === 0, `${result.state.home.score}–${result.state.away.score}`);
record("continuous clock materializes elapsed server time", result.state.match.remaining_seconds < result.state.match.duration_seconds, `${result.state.match.remaining_seconds}s`);

const idempotencyKey = crypto.randomUUID();
const idempotentInput = { teamId: initial.home.team_id, amount: 2, idempotencyKey };
result = await execute(scorekeeperClient, "add_points", revision, idempotentInput);
revision = result.revision;
const { data: replay, error: replayError } = await scorekeeperClient.rpc("execute_match_command", result.input);
const replayState = await readMatch();
const replayPayload = Array.isArray(replay) ? replay[0] : replay;
record(
  "same-key retry is idempotent",
  !replayError &&
    (replayPayload?.replayed === true || replayPayload?.replayed === "true") &&
    Number(replayPayload?.revision) === revision &&
    replayState.home.score === 3 &&
    replayState.match.version === revision,
  replayError
    ? replayError.message
    : `${replayState.home.score} points / state R${replayState.match.version} / receipt R${replayPayload?.revision} / replayed ${String(replayPayload?.replayed)}`,
);
const { count: replayAuditCount, error: replayAuditError } = await scorekeeperClient
  .from("match_audit_events")
  .select("id", { count: "exact", head: true })
  .eq("command_id", idempotencyKey);
record("same-key retry creates one audit event", !replayAuditError && replayAuditCount === 1, replayAuditError ? "denied" : replayAuditCount);

const staleRevision = revision;
result = await execute(scorekeeperClient, "add_foul", revision, { teamId: initial.away.team_id });
revision = result.revision;
await expectRpcDenied(directorClient, {
  p_match_id: matchId,
  p_command_type: "pause",
  p_expected_revision: staleRevision,
  p_idempotency_key: crypto.randomUUID(),
}, "PT409", "REVISION_CONFLICT", "stale concurrent director command conflicts without overwrite");

result = await execute(directorClient, "pause", revision);
revision = result.revision;
record("conflicted session continues after authoritative refetch", result.state.match.status === "paused", result.state.match.status);
const pausedSeconds = result.state.match.remaining_seconds;
await delay(1050);
result = await execute(scorekeeperClient, "resume", revision);
revision = result.revision;
record("RESUME preserves the frozen clock before reanchoring", result.state.match.remaining_seconds === pausedSeconds && result.state.match.status === "live", `${result.state.match.remaining_seconds}s`);

await unsubscribeRealtime();
const disconnectedAtRevision = revision;
result = await execute(scorekeeperClient, "add_points", revision, { teamId: initial.away.team_id, amount: 2 }, false);
revision = result.revision;

scorekeeperClient = client();
const recoveredScorekeeper = await signIn(scorekeeperClient, scorekeeperCredentials, "reconnected scorekeeper");
record("operator reconnect restores the same named identity", recoveredScorekeeper.id === scorekeeperUser.id, "identity verified");
result = await execute(scorekeeperClient, "undo", revision, {}, false);
revision = result.revision;
record("UNDO restores the intended score and keeps history", result.state.away.score === 0, `${result.state.home.score}–${result.state.away.score}`);

await subscribeRealtime();
const recovered = await readMatch(client());
record("anonymous reconnect refetch recovers a missed revision gap", recovered.match.version - disconnectedAtRevision === 2, `${disconnectedAtRevision} → ${recovered.match.version}`);

await expectRpcDenied(scorekeeperClient, {
  p_match_id: matchId,
  p_command_type: "director_score_correction",
  p_expected_revision: revision,
  p_idempotency_key: crypto.randomUUID(),
  p_team_id: initial.home.team_id,
  p_amount: 21,
  p_reason: "Tentativo scorekeeper M2C",
}, "42501", "DIRECTOR_REQUIRED", "scorekeeper cannot perform director correction");

result = await execute(directorClient, "director_foul_correction", revision, {
  teamId: initial.away.team_id,
  amount: 2,
  reason: "Referto staging verificato",
});
revision = result.revision;
record("director foul correction is reasoned and committed", result.state.away.team_fouls === 2, `${result.state.away.team_fouls} fouls`);

result = await execute(directorClient, "director_score_correction", revision, {
  teamId: initial.home.team_id,
  amount: 21,
  reason: "Chiusura regolamentare rehearsal",
});
revision = result.revision;
result = await execute(scorekeeperClient, "finalize", revision);
revision = result.revision;
record("regulation first-to-21 finalizes the correct winner", result.state.match.status === "finished" && result.state.match.winner_team_id === initial.home.team_id, `${result.state.home.score}–${result.state.away.score}`);

result = await execute(directorClient, "director_state_correction", revision, {
  targetStatus: "overtime",
  reason: "Setup controllato overtime staging",
});
revision = result.revision;
result = await execute(directorClient, "director_state_correction", revision, {
  targetStatus: "paused",
  reason: "Regolamentari scaduti in parità",
});
revision = result.revision;
record("director setup preserves an expired regulation clock", result.state.match.remaining_seconds === 0 && result.state.match.status === "paused", `${result.state.match.remaining_seconds}s`);

result = await execute(directorClient, "director_score_correction", revision, {
  teamId: initial.home.team_id,
  amount: 5,
  reason: "Parità rehearsal lato home",
});
revision = result.revision;
result = await execute(directorClient, "director_score_correction", revision, {
  teamId: initial.away.team_id,
  amount: 5,
  reason: "Parità rehearsal lato away",
});
revision = result.revision;
result = await execute(scorekeeperClient, "enter_overtime", revision);
revision = result.revision;
record("ENTER OVERTIME requires zero clock and tied score", result.state.match.status === "overtime" && result.state.home.score === result.state.away.score, `${result.state.home.score}–${result.state.away.score}`);

result = await execute(scorekeeperClient, "add_points", revision, { teamId: initial.away.team_id, amount: 2 });
revision = result.revision;
record("overtime tracks first-to-2 separately", result.state.away.overtime_points === 2, `${result.state.away.overtime_points} OT points`);
result = await execute(scorekeeperClient, "finalize", revision);
revision = result.revision;
record("overtime finalization publishes the correct result", result.state.match.status === "finished" && result.state.match.winner_team_id === initial.away.team_id && result.state.home.score === 5 && result.state.away.score === 7, `${result.state.home.score}–${result.state.away.score}`);

const newViewer = client();
const joinedState = await readMatch(newViewer);
record("newly opened public client joins authoritative final state", joinedState.match.version === revision && joinedState.match.status === "finished", `revision ${joinedState.match.version}`);

const { data: audit, error: auditError } = await directorClient
  .from("match_audit_events")
  .select("id,actor_id,action_type,revision,reason,before_state,after_state,delta,reverses_event_id,created_at")
  .eq("match_id", matchId)
  .order("revision");
const expectedRevisions = Array.from({ length: revision - 1 }, (_, index) => index + 2);
record(
  "audit reconstructs every successful revision",
  !auditError && audit?.length === expectedRevisions.length && audit.every((event, index) => event.revision === expectedRevisions[index] && event.actor_id && event.before_state && event.after_state && event.delta && event.created_at),
  auditError ? "denied" : `${audit?.length ?? 0} immutable events`,
);
record("audit preserves undo linkage", audit?.some((event) => event.action_type === "undo" && event.reverses_event_id), "linked");
record("audit preserves correction reasons", audit?.filter((event) => event.action_type.startsWith("director_")).every((event) => typeof event.reason === "string" && event.reason.length >= 8), "reasoned");

const auditId = audit?.[0]?.id;
const { data: auditUpdate, error: auditUpdateError } = await scorekeeperClient
  .from("match_audit_events")
  .update({ reason: "tamper attempt" })
  .eq("id", auditId)
  .select("id");
record("normal operators cannot edit audit history", Boolean(auditUpdateError) || !auditUpdate?.length, auditUpdateError ? "denied" : `${auditUpdate?.length ?? 0} rows`);
const { error: receiptReadError } = await directorClient.from("match_command_receipts").select("idempotency_key").limit(1);
record("command receipts remain hidden from both staff roles", Boolean(receiptReadError), receiptReadError ? "denied" : "unexpectedly readable");

const { data: standings, error: standingsError } = await publicClient
  .from("standings")
  .select("team_id,played,wins,losses,points_for,points_against,source_version")
  .eq("group_id", initial.match.group_id)
  .in("team_id", [initial.home.team_id, initial.away.team_id]);
const winnerStanding = standings?.find((standing) => standing.team_id === initial.away.team_id);
const loserStanding = standings?.find((standing) => standing.team_id === initial.home.team_id);
record(
  "finalization refreshes public standings at the final revision",
  !standingsError && winnerStanding?.source_version === revision && loserStanding?.source_version === revision && winnerStanding.wins > 0 && loserStanding.losses > 0,
  standingsError ? "failed" : `winner ${winnerStanding?.wins}W / loser ${loserStanding?.losses}L / source R${revision}`,
);

await unsubscribeRealtime();
await Promise.all([directorClient.auth.signOut({ scope: "local" }), scorekeeperClient.auth.signOut({ scope: "local" })]);
publicClient.realtime.disconnect();

console.table(results);
console.log(`M2C hosted rehearsal passed ${results.length}/${results.length} checks; final revision ${revision}.`);
