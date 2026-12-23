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
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      analyst_usage: {
        Row: {
          count: number
          day: string
          user_id: string
        }
        Insert: {
          count?: number
          day: string
          user_id: string
        }
        Update: {
          count?: number
          day?: string
          user_id?: string
        }
        Relationships: []
      }
      api_cache: {
        Row: {
          cache_key: string
          created_at: string
          expires_at: string
          response_json: Json
        }
        Insert: {
          cache_key: string
          created_at?: string
          expires_at: string
          response_json: Json
        }
        Update: {
          cache_key?: string
          created_at?: string
          expires_at?: string
          response_json?: Json
        }
        Relationships: []
      }
      api_request_log: {
        Row: {
          created_at: string
          duration_ms: number | null
          endpoint: string
          error_message: string | null
          id: string
          provider: string
          status_code: number | null
          user_id: string | null
        }
        Insert: {
          created_at?: string
          duration_ms?: number | null
          endpoint: string
          error_message?: string | null
          id?: string
          provider: string
          status_code?: number | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          duration_ms?: number | null
          endpoint?: string
          error_message?: string | null
          id?: string
          provider?: string
          status_code?: number | null
          user_id?: string | null
        }
        Relationships: []
      }
      app_activity: {
        Row: {
          day: string
          first_seen: string
          source: string
          user_id: string
        }
        Insert: {
          day: string
          first_seen?: string
          source: string
          user_id?: string
        }
        Update: {
          day?: string
          first_seen?: string
          source?: string
          user_id?: string
        }
        Relationships: []
      }
      betting_lines: {
        Row: {
          captured_at: string
          created_at: string
          feed: string
          feed_event_id: string | null
          game_id: string
          id: string
          line: number | null
          market: string
          open_line: number | null
          open_price: number | null
          price: number | null
          side: string
          source: string
          sport: string
          updated_at: string
        }
        Insert: {
          captured_at: string
          created_at?: string
          feed?: string
          feed_event_id?: string | null
          game_id: string
          id?: string
          line?: number | null
          market: string
          open_line?: number | null
          open_price?: number | null
          price?: number | null
          side: string
          source?: string
          sport: string
          updated_at?: string
        }
        Update: {
          captured_at?: string
          created_at?: string
          feed?: string
          feed_event_id?: string | null
          game_id?: string
          id?: string
          line?: number | null
          market?: string
          open_line?: number | null
          open_price?: number | null
          price?: number | null
          side?: string
          source?: string
          sport?: string
          updated_at?: string
        }
        Relationships: []
      }
      betting_splits: {
        Row: {
          away_team: string
          bets_pct: number
          captured_at: string
          created_at: string
          event_start: string | null
          game_id: string
          handle_pct: number
          home_team: string
          id: string
          line: number | null
          market: string
          open_line: number | null
          open_price: number | null
          price: number | null
          side: string
          source: string
          source_as_of: string | null
          source_event_id: string
          source_matchup: string
          sport: string
          updated_at: string
        }
        Insert: {
          away_team: string
          bets_pct: number
          captured_at: string
          created_at?: string
          event_start?: string | null
          game_id: string
          handle_pct: number
          home_team: string
          id?: string
          line?: number | null
          market: string
          open_line?: number | null
          open_price?: number | null
          price?: number | null
          side: string
          source?: string
          source_as_of?: string | null
          source_event_id: string
          source_matchup: string
          sport: string
          updated_at?: string
        }
        Update: {
          away_team?: string
          bets_pct?: number
          captured_at?: string
          created_at?: string
          event_start?: string | null
          game_id?: string
          handle_pct?: number
          home_team?: string
          id?: string
          line?: number | null
          market?: string
          open_line?: number | null
          open_price?: number | null
          price?: number | null
          side?: string
          source?: string
          source_as_of?: string | null
          source_event_id?: string
          source_matchup?: string
          sport?: string
          updated_at?: string
        }
        Relationships: []
      }
      betting_splits_history: {
        Row: {
          bets_pct: number
          captured_at: string
          created_at: string
          game_id: string
          handle_pct: number
          id: string
          line: number | null
          market: string
          price: number | null
          side: string
          source: string
          source_as_of: string | null
          source_event_id: string
          sport: string
        }
        Insert: {
          bets_pct: number
          captured_at: string
          created_at?: string
          game_id: string
          handle_pct: number
          id?: string
          line?: number | null
          market: string
          price?: number | null
          side: string
          source?: string
          source_as_of?: string | null
          source_event_id: string
          sport: string
        }
        Update: {
          bets_pct?: number
          captured_at?: string
          created_at?: string
          game_id?: string
          handle_pct?: number
          id?: string
          line?: number | null
          market?: string
          price?: number | null
          side?: string
          source?: string
          source_as_of?: string | null
          source_event_id?: string
          sport?: string
        }
        Relationships: []
      }
      betting_splits_pages: {
        Row: {
          age_seconds: number | null
          content_hash: string
          events: number
          fetched_at: string
          hash_since: string
          page: number
          source: string
          sport: string
          window_key: string
          x_cache: string | null
        }
        Insert: {
          age_seconds?: number | null
          content_hash: string
          events?: number
          fetched_at: string
          hash_since: string
          page: number
          source?: string
          sport: string
          window_key: string
          x_cache?: string | null
        }
        Update: {
          age_seconds?: number | null
          content_hash?: string
          events?: number
          fetched_at?: string
          hash_since?: string
          page?: number
          source?: string
          sport?: string
          window_key?: string
          x_cache?: string | null
        }
        Relationships: []
      }
      cappers: {
        Row: {
          added_at: string
          category: Database["public"]["Enums"]["capper_category"]
          description: string | null
          featured: boolean | null
          id: string
          mgp_followers: number | null
          mgp_verified: boolean | null
          specialty: string[] | null
          sports: string[] | null
          tier: Database["public"]["Enums"]["capper_tier"]
          updated_at: string
          x_display_name: string
          x_followers_count: number | null
          x_profile_image: string | null
          x_user_id: string
          x_username: string
          x_verified: boolean | null
        }
        Insert: {
          added_at?: string
          category?: Database["public"]["Enums"]["capper_category"]
          description?: string | null
          featured?: boolean | null
          id?: string
          mgp_followers?: number | null
          mgp_verified?: boolean | null
          specialty?: string[] | null
          sports?: string[] | null
          tier?: Database["public"]["Enums"]["capper_tier"]
          updated_at?: string
          x_display_name: string
          x_followers_count?: number | null
          x_profile_image?: string | null
          x_user_id: string
          x_username: string
          x_verified?: boolean | null
        }
        Update: {
          added_at?: string
          category?: Database["public"]["Enums"]["capper_category"]
          description?: string | null
          featured?: boolean | null
          id?: string
          mgp_followers?: number | null
          mgp_verified?: boolean | null
          specialty?: string[] | null
          sports?: string[] | null
          tier?: Database["public"]["Enums"]["capper_tier"]
          updated_at?: string
          x_display_name?: string
          x_followers_count?: number | null
          x_profile_image?: string | null
          x_user_id?: string
          x_username?: string
          x_verified?: boolean | null
        }
        Relationships: []
      }
      conversations: {
        Row: {
          created_at: string
          id: string
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          title?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      games: {
        Row: {
          away_score: number | null
          created_at: string
          date: string
          external_id: string | null
          home_score: number | null
          home_team_name: string
          id: number
          is_final: boolean | null
          league: string
          postseason: boolean | null
          season: number | null
          status: string
          updated_at: string
          visitor_team_name: string
          week: number | null
        }
        Insert: {
          away_score?: number | null
          created_at?: string
          date: string
          external_id?: string | null
          home_score?: number | null
          home_team_name: string
          id?: number
          is_final?: boolean | null
          league: string
          postseason?: boolean | null
          season?: number | null
          status?: string
          updated_at?: string
          visitor_team_name: string
          week?: number | null
        }
        Update: {
          away_score?: number | null
          created_at?: string
          date?: string
          external_id?: string | null
          home_score?: number | null
          home_team_name?: string
          id?: number
          is_final?: boolean | null
          league?: string
          postseason?: boolean | null
          season?: number | null
          status?: string
          updated_at?: string
          visitor_team_name?: string
          week?: number | null
        }
        Relationships: []
      }
      messages: {
        Row: {
          content: string
          conversation_id: string
          created_at: string
          id: string
          role: string
          sources: Json | null
        }
        Insert: {
          content: string
          conversation_id: string
          created_at?: string
          id?: string
          role: string
          sources?: Json | null
        }
        Update: {
          content?: string
          conversation_id?: string
          created_at?: string
          id?: string
          role?: string
          sources?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      mlb_games: {
        Row: {
          away_score: number | null
          created_at: string | null
          date: string
          external_id: string | null
          home_score: number | null
          home_team_id: string | null
          home_team_name: string
          id: string
          is_featured: boolean | null
          is_final: boolean | null
          season: number | null
          starting_pitcher_away: string | null
          starting_pitcher_home: string | null
          status: string
          updated_at: string | null
          venue: string | null
          visitor_team_id: string | null
          visitor_team_name: string
          weather: string | null
        }
        Insert: {
          away_score?: number | null
          created_at?: string | null
          date: string
          external_id?: string | null
          home_score?: number | null
          home_team_id?: string | null
          home_team_name: string
          id?: string
          is_featured?: boolean | null
          is_final?: boolean | null
          season?: number | null
          starting_pitcher_away?: string | null
          starting_pitcher_home?: string | null
          status?: string
          updated_at?: string | null
          venue?: string | null
          visitor_team_id?: string | null
          visitor_team_name: string
          weather?: string | null
        }
        Update: {
          away_score?: number | null
          created_at?: string | null
          date?: string
          external_id?: string | null
          home_score?: number | null
          home_team_id?: string | null
          home_team_name?: string
          id?: string
          is_featured?: boolean | null
          is_final?: boolean | null
          season?: number | null
          starting_pitcher_away?: string | null
          starting_pitcher_home?: string | null
          status?: string
          updated_at?: string | null
          venue?: string | null
          visitor_team_id?: string | null
          visitor_team_name?: string
          weather?: string | null
        }
        Relationships: []
      }
      mlb_odds: {
        Row: {
          created_at: string | null
          game_id: string
          id: string
          moneyline_away: number | null
          moneyline_home: number | null
          sportsbook: string
          spread_odds: number | null
          spread_value: number | null
          total_over_odds: number | null
          total_under_odds: number | null
          total_value: number | null
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          game_id: string
          id?: string
          moneyline_away?: number | null
          moneyline_home?: number | null
          sportsbook: string
          spread_odds?: number | null
          spread_value?: number | null
          total_over_odds?: number | null
          total_under_odds?: number | null
          total_value?: number | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          game_id?: string
          id?: string
          moneyline_away?: number | null
          moneyline_home?: number | null
          sportsbook?: string
          spread_odds?: number | null
          spread_value?: number | null
          total_over_odds?: number | null
          total_under_odds?: number | null
          total_value?: number | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "mlb_odds_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "mlb_games"
            referencedColumns: ["id"]
          },
        ]
      }
      nba_games: {
        Row: {
          away_score: number | null
          created_at: string
          date: string
          external_id: string | null
          home_score: number | null
          home_team_id: number | null
          home_team_name: string
          id: string
          is_final: boolean | null
          season: number | null
          status: string
          updated_at: string
          visitor_team_id: number | null
          visitor_team_name: string
        }
        Insert: {
          away_score?: number | null
          created_at?: string
          date: string
          external_id?: string | null
          home_score?: number | null
          home_team_id?: number | null
          home_team_name: string
          id?: string
          is_final?: boolean | null
          season?: number | null
          status?: string
          updated_at?: string
          visitor_team_id?: number | null
          visitor_team_name: string
        }
        Update: {
          away_score?: number | null
          created_at?: string
          date?: string
          external_id?: string | null
          home_score?: number | null
          home_team_id?: number | null
          home_team_name?: string
          id?: string
          is_final?: boolean | null
          season?: number | null
          status?: string
          updated_at?: string
          visitor_team_id?: number | null
          visitor_team_name?: string
        }
        Relationships: []
      }
      nba_odds: {
        Row: {
          created_at: string
          game_id: string
          id: string
          moneyline_away: number | null
          moneyline_home: number | null
          sportsbook: string
          spread_odds: number | null
          spread_value: number | null
          total_over_odds: number | null
          total_under_odds: number | null
          total_value: number | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          game_id: string
          id?: string
          moneyline_away?: number | null
          moneyline_home?: number | null
          sportsbook: string
          spread_odds?: number | null
          spread_value?: number | null
          total_over_odds?: number | null
          total_under_odds?: number | null
          total_value?: number | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          game_id?: string
          id?: string
          moneyline_away?: number | null
          moneyline_home?: number | null
          sportsbook?: string
          spread_odds?: number | null
          spread_value?: number | null
          total_over_odds?: number | null
          total_under_odds?: number | null
          total_value?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "nba_odds_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "nba_games"
            referencedColumns: ["id"]
          },
        ]
      }
      ncaab_games: {
        Row: {
          away_score: number | null
          created_at: string | null
          date: string
          external_id: string | null
          home_score: number | null
          home_team_conference: string | null
          home_team_id: string | null
          home_team_name: string
          home_team_rank: number | null
          id: string
          is_featured: boolean | null
          is_final: boolean | null
          season: number | null
          status: string
          updated_at: string | null
          visitor_team_conference: string | null
          visitor_team_id: string | null
          visitor_team_name: string
          visitor_team_rank: number | null
        }
        Insert: {
          away_score?: number | null
          created_at?: string | null
          date: string
          external_id?: string | null
          home_score?: number | null
          home_team_conference?: string | null
          home_team_id?: string | null
          home_team_name: string
          home_team_rank?: number | null
          id?: string
          is_featured?: boolean | null
          is_final?: boolean | null
          season?: number | null
          status?: string
          updated_at?: string | null
          visitor_team_conference?: string | null
          visitor_team_id?: string | null
          visitor_team_name: string
          visitor_team_rank?: number | null
        }
        Update: {
          away_score?: number | null
          created_at?: string | null
          date?: string
          external_id?: string | null
          home_score?: number | null
          home_team_conference?: string | null
          home_team_id?: string | null
          home_team_name?: string
          home_team_rank?: number | null
          id?: string
          is_featured?: boolean | null
          is_final?: boolean | null
          season?: number | null
          status?: string
          updated_at?: string | null
          visitor_team_conference?: string | null
          visitor_team_id?: string | null
          visitor_team_name?: string
          visitor_team_rank?: number | null
        }
        Relationships: []
      }
      ncaab_odds: {
        Row: {
          created_at: string | null
          game_id: string
          id: string
          moneyline_away: number | null
          moneyline_home: number | null
          sportsbook: string
          spread_odds: number | null
          spread_value: number | null
          total_over_odds: number | null
          total_under_odds: number | null
          total_value: number | null
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          game_id: string
          id?: string
          moneyline_away?: number | null
          moneyline_home?: number | null
          sportsbook: string
          spread_odds?: number | null
          spread_value?: number | null
          total_over_odds?: number | null
          total_under_odds?: number | null
          total_value?: number | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          game_id?: string
          id?: string
          moneyline_away?: number | null
          moneyline_home?: number | null
          sportsbook?: string
          spread_odds?: number | null
          spread_value?: number | null
          total_over_odds?: number | null
          total_under_odds?: number | null
          total_value?: number | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ncaab_odds_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "ncaab_games"
            referencedColumns: ["id"]
          },
        ]
      }
      ncaaf_draft_picks: {
        Row: {
          college_school: string
          created_at: string
          draft_year: number
          id: string
          nfl_team: string | null
          overall_pick: number | null
          player_name: string
          position: string | null
          round: number | null
        }
        Insert: {
          college_school: string
          created_at?: string
          draft_year: number
          id?: string
          nfl_team?: string | null
          overall_pick?: number | null
          player_name: string
          position?: string | null
          round?: number | null
        }
        Update: {
          college_school?: string
          created_at?: string
          draft_year?: number
          id?: string
          nfl_team?: string | null
          overall_pick?: number | null
          player_name?: string
          position?: string | null
          round?: number | null
        }
        Relationships: []
      }
      ncaaf_draft_prospects: {
        Row: {
          captured_at: string
          created_at: string
          draft_year: number
          height: string | null
          id: string
          player_name: string
          position: string | null
          rank: number
          school: string
          source: string | null
          source_as_of: string | null
          weight: number | null
        }
        Insert: {
          captured_at: string
          created_at?: string
          draft_year: number
          height?: string | null
          id?: string
          player_name: string
          position?: string | null
          rank: number
          school: string
          source?: string | null
          source_as_of?: string | null
          weight?: number | null
        }
        Update: {
          captured_at?: string
          created_at?: string
          draft_year?: number
          height?: string | null
          id?: string
          player_name?: string
          position?: string | null
          rank?: number
          school?: string
          source?: string | null
          source_as_of?: string | null
          weight?: number | null
        }
        Relationships: []
      }
      ncaaf_game_results: {
        Row: {
          away_conference: string | null
          away_points: number
          away_school: string
          cfbd_game_id: number
          created_at: string
          date: string | null
          home_conference: string | null
          home_points: number
          home_school: string
          id: string
          neutral_site: boolean | null
          season: number
          season_type: string | null
          week: number | null
        }
        Insert: {
          away_conference?: string | null
          away_points: number
          away_school: string
          cfbd_game_id: number
          created_at?: string
          date?: string | null
          home_conference?: string | null
          home_points: number
          home_school: string
          id?: string
          neutral_site?: boolean | null
          season: number
          season_type?: string | null
          week?: number | null
        }
        Update: {
          away_conference?: string | null
          away_points?: number
          away_school?: string
          cfbd_game_id?: number
          created_at?: string
          date?: string | null
          home_conference?: string | null
          home_points?: number
          home_school?: string
          id?: string
          neutral_site?: boolean | null
          season?: number
          season_type?: string | null
          week?: number | null
        }
        Relationships: []
      }
      ncaaf_games: {
        Row: {
          away_score: number | null
          created_at: string | null
          date: string
          external_id: string | null
          home_score: number | null
          home_team_conference: string | null
          home_team_id: string | null
          home_team_name: string
          home_team_rank: number | null
          id: string
          is_featured: boolean | null
          is_final: boolean | null
          season: number | null
          status: string
          time_tbd: boolean
          updated_at: string | null
          venue: string | null
          visitor_team_conference: string | null
          visitor_team_id: string | null
          visitor_team_name: string
          visitor_team_rank: number | null
          weather: string | null
        }
        Insert: {
          away_score?: number | null
          created_at?: string | null
          date: string
          external_id?: string | null
          home_score?: number | null
          home_team_conference?: string | null
          home_team_id?: string | null
          home_team_name: string
          home_team_rank?: number | null
          id?: string
          is_featured?: boolean | null
          is_final?: boolean | null
          season?: number | null
          status?: string
          time_tbd?: boolean
          updated_at?: string | null
          venue?: string | null
          visitor_team_conference?: string | null
          visitor_team_id?: string | null
          visitor_team_name: string
          visitor_team_rank?: number | null
          weather?: string | null
        }
        Update: {
          away_score?: number | null
          created_at?: string | null
          date?: string
          external_id?: string | null
          home_score?: number | null
          home_team_conference?: string | null
          home_team_id?: string | null
          home_team_name?: string
          home_team_rank?: number | null
          id?: string
          is_featured?: boolean | null
          is_final?: boolean | null
          season?: number | null
          status?: string
          time_tbd?: boolean
          updated_at?: string | null
          venue?: string | null
          visitor_team_conference?: string | null
          visitor_team_id?: string | null
          visitor_team_name?: string
          visitor_team_rank?: number | null
          weather?: string | null
        }
        Relationships: []
      }
      ncaaf_odds: {
        Row: {
          created_at: string | null
          game_id: string
          id: string
          moneyline_away: number | null
          moneyline_home: number | null
          sportsbook: string
          spread_odds: number | null
          spread_value: number | null
          total_over_odds: number | null
          total_under_odds: number | null
          total_value: number | null
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          game_id: string
          id?: string
          moneyline_away?: number | null
          moneyline_home?: number | null
          sportsbook: string
          spread_odds?: number | null
          spread_value?: number | null
          total_over_odds?: number | null
          total_under_odds?: number | null
          total_value?: number | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          game_id?: string
          id?: string
          moneyline_away?: number | null
          moneyline_home?: number | null
          sportsbook?: string
          spread_odds?: number | null
          spread_value?: number | null
          total_over_odds?: number | null
          total_under_odds?: number | null
          total_value?: number | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ncaaf_odds_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "ncaaf_games"
            referencedColumns: ["id"]
          },
        ]
      }
      ncaaf_returning_production: {
        Row: {
          conference: string | null
          created_at: string
          id: string
          percent_passing_ppa: number | null
          percent_ppa: number | null
          percent_receiving_ppa: number | null
          percent_rushing_ppa: number | null
          school: string
          season: number
          total_ppa: number | null
          usage_returning: number | null
        }
        Insert: {
          conference?: string | null
          created_at?: string
          id?: string
          percent_passing_ppa?: number | null
          percent_ppa?: number | null
          percent_receiving_ppa?: number | null
          percent_rushing_ppa?: number | null
          school: string
          season: number
          total_ppa?: number | null
          usage_returning?: number | null
        }
        Update: {
          conference?: string | null
          created_at?: string
          id?: string
          percent_passing_ppa?: number | null
          percent_ppa?: number | null
          percent_receiving_ppa?: number | null
          percent_rushing_ppa?: number | null
          school?: string
          season?: number
          total_ppa?: number | null
          usage_returning?: number | null
        }
        Relationships: []
      }
      ncaaf_transfers: {
        Row: {
          created_at: string
          destination_school: string | null
          eligibility: string | null
          id: string
          origin_school: string | null
          player_name: string
          position: string | null
          rating: number | null
          season: number
          stars: number | null
          transfer_date: string | null
        }
        Insert: {
          created_at?: string
          destination_school?: string | null
          eligibility?: string | null
          id?: string
          origin_school?: string | null
          player_name: string
          position?: string | null
          rating?: number | null
          season: number
          stars?: number | null
          transfer_date?: string | null
        }
        Update: {
          created_at?: string
          destination_school?: string | null
          eligibility?: string | null
          id?: string
          origin_school?: string | null
          player_name?: string
          position?: string | null
          rating?: number | null
          season?: number
          stars?: number | null
          transfer_date?: string | null
        }
        Relationships: []
      }
      nfl_fantasy_weekly: {
        Row: {
          created_at: string
          fantasy_points: number | null
          fantasy_points_ppr: number | null
          gsis_id: string
          id: string
          player_name: string
          pos_group: string
          position: string
          season: number
          season_type: string
          team: string | null
          week: number
        }
        Insert: {
          created_at?: string
          fantasy_points?: number | null
          fantasy_points_ppr?: number | null
          gsis_id: string
          id?: string
          player_name: string
          pos_group: string
          position: string
          season: number
          season_type: string
          team?: string | null
          week: number
        }
        Update: {
          created_at?: string
          fantasy_points?: number | null
          fantasy_points_ppr?: number | null
          gsis_id?: string
          id?: string
          player_name?: string
          pos_group?: string
          position?: string
          season?: number
          season_type?: string
          team?: string | null
          week?: number
        }
        Relationships: []
      }
      nfl_adp_snapshots: {
        Row: {
          adp: number
          created_at: string
          gsis_id: string | null
          high: number | null
          id: string
          low: number | null
          player_name: string
          position: string | null
          season: number
          source: string
          stdev: number | null
          team: string | null
          times_drafted: number | null
        }
        Insert: {
          adp: number
          created_at?: string
          gsis_id?: string | null
          high?: number | null
          id?: string
          low?: number | null
          player_name: string
          position?: string | null
          season: number
          source?: string
          stdev?: number | null
          team?: string | null
          times_drafted?: number | null
        }
        Update: {
          adp?: number
          created_at?: string
          gsis_id?: string | null
          high?: number | null
          id?: string
          low?: number | null
          player_name?: string
          position?: string | null
          season?: number
          source?: string
          stdev?: number | null
          team?: string | null
          times_drafted?: number | null
        }
        Relationships: []
      }
      nfl_ecr_snapshots: {
        Row: {
          best: number | null
          created_at: string
          ecr: number
          fp_id: string
          gsis_id: string | null
          id: string
          player_name: string
          position: string | null
          scrape_date: string | null
          sd: number | null
          season: number
          source: string
          team: string | null
          worst: number | null
        }
        Insert: {
          best?: number | null
          created_at?: string
          ecr: number
          fp_id: string
          gsis_id?: string | null
          id?: string
          player_name: string
          position?: string | null
          scrape_date?: string | null
          sd?: number | null
          season: number
          source?: string
          team?: string | null
          worst?: number | null
        }
        Update: {
          best?: number | null
          created_at?: string
          ecr?: number
          fp_id?: string
          gsis_id?: string | null
          id?: string
          player_name?: string
          position?: string | null
          scrape_date?: string | null
          sd?: number | null
          season?: number
          source?: string
          team?: string | null
          worst?: number | null
        }
        Relationships: []
      }
      nfl_name_overrides: {
        Row: {
          created_at: string
          gsis_id: string
          id: string
          note: string | null
          source: string
          source_name: string
        }
        Insert: {
          created_at?: string
          gsis_id: string
          id?: string
          note?: string | null
          source: string
          source_name: string
        }
        Update: {
          created_at?: string
          gsis_id?: string
          id?: string
          note?: string | null
          source?: string
          source_name?: string
        }
        Relationships: []
      }
      nfl_player_ids: {
        Row: {
          display_name: string
          draft_pick: number | null
          draft_round: number | null
          draft_team: string | null
          draft_year: number | null
          espn_id: string | null
          gsis_id: string
          id: string
          last_season: number | null
          latest_team: string | null
          name_normalized: string
          pfr_id: string | null
          position: string | null
          position_group: string | null
          rookie_season: number | null
          sleeper_id: string | null
          updated_at: string
        }
        Insert: {
          display_name: string
          draft_pick?: number | null
          draft_round?: number | null
          draft_team?: string | null
          draft_year?: number | null
          espn_id?: string | null
          gsis_id: string
          id?: string
          last_season?: number | null
          latest_team?: string | null
          name_normalized: string
          pfr_id?: string | null
          position?: string | null
          position_group?: string | null
          rookie_season?: number | null
          sleeper_id?: string | null
          updated_at?: string
        }
        Update: {
          display_name?: string
          draft_pick?: number | null
          draft_round?: number | null
          draft_team?: string | null
          draft_year?: number | null
          espn_id?: string | null
          gsis_id?: string
          id?: string
          last_season?: number | null
          latest_team?: string | null
          name_normalized?: string
          pfr_id?: string | null
          position?: string | null
          position_group?: string | null
          rookie_season?: number | null
          sleeper_id?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      nfl_preseason_lines: {
        Row: {
          book: string | null
          captured_at: string | null
          created_at: string
          entity_type: string
          gsis_id: string | null
          id: string
          line: number
          market: string
          over_odds: number | null
          player_uuid: string | null
          season: number
          source: string
          subject_name: string
          team_abbr: string | null
          under_odds: number | null
        }
        Insert: {
          book?: string | null
          captured_at?: string | null
          created_at?: string
          entity_type: string
          gsis_id?: string | null
          id?: string
          line: number
          market: string
          over_odds?: number | null
          player_uuid?: string | null
          season: number
          source: string
          subject_name: string
          team_abbr?: string | null
          under_odds?: number | null
        }
        Update: {
          book?: string | null
          captured_at?: string | null
          created_at?: string
          entity_type?: string
          gsis_id?: string | null
          id?: string
          line?: number
          market?: string
          over_odds?: number | null
          player_uuid?: string | null
          season?: number
          source?: string
          subject_name?: string
          team_abbr?: string | null
          under_odds?: number | null
        }
        Relationships: []
      }
      nfl_team_season_results: {
        Row: {
          created_at: string
          id: string
          losses: number | null
          season: number
          source: string
          team_abbr: string
          team_name: string | null
          ties: number | null
          wins: number
        }
        Insert: {
          created_at?: string
          id?: string
          losses?: number | null
          season: number
          source?: string
          team_abbr: string
          team_name?: string | null
          ties?: number | null
          wins: number
        }
        Update: {
          created_at?: string
          id?: string
          losses?: number | null
          season?: number
          source?: string
          team_abbr?: string
          team_name?: string | null
          ties?: number | null
          wins?: number
        }
        Relationships: []
      }
      odds: {
        Row: {
          created_at: string
          game_id: number
          id: string
          moneyline_away: number | null
          moneyline_home: number | null
          sportsbook: string
          spread_odds: number
          spread_value: number
          total_over_odds: number | null
          total_under_odds: number | null
          total_value: number | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          game_id: number
          id?: string
          moneyline_away?: number | null
          moneyline_home?: number | null
          sportsbook: string
          spread_odds: number
          spread_value: number
          total_over_odds?: number | null
          total_under_odds?: number | null
          total_value?: number | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          game_id?: number
          id?: string
          moneyline_away?: number | null
          moneyline_home?: number | null
          sportsbook?: string
          spread_odds?: number
          spread_value?: number
          total_over_odds?: number | null
          total_under_odds?: number | null
          total_value?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "odds_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
        ]
      }
      odds_history: {
        Row: {
          bookmaker: string
          created_at: string | null
          current_line: number | null
          current_price: number | null
          game_id: string
          id: string
          line_movement: string | null
          odds_type: string
          opening_line: number | null
          previous_line: number | null
          previous_price: number | null
          sport: string
          team: string | null
          timestamp: string | null
        }
        Insert: {
          bookmaker: string
          created_at?: string | null
          current_line?: number | null
          current_price?: number | null
          game_id: string
          id?: string
          line_movement?: string | null
          odds_type: string
          opening_line?: number | null
          previous_line?: number | null
          previous_price?: number | null
          sport: string
          team?: string | null
          timestamp?: string | null
        }
        Update: {
          bookmaker?: string
          created_at?: string | null
          current_line?: number | null
          current_price?: number | null
          game_id?: string
          id?: string
          line_movement?: string | null
          odds_type?: string
          opening_line?: number | null
          previous_line?: number | null
          previous_price?: number | null
          sport?: string
          team?: string | null
          timestamp?: string | null
        }
        Relationships: []
      }
      odds_snapshots: {
        Row: {
          created_at: string
          game_id: string
          game_type: string
          id: string
          line_value: number | null
          market_type: string
          price: number | null
          pulled_at: string
          sportsbook: string
        }
        Insert: {
          created_at?: string
          game_id: string
          game_type?: string
          id?: string
          line_value?: number | null
          market_type: string
          price?: number | null
          pulled_at?: string
          sportsbook: string
        }
        Update: {
          created_at?: string
          game_id?: string
          game_type?: string
          id?: string
          line_value?: number | null
          market_type?: string
          price?: number | null
          pulled_at?: string
          sportsbook?: string
        }
        Relationships: []
      }
      player_advanced_stats: {
        Row: {
          air_yards: number | null
          assist_rate: number | null
          catch_rate: number | null
          contested_catch_rate: number | null
          created_at: string | null
          id: string
          pass_epa: number | null
          per: number | null
          player_id: string | null
          raw_data: Json | null
          rebound_rate: number | null
          rec_epa: number | null
          red_zone_carries: number | null
          red_zone_targets: number | null
          rush_epa: number | null
          rush_share: number | null
          season: number
          separation: number | null
          sport: string
          success_rate: number | null
          target_share: number | null
          true_shooting: number | null
          updated_at: string | null
          usage_rate: number | null
          yards_after_catch: number | null
          yards_per_route_run: number | null
        }
        Insert: {
          air_yards?: number | null
          assist_rate?: number | null
          catch_rate?: number | null
          contested_catch_rate?: number | null
          created_at?: string | null
          id?: string
          pass_epa?: number | null
          per?: number | null
          player_id?: string | null
          raw_data?: Json | null
          rebound_rate?: number | null
          rec_epa?: number | null
          red_zone_carries?: number | null
          red_zone_targets?: number | null
          rush_epa?: number | null
          rush_share?: number | null
          season: number
          separation?: number | null
          sport: string
          success_rate?: number | null
          target_share?: number | null
          true_shooting?: number | null
          updated_at?: string | null
          usage_rate?: number | null
          yards_after_catch?: number | null
          yards_per_route_run?: number | null
        }
        Update: {
          air_yards?: number | null
          assist_rate?: number | null
          catch_rate?: number | null
          contested_catch_rate?: number | null
          created_at?: string | null
          id?: string
          pass_epa?: number | null
          per?: number | null
          player_id?: string | null
          raw_data?: Json | null
          rebound_rate?: number | null
          rec_epa?: number | null
          red_zone_carries?: number | null
          red_zone_targets?: number | null
          rush_epa?: number | null
          rush_share?: number | null
          season?: number
          separation?: number | null
          sport?: string
          success_rate?: number | null
          target_share?: number | null
          true_shooting?: number | null
          updated_at?: string | null
          usage_rate?: number | null
          yards_after_catch?: number | null
          yards_per_route_run?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "player_advanced_stats_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      player_game_associations: {
        Row: {
          created_at: string | null
          id: string
          is_starter: boolean | null
          nba_game_id: string | null
          ncaab_game_id: string | null
          nfl_game_id: number | null
          player_id: string | null
          sport: string
          status: string | null
        }
        Insert: {
          created_at?: string | null
          id?: string
          is_starter?: boolean | null
          nba_game_id?: string | null
          ncaab_game_id?: string | null
          nfl_game_id?: number | null
          player_id?: string | null
          sport: string
          status?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          is_starter?: boolean | null
          nba_game_id?: string | null
          ncaab_game_id?: string | null
          nfl_game_id?: number | null
          player_id?: string | null
          sport?: string
          status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "player_game_associations_nba_game_id_fkey"
            columns: ["nba_game_id"]
            isOneToOne: false
            referencedRelation: "nba_games"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_game_associations_ncaab_game_id_fkey"
            columns: ["ncaab_game_id"]
            isOneToOne: false
            referencedRelation: "ncaab_games"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_game_associations_nfl_game_id_fkey"
            columns: ["nfl_game_id"]
            isOneToOne: false
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_game_associations_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      player_game_logs: {
        Row: {
          assists: number | null
          at_bats: number | null
          blocks: number | null
          created_at: string | null
          doubles: number | null
          fantasy_points: number | null
          fantasy_points_ppr: number | null
          fg_attempted: number | null
          fg_made: number | null
          game_date: string | null
          game_id: string | null
          hits: number | null
          home_away: string | null
          home_runs: number | null
          id: string
          minutes: number | null
          opponent_abbr: string | null
          opponent_name: string | null
          opponent_score: number | null
          pass_attempts: number | null
          pass_completions: number | null
          pass_int: number | null
          pass_td: number | null
          pass_yards: number | null
          passer_rating: number | null
          player_id: string | null
          points: number | null
          raw_data: Json | null
          rbi: number | null
          rebounds: number | null
          rec_td: number | null
          rec_yards: number | null
          receptions: number | null
          result: string | null
          rush_attempts: number | null
          rush_td: number | null
          rush_yards: number | null
          season: number
          sport: string
          steals: number | null
          stolen_bases: number | null
          strikeouts: number | null
          targets: number | null
          team_score: number | null
          three_attempted: number | null
          three_made: number | null
          total_bases: number | null
          triples: number | null
          turnovers: number | null
          walks: number | null
          week: number | null
        }
        Insert: {
          assists?: number | null
          at_bats?: number | null
          blocks?: number | null
          created_at?: string | null
          doubles?: number | null
          fantasy_points?: number | null
          fantasy_points_ppr?: number | null
          fg_attempted?: number | null
          fg_made?: number | null
          game_date?: string | null
          game_id?: string | null
          hits?: number | null
          home_away?: string | null
          home_runs?: number | null
          id?: string
          minutes?: number | null
          opponent_abbr?: string | null
          opponent_name?: string | null
          opponent_score?: number | null
          pass_attempts?: number | null
          pass_completions?: number | null
          pass_int?: number | null
          pass_td?: number | null
          pass_yards?: number | null
          passer_rating?: number | null
          player_id?: string | null
          points?: number | null
          raw_data?: Json | null
          rbi?: number | null
          rebounds?: number | null
          rec_td?: number | null
          rec_yards?: number | null
          receptions?: number | null
          result?: string | null
          rush_attempts?: number | null
          rush_td?: number | null
          rush_yards?: number | null
          season: number
          sport: string
          steals?: number | null
          stolen_bases?: number | null
          strikeouts?: number | null
          targets?: number | null
          team_score?: number | null
          three_attempted?: number | null
          three_made?: number | null
          total_bases?: number | null
          triples?: number | null
          turnovers?: number | null
          walks?: number | null
          week?: number | null
        }
        Update: {
          assists?: number | null
          at_bats?: number | null
          blocks?: number | null
          created_at?: string | null
          doubles?: number | null
          fantasy_points?: number | null
          fantasy_points_ppr?: number | null
          fg_attempted?: number | null
          fg_made?: number | null
          game_date?: string | null
          game_id?: string | null
          hits?: number | null
          home_away?: string | null
          home_runs?: number | null
          id?: string
          minutes?: number | null
          opponent_abbr?: string | null
          opponent_name?: string | null
          opponent_score?: number | null
          pass_attempts?: number | null
          pass_completions?: number | null
          pass_int?: number | null
          pass_td?: number | null
          pass_yards?: number | null
          passer_rating?: number | null
          player_id?: string | null
          points?: number | null
          raw_data?: Json | null
          rbi?: number | null
          rebounds?: number | null
          rec_td?: number | null
          rec_yards?: number | null
          receptions?: number | null
          result?: string | null
          rush_attempts?: number | null
          rush_td?: number | null
          rush_yards?: number | null
          season?: number
          sport?: string
          steals?: number | null
          stolen_bases?: number | null
          strikeouts?: number | null
          targets?: number | null
          team_score?: number | null
          three_attempted?: number | null
          three_made?: number | null
          total_bases?: number | null
          triples?: number | null
          turnovers?: number | null
          walks?: number | null
          week?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "player_game_logs_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      player_props: {
        Row: {
          actual_value: number | null
          created_at: string | null
          external_game_id: string | null
          external_player_id: string | null
          game_date: string | null
          game_id: string | null
          graded: boolean | null
          graded_at: string | null
          id: string
          is_active: boolean | null
          line: number
          opponent_team: string | null
          over_odds: number | null
          player_id: string | null
          prop_type: string
          result: string | null
          sport: string
          sportsbook: string
          under_odds: number | null
          updated_at: string | null
        }
        Insert: {
          actual_value?: number | null
          created_at?: string | null
          external_game_id?: string | null
          external_player_id?: string | null
          game_date?: string | null
          game_id?: string | null
          graded?: boolean | null
          graded_at?: string | null
          id?: string
          is_active?: boolean | null
          line: number
          opponent_team?: string | null
          over_odds?: number | null
          player_id?: string | null
          prop_type: string
          result?: string | null
          sport?: string
          sportsbook: string
          under_odds?: number | null
          updated_at?: string | null
        }
        Update: {
          actual_value?: number | null
          created_at?: string | null
          external_game_id?: string | null
          external_player_id?: string | null
          game_date?: string | null
          game_id?: string | null
          graded?: boolean | null
          graded_at?: string | null
          id?: string
          is_active?: boolean | null
          line?: number
          opponent_team?: string | null
          over_odds?: number | null
          player_id?: string | null
          prop_type?: string
          result?: string | null
          sport?: string
          sportsbook?: string
          under_odds?: number | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "player_props_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      player_season_stats: {
        Row: {
          assists: number | null
          assists_per_game: number | null
          at_bats: number | null
          batting_avg: number | null
          blocks: number | null
          blocks_per_game: number | null
          created_at: string | null
          doubles: number | null
          fantasy_points: number | null
          fantasy_points_ppr: number | null
          fg_pct: number | null
          field_goal_pct: number | null
          forced_fumbles: number | null
          free_throw_pct: number | null
          ft_pct: number | null
          games_played: number | null
          games_started: number | null
          hit_streak: number | null
          hit_streak_avg: number | null
          hits: number | null
          home_runs: number | null
          id: string
          interceptions: number | null
          minutes_per_game: number | null
          on_base_pct: number | null
          ops: number | null
          pass_attempts: number | null
          pass_completions: number | null
          pass_int: number | null
          pass_td: number | null
          pass_yards: number | null
          passer_rating: number | null
          player_id: string | null
          points: number | null
          points_per_game: number | null
          raw_data: Json | null
          rbi: number | null
          rebounds: number | null
          rebounds_per_game: number | null
          rec_td: number | null
          rec_yards: number | null
          receptions: number | null
          rush_attempts: number | null
          rush_td: number | null
          rush_yards: number | null
          sacks: number | null
          season: number
          season_type: string | null
          slugging_pct: number | null
          source: string | null
          sport: string
          steals: number | null
          steals_per_game: number | null
          stolen_bases: number | null
          strikeouts: number | null
          tackles: number | null
          targets: number | null
          three_pct: number | null
          three_point_pct: number | null
          triples: number | null
          turnovers: number | null
          turnovers_per_game: number | null
          updated_at: string | null
          walks: number | null
          yards_per_carry: number | null
          yards_per_reception: number | null
        }
        Insert: {
          assists?: number | null
          assists_per_game?: number | null
          at_bats?: number | null
          batting_avg?: number | null
          blocks?: number | null
          blocks_per_game?: number | null
          created_at?: string | null
          doubles?: number | null
          fantasy_points?: number | null
          fantasy_points_ppr?: number | null
          fg_pct?: number | null
          field_goal_pct?: number | null
          forced_fumbles?: number | null
          free_throw_pct?: number | null
          ft_pct?: number | null
          games_played?: number | null
          games_started?: number | null
          hit_streak?: number | null
          hit_streak_avg?: number | null
          hits?: number | null
          home_runs?: number | null
          id?: string
          interceptions?: number | null
          minutes_per_game?: number | null
          on_base_pct?: number | null
          ops?: number | null
          pass_attempts?: number | null
          pass_completions?: number | null
          pass_int?: number | null
          pass_td?: number | null
          pass_yards?: number | null
          passer_rating?: number | null
          player_id?: string | null
          points?: number | null
          points_per_game?: number | null
          raw_data?: Json | null
          rbi?: number | null
          rebounds?: number | null
          rebounds_per_game?: number | null
          rec_td?: number | null
          rec_yards?: number | null
          receptions?: number | null
          rush_attempts?: number | null
          rush_td?: number | null
          rush_yards?: number | null
          sacks?: number | null
          season: number
          season_type?: string | null
          slugging_pct?: number | null
          source?: string | null
          sport: string
          steals?: number | null
          steals_per_game?: number | null
          stolen_bases?: number | null
          strikeouts?: number | null
          tackles?: number | null
          targets?: number | null
          three_pct?: number | null
          three_point_pct?: number | null
          triples?: number | null
          turnovers?: number | null
          turnovers_per_game?: number | null
          updated_at?: string | null
          walks?: number | null
          yards_per_carry?: number | null
          yards_per_reception?: number | null
        }
        Update: {
          assists?: number | null
          assists_per_game?: number | null
          at_bats?: number | null
          batting_avg?: number | null
          blocks?: number | null
          blocks_per_game?: number | null
          created_at?: string | null
          doubles?: number | null
          fantasy_points?: number | null
          fantasy_points_ppr?: number | null
          fg_pct?: number | null
          field_goal_pct?: number | null
          forced_fumbles?: number | null
          free_throw_pct?: number | null
          ft_pct?: number | null
          games_played?: number | null
          games_started?: number | null
          hit_streak?: number | null
          hit_streak_avg?: number | null
          hits?: number | null
          home_runs?: number | null
          id?: string
          interceptions?: number | null
          minutes_per_game?: number | null
          on_base_pct?: number | null
          ops?: number | null
          pass_attempts?: number | null
          pass_completions?: number | null
          pass_int?: number | null
          pass_td?: number | null
          pass_yards?: number | null
          passer_rating?: number | null
          player_id?: string | null
          points?: number | null
          points_per_game?: number | null
          raw_data?: Json | null
          rbi?: number | null
          rebounds?: number | null
          rebounds_per_game?: number | null
          rec_td?: number | null
          rec_yards?: number | null
          receptions?: number | null
          rush_attempts?: number | null
          rush_td?: number | null
          rush_yards?: number | null
          sacks?: number | null
          season?: number
          season_type?: string | null
          slugging_pct?: number | null
          source?: string | null
          sport?: string
          steals?: number | null
          steals_per_game?: number | null
          stolen_bases?: number | null
          strikeouts?: number | null
          tackles?: number | null
          targets?: number | null
          three_pct?: number | null
          three_point_pct?: number | null
          triples?: number | null
          turnovers?: number | null
          turnovers_per_game?: number | null
          updated_at?: string | null
          walks?: number | null
          yards_per_carry?: number | null
          yards_per_reception?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "player_season_stats_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      players: {
        Row: {
          age: number | null
          birth_date: string | null
          college: string | null
          created_at: string | null
          experience: number | null
          external_id: string
          featured_reason: string | null
          first_name: string | null
          headshot_url: string | null
          height: string | null
          id: string
          injury_designation: string | null
          injury_status: string | null
          is_featured: boolean | null
          jersey_number: string | null
          last_active_season: number | null
          last_name: string | null
          name: string
          position: string | null
          position_type: string | null
          raw_data: Json | null
          slate_window_end: string | null
          slate_window_start: string | null
          sport: string
          status: string | null
          team_abbr: string | null
          team_id: string | null
          team_name: string | null
          updated_at: string | null
          usage_metric: number | null
          usage_rank: number | null
          weight: number | null
        }
        Insert: {
          age?: number | null
          birth_date?: string | null
          college?: string | null
          created_at?: string | null
          experience?: number | null
          external_id: string
          featured_reason?: string | null
          first_name?: string | null
          headshot_url?: string | null
          height?: string | null
          id?: string
          injury_designation?: string | null
          injury_status?: string | null
          is_featured?: boolean | null
          jersey_number?: string | null
          last_active_season?: number | null
          last_name?: string | null
          name: string
          position?: string | null
          position_type?: string | null
          raw_data?: Json | null
          slate_window_end?: string | null
          slate_window_start?: string | null
          sport: string
          status?: string | null
          team_abbr?: string | null
          team_id?: string | null
          team_name?: string | null
          updated_at?: string | null
          usage_metric?: number | null
          usage_rank?: number | null
          weight?: number | null
        }
        Update: {
          age?: number | null
          birth_date?: string | null
          college?: string | null
          created_at?: string | null
          experience?: number | null
          external_id?: string
          featured_reason?: string | null
          first_name?: string | null
          headshot_url?: string | null
          height?: string | null
          id?: string
          injury_designation?: string | null
          injury_status?: string | null
          is_featured?: boolean | null
          jersey_number?: string | null
          last_active_season?: number | null
          last_name?: string | null
          name?: string
          position?: string | null
          position_type?: string | null
          raw_data?: Json | null
          slate_window_end?: string | null
          slate_window_start?: string | null
          sport?: string
          status?: string | null
          team_abbr?: string | null
          team_id?: string | null
          team_name?: string | null
          updated_at?: string | null
          usage_metric?: number | null
          usage_rank?: number | null
          weight?: number | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          email: string
          id: string
          onboarding_completed: boolean
          onboarding_path: string | null
          preferred_sports: string[] | null
          trial_ends_at: string | null
          trial_started_at: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          email: string
          id: string
          onboarding_completed?: boolean
          onboarding_path?: string | null
          preferred_sports?: string[] | null
          trial_ends_at?: string | null
          trial_started_at?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          onboarding_completed?: boolean
          onboarding_path?: string | null
          preferred_sports?: string[] | null
          trial_ends_at?: string | null
          trial_started_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      sync_log: {
        Row: {
          api_requests_remaining: number | null
          api_requests_used: number | null
          api_source: string | null
          completed_at: string | null
          created_at: string
          data_type: string
          details: Json | null
          duration_ms: number | null
          error_message: string | null
          function_name: string
          id: string
          records_added: number | null
          records_failed: number | null
          records_updated: number | null
          sport: string
          started_at: string
          status: string
          trigger_source: string
        }
        Insert: {
          api_requests_remaining?: number | null
          api_requests_used?: number | null
          api_source?: string | null
          completed_at?: string | null
          created_at?: string
          data_type: string
          details?: Json | null
          duration_ms?: number | null
          error_message?: string | null
          function_name: string
          id?: string
          records_added?: number | null
          records_failed?: number | null
          records_updated?: number | null
          sport: string
          started_at?: string
          status?: string
          trigger_source?: string
        }
        Update: {
          api_requests_remaining?: number | null
          api_requests_used?: number | null
          api_source?: string | null
          completed_at?: string | null
          created_at?: string
          data_type?: string
          details?: Json | null
          duration_ms?: number | null
          error_message?: string | null
          function_name?: string
          id?: string
          records_added?: number | null
          records_failed?: number | null
          records_updated?: number | null
          sport?: string
          started_at?: string
          status?: string
          trigger_source?: string
        }
        Relationships: []
      }
      sync_schedule: {
        Row: {
          created_at: string | null
          cron_interval: string | null
          data_type: string
          error_message: string | null
          id: string
          is_enabled: boolean | null
          last_sync_at: string | null
          last_sync_status: string | null
          next_scheduled_sync: string | null
          records_synced: number | null
          sport: string
        }
        Insert: {
          created_at?: string | null
          cron_interval?: string | null
          data_type: string
          error_message?: string | null
          id?: string
          is_enabled?: boolean | null
          last_sync_at?: string | null
          last_sync_status?: string | null
          next_scheduled_sync?: string | null
          records_synced?: number | null
          sport: string
        }
        Update: {
          created_at?: string | null
          cron_interval?: string | null
          data_type?: string
          error_message?: string | null
          id?: string
          is_enabled?: boolean | null
          last_sync_at?: string | null
          last_sync_status?: string | null
          next_scheduled_sync?: string | null
          records_synced?: number | null
          sport?: string
        }
        Relationships: []
      }
      user_capper_follows: {
        Row: {
          capper_id: string
          followed_at: string
          id: string
          user_id: string
        }
        Insert: {
          capper_id: string
          followed_at?: string
          id?: string
          user_id: string
        }
        Update: {
          capper_id?: string
          followed_at?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_capper_follows_capper_id_fkey"
            columns: ["capper_id"]
            isOneToOne: false
            referencedRelation: "cappers"
            referencedColumns: ["id"]
          },
        ]
      }
      user_follows: {
        Row: {
          created_at: string
          entity_key: string
          entity_label: string | null
          entity_type: string
          id: string
          sport: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          entity_key: string
          entity_label?: string | null
          entity_type: string
          id?: string
          sport?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          entity_key?: string
          entity_label?: string | null
          entity_type?: string
          id?: string
          sport?: string | null
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      user_streaks: {
        Row: {
          current_streak: number
          last_visit_date: string | null
          longest_streak: number
          total_visits: number
          updated_at: string
          user_id: string
        }
        Insert: {
          current_streak?: number
          last_visit_date?: string | null
          longest_streak?: number
          total_visits?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          current_streak?: number
          last_visit_date?: string | null
          longest_streak?: number
          total_visits?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_x_connections: {
        Row: {
          access_token: string
          access_token_encrypted: string | null
          connected_at: string
          id: string
          refresh_token: string | null
          refresh_token_encrypted: string | null
          scopes: string[] | null
          token_expires_at: string | null
          updated_at: string
          user_id: string
          x_display_name: string | null
          x_profile_image: string | null
          x_user_id: string
          x_username: string
        }
        Insert: {
          access_token: string
          access_token_encrypted?: string | null
          connected_at?: string
          id?: string
          refresh_token?: string | null
          refresh_token_encrypted?: string | null
          scopes?: string[] | null
          token_expires_at?: string | null
          updated_at?: string
          user_id: string
          x_display_name?: string | null
          x_profile_image?: string | null
          x_user_id: string
          x_username: string
        }
        Update: {
          access_token?: string
          access_token_encrypted?: string | null
          connected_at?: string
          id?: string
          refresh_token?: string | null
          refresh_token_encrypted?: string | null
          scopes?: string[] | null
          token_expires_at?: string | null
          updated_at?: string
          user_id?: string
          x_display_name?: string | null
          x_profile_image?: string | null
          x_user_id?: string
          x_username?: string
        }
        Relationships: []
      }
      x_oauth_states: {
        Row: {
          code_verifier: string
          created_at: string
          expires_at: string
          id: string
          redirect_uri: string
          state: string
          user_id: string
        }
        Insert: {
          code_verifier: string
          created_at?: string
          expires_at?: string
          id?: string
          redirect_uri: string
          state: string
          user_id: string
        }
        Update: {
          code_verifier?: string
          created_at?: string
          expires_at?: string
          id?: string
          redirect_uri?: string
          state?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      ncaaf_roster_continuity: {
        Row: {
          conference: string | null
          draft_departures: number | null
          net_portal: number | null
          percent_passing_ppa: number | null
          percent_ppa: number | null
          percent_receiving_ppa: number | null
          percent_rushing_ppa: number | null
          portal_in: number | null
          portal_out: number | null
          school: string | null
          season: number | null
          usage_returning: number | null
        }
        Relationships: []
      }
      nfl_fantasy_season_ranks: {
        Row: {
          games: number | null
          gsis_id: string | null
          player_name: string | null
          pos_group: string | null
          position: string | null
          position_rank: number | null
          ppg_position_rank: number | null
          ppg_ppr: number | null
          season: number | null
          team: string | null
          total_ppr: number | null
          total_std: number | null
        }
        Relationships: []
      }
      nfl_fantasy_second_half_ranks: {
        Row: {
          gsis_id: string | null
          player_name: string | null
          pos_group: string | null
          season: number | null
          second_half_games: number | null
          second_half_ppg: number | null
          second_half_ppr: number | null
          second_half_rank: number | null
        }
        Relationships: []
      }
      nfl_backtest_prop_results: {
        Row: {
          actual: number | null
          book: string | null
          games_played: number | null
          gsis_id: string | null
          line: number | null
          line_id: string | null
          market: string | null
          over_odds: number | null
          player_uuid: string | null
          position: string | null
          result: string | null
          season: number | null
          source: string | null
          subject_name: string | null
          under_odds: number | null
        }
        Relationships: []
      }
      nfl_backtest_win_total_results: {
        Row: {
          actual: number | null
          book: string | null
          line: number | null
          line_id: string | null
          losses: number | null
          over_odds: number | null
          result: string | null
          season: number | null
          source: string | null
          subject_name: string | null
          team_abbr: string | null
          ties: number | null
          under_odds: number | null
        }
        Relationships: []
      }
      nfl_backtest_adp_results: {
        Row: {
          adp: number | null
          adp_id: string | null
          adp_pos_rank: number | null
          finish_pos_rank: number | null
          games: number | null
          gsis_id: string | null
          player_name: string | null
          position: string | null
          season: number | null
          source: string | null
          team: string | null
          total_ppr: number | null
        }
        Relationships: []
      }
      nfl_backtest_unmatched: {
        Row: {
          kind: string | null
          market: string | null
          season: number | null
          source: string | null
          subject_name: string | null
        }
        Relationships: []
      }
      nfl_player_seasons: {
        Row: {
          draft_pick: number | null
          draft_round: number | null
          experience_year: number | null
          gsis_id: string | null
          new_team: boolean | null
          prev_team: string | null
          rookie_season: number | null
          season: number | null
          snap_share: number | null
          team: string | null
        }
        Relationships: []
      }
      nfl_backtest_player_season: {
        Row: {
          adp: number | null
          adp_pos_rank: number | null
          draft_pick: number | null
          draft_round: number | null
          experience_year: number | null
          finish_pos_rank: number | null
          games: number | null
          gsis_id: string | null
          new_team: boolean | null
          player_name: string | null
          position: string | null
          prev_team: string | null
          rookie_season: number | null
          season: number | null
          snap_share: number | null
          team: string | null
          total_ppr: number | null
        }
        Relationships: []
      }
    }
    Functions: {
      admin_invite_stats: { Args: never; Returns: Json }
      admin_traction: { Args: { days?: number }; Returns: Json }
      cleanup_expired_cache: { Args: never; Returns: undefined }
      cleanup_expired_oauth_states: { Args: never; Returns: undefined }
      get_my_x_connections: {
        Args: never
        Returns: {
          connected_at: string
          id: string
          updated_at: string
          user_id: string
          x_display_name: string
          x_profile_image: string
          x_user_id: string
          x_username: string
        }[]
      }
      get_nba_head_to_head: {
        Args: { p_season?: number; p_team1: string; p_team2: string }
        Returns: Json
      }
      get_nba_team_last_n_games: {
        Args: { p_before_date?: string; p_n?: number; p_team_name: string }
        Returns: Json
      }
      get_nba_team_record: {
        Args: { p_season?: number; p_team_name: string }
        Returns: Json
      }
      get_ncaaf_head_to_head: {
        Args: { p_seasons?: number; p_team1: string; p_team2: string }
        Returns: Json
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      increment_analyst_usage: { Args: { p_user_id: string }; Returns: number }
      is_admin: { Args: never; Returns: boolean }
      record_daily_visit: {
        Args: never
        Returns: {
          current_streak: number
          last_visit_date: string | null
          longest_streak: number
          total_visits: number
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "user_streaks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
    }
    Enums: {
      app_role: "admin" | "user"
      capper_category:
        | "sharp_bettor"
        | "analyst"
        | "media"
        | "insider"
        | "odds_provider"
        | "community"
        | "pop_culture"
      capper_tier: "elite" | "popular" | "rising"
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
    Enums: {
      app_role: ["admin", "user"],
      capper_category: [
        "sharp_bettor",
        "analyst",
        "media",
        "insider",
        "odds_provider",
        "community",
        "pop_culture",
      ],
      capper_tier: ["elite", "popular", "rising"],
    },
  },
} as const
