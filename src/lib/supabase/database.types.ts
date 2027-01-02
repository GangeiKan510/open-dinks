export type DbSkillTier = "beginner" | "novice" | "intermediate" | "advanced";

export type DbSessionMode =
  | "rotating"
  | "skill_separated"
  | "king_of_court"
  | "singles"
  | "all_random"
  | "rated"
  | "court_kings"
  | "social_shuffle"
  | "couple_hunt";

export type DbBookingStatus = "pending" | "confirmed" | "cancelled";

export type DbBookingPaymentStatus = "unpaid" | "paid" | "refunded";

export type DbBookingSource = "staff" | "public";

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          display_name: string;
          theme: string;
          created_at: string;
        };
        Insert: {
          id: string;
          display_name?: string;
          theme?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          display_name?: string;
          theme?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      tournaments: {
        Row: {
          id: string;
          created_by: string;
          public_token: string;
          document: Json;
          updated_at: string;
        };
        Insert: {
          id?: string;
          created_by: string;
          public_token?: string;
          document: Json;
          updated_at?: string;
        };
        Update: {
          id?: string;
          created_by?: string;
          public_token?: string;
          document?: Json;
          updated_at?: string;
        };
        Relationships: [];
      };
      facilities: {
        Row: {
          id: string;
          slug: string;
          name: string;
          short_name: string;
          tagline: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          slug: string;
          name: string;
          short_name: string;
          tagline?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          slug?: string;
          name?: string;
          short_name?: string;
          tagline?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      facility_billing: {
        Row: {
          facility_id: string;
          trial_ends_at: string | null;
          choice_made_at: string | null;
          club_status: "none" | "active" | "past_due" | "canceled";
          club_period_end: string | null;
          club_period_start: string | null;
          club_plan: "open_play" | "club" | null;
          updated_at: string;
        };
        Insert: {
          facility_id: string;
          trial_ends_at?: string | null;
          choice_made_at?: string | null;
          club_status?: "none" | "active" | "past_due" | "canceled";
          club_period_end?: string | null;
          club_period_start?: string | null;
          club_plan?: "open_play" | "club" | null;
          updated_at?: string;
        };
        Update: {
          facility_id?: string;
          trial_ends_at?: string | null;
          choice_made_at?: string | null;
          club_status?: "none" | "active" | "past_due" | "canceled";
          club_period_end?: string | null;
          club_period_start?: string | null;
          club_plan?: "open_play" | "club" | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      tournament_passes: {
        Row: {
          id: string;
          facility_id: string;
          kind: "day" | "weekend";
          starts_on: string;
          ends_on: string;
          paymongo_checkout_id: string | null;
          source: "paid" | "club";
          tier: "mini" | "major";
          created_at: string;
        };
        Insert: {
          id?: string;
          facility_id: string;
          kind: "day" | "weekend";
          starts_on: string;
          ends_on: string;
          paymongo_checkout_id?: string | null;
          source?: "paid" | "club";
          tier?: "mini" | "major";
          created_at?: string;
        };
        Update: {
          id?: string;
          facility_id?: string;
          kind?: "day" | "weekend";
          starts_on?: string;
          ends_on?: string;
          paymongo_checkout_id?: string | null;
          source?: "paid" | "club";
          tier?: "mini" | "major";
          created_at?: string;
        };
        Relationships: [];
      };
      paymongo_payments: {
        Row: {
          checkout_id: string;
          facility_id: string;
          kind:
            | "club"
            | "club_year"
            | "events"
            | "events_year"
            | "day"
            | "mini"
            | "mini_upgrade"
            | "weekend";
          amount_centavos: number | null;
          created_at: string;
        };
        Insert: {
          checkout_id: string;
          facility_id: string;
          kind:
            | "club"
            | "club_year"
            | "events"
            | "events_year"
            | "day"
            | "mini"
            | "mini_upgrade"
            | "weekend";
          amount_centavos?: number | null;
          created_at?: string;
        };
        Update: {
          checkout_id?: string;
          facility_id?: string;
          kind?:
            | "club"
            | "club_year"
            | "events"
            | "events_year"
            | "day"
            | "mini"
            | "mini_upgrade"
            | "weekend";
          amount_centavos?: number | null;
          created_at?: string;
        };
        Relationships: [];
      };
      manual_payment_proofs: {
        Row: {
          id: string;
          facility_id: string;
          submitted_by: string;
          kind:
            | "club"
            | "club_year"
            | "events"
            | "events_year"
            | "day"
            | "mini"
            | "mini_upgrade";
          amount_centavos: number;
          list_centavos: number | null;
          discount_code: string | null;
          dates: string | null;
          storage_path: string;
          status: "pending" | "approved" | "rejected";
          review_note: string | null;
          reviewed_by: string | null;
          created_at: string;
          reviewed_at: string | null;
        };
        Insert: {
          id?: string;
          facility_id: string;
          submitted_by: string;
          kind:
            | "club"
            | "club_year"
            | "events"
            | "events_year"
            | "day"
            | "mini"
            | "mini_upgrade";
          amount_centavos: number;
          list_centavos?: number | null;
          discount_code?: string | null;
          dates?: string | null;
          storage_path: string;
          status?: "pending" | "approved" | "rejected";
          review_note?: string | null;
          reviewed_by?: string | null;
          created_at?: string;
          reviewed_at?: string | null;
        };
        Update: {
          id?: string;
          facility_id?: string;
          submitted_by?: string;
          kind?:
            | "club"
            | "club_year"
            | "events"
            | "events_year"
            | "day"
            | "mini"
            | "mini_upgrade";
          amount_centavos?: number;
          list_centavos?: number | null;
          discount_code?: string | null;
          dates?: string | null;
          storage_path?: string;
          status?: "pending" | "approved" | "rejected";
          review_note?: string | null;
          reviewed_by?: string | null;
          created_at?: string;
          reviewed_at?: string | null;
        };
        Relationships: [];
      };
      billing_allowlist: {
        Row: {
          email: string;
          created_at: string;
        };
        Insert: {
          email: string;
          created_at?: string;
        };
        Update: {
          email?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      discount_codes: {
        Row: {
          id: string;
          code: string;
          applies_to: "club" | "day" | "any";
          percent_off: number | null;
          amount_off_centavos: number | null;
          active: boolean;
          expires_on: string | null;
          max_redemptions: number | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          code: string;
          applies_to: "club" | "day" | "any";
          percent_off?: number | null;
          amount_off_centavos?: number | null;
          active?: boolean;
          expires_on?: string | null;
          max_redemptions?: number | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          code?: string;
          applies_to?: "club" | "day" | "any";
          percent_off?: number | null;
          amount_off_centavos?: number | null;
          active?: boolean;
          expires_on?: string | null;
          max_redemptions?: number | null;
          created_at?: string;
        };
        Relationships: [];
      };
      discount_redemptions: {
        Row: {
          id: string;
          code_id: string;
          facility_id: string;
          checkout_id: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          code_id: string;
          facility_id: string;
          checkout_id: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          code_id?: string;
          facility_id?: string;
          checkout_id?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      platform_settings: {
        Row: {
          id: boolean;
          open_play_monthly_php: number;
          open_play_annual_php: number;
          club_monthly_php: number;
          club_annual_php: number;
          tournament_day_php: number;
          tournament_mini_day_php: number;
          show_open_play: boolean;
          show_booking: boolean;
          show_tournament: boolean;
          updated_at: string;
        };
        Insert: {
          id?: boolean;
          open_play_monthly_php?: number;
          open_play_annual_php?: number;
          club_monthly_php?: number;
          club_annual_php?: number;
          tournament_day_php?: number;
          tournament_mini_day_php?: number;
          show_open_play?: boolean;
          show_booking?: boolean;
          show_tournament?: boolean;
          updated_at?: string;
        };
        Update: {
          id?: boolean;
          open_play_monthly_php?: number;
          open_play_annual_php?: number;
          club_monthly_php?: number;
          club_annual_php?: number;
          tournament_day_php?: number;
          tournament_mini_day_php?: number;
          show_open_play?: boolean;
          show_booking?: boolean;
          show_tournament?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      platform_expenses: {
        Row: {
          id: string;
          vendor: string;
          amount_minor: number;
          currency: "PHP" | "USD";
          paid_on: string;
          note: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          vendor: string;
          amount_minor: number;
          currency: "PHP" | "USD";
          paid_on: string;
          note?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          vendor?: string;
          amount_minor?: number;
          currency?: "PHP" | "USD";
          paid_on?: string;
          note?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      platform_admins: {
        Row: {
          user_id: string;
          created_at: string;
        };
        Insert: {
          user_id: string;
          created_at?: string;
        };
        Update: {
          user_id?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      feedback: {
        Row: {
          id: string;
          body: string;
          author_name: string | null;
          rating: number | null;
          logo_url: string | null;
          featured: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          body: string;
          author_name?: string | null;
          rating?: number | null;
          logo_url?: string | null;
          featured?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          body?: string;
          author_name?: string | null;
          rating?: number | null;
          logo_url?: string | null;
          featured?: boolean;
          created_at?: string;
        };
        Relationships: [];
      };
      venues: {
        Row: {
          id: string;
          name: string;
          slug: string;
          timezone: string;
          facility_id: string;
          created_by: string;
          created_at: string;
          booking_open_hour: number;
          booking_close_hour: number;
        };
        Insert: {
          id?: string;
          name: string;
          slug: string;
          timezone?: string;
          facility_id?: string;
          created_by: string;
          created_at?: string;
          booking_open_hour?: number;
          booking_close_hour?: number;
        };
        Update: {
          id?: string;
          name?: string;
          slug?: string;
          timezone?: string;
          facility_id?: string;
          created_by?: string;
          created_at?: string;
          booking_open_hour?: number;
          booking_close_hour?: number;
        };
        Relationships: [];
      };
      venue_members: {
        Row: {
          venue_id: string;
          user_id: string;
          role: "owner" | "admin" | "host";
          created_at: string;
        };
        Insert: {
          venue_id: string;
          user_id: string;
          role?: "owner" | "admin" | "host";
          created_at?: string;
        };
        Update: {
          venue_id?: string;
          user_id?: string;
          role?: "owner" | "admin" | "host";
          created_at?: string;
        };
        Relationships: [];
      };
      courts: {
        Row: {
          id: string;
          venue_id: string;
          name: string;
          sort_order: number;
          skill_min: DbSkillTier | null;
          skill_max: DbSkillTier | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          venue_id: string;
          name: string;
          sort_order?: number;
          skill_min?: DbSkillTier | null;
          skill_max?: DbSkillTier | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          venue_id?: string;
          name?: string;
          sort_order?: number;
          skill_min?: DbSkillTier | null;
          skill_max?: DbSkillTier | null;
          created_at?: string;
        };
        Relationships: [];
      };
      bookings: {
        Row: {
          id: string;
          venue_id: string;
          court_id: string;
          starts_at: string;
          ends_at: string;
          status: DbBookingStatus;
          booked_by_name: string;
          contact_email: string | null;
          contact_phone: string | null;
          notes: string | null;
          /** Centavos. The DB stores minor units; only the UI converts to pesos. */
          price_cents: number | null;
          payment_status: DbBookingPaymentStatus;
          source: DbBookingSource;
          created_by: string | null;
          created_at: string;
          updated_at: string;
          public_token: string;
          decline_reason: string | null;
        };
        Insert: {
          id?: string;
          venue_id: string;
          court_id: string;
          starts_at: string;
          ends_at: string;
          status?: DbBookingStatus;
          booked_by_name: string;
          contact_email?: string | null;
          contact_phone?: string | null;
          notes?: string | null;
          /** Cents. */
          price_cents?: number | null;
          payment_status?: DbBookingPaymentStatus;
          source?: DbBookingSource;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
          public_token?: string;
          decline_reason?: string | null;
        };
        Update: {
          id?: string;
          venue_id?: string;
          court_id?: string;
          starts_at?: string;
          ends_at?: string;
          status?: DbBookingStatus;
          booked_by_name?: string;
          contact_email?: string | null;
          contact_phone?: string | null;
          notes?: string | null;
          /** Cents. */
          price_cents?: number | null;
          payment_status?: DbBookingPaymentStatus;
          source?: DbBookingSource;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
          public_token?: string;
          decline_reason?: string | null;
        };
        Relationships: [];
      };
      coaches: {
        Row: {
          id: string;
          venue_id: string;
          name: string;
          rate_cents: number;
          active: boolean;
          notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          venue_id: string;
          name: string;
          rate_cents?: number;
          active?: boolean;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          venue_id?: string;
          name?: string;
          rate_cents?: number;
          active?: boolean;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      coach_availability: {
        Row: {
          id: string;
          coach_id: string;
          day_of_week: number;
          start_hour: number;
          end_hour: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          coach_id: string;
          day_of_week: number;
          start_hour: number;
          end_hour: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          coach_id?: string;
          day_of_week?: number;
          start_hour?: number;
          end_hour?: number;
          created_at?: string;
        };
        Relationships: [];
      };
      coaching_bookings: {
        Row: {
          id: string;
          venue_id: string;
          coach_id: string;
          court_id: string;
          starts_at: string;
          ends_at: string;
          status: DbBookingStatus;
          booked_by_name: string;
          contact_email: string | null;
          contact_phone: string | null;
          notes: string | null;
          price_cents: number | null;
          payment_status: DbBookingPaymentStatus;
          source: DbBookingSource;
          created_by: string | null;
          created_at: string;
          updated_at: string;
          public_token: string;
        };
        Insert: {
          id?: string;
          venue_id: string;
          coach_id: string;
          court_id: string;
          starts_at: string;
          ends_at: string;
          status?: DbBookingStatus;
          booked_by_name: string;
          contact_email?: string | null;
          contact_phone?: string | null;
          notes?: string | null;
          price_cents?: number | null;
          payment_status?: DbBookingPaymentStatus;
          source?: DbBookingSource;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
          public_token?: string;
        };
        Update: {
          id?: string;
          venue_id?: string;
          coach_id?: string;
          court_id?: string;
          starts_at?: string;
          ends_at?: string;
          status?: DbBookingStatus;
          booked_by_name?: string;
          contact_email?: string | null;
          contact_phone?: string | null;
          notes?: string | null;
          price_cents?: number | null;
          payment_status?: DbBookingPaymentStatus;
          source?: DbBookingSource;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
          public_token?: string;
        };
        Relationships: [];
      };
      players: {
        Row: {
          id: string;
          venue_id: string;
          name: string;
          skill: DbSkillTier;
          dupr_id: string | null;
          gender: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          venue_id: string;
          name: string;
          skill?: DbSkillTier;
          dupr_id?: string | null;
          gender?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          venue_id?: string;
          name?: string;
          skill?: DbSkillTier;
          dupr_id?: string | null;
          gender?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      sessions: {
        Row: {
          id: string;
          venue_id: string;
          title: string;
          public_token: string;
          mode: DbSessionMode;
          status: "scheduled" | "live" | "completed";
          court_count: number;
          king_max_consecutive_wins: number;
          max_game_minutes: number | null;
          game_format: "doubles" | "singles";
          score_tracking: "winner" | "scores";
          player_game_limit: number | null;
          matching: "auto" | "manual";
          started_at: string | null;
          ended_at: string | null;
          created_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          venue_id: string;
          title?: string;
          public_token?: string;
          mode?: DbSessionMode;
          status?: "scheduled" | "live" | "completed";
          court_count?: number;
          king_max_consecutive_wins?: number;
          max_game_minutes?: number | null;
          game_format?: "doubles" | "singles";
          score_tracking?: "winner" | "scores";
          player_game_limit?: number | null;
          matching?: "auto" | "manual";
          started_at?: string | null;
          ended_at?: string | null;
          created_by?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          venue_id?: string;
          title?: string;
          public_token?: string;
          mode?: DbSessionMode;
          status?: "scheduled" | "live" | "completed";
          court_count?: number;
          king_max_consecutive_wins?: number;
          max_game_minutes?: number | null;
          game_format?: "doubles" | "singles";
          score_tracking?: "winner" | "scores";
          player_game_limit?: number | null;
          matching?: "auto" | "manual";
          started_at?: string | null;
          ended_at?: string | null;
          created_by?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      session_players: {
        Row: {
          id: string;
          session_id: string;
          player_id: string | null;
          display_name: string;
          skill: DbSkillTier;
          status: "waiting" | "playing" | "resting" | "left";
          games_played: number;
          last_played_at: string | null;
          checked_in_at: string;
          partner_lock_id: string | null;
          avoid_ids: string[];
          consecutive_wins: number;
          queue_order: number | null;
          team_lock_group_id: string | null;
          gender: "man" | "woman" | null;
          last_result: "win" | "loss" | null;
        };
        Insert: {
          id?: string;
          session_id: string;
          player_id?: string | null;
          display_name: string;
          skill?: DbSkillTier;
          status?: "waiting" | "playing" | "resting" | "left";
          games_played?: number;
          last_played_at?: string | null;
          checked_in_at?: string;
          partner_lock_id?: string | null;
          avoid_ids?: string[];
          consecutive_wins?: number;
          queue_order?: number | null;
          team_lock_group_id?: string | null;
          gender?: "man" | "woman" | null;
          last_result?: "win" | "loss" | null;
        };
        Update: {
          id?: string;
          session_id?: string;
          player_id?: string | null;
          display_name?: string;
          skill?: DbSkillTier;
          status?: "waiting" | "playing" | "resting" | "left";
          games_played?: number;
          last_played_at?: string | null;
          checked_in_at?: string;
          partner_lock_id?: string | null;
          avoid_ids?: string[];
          consecutive_wins?: number;
          queue_order?: number | null;
          team_lock_group_id?: string | null;
          gender?: "man" | "woman" | null;
          last_result?: "win" | "loss" | null;
        };
        Relationships: [];
      };
      matches: {
        Row: {
          id: string;
          session_id: string;
          court_id: string | null;
          court_name: string;
          team_a: string[];
          team_b: string[];
          status: "ready" | "active" | "completed";
          winner: string | null;
          score_a: number | null;
          score_b: number | null;
          started_at: string | null;
          ended_at: string | null;
        };
        Insert: {
          id?: string;
          session_id: string;
          court_id?: string | null;
          court_name: string;
          team_a: string[];
          team_b: string[];
          status?: "ready" | "active" | "completed";
          winner?: string | null;
          score_a?: number | null;
          score_b?: number | null;
          started_at?: string | null;
          ended_at?: string | null;
        };
        Update: {
          id?: string;
          session_id?: string;
          court_id?: string | null;
          court_name?: string;
          team_a?: string[];
          team_b?: string[];
          status?: "ready" | "active" | "completed";
          winner?: string | null;
          score_a?: number | null;
          score_b?: number | null;
          started_at?: string | null;
          ended_at?: string | null;
        };
        Relationships: [];
      };
      pairing_history: {
        Row: {
          session_id: string;
          player_a: string;
          player_b: string;
          as_partners: number;
          as_opponents: number;
        };
        Insert: {
          session_id: string;
          player_a: string;
          player_b: string;
          as_partners?: number;
          as_opponents?: number;
        };
        Update: {
          session_id?: string;
          player_a?: string;
          player_b?: string;
          as_partners?: number;
          as_opponents?: number;
        };
        Relationships: [];
      };
      session_events: {
        Row: {
          id: string;
          session_id: string;
          actor_id: string | null;
          event_type: string;
          payload: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          session_id: string;
          actor_id?: string | null;
          event_type: string;
          payload?: Json;
          created_at?: string;
        };
        Update: {
          id?: string;
          session_id?: string;
          actor_id?: string | null;
          event_type?: string;
          payload?: Json;
          created_at?: string;
        };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      tournament_desk_open: {
        Args: { p_token: string };
        Returns: boolean;
      };
      tournament_public_theme: {
        Args: { p_token: string };
        Returns: string;
      };
      tournament_umpire_theme: {
        Args: { p_token: string };
        Returns: string;
      };
      session_public_theme: {
        Args: { p_token: string };
        Returns: string;
      };
      billing_allowlisted: {
        Args: Record<string, never>;
        Returns: boolean;
      };
      platform_catalog: {
        Args: Record<string, never>;
        Returns: {
          open_play_monthly_php: number;
          open_play_annual_php: number;
          club_monthly_php: number;
          club_annual_php: number;
          tournament_day_php: number;
          tournament_mini_day_php: number;
          show_open_play: boolean;
          show_booking: boolean;
          show_tournament: boolean;
        }[];
      };
      featured_feedback: {
        Args: Record<string, never>;
        Returns: {
          id: string;
          body: string;
          rating: number | null;
          logo_url: string | null;
          author_name: string | null;
          created_at: string;
        }[];
      };
      director_umpire_token: {
        Args: Record<string, never>;
        Returns: string;
      };
      umpire_load_tournament: {
        Args: { p_token: string };
        Returns: { id: string; document: Json }[];
      };
      umpire_save_tournament: {
        Args: { p_token: string; p_document: Json };
        Returns: undefined;
      };
      umpire_save_match_patches: {
        Args: { p_token: string; p_patches: Json };
        Returns: Json;
      };
      get_public_booking_venue: {
        Args: { p_slug: string };
        Returns: Json;
      };
      get_court_busy_ranges: {
        Args: { p_venue_id: string; p_from: string; p_to: string };
        Returns: {
          court_id: string;
          starts_at: string;
          ends_at: string;
        }[];
      };
      request_booking: {
        Args: {
          p_venue_id: string;
          p_court_id: string;
          p_starts_at: string;
          p_ends_at: string;
          p_booked_by_name: string;
          p_contact_email?: string | null;
          p_contact_phone?: string | null;
          p_notes?: string | null;
        };
        Returns: string;
      };
      get_booking_request_status: {
        Args: { p_token: string };
        Returns: Json;
      };
      get_public_coaches: {
        Args: { p_venue_id: string };
        Returns: Json;
      };
      get_coach_busy_ranges: {
        Args: { p_venue_id: string; p_from: string; p_to: string };
        Returns: {
          coach_id: string;
          starts_at: string;
          ends_at: string;
        }[];
      };
      request_coaching_booking: {
        Args: {
          p_venue_id: string;
          p_coach_id: string;
          p_court_id: string;
          p_starts_at: string;
          p_ends_at: string;
          p_booked_by_name: string;
          p_contact_email?: string | null;
          p_contact_phone?: string | null;
          p_notes?: string | null;
        };
        Returns: string;
      };
      get_coaching_request_status: {
        Args: { p_token: string };
        Returns: Json;
      };
    };
    Enums: {
      booking_status: DbBookingStatus;
      booking_payment_status: DbBookingPaymentStatus;
      venue_role: "owner" | "admin" | "host";
      session_mode: DbSessionMode;
      session_status: "scheduled" | "live" | "completed";
      session_player_status: "waiting" | "playing" | "resting" | "left";
      match_status: "ready" | "active" | "completed";
      skill_tier: DbSkillTier;
    };
    CompositeTypes: Record<string, never>;
  };
};
