export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.15"
  }
  public: {
    Tables: {
      announcements: {
        Row: {
          body: string
          created_at: string
          ends_at: string | null
          id: string
          is_published: boolean
          severity: string
          starts_at: string
          title: string
          tournament_id: string
          updated_at: string
        }
        Insert: {
          body: string
          created_at?: string
          ends_at?: string | null
          id?: string
          is_published?: boolean
          severity?: string
          starts_at: string
          title: string
          tournament_id: string
          updated_at?: string
        }
        Update: {
          body?: string
          created_at?: string
          ends_at?: string | null
          id?: string
          is_published?: boolean
          severity?: string
          starts_at?: string
          title?: string
          tournament_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "announcements_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      courts: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          name: string
          short_name: string
          sort_order: number
          tournament_id: string
          updated_at: string
          venue_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          short_name: string
          sort_order?: number
          tournament_id: string
          updated_at?: string
          venue_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          short_name?: string
          sort_order?: number
          tournament_id?: string
          updated_at?: string
          venue_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "courts_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "courts_venue_id_tournament_id_fkey"
            columns: ["venue_id", "tournament_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id", "tournament_id"]
          },
        ]
      }
      group_memberships: {
        Row: {
          created_at: string
          group_id: string
          id: string
          seed: number | null
          team_id: string
          tournament_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          group_id: string
          id?: string
          seed?: number | null
          team_id: string
          tournament_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          group_id?: string
          id?: string
          seed?: number | null
          team_id?: string
          tournament_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_memberships_group_id_tournament_id_fkey"
            columns: ["group_id", "tournament_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id", "tournament_id"]
          },
          {
            foreignKeyName: "group_memberships_team_id_tournament_id_fkey"
            columns: ["team_id", "tournament_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id", "tournament_id"]
          },
          {
            foreignKeyName: "group_memberships_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      groups: {
        Row: {
          created_at: string
          id: string
          name: string
          slug: string
          sort_order: number
          stage_id: string
          tournament_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          slug: string
          sort_order?: number
          stage_id: string
          tournament_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          slug?: string
          sort_order?: number
          stage_id?: string
          tournament_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "groups_stage_id_tournament_id_fkey"
            columns: ["stage_id", "tournament_id"]
            isOneToOne: false
            referencedRelation: "stages"
            referencedColumns: ["id", "tournament_id"]
          },
          {
            foreignKeyName: "groups_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      match_audit_events: {
        Row: {
          action_type: string
          actor_id: string
          after_state: Json
          before_state: Json
          command_id: string
          created_at: string
          delta: Json
          id: string
          is_reversible: boolean
          match_id: string
          reason: string | null
          reverses_event_id: string | null
          revision: number
          tournament_id: string
        }
        Insert: {
          action_type: string
          actor_id: string
          after_state: Json
          before_state: Json
          command_id: string
          created_at?: string
          delta?: Json
          id?: string
          is_reversible?: boolean
          match_id: string
          reason?: string | null
          reverses_event_id?: string | null
          revision: number
          tournament_id: string
        }
        Update: {
          action_type?: string
          actor_id?: string
          after_state?: Json
          before_state?: Json
          command_id?: string
          created_at?: string
          delta?: Json
          id?: string
          is_reversible?: boolean
          match_id?: string
          reason?: string | null
          reverses_event_id?: string | null
          revision?: number
          tournament_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "match_audit_events_command_id_fkey"
            columns: ["command_id"]
            isOneToOne: true
            referencedRelation: "match_command_receipts"
            referencedColumns: ["idempotency_key"]
          },
          {
            foreignKeyName: "match_audit_events_match_id_tournament_id_fkey"
            columns: ["match_id", "tournament_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id", "tournament_id"]
          },
          {
            foreignKeyName: "match_audit_events_reverses_event_id_fkey"
            columns: ["reverses_event_id"]
            isOneToOne: false
            referencedRelation: "match_audit_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_audit_events_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      match_command_receipts: {
        Row: {
          actor_id: string
          amount: number | null
          command_type: string
          created_at: string
          expected_revision: number
          idempotency_key: string
          match_id: string
          reason: string | null
          result: Json
          result_revision: number
          target_status: string | null
          team_id: string | null
          tournament_id: string
        }
        Insert: {
          actor_id: string
          amount?: number | null
          command_type: string
          created_at?: string
          expected_revision: number
          idempotency_key: string
          match_id: string
          reason?: string | null
          result: Json
          result_revision: number
          target_status?: string | null
          team_id?: string | null
          tournament_id: string
        }
        Update: {
          actor_id?: string
          amount?: number | null
          command_type?: string
          created_at?: string
          expected_revision?: number
          idempotency_key?: string
          match_id?: string
          reason?: string | null
          result?: Json
          result_revision?: number
          target_status?: string | null
          team_id?: string | null
          tournament_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "match_command_receipts_match_id_tournament_id_fkey"
            columns: ["match_id", "tournament_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id", "tournament_id"]
          },
          {
            foreignKeyName: "match_command_receipts_team_id_tournament_id_fkey"
            columns: ["team_id", "tournament_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id", "tournament_id"]
          },
          {
            foreignKeyName: "match_command_receipts_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      match_participants: {
        Row: {
          created_at: string
          id: string
          match_id: string
          overtime_points: number
          score: number
          side: string
          team_fouls: number
          team_id: string
          timeouts_remaining: number
          tournament_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          match_id: string
          overtime_points?: number
          score?: number
          side: string
          team_fouls?: number
          team_id: string
          timeouts_remaining?: number
          tournament_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          match_id?: string
          overtime_points?: number
          score?: number
          side?: string
          team_fouls?: number
          team_id?: string
          timeouts_remaining?: number
          tournament_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "match_participants_match_id_tournament_id_fkey"
            columns: ["match_id", "tournament_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id", "tournament_id"]
          },
          {
            foreignKeyName: "match_participants_team_id_tournament_id_fkey"
            columns: ["team_id", "tournament_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id", "tournament_id"]
          },
          {
            foreignKeyName: "match_participants_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      matches: {
        Row: {
          clock_updated_at: string | null
          court_id: string
          created_at: string
          duration_seconds: number
          ended_at: string | null
          group_id: string | null
          id: string
          is_published: boolean
          last_play: string | null
          overtime_started_at: string | null
          paused_at: string | null
          possession_team_id: string | null
          remaining_seconds: number
          round_label: string
          scheduled_at: string
          sequence: number
          shot_clock_seconds: number
          stage_id: string
          started_at: string | null
          status: string
          target_score: number
          tournament_id: string
          updated_at: string
          version: number
          winner_team_id: string | null
        }
        Insert: {
          clock_updated_at?: string | null
          court_id: string
          created_at?: string
          duration_seconds?: number
          ended_at?: string | null
          group_id?: string | null
          id?: string
          is_published?: boolean
          last_play?: string | null
          overtime_started_at?: string | null
          paused_at?: string | null
          possession_team_id?: string | null
          remaining_seconds?: number
          round_label: string
          scheduled_at: string
          sequence?: number
          shot_clock_seconds?: number
          stage_id: string
          started_at?: string | null
          status?: string
          target_score?: number
          tournament_id: string
          updated_at?: string
          version?: number
          winner_team_id?: string | null
        }
        Update: {
          clock_updated_at?: string | null
          court_id?: string
          created_at?: string
          duration_seconds?: number
          ended_at?: string | null
          group_id?: string | null
          id?: string
          is_published?: boolean
          last_play?: string | null
          overtime_started_at?: string | null
          paused_at?: string | null
          possession_team_id?: string | null
          remaining_seconds?: number
          round_label?: string
          scheduled_at?: string
          sequence?: number
          shot_clock_seconds?: number
          stage_id?: string
          started_at?: string | null
          status?: string
          target_score?: number
          tournament_id?: string
          updated_at?: string
          version?: number
          winner_team_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "matches_court_id_tournament_id_fkey"
            columns: ["court_id", "tournament_id"]
            isOneToOne: false
            referencedRelation: "courts"
            referencedColumns: ["id", "tournament_id"]
          },
          {
            foreignKeyName: "matches_group_id_tournament_id_stage_id_fkey"
            columns: ["group_id", "tournament_id", "stage_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id", "tournament_id", "stage_id"]
          },
          {
            foreignKeyName: "matches_possession_team_id_tournament_id_fkey"
            columns: ["possession_team_id", "tournament_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id", "tournament_id"]
          },
          {
            foreignKeyName: "matches_stage_id_tournament_id_fkey"
            columns: ["stage_id", "tournament_id"]
            isOneToOne: false
            referencedRelation: "stages"
            referencedColumns: ["id", "tournament_id"]
          },
          {
            foreignKeyName: "matches_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_winner_team_id_tournament_id_fkey"
            columns: ["winner_team_id", "tournament_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id", "tournament_id"]
          },
        ]
      }
      player_access_credentials: {
        Row: {
          code_hash: string
          code_hint: string
          code_lookup: string
          created_at: string
          generation: number
          id: string
          invalidated_at: string | null
          is_active: boolean
          issued_at: string
          player_id: string
          tournament_id: string
          updated_at: string
        }
        Insert: {
          code_hash: string
          code_hint: string
          code_lookup: string
          created_at?: string
          generation?: number
          id?: string
          invalidated_at?: string | null
          is_active?: boolean
          issued_at?: string
          player_id: string
          tournament_id: string
          updated_at?: string
        }
        Update: {
          code_hash?: string
          code_hint?: string
          code_lookup?: string
          created_at?: string
          generation?: number
          id?: string
          invalidated_at?: string | null
          is_active?: boolean
          issued_at?: string
          player_id?: string
          tournament_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "player_access_credentials_player_id_tournament_id_fkey"
            columns: ["player_id", "tournament_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id", "tournament_id"]
          },
          {
            foreignKeyName: "player_access_credentials_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      player_prediction_sessions: {
        Row: {
          created_at: string
          credential_id: string
          expires_at: string
          id: string
          last_seen_at: string
          player_id: string
          revoked_at: string | null
          token_hash: string
          tournament_id: string
        }
        Insert: {
          created_at?: string
          credential_id: string
          expires_at: string
          id?: string
          last_seen_at?: string
          player_id: string
          revoked_at?: string | null
          token_hash: string
          tournament_id: string
        }
        Update: {
          created_at?: string
          credential_id?: string
          expires_at?: string
          id?: string
          last_seen_at?: string
          player_id?: string
          revoked_at?: string | null
          token_hash?: string
          tournament_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "player_prediction_sessions_credential_id_tournament_id_fkey"
            columns: ["credential_id", "tournament_id"]
            isOneToOne: false
            referencedRelation: "player_access_credentials"
            referencedColumns: ["id", "tournament_id"]
          },
          {
            foreignKeyName: "player_prediction_sessions_player_id_tournament_id_fkey"
            columns: ["player_id", "tournament_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id", "tournament_id"]
          },
          {
            foreignKeyName: "player_prediction_sessions_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      players: {
        Row: {
          city: string
          created_at: string
          display_name: string
          id: string
          is_published: boolean
          number: number
          profile_id: string | null
          slug: string
          tournament_id: string
          updated_at: string
        }
        Insert: {
          city?: string
          created_at?: string
          display_name: string
          id?: string
          is_published?: boolean
          number: number
          profile_id?: string | null
          slug: string
          tournament_id: string
          updated_at?: string
        }
        Update: {
          city?: string
          created_at?: string
          display_name?: string
          id?: string
          is_published?: boolean
          number?: number
          profile_id?: string | null
          slug?: string
          tournament_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "players_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      prediction_admin_audit_events: {
        Row: {
          action_type: string
          actor_id: string
          created_at: string
          id: string
          match_id: string | null
          metadata: Json
          player_id: string | null
          prediction_id: string | null
          reason: string
          tournament_id: string
        }
        Insert: {
          action_type: string
          actor_id: string
          created_at?: string
          id?: string
          match_id?: string | null
          metadata?: Json
          player_id?: string | null
          prediction_id?: string | null
          reason: string
          tournament_id: string
        }
        Update: {
          action_type?: string
          actor_id?: string
          created_at?: string
          id?: string
          match_id?: string | null
          metadata?: Json
          player_id?: string | null
          prediction_id?: string | null
          reason?: string
          tournament_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "prediction_admin_audit_events_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prediction_admin_audit_events_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prediction_admin_audit_events_prediction_id_fkey"
            columns: ["prediction_id"]
            isOneToOne: false
            referencedRelation: "predictions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prediction_admin_audit_events_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      prediction_matches: {
        Row: {
          cancellation_reason: string | null
          cancelled_at: string | null
          created_at: string
          is_enabled: boolean
          match_id: string
          tournament_id: string
          updated_at: string
        }
        Insert: {
          cancellation_reason?: string | null
          cancelled_at?: string | null
          created_at?: string
          is_enabled?: boolean
          match_id: string
          tournament_id: string
          updated_at?: string
        }
        Update: {
          cancellation_reason?: string | null
          cancelled_at?: string | null
          created_at?: string
          is_enabled?: boolean
          match_id?: string
          tournament_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "prediction_matches_match_id_tournament_id_fkey"
            columns: ["match_id", "tournament_id"]
            isOneToOne: true
            referencedRelation: "matches"
            referencedColumns: ["id", "tournament_id"]
          },
        ]
      }
      prediction_settings: {
        Row: {
          correct_pick_points: number
          created_at: string
          is_enabled: boolean
          prize_copy: string
          tournament_id: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          correct_pick_points?: number
          created_at?: string
          is_enabled?: boolean
          prize_copy?: string
          tournament_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          correct_pick_points?: number
          created_at?: string
          is_enabled?: boolean
          prize_copy?: string
          tournament_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "prediction_settings_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: true
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      predictions: {
        Row: {
          created_at: string
          id: string
          invalidated_at: string | null
          invalidated_by: string | null
          invalidation_reason: string | null
          is_correct: boolean | null
          match_id: string
          player_id: string
          points_awarded: number
          resolved_at: string | null
          selected_team_id: string
          tournament_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          invalidated_at?: string | null
          invalidated_by?: string | null
          invalidation_reason?: string | null
          is_correct?: boolean | null
          match_id: string
          player_id: string
          points_awarded?: number
          resolved_at?: string | null
          selected_team_id: string
          tournament_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          invalidated_at?: string | null
          invalidated_by?: string | null
          invalidation_reason?: string | null
          is_correct?: boolean | null
          match_id?: string
          player_id?: string
          points_awarded?: number
          resolved_at?: string | null
          selected_team_id?: string
          tournament_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "predictions_match_id_selected_team_id_fkey"
            columns: ["match_id", "selected_team_id"]
            isOneToOne: false
            referencedRelation: "match_participants"
            referencedColumns: ["match_id", "team_id"]
          },
          {
            foreignKeyName: "predictions_match_id_tournament_id_fkey"
            columns: ["match_id", "tournament_id"]
            isOneToOne: false
            referencedRelation: "prediction_matches"
            referencedColumns: ["match_id", "tournament_id"]
          },
          {
            foreignKeyName: "predictions_player_id_tournament_id_fkey"
            columns: ["player_id", "tournament_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id", "tournament_id"]
          },
          {
            foreignKeyName: "predictions_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      shooting_audit_events: {
        Row: {
          action: string
          actor_id: string
          actor_role: string
          after_state: Json
          before_state: Json
          contest_id: string
          created_at: string
          delta: Json
          id: string
          participant_id: string | null
          reason: string | null
          round_id: string | null
          run_id: string | null
          tournament_id: string
        }
        Insert: {
          action: string
          actor_id: string
          actor_role: string
          after_state?: Json
          before_state?: Json
          contest_id: string
          created_at?: string
          delta?: Json
          id?: string
          participant_id?: string | null
          reason?: string | null
          round_id?: string | null
          run_id?: string | null
          tournament_id: string
        }
        Update: {
          action?: string
          actor_id?: string
          actor_role?: string
          after_state?: Json
          before_state?: Json
          contest_id?: string
          created_at?: string
          delta?: Json
          id?: string
          participant_id?: string | null
          reason?: string | null
          round_id?: string | null
          run_id?: string | null
          tournament_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shooting_audit_events_contest_id_tournament_id_fkey"
            columns: ["contest_id", "tournament_id"]
            isOneToOne: false
            referencedRelation: "shooting_contests"
            referencedColumns: ["id", "tournament_id"]
          },
          {
            foreignKeyName: "shooting_audit_events_participant_id_tournament_id_contest_fkey"
            columns: ["participant_id", "tournament_id", "contest_id"]
            isOneToOne: false
            referencedRelation: "shooting_participants"
            referencedColumns: ["id", "tournament_id", "contest_id"]
          },
          {
            foreignKeyName: "shooting_audit_events_round_id_tournament_id_contest_id_fkey"
            columns: ["round_id", "tournament_id", "contest_id"]
            isOneToOne: false
            referencedRelation: "shooting_rounds"
            referencedColumns: ["id", "tournament_id", "contest_id"]
          },
          {
            foreignKeyName: "shooting_audit_events_run_id_tournament_id_contest_id_fkey"
            columns: ["run_id", "tournament_id", "contest_id"]
            isOneToOne: false
            referencedRelation: "shooting_runs"
            referencedColumns: ["id", "tournament_id", "contest_id"]
          },
          {
            foreignKeyName: "shooting_audit_events_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      shooting_command_receipts: {
        Row: {
          actor_id: string
          command_type: string
          contest_id: string
          created_at: string
          expected_revision: number
          id: string
          idempotency_key: string
          payload: Json
          result: Json
          result_revision: number
          tournament_id: string
        }
        Insert: {
          actor_id: string
          command_type: string
          contest_id: string
          created_at?: string
          expected_revision: number
          id?: string
          idempotency_key: string
          payload?: Json
          result: Json
          result_revision: number
          tournament_id: string
        }
        Update: {
          actor_id?: string
          command_type?: string
          contest_id?: string
          created_at?: string
          expected_revision?: number
          id?: string
          idempotency_key?: string
          payload?: Json
          result?: Json
          result_revision?: number
          tournament_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shooting_command_receipts_contest_id_tournament_id_fkey"
            columns: ["contest_id", "tournament_id"]
            isOneToOne: false
            referencedRelation: "shooting_contests"
            referencedColumns: ["id", "tournament_id"]
          },
          {
            foreignKeyName: "shooting_command_receipts_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      shooting_contests: {
        Row: {
          active_round_id: string | null
          completed_at: string | null
          created_at: string
          current_run_id: string | null
          id: string
          is_published: boolean
          name: string
          scheduled_at: string
          slug: string
          started_at: string | null
          status: string
          tournament_id: string
          updated_at: string
          version: number
          winner_participant_id: string | null
        }
        Insert: {
          active_round_id?: string | null
          completed_at?: string | null
          created_at?: string
          current_run_id?: string | null
          id?: string
          is_published?: boolean
          name: string
          scheduled_at: string
          slug: string
          started_at?: string | null
          status?: string
          tournament_id: string
          updated_at?: string
          version?: number
          winner_participant_id?: string | null
        }
        Update: {
          active_round_id?: string | null
          completed_at?: string | null
          created_at?: string
          current_run_id?: string | null
          id?: string
          is_published?: boolean
          name?: string
          scheduled_at?: string
          slug?: string
          started_at?: string | null
          status?: string
          tournament_id?: string
          updated_at?: string
          version?: number
          winner_participant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "shooting_contests_active_round_fkey"
            columns: ["active_round_id", "tournament_id", "id"]
            isOneToOne: false
            referencedRelation: "shooting_rounds"
            referencedColumns: ["id", "tournament_id", "contest_id"]
          },
          {
            foreignKeyName: "shooting_contests_current_run_fkey"
            columns: ["current_run_id", "tournament_id", "id"]
            isOneToOne: false
            referencedRelation: "shooting_runs"
            referencedColumns: ["id", "tournament_id", "contest_id"]
          },
          {
            foreignKeyName: "shooting_contests_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shooting_contests_winner_participant_fkey"
            columns: ["winner_participant_id", "tournament_id", "id"]
            isOneToOne: false
            referencedRelation: "shooting_participants"
            referencedColumns: ["id", "tournament_id", "contest_id"]
          },
        ]
      }
      shooting_participants: {
        Row: {
          contest_id: string
          created_at: string
          guest_name: string | null
          guest_team_name: string | null
          id: string
          player_id: string | null
          sort_order: number
          status: string
          tournament_id: string
          updated_at: string
        }
        Insert: {
          contest_id: string
          created_at?: string
          guest_name?: string | null
          guest_team_name?: string | null
          id?: string
          player_id?: string | null
          sort_order: number
          status?: string
          tournament_id: string
          updated_at?: string
        }
        Update: {
          contest_id?: string
          created_at?: string
          guest_name?: string | null
          guest_team_name?: string | null
          id?: string
          player_id?: string | null
          sort_order?: number
          status?: string
          tournament_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shooting_participants_contest_id_tournament_id_fkey"
            columns: ["contest_id", "tournament_id"]
            isOneToOne: false
            referencedRelation: "shooting_contests"
            referencedColumns: ["id", "tournament_id"]
          },
          {
            foreignKeyName: "shooting_participants_player_id_tournament_id_fkey"
            columns: ["player_id", "tournament_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id", "tournament_id"]
          },
          {
            foreignKeyName: "shooting_participants_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      shooting_public_updates: {
        Row: {
          contest_id: string
          revision: number
          tournament_id: string
          updated_at: string
        }
        Insert: {
          contest_id: string
          revision: number
          tournament_id: string
          updated_at?: string
        }
        Update: {
          contest_id?: string
          revision?: number
          tournament_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shooting_public_updates_contest_id_tournament_id_fkey"
            columns: ["contest_id", "tournament_id"]
            isOneToOne: false
            referencedRelation: "shooting_contests"
            referencedColumns: ["id", "tournament_id"]
          },
          {
            foreignKeyName: "shooting_public_updates_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      shooting_round_entries: {
        Row: {
          confirmed_rank: number | null
          contest_id: string
          created_at: string
          id: string
          participant_id: string
          qualification_state: string
          round_id: string
          seed_order: number
          tie_resolution_order: number | null
          tournament_id: string
          updated_at: string
        }
        Insert: {
          confirmed_rank?: number | null
          contest_id: string
          created_at?: string
          id?: string
          participant_id: string
          qualification_state?: string
          round_id: string
          seed_order: number
          tie_resolution_order?: number | null
          tournament_id: string
          updated_at?: string
        }
        Update: {
          confirmed_rank?: number | null
          contest_id?: string
          created_at?: string
          id?: string
          participant_id?: string
          qualification_state?: string
          round_id?: string
          seed_order?: number
          tie_resolution_order?: number | null
          tournament_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shooting_round_entries_participant_id_tournament_id_contes_fkey"
            columns: ["participant_id", "tournament_id", "contest_id"]
            isOneToOne: false
            referencedRelation: "shooting_participants"
            referencedColumns: ["id", "tournament_id", "contest_id"]
          },
          {
            foreignKeyName: "shooting_round_entries_round_id_tournament_id_contest_id_fkey"
            columns: ["round_id", "tournament_id", "contest_id"]
            isOneToOne: false
            referencedRelation: "shooting_rounds"
            referencedColumns: ["id", "tournament_id", "contest_id"]
          },
          {
            foreignKeyName: "shooting_round_entries_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      shooting_rounds: {
        Row: {
          advancing_count: number | null
          completed_at: string | null
          contest_id: string
          created_at: string
          id: string
          label: string
          name: string
          opened_at: string | null
          scoring_config: Json
          scoring_mode: string
          sequence: number
          status: string
          tournament_id: string
          updated_at: string
        }
        Insert: {
          advancing_count?: number | null
          completed_at?: string | null
          contest_id: string
          created_at?: string
          id?: string
          label: string
          name: string
          opened_at?: string | null
          scoring_config?: Json
          scoring_mode?: string
          sequence: number
          status?: string
          tournament_id: string
          updated_at?: string
        }
        Update: {
          advancing_count?: number | null
          completed_at?: string | null
          contest_id?: string
          created_at?: string
          id?: string
          label?: string
          name?: string
          opened_at?: string | null
          scoring_config?: Json
          scoring_mode?: string
          sequence?: number
          status?: string
          tournament_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shooting_rounds_contest_id_tournament_id_fkey"
            columns: ["contest_id", "tournament_id"]
            isOneToOne: false
            referencedRelation: "shooting_contests"
            referencedColumns: ["id", "tournament_id"]
          },
          {
            foreignKeyName: "shooting_rounds_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      shooting_runs: {
        Row: {
          completed_at: string | null
          contest_id: string
          created_at: string
          id: string
          participant_id: string
          revision: number
          round_entry_id: string
          round_id: string
          run_type: string
          score: number | null
          score_breakdown: Json | null
          sequence: number
          started_at: string | null
          status: string
          tournament_id: string
          updated_at: string
        }
        Insert: {
          completed_at?: string | null
          contest_id: string
          created_at?: string
          id?: string
          participant_id: string
          revision?: number
          round_entry_id: string
          round_id: string
          run_type?: string
          score?: number | null
          score_breakdown?: Json | null
          sequence: number
          started_at?: string | null
          status?: string
          tournament_id: string
          updated_at?: string
        }
        Update: {
          completed_at?: string | null
          contest_id?: string
          created_at?: string
          id?: string
          participant_id?: string
          revision?: number
          round_entry_id?: string
          round_id?: string
          run_type?: string
          score?: number | null
          score_breakdown?: Json | null
          sequence?: number
          started_at?: string | null
          status?: string
          tournament_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shooting_runs_participant_id_tournament_id_contest_id_fkey"
            columns: ["participant_id", "tournament_id", "contest_id"]
            isOneToOne: false
            referencedRelation: "shooting_participants"
            referencedColumns: ["id", "tournament_id", "contest_id"]
          },
          {
            foreignKeyName: "shooting_runs_round_entry_id_tournament_id_contest_id_roun_fkey"
            columns: [
              "round_entry_id",
              "tournament_id",
              "contest_id",
              "round_id",
            ]
            isOneToOne: false
            referencedRelation: "shooting_round_entries"
            referencedColumns: ["id", "tournament_id", "contest_id", "round_id"]
          },
          {
            foreignKeyName: "shooting_runs_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      sponsors: {
        Row: {
          active_from: string | null
          active_until: string | null
          created_at: string
          id: string
          is_active: boolean
          name: string
          sort_order: number
          target_url: string | null
          tier: string
          tournament_id: string
          updated_at: string
        }
        Insert: {
          active_from?: string | null
          active_until?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          sort_order?: number
          target_url?: string | null
          tier: string
          tournament_id: string
          updated_at?: string
        }
        Update: {
          active_from?: string | null
          active_until?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          sort_order?: number
          target_url?: string | null
          tier?: string
          tournament_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sponsors_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      stages: {
        Row: {
          created_at: string
          id: string
          kind: string
          name: string
          sequence: number
          settings: Json
          status: string
          tournament_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          kind: string
          name: string
          sequence: number
          settings?: Json
          status?: string
          tournament_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          name?: string
          sequence?: number
          settings?: Json
          status?: string
          tournament_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "stages_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      standings: {
        Row: {
          computed_at: string
          group_id: string
          id: string
          losses: number
          played: number
          point_difference: number | null
          points_against: number
          points_for: number
          rank: number | null
          source_version: number
          team_id: string
          tie_break: Json
          tournament_id: string
          wins: number
        }
        Insert: {
          computed_at?: string
          group_id: string
          id?: string
          losses?: number
          played?: number
          point_difference?: number | null
          points_against?: number
          points_for?: number
          rank?: number | null
          source_version?: number
          team_id: string
          tie_break?: Json
          tournament_id: string
          wins?: number
        }
        Update: {
          computed_at?: string
          group_id?: string
          id?: string
          losses?: number
          played?: number
          point_difference?: number | null
          points_against?: number
          points_for?: number
          rank?: number | null
          source_version?: number
          team_id?: string
          tie_break?: Json
          tournament_id?: string
          wins?: number
        }
        Relationships: [
          {
            foreignKeyName: "standings_group_id_tournament_id_fkey"
            columns: ["group_id", "tournament_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id", "tournament_id"]
          },
          {
            foreignKeyName: "standings_team_id_tournament_id_fkey"
            columns: ["team_id", "tournament_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id", "tournament_id"]
          },
          {
            foreignKeyName: "standings_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      team_roster_entries: {
        Row: {
          approved_at: string | null
          created_at: string
          id: string
          player_id: string
          role: string
          status: string
          team_id: string
          tournament_id: string
          updated_at: string
        }
        Insert: {
          approved_at?: string | null
          created_at?: string
          id?: string
          player_id: string
          role?: string
          status?: string
          team_id: string
          tournament_id: string
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          created_at?: string
          id?: string
          player_id?: string
          role?: string
          status?: string
          team_id?: string
          tournament_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_roster_entries_player_id_tournament_id_fkey"
            columns: ["player_id", "tournament_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id", "tournament_id"]
          },
          {
            foreignKeyName: "team_roster_entries_team_id_tournament_id_fkey"
            columns: ["team_id", "tournament_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id", "tournament_id"]
          },
          {
            foreignKeyName: "team_roster_entries_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      teams: {
        Row: {
          city: string
          created_at: string
          id: string
          is_published: boolean
          mark: string
          name: string
          primary_color: string
          secondary_color: string
          short_name: string
          slug: string
          status: string
          tournament_id: string
          updated_at: string
        }
        Insert: {
          city?: string
          created_at?: string
          id?: string
          is_published?: boolean
          mark: string
          name: string
          primary_color: string
          secondary_color: string
          short_name: string
          slug: string
          status?: string
          tournament_id: string
          updated_at?: string
        }
        Update: {
          city?: string
          created_at?: string
          id?: string
          is_published?: boolean
          mark?: string
          name?: string
          primary_color?: string
          secondary_color?: string
          short_name?: string
          slug?: string
          status?: string
          tournament_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "teams_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_memberships: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          profile_id: string
          role: string
          tournament_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          profile_id: string
          role: string
          tournament_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          profile_id?: string
          role?: string
          tournament_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournament_memberships_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      tournaments: {
        Row: {
          created_at: string
          ends_at: string
          format_label: string
          id: string
          is_published: boolean
          name: string
          published_at: string | null
          rules: Json
          settings: Json
          short_name: string
          slug: string
          starts_at: string
          status: string
          timezone: string
          updated_at: string
          venue_id: string | null
        }
        Insert: {
          created_at?: string
          ends_at: string
          format_label: string
          id?: string
          is_published?: boolean
          name: string
          published_at?: string | null
          rules?: Json
          settings?: Json
          short_name: string
          slug: string
          starts_at: string
          status?: string
          timezone?: string
          updated_at?: string
          venue_id?: string | null
        }
        Update: {
          created_at?: string
          ends_at?: string
          format_label?: string
          id?: string
          is_published?: boolean
          name?: string
          published_at?: string | null
          rules?: Json
          settings?: Json
          short_name?: string
          slug?: string
          starts_at?: string
          status?: string
          timezone?: string
          updated_at?: string
          venue_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tournaments_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      venues: {
        Row: {
          address: string
          created_at: string
          id: string
          name: string
          tournament_id: string
          updated_at: string
        }
        Insert: {
          address?: string
          created_at?: string
          id?: string
          name: string
          tournament_id: string
          updated_at?: string
        }
        Update: {
          address?: string
          created_at?: string
          id?: string
          name?: string
          tournament_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "venues_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      assert_prediction_director: {
        Args: { target_tournament_id: string }
        Returns: undefined
      }
      calculate_shooting_detailed_score: {
        Args: { p_breakdown: Json; p_config: Json }
        Returns: number
      }
      claim_player_prediction_access: {
        Args: {
          access_code: string
          existing_session_token?: string
          tournament_slug: string
        }
        Returns: Json
      }
      create_shooting_contest: {
        Args: {
          contest_name: string
          contest_scheduled_at: string
          contest_slug: string
          publish_contest: boolean
          reason: string
          target_tournament_id: string
        }
        Returns: Json
      }
      execute_match_command: {
        Args: {
          p_amount?: number
          p_command_type: string
          p_expected_revision: number
          p_idempotency_key: string
          p_match_id: string
          p_reason?: string
          p_target_status?: string
          p_team_id?: string
        }
        Returns: Json
      }
      execute_shooting_command: {
        Args: {
          p_command_type: string
          p_contest_id: string
          p_expected_revision: number
          p_idempotency_key: string
          p_payload?: Json
        }
        Returns: Json
      }
      generate_player_access_code: { Args: never; Returns: string }
      get_player_prediction_feed: {
        Args: { session_token: string; tournament_slug: string }
        Returns: Json
      }
      get_prediction_admin_dashboard: {
        Args: { inspected_player_id?: string; target_tournament_id: string }
        Returns: Json
      }
      get_prediction_public_feed: {
        Args: { tournament_slug: string }
        Returns: Json
      }
      get_shooting_admin_dashboard: {
        Args: { target_tournament_id: string }
        Returns: Json
      }
      get_shooting_public_feed: {
        Args: { tournament_slug: string }
        Returns: Json
      }
      get_shooting_staff_contest_state: {
        Args: { target_contest_id: string }
        Returns: Json
      }
      invalidate_player_prediction: {
        Args: {
          reason: string
          target_prediction_id: string
          target_tournament_id: string
        }
        Returns: Json
      }
      is_published_shooting_contest: {
        Args: { target_contest_id: string; target_tournament_id: string }
        Returns: boolean
      }
      is_tournament_staff: {
        Args: { allowed_roles: string[]; target_tournament_id: string }
        Returns: boolean
      }
      match_scoring_state: { Args: { target_match_id: string }; Returns: Json }
      normalize_player_access_code: {
        Args: { raw_code: string }
        Returns: string
      }
      prediction_leaderboard_stats: {
        Args: { target_tournament_id: string }
        Returns: {
          correct_predictions: number
          current_streak: number
          display_name: string
          player_id: string
          score: number
          team_name: string
          team_short_name: string
          total_predictions: number
        }[]
      }
      prediction_public_payload: {
        Args: { current_player_id?: string; target_tournament_id: string }
        Returns: Json
      }
      prediction_sha256: { Args: { value: string }; Returns: string }
      provision_player_access_code: {
        Args: {
          reason: string
          target_player_id: string
          target_tournament_id: string
        }
        Returns: Json
      }
      recompute_group_standings: {
        Args: { target_group_id: string }
        Returns: undefined
      }
      reorder_shooting_participant: {
        Args: {
          p_contest_id: string
          p_expected_revision: number
          p_idempotency_key: string
          p_new_order: number
          p_participant_id: string
        }
        Returns: Json
      }
      resolve_player_prediction_session: {
        Args: { raw_token: string; touch_session?: boolean }
        Returns: {
          expires_at: string
          player_id: string
          session_id: string
          tournament_id: string
        }[]
      }
      resolve_predictions_for_match: {
        Args: { target_match_id: string }
        Returns: undefined
      }
      revoke_player_prediction_session: {
        Args: { session_token: string }
        Returns: boolean
      }
      shooting_contest_public_payload: {
        Args: { p_contest_id: string }
        Returns: Json
      }
      shooting_scoring_config_is_valid: {
        Args: { p_config: Json; p_mode: string }
        Returns: boolean
      }
      shooting_staff_role: {
        Args: { p_tournament_id: string }
        Returns: string
      }
      submit_player_prediction: {
        Args: {
          selected_team_id: string
          session_token: string
          target_match_id: string
        }
        Returns: Json
      }
      update_prediction_match: {
        Args: {
          cancelled: boolean
          enabled: boolean
          reason: string
          target_match_id: string
          target_tournament_id: string
        }
        Returns: Json
      }
      update_prediction_settings: {
        Args: {
          enabled: boolean
          prize_copy: string
          reason: string
          target_tournament_id: string
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
