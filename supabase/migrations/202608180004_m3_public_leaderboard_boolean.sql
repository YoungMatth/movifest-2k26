-- Keep the anonymous public contract explicit: SQL equality against a null
-- current-player id must serialize as false, never JSON null.

create or replace function public.prediction_public_payload(target_tournament_id uuid, current_player_id uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  settings_row public.prediction_settings%rowtype;
  match_payload jsonb;
  leaderboard_payload jsonb;
begin
  select * into settings_row
  from public.prediction_settings settings
  where settings.tournament_id = target_tournament_id;

  if not found then
    return jsonb_build_object(
      'settings', jsonb_build_object('isEnabled', false, 'correctPickPoints', 1, 'prizeCopy', 'Prize details coming soon.'),
      'matches', '[]'::jsonb,
      'leaderboard', '[]'::jsonb
    );
  end if;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'matchId', match_row.id,
      'availability', case
        when prediction_match.cancelled_at is not null or match_row.status = 'cancelled' then 'cancelled'
        when settings_row.is_enabled and prediction_match.is_enabled and match_row.status in ('scheduled', 'ready') then 'open'
        else 'locked'
      end
    ) order by match_row.scheduled_at, match_row.id
  ), '[]'::jsonb)
  into match_payload
  from public.prediction_matches prediction_match
  join public.matches match_row on match_row.id = prediction_match.match_id
  where prediction_match.tournament_id = target_tournament_id
    and match_row.is_published;

  with ranked as (
    select
      row_number() over (
        order by stats.score desc, stats.correct_predictions desc,
          stats.total_predictions desc, lower(stats.display_name), stats.player_id
      )::integer as rank,
      stats.*
    from public.prediction_leaderboard_stats(target_tournament_id) stats
  )
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'rank', ranked.rank,
      'displayName', ranked.display_name,
      'teamName', ranked.team_name,
      'teamShortName', ranked.team_short_name,
      'correctPredictions', ranked.correct_predictions,
      'totalPredictions', ranked.total_predictions,
      'score', ranked.score,
      'currentStreak', ranked.current_streak,
      'isCurrentPlayer', coalesce(ranked.player_id = current_player_id, false)
    ) order by ranked.rank
  ), '[]'::jsonb)
  into leaderboard_payload
  from ranked;

  return jsonb_build_object(
    'settings', jsonb_build_object(
      'isEnabled', settings_row.is_enabled,
      'correctPickPoints', settings_row.correct_pick_points,
      'prizeCopy', settings_row.prize_copy
    ),
    'matches', match_payload,
    'leaderboard', leaderboard_payload
  );
end;
$$;

revoke all on function public.prediction_public_payload(uuid, uuid) from public, anon, authenticated;
