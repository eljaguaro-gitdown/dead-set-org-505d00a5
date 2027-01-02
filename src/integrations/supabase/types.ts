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
    PostgrestVersion: "14.4"
  }
  public: {
    Tables: {
      ab_test_assignments: {
        Row: {
          converted: boolean
          created_at: string
          id: string
          test_name: string
          user_id: string | null
          variant: string
          visitor_id: string
        }
        ComputedFields: never
        Insert: {
          converted?: boolean
          created_at?: string
          id?: string
          test_name: string
          user_id?: string | null
          variant: string
          visitor_id: string
        }
        Update: {
          converted?: boolean
          created_at?: string
          id?: string
          test_name?: string
          user_id?: string | null
          variant?: string
          visitor_id?: string
        }
        Relationships: []
      }
      admin_traffic_stats_cache: {
        Row: {
          id: number
          refreshed_at: string
          total_page_views: number
          total_unique: number
          unique_24h: number
          unique_30d: number
          unique_7d: number
        }
        ComputedFields: never
        Insert: {
          id?: number
          refreshed_at?: string
          total_page_views?: number
          total_unique?: number
          unique_24h?: number
          unique_30d?: number
          unique_7d?: number
        }
        Update: {
          id?: number
          refreshed_at?: string
          total_page_views?: number
          total_unique?: number
          unique_24h?: number
          unique_30d?: number
          unique_7d?: number
        }
        Relationships: []
      }
      announcement_reads: {
        Row: {
          announcement_id: string
          id: string
          read_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          announcement_id: string
          id?: string
          read_at?: string
          user_id: string
        }
        Update: {
          announcement_id?: string
          id?: string
          read_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "announcement_reads_announcement_id_fkey"
            columns: ["announcement_id"]
            isOneToOne: false
            referencedRelation: "announcements"
            referencedColumns: ["id"]
          },
        ]
      }
      announcements: {
        Row: {
          author_id: string
          body: string
          created_at: string
          cta_label: string | null
          cta_url: string | null
          id: string
          published: boolean
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          body: string
          created_at?: string
          cta_label?: string | null
          cta_url?: string | null
          id?: string
          published?: boolean
          title: string
          updated_at?: string
        }
        Update: {
          author_id?: string
          body?: string
          created_at?: string
          cta_label?: string | null
          cta_url?: string | null
          id?: string
          published?: boolean
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      auth_events: {
        Row: {
          created_at: string
          event_name: string
          id: string
          metadata: Json | null
          provider: string | null
          user_id: string | null
          visitor_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_name: string
          id?: string
          metadata?: Json | null
          provider?: string | null
          user_id?: string | null
          visitor_id?: string | null
        }
        Update: {
          created_at?: string
          event_name?: string
          id?: string
          metadata?: Json | null
          provider?: string | null
          user_id?: string | null
          visitor_id?: string | null
        }
        Relationships: []
      }
      blocked_users: {
        Row: {
          blocked_id: string
          blocker_id: string
          created_at: string
        }
        ComputedFields: never
        Insert: {
          blocked_id: string
          blocker_id: string
          created_at?: string
        }
        Update: {
          blocked_id?: string
          blocker_id?: string
          created_at?: string
        }
        Relationships: []
      }
      changelog_entries: {
        Row: {
          created_at: string
          credit: string | null
          detail: string
          edition_title: string
          encore_note: string | null
          id: string
          next_week_teaser: string | null
          published: boolean
          set_number: number
          shipped_on: string
          tag: Database["public"]["Enums"]["changelog_tag"]
          title: string
          week_label: string | null
          week_number: number | null
          week_stats_bugs: number | null
          week_stats_feedback: number | null
          week_stats_updates: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          credit?: string | null
          detail?: string
          edition_title?: string
          encore_note?: string | null
          id?: string
          next_week_teaser?: string | null
          published?: boolean
          set_number?: number
          shipped_on?: string
          tag: Database["public"]["Enums"]["changelog_tag"]
          title: string
          week_label?: string | null
          week_number?: number | null
          week_stats_bugs?: number | null
          week_stats_feedback?: number | null
          week_stats_updates?: number | null
        }
        Update: {
          created_at?: string
          credit?: string | null
          detail?: string
          edition_title?: string
          encore_note?: string | null
          id?: string
          next_week_teaser?: string | null
          published?: boolean
          set_number?: number
          shipped_on?: string
          tag?: Database["public"]["Enums"]["changelog_tag"]
          title?: string
          week_label?: string | null
          week_number?: number | null
          week_stats_bugs?: number | null
          week_stats_feedback?: number | null
          week_stats_updates?: number | null
        }
        Relationships: []
      }
      chat_messages: {
        Row: {
          content: string
          created_at: string
          id: string
          setlist_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          setlist_id: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          setlist_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_messages_setlist_id_fkey"
            columns: ["setlist_id"]
            isOneToOne: false
            referencedRelation: "setlists"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_messages_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "dispatch_recipients"
            referencedColumns: ["user_id"]
          },
        ]
      }
      collaborators: {
        Row: {
          id: string
          joined_at: string
          role: Database["public"]["Enums"]["collaborator_role"]
          setlist_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          joined_at?: string
          role?: Database["public"]["Enums"]["collaborator_role"]
          setlist_id: string
          user_id: string
        }
        Update: {
          id?: string
          joined_at?: string
          role?: Database["public"]["Enums"]["collaborator_role"]
          setlist_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "collaborators_setlist_id_fkey"
            columns: ["setlist_id"]
            isOneToOne: false
            referencedRelation: "setlists"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "collaborators_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "dispatch_recipients"
            referencedColumns: ["user_id"]
          },
        ]
      }
      comment_notifications: {
        Row: {
          comment_id: string
          commenter_name: string | null
          commenter_user_id: string
          created_at: string
          id: string
          preview: string | null
          read: boolean
          recipient_user_id: string
          setlist_id: string
          setlist_title: string | null
        }
        ComputedFields: never
        Insert: {
          comment_id: string
          commenter_name?: string | null
          commenter_user_id: string
          created_at?: string
          id?: string
          preview?: string | null
          read?: boolean
          recipient_user_id: string
          setlist_id: string
          setlist_title?: string | null
        }
        Update: {
          comment_id?: string
          commenter_name?: string | null
          commenter_user_id?: string
          created_at?: string
          id?: string
          preview?: string | null
          read?: boolean
          recipient_user_id?: string
          setlist_id?: string
          setlist_title?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "comment_notifications_comment_id_fkey"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "setlist_comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comment_notifications_setlist_id_fkey"
            columns: ["setlist_id"]
            isOneToOne: false
            referencedRelation: "setlists"
            referencedColumns: ["id"]
          },
        ]
      }
      content_reports: {
        Row: {
          content_id: string
          content_type: string
          created_at: string
          id: string
          reason: string | null
          reporter_id: string
          resolved_at: string | null
          resolved_by: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          content_id: string
          content_type: string
          created_at?: string
          id?: string
          reason?: string | null
          reporter_id: string
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
        }
        Update: {
          content_id?: string
          content_type?: string
          created_at?: string
          id?: string
          reason?: string | null
          reporter_id?: string
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
        }
        Relationships: []
      }
      conversation_members: {
        Row: {
          conversation_id: string
          id: string
          joined_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          conversation_id: string
          id?: string
          joined_at?: string
          user_id: string
        }
        Update: {
          conversation_id?: string
          id?: string
          joined_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversation_members_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          created_at: string
          id: string
          is_group: boolean
          last_message_at: string
          name: string | null
          user_one: string
          user_two: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_group?: boolean
          last_message_at?: string
          name?: string | null
          user_one: string
          user_two: string
        }
        Update: {
          created_at?: string
          id?: string
          is_group?: boolean
          last_message_at?: string
          name?: string | null
          user_one?: string
          user_two?: string
        }
        Relationships: []
      }
      cosmic_charlie_history: {
        Row: {
          era_id: string | null
          generated_at: string
          id: string
          song_id: string | null
          song_title: string
          user_id: string | null
          vibe_signature: string | null
          visitor_id: string | null
        }
        ComputedFields: never
        Insert: {
          era_id?: string | null
          generated_at?: string
          id?: string
          song_id?: string | null
          song_title: string
          user_id?: string | null
          vibe_signature?: string | null
          visitor_id?: string | null
        }
        Update: {
          era_id?: string | null
          generated_at?: string
          id?: string
          song_id?: string | null
          song_title?: string
          user_id?: string | null
          vibe_signature?: string | null
          visitor_id?: string | null
        }
        Relationships: []
      }
      direct_messages: {
        Row: {
          content: string
          conversation_id: string
          created_at: string
          id: string
          read: boolean
          sender_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          conversation_id: string
          created_at?: string
          id?: string
          read?: boolean
          sender_id: string
        }
        Update: {
          content?: string
          conversation_id?: string
          created_at?: string
          id?: string
          read?: boolean
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "direct_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      dispatch_sends: {
        Row: {
          dispatch_id: string
          email: string
          error_message: string | null
          id: string
          resend_message_id: string | null
          sent_at: string
          status: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          dispatch_id: string
          email: string
          error_message?: string | null
          id?: string
          resend_message_id?: string | null
          sent_at?: string
          status: string
          user_id?: string | null
        }
        Update: {
          dispatch_id?: string
          email?: string
          error_message?: string | null
          id?: string
          resend_message_id?: string | null
          sent_at?: string
          status?: string
          user_id?: string | null
        }
        Relationships: []
      }
      draft_setlists: {
        Row: {
          anon_session_id: string
          cosmic_charlie_input: Json | null
          created_at: string
          era_filter: string | null
          expires_at: string
          id: string
          songs: NonNullable<Json>
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          anon_session_id: string
          cosmic_charlie_input?: Json | null
          created_at?: string
          era_filter?: string | null
          expires_at?: string
          id?: string
          songs?: NonNullable<Json>
          title?: string
          updated_at?: string
        }
        Update: {
          anon_session_id?: string
          cosmic_charlie_input?: Json | null
          created_at?: string
          era_filter?: string | null
          expires_at?: string
          id?: string
          songs?: NonNullable<Json>
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      email_idempotency: {
        Row: {
          claimed_at: string
          idempotency_key: string
          recipient_email: string | null
          template_name: string | null
        }
        ComputedFields: never
        Insert: {
          claimed_at?: string
          idempotency_key: string
          recipient_email?: string | null
          template_name?: string | null
        }
        Update: {
          claimed_at?: string
          idempotency_key?: string
          recipient_email?: string | null
          template_name?: string | null
        }
        Relationships: []
      }
      email_send_log: {
        Row: {
          created_at: string
          error_message: string | null
          id: string
          message_id: string | null
          metadata: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email?: string
          status?: string
          template_name?: string
        }
        Relationships: []
      }
      email_send_state: {
        Row: {
          auth_email_ttl_minutes: number
          batch_size: number
          id: number
          retry_after_until: string | null
          send_delay_ms: number
          transactional_email_ttl_minutes: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Update: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Relationships: []
      }
      email_sends: {
        Row: {
          error_message: string | null
          id: string
          sent_at: string
          status: string
          template: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          error_message?: string | null
          id?: string
          sent_at?: string
          status: string
          template: string
          user_id: string
        }
        Update: {
          error_message?: string | null
          id?: string
          sent_at?: string
          status?: string
          template?: string
          user_id?: string
        }
        Relationships: []
      }
      email_unsubscribe_tokens: {
        Row: {
          created_at: string
          email: string
          id: string
          token: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          token: string
          used_at?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          token?: string
          used_at?: string | null
        }
        Relationships: []
      }
      eras: {
        Row: {
          description: string | null
          id: string
          name: string
          year_end: number
          year_start: number
        }
        ComputedFields: never
        Insert: {
          description?: string | null
          id?: string
          name: string
          year_end: number
          year_start: number
        }
        Update: {
          description?: string | null
          id?: string
          name?: string
          year_end?: number
          year_start?: number
        }
        Relationships: []
      }
      favorite_song_setlists: {
        Row: {
          created_at: string
          id: string
          setlist_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          setlist_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          setlist_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "favorite_song_setlists_setlist_id_fkey"
            columns: ["setlist_id"]
            isOneToOne: true
            referencedRelation: "setlists"
            referencedColumns: ["id"]
          },
        ]
      }
      favorite_songs: {
        Row: {
          created_at: string
          id: string
          notable_version_id: string | null
          song_id: string
          user_id: string
          version_archive_org_url: string | null
          version_rating: number | null
          version_show_date: string | null
          version_venue: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          notable_version_id?: string | null
          song_id: string
          user_id: string
          version_archive_org_url?: string | null
          version_rating?: number | null
          version_show_date?: string | null
          version_venue?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          notable_version_id?: string | null
          song_id?: string
          user_id?: string
          version_archive_org_url?: string | null
          version_rating?: number | null
          version_show_date?: string | null
          version_venue?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "favorite_songs_notable_version_id_fkey"
            columns: ["notable_version_id"]
            isOneToOne: false
            referencedRelation: "notable_versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "favorite_songs_song_id_fkey"
            columns: ["song_id"]
            isOneToOne: false
            referencedRelation: "songs"
            referencedColumns: ["id"]
          },
        ]
      }
      favorites: {
        Row: {
          created_at: string
          id: string
          setlist_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          setlist_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          setlist_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "favorites_setlist_id_fkey"
            columns: ["setlist_id"]
            isOneToOne: false
            referencedRelation: "setlists"
            referencedColumns: ["id"]
          },
        ]
      }
      hero_spotlights: {
        Row: {
          created_at: string
          setlist_id: string
          spotlight_date: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          setlist_id: string
          spotlight_date: string
        }
        Update: {
          created_at?: string
          setlist_id?: string
          spotlight_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "hero_spotlights_setlist_id_fkey"
            columns: ["setlist_id"]
            isOneToOne: false
            referencedRelation: "setlists"
            referencedColumns: ["id"]
          },
        ]
      }
      insider_bugs: {
        Row: {
          created_at: string
          description: string
          device: string | null
          id: string
          location: string | null
          repeats: boolean | null
          severity: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description: string
          device?: string | null
          id?: string
          location?: string | null
          repeats?: boolean | null
          severity?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          description?: string
          device?: string | null
          id?: string
          location?: string | null
          repeats?: boolean | null
          severity?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      insider_shares: {
        Row: {
          created_at: string
          favorite_show: string | null
          favorite_songs: string | null
          handle: string | null
          id: string
          personal_take: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          favorite_show?: string | null
          favorite_songs?: string | null
          handle?: string | null
          id?: string
          personal_take?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          favorite_show?: string | null
          favorite_songs?: string | null
          handle?: string | null
          id?: string
          personal_take?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      insider_wishlist: {
        Row: {
          bigger_picture: string | null
          created_at: string
          id: string
          top_request: string | null
          user_id: string | null
          what_works: string | null
        }
        ComputedFields: never
        Insert: {
          bigger_picture?: string | null
          created_at?: string
          id?: string
          top_request?: string | null
          user_id?: string | null
          what_works?: string | null
        }
        Update: {
          bigger_picture?: string | null
          created_at?: string
          id?: string
          top_request?: string | null
          user_id?: string | null
          what_works?: string | null
        }
        Relationships: []
      }
      notable_versions: {
        Row: {
          archive_org_url: string | null
          blurb: string | null
          city: string | null
          description: string | null
          era_id: string | null
          id: string
          is_benchmark: boolean
          rating: number | null
          show_date: string
          song_id: string
          source_quote: string | null
          source_url: string | null
          venue: string | null
          verified_at: string | null
          vote_source: string | null
          votes: number | null
        }
        ComputedFields: never
        Insert: {
          archive_org_url?: string | null
          blurb?: string | null
          city?: string | null
          description?: string | null
          era_id?: string | null
          id?: string
          is_benchmark?: boolean
          rating?: number | null
          show_date: string
          song_id: string
          source_quote?: string | null
          source_url?: string | null
          venue?: string | null
          verified_at?: string | null
          vote_source?: string | null
          votes?: number | null
        }
        Update: {
          archive_org_url?: string | null
          blurb?: string | null
          city?: string | null
          description?: string | null
          era_id?: string | null
          id?: string
          is_benchmark?: boolean
          rating?: number | null
          show_date?: string
          song_id?: string
          source_quote?: string | null
          source_url?: string | null
          venue?: string | null
          verified_at?: string | null
          vote_source?: string | null
          votes?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "notable_versions_era_id_fkey"
            columns: ["era_id"]
            isOneToOne: false
            referencedRelation: "eras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notable_versions_song_id_fkey"
            columns: ["song_id"]
            isOneToOne: false
            referencedRelation: "songs"
            referencedColumns: ["id"]
          },
        ]
      }
      page_visits: {
        Row: {
          created_at: string
          id: string
          landing_source: string | null
          page_path: string
          referrer: string | null
          user_agent: string | null
          visitor_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          landing_source?: string | null
          page_path?: string
          referrer?: string | null
          user_agent?: string | null
          visitor_id: string
        }
        Update: {
          created_at?: string
          id?: string
          landing_source?: string | null
          page_path?: string
          referrer?: string | null
          user_agent?: string | null
          visitor_id?: string
        }
        Relationships: []
      }
      play_events: {
        Row: {
          archive_url: string | null
          completed: boolean
          created_at: string
          duration_played_ms: number
          ended_at: string | null
          ended_reason: string
          id: string
          setlist_id: string | null
          show_date: string | null
          slot_id: string | null
          song_id: string | null
          song_title: string | null
          started_at: string
          track_duration_ms: number | null
          user_id: string | null
          venue: string | null
          visitor_id: string | null
        }
        ComputedFields: never
        Insert: {
          archive_url?: string | null
          completed?: boolean
          created_at?: string
          duration_played_ms?: number
          ended_at?: string | null
          ended_reason?: string
          id?: string
          setlist_id?: string | null
          show_date?: string | null
          slot_id?: string | null
          song_id?: string | null
          song_title?: string | null
          started_at?: string
          track_duration_ms?: number | null
          user_id?: string | null
          venue?: string | null
          visitor_id?: string | null
        }
        Update: {
          archive_url?: string | null
          completed?: boolean
          created_at?: string
          duration_played_ms?: number
          ended_at?: string | null
          ended_reason?: string
          id?: string
          setlist_id?: string | null
          show_date?: string | null
          slot_id?: string | null
          song_id?: string | null
          song_title?: string | null
          started_at?: string
          track_duration_ms?: number | null
          user_id?: string | null
          venue?: string | null
          visitor_id?: string | null
        }
        Relationships: []
      }
      playback_issue_reporters: {
        Row: {
          credit_ok: boolean
          issue_id: string
          notified_at: string | null
          reported_at: string
          seen_at: string | null
          user_id: string
          wants_notice: boolean
        }
        ComputedFields: never
        Insert: {
          credit_ok?: boolean
          issue_id: string
          notified_at?: string | null
          reported_at?: string
          seen_at?: string | null
          user_id: string
          wants_notice?: boolean
        }
        Update: {
          credit_ok?: boolean
          issue_id?: string
          notified_at?: string | null
          reported_at?: string
          seen_at?: string | null
          user_id?: string
          wants_notice?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "playback_issue_reporters_issue_id_fkey"
            columns: ["issue_id"]
            isOneToOne: false
            referencedRelation: "playback_issues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "playback_issue_reporters_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "dispatch_recipients"
            referencedColumns: ["user_id"]
          },
        ]
      }
      playback_issues: {
        Row: {
          archive_url: string | null
          closed_at: string | null
          dedupe_key: string
          first_reported_at: string
          fix_note: string | null
          fixed_at: string | null
          id: string
          kind: string
          last_build_sha: string | null
          last_reported_at: string
          report_count: number
          setlist_id: string | null
          show_date: string | null
          song_id: string | null
          song_title: string
          status: string
          track_url: string | null
          verified_at: string | null
          verified_by: string | null
          verified_via: string | null
        }
        ComputedFields: never
        Insert: {
          archive_url?: string | null
          closed_at?: string | null
          dedupe_key: string
          first_reported_at?: string
          fix_note?: string | null
          fixed_at?: string | null
          id?: string
          kind: string
          last_build_sha?: string | null
          last_reported_at?: string
          report_count?: number
          setlist_id?: string | null
          show_date?: string | null
          song_id?: string | null
          song_title: string
          status?: string
          track_url?: string | null
          verified_at?: string | null
          verified_by?: string | null
          verified_via?: string | null
        }
        Update: {
          archive_url?: string | null
          closed_at?: string | null
          dedupe_key?: string
          first_reported_at?: string
          fix_note?: string | null
          fixed_at?: string | null
          id?: string
          kind?: string
          last_build_sha?: string | null
          last_reported_at?: string
          report_count?: number
          setlist_id?: string | null
          show_date?: string | null
          song_id?: string | null
          song_title?: string
          status?: string
          track_url?: string | null
          verified_at?: string | null
          verified_by?: string | null
          verified_via?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "playback_issues_song_id_fkey"
            columns: ["song_id"]
            isOneToOne: false
            referencedRelation: "songs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "playback_issues_verified_by_fkey"
            columns: ["verified_by"]
            isOneToOne: false
            referencedRelation: "dispatch_recipients"
            referencedColumns: ["user_id"]
          },
        ]
      }
      podcast_applications: {
        Row: {
          created_at: string
          demo: string | null
          email: string
          experience: string | null
          handles: string | null
          id: string
          location: string | null
          name1: string
          name2: string
          notes: string | null
          source: string | null
          status: string
          user_agent: string | null
          why: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          demo?: string | null
          email: string
          experience?: string | null
          handles?: string | null
          id?: string
          location?: string | null
          name1: string
          name2: string
          notes?: string | null
          source?: string | null
          status?: string
          user_agent?: string | null
          why: string
        }
        Update: {
          created_at?: string
          demo?: string | null
          email?: string
          experience?: string | null
          handles?: string | null
          id?: string
          location?: string | null
          name1?: string
          name2?: string
          notes?: string | null
          source?: string | null
          status?: string
          user_agent?: string | null
          why?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          dispatch_opt_in: boolean
          dispatch_unsubscribe_token: string
          display_name: string | null
          dj_intro_enabled: boolean
          home_state: string | null
          id: string
          song_overlay_enabled: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          dispatch_opt_in?: boolean
          dispatch_unsubscribe_token?: string
          display_name?: string | null
          dj_intro_enabled?: boolean
          home_state?: string | null
          id?: string
          song_overlay_enabled?: boolean
          user_id: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          dispatch_opt_in?: boolean
          dispatch_unsubscribe_token?: string
          display_name?: string | null
          dj_intro_enabled?: boolean
          home_state?: string | null
          id?: string
          song_overlay_enabled?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "dispatch_recipients"
            referencedColumns: ["user_id"]
          },
        ]
      }
      setlist_comments: {
        Row: {
          content: string
          created_at: string
          id: string
          setlist_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          setlist_id: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          setlist_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "setlist_comments_setlist_id_fkey"
            columns: ["setlist_id"]
            isOneToOne: false
            referencedRelation: "setlists"
            referencedColumns: ["id"]
          },
        ]
      }
      setlist_intros: {
        Row: {
          created_at: string
          id: string
          intro_source_hash: string
          lines: NonNullable<Json>
          script_json: NonNullable<Json>
          setlist_id: string
          total_duration_ms: number
          voice_provider: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          intro_source_hash: string
          lines: NonNullable<Json>
          script_json: NonNullable<Json>
          setlist_id: string
          total_duration_ms: number
          voice_provider?: string
        }
        Update: {
          created_at?: string
          id?: string
          intro_source_hash?: string
          lines?: NonNullable<Json>
          script_json?: NonNullable<Json>
          setlist_id?: string
          total_duration_ms?: number
          voice_provider?: string
        }
        Relationships: [
          {
            foreignKeyName: "setlist_intros_setlist_id_fkey"
            columns: ["setlist_id"]
            isOneToOne: false
            referencedRelation: "setlists"
            referencedColumns: ["id"]
          },
        ]
      }
      setlist_slot_playability: {
        Row: {
          checked_at: string
          direct_track_url: string | null
          error_message: string | null
          match_score: number | null
          slot_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          checked_at?: string
          direct_track_url?: string | null
          error_message?: string | null
          match_score?: number | null
          slot_id: string
          status: string
        }
        Update: {
          checked_at?: string
          direct_track_url?: string | null
          error_message?: string | null
          match_score?: number | null
          slot_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "setlist_slot_playability_slot_id_fkey"
            columns: ["slot_id"]
            isOneToOne: true
            referencedRelation: "setlist_slots"
            referencedColumns: ["id"]
          },
        ]
      }
      setlist_slots: {
        Row: {
          added_by_user_id: string | null
          favorite_song_id: string | null
          id: string
          notable_version_id: string | null
          notes: string | null
          notes_by: string | null
          position: number
          segue_to_next: boolean | null
          set_number: number
          setlist_id: string
          song_id: string
        }
        ComputedFields: never
        Insert: {
          added_by_user_id?: string | null
          favorite_song_id?: string | null
          id?: string
          notable_version_id?: string | null
          notes?: string | null
          notes_by?: string | null
          position: number
          segue_to_next?: boolean | null
          set_number: number
          setlist_id: string
          song_id: string
        }
        Update: {
          added_by_user_id?: string | null
          favorite_song_id?: string | null
          id?: string
          notable_version_id?: string | null
          notes?: string | null
          notes_by?: string | null
          position?: number
          segue_to_next?: boolean | null
          set_number?: number
          setlist_id?: string
          song_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "setlist_slots_added_by_user_id_fkey"
            columns: ["added_by_user_id"]
            isOneToOne: false
            referencedRelation: "dispatch_recipients"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "setlist_slots_notable_version_id_fkey"
            columns: ["notable_version_id"]
            isOneToOne: false
            referencedRelation: "notable_versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "setlist_slots_setlist_id_fkey"
            columns: ["setlist_id"]
            isOneToOne: false
            referencedRelation: "setlists"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "setlist_slots_song_id_fkey"
            columns: ["song_id"]
            isOneToOne: false
            referencedRelation: "songs"
            referencedColumns: ["id"]
          },
        ]
      }
      setlist_upvotes: {
        Row: {
          created_at: string
          id: string
          setlist_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          setlist_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          setlist_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "setlist_upvotes_setlist_id_fkey"
            columns: ["setlist_id"]
            isOneToOne: false
            referencedRelation: "setlists"
            referencedColumns: ["id"]
          },
        ]
      }
      setlists: {
        Row: {
          created_at: string
          creator_id: string
          description: string | null
          era_id: string | null
          id: string
          is_collaborative: boolean | null
          is_public: boolean | null
          play_count: number
          playable_slot_count: number
          share_token: string | null
          title: string
          updated_at: string
          upvote_count: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          creator_id: string
          description?: string | null
          era_id?: string | null
          id?: string
          is_collaborative?: boolean | null
          is_public?: boolean | null
          play_count?: number
          playable_slot_count?: number
          share_token?: string | null
          title?: string
          updated_at?: string
          upvote_count?: number
        }
        Update: {
          created_at?: string
          creator_id?: string
          description?: string | null
          era_id?: string | null
          id?: string
          is_collaborative?: boolean | null
          is_public?: boolean | null
          play_count?: number
          playable_slot_count?: number
          share_token?: string | null
          title?: string
          updated_at?: string
          upvote_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "setlists_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: false
            referencedRelation: "dispatch_recipients"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "setlists_era_id_fkey"
            columns: ["era_id"]
            isOneToOne: false
            referencedRelation: "eras"
            referencedColumns: ["id"]
          },
        ]
      }
      share_events: {
        Row: {
          channel: string
          created_at: string
          id: string
          metadata: Json | null
          setlist_id: string | null
          share_type: string
          user_id: string | null
          visitor_id: string | null
        }
        ComputedFields: never
        Insert: {
          channel: string
          created_at?: string
          id?: string
          metadata?: Json | null
          setlist_id?: string | null
          share_type: string
          user_id?: string | null
          visitor_id?: string | null
        }
        Update: {
          channel?: string
          created_at?: string
          id?: string
          metadata?: Json | null
          setlist_id?: string | null
          share_type?: string
          user_id?: string | null
          visitor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "share_events_setlist_id_fkey"
            columns: ["setlist_id"]
            isOneToOne: false
            referencedRelation: "setlists"
            referencedColumns: ["id"]
          },
        ]
      }
      song_features: {
        Row: {
          body: string | null
          created_at: string
          dek: string | null
          ftp_city: string | null
          ftp_date: string | null
          ftp_venue: string | null
          headline: string | null
          id: string
          issue_number: number | null
          ltp_city: string | null
          ltp_date: string | null
          ltp_note: string | null
          ltp_venue: string | null
          published: boolean
          slug: string
          song_id: string | null
          spotlight: boolean
          stats_source_name: string | null
          stats_source_url: string | null
          times_played: number | null
          title: string
          updated_at: string
          week_of: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          dek?: string | null
          ftp_city?: string | null
          ftp_date?: string | null
          ftp_venue?: string | null
          headline?: string | null
          id?: string
          issue_number?: number | null
          ltp_city?: string | null
          ltp_date?: string | null
          ltp_note?: string | null
          ltp_venue?: string | null
          published?: boolean
          slug: string
          song_id?: string | null
          spotlight?: boolean
          stats_source_name?: string | null
          stats_source_url?: string | null
          times_played?: number | null
          title: string
          updated_at?: string
          week_of: string
        }
        Update: {
          body?: string | null
          created_at?: string
          dek?: string | null
          ftp_city?: string | null
          ftp_date?: string | null
          ftp_venue?: string | null
          headline?: string | null
          id?: string
          issue_number?: number | null
          ltp_city?: string | null
          ltp_date?: string | null
          ltp_note?: string | null
          ltp_venue?: string | null
          published?: boolean
          slug?: string
          song_id?: string | null
          spotlight?: boolean
          stats_source_name?: string | null
          stats_source_url?: string | null
          times_played?: number | null
          title?: string
          updated_at?: string
          week_of?: string
        }
        Relationships: [
          {
            foreignKeyName: "song_features_song_id_fkey"
            columns: ["song_id"]
            isOneToOne: false
            referencedRelation: "songs"
            referencedColumns: ["id"]
          },
        ]
      }
      songbook_entries: {
        Row: {
          created_at: string
          creator_id: string
          id: string
          setlist_id: string
          song_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          creator_id: string
          id?: string
          setlist_id: string
          song_id: string
        }
        Update: {
          created_at?: string
          creator_id?: string
          id?: string
          setlist_id?: string
          song_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "songbook_entries_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: false
            referencedRelation: "dispatch_recipients"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "songbook_entries_setlist_id_fkey"
            columns: ["setlist_id"]
            isOneToOne: false
            referencedRelation: "setlists"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "songbook_entries_song_id_fkey"
            columns: ["song_id"]
            isOneToOne: true
            referencedRelation: "songs"
            referencedColumns: ["id"]
          },
        ]
      }
      songs: {
        Row: {
          first_played: string | null
          id: string
          is_jam_vehicle: boolean | null
          last_played: string | null
          stats_source: string | null
          tags: string[] | null
          times_played: number | null
          title: string
          typical_set_position:
            | Database["public"]["Enums"]["set_position"]
            | null
        }
        ComputedFields: never
        Insert: {
          first_played?: string | null
          id?: string
          is_jam_vehicle?: boolean | null
          last_played?: string | null
          stats_source?: string | null
          tags?: string[] | null
          times_played?: number | null
          title: string
          typical_set_position?:
            | Database["public"]["Enums"]["set_position"]
            | null
        }
        Update: {
          first_played?: string | null
          id?: string
          is_jam_vehicle?: boolean | null
          last_played?: string | null
          stats_source?: string | null
          tags?: string[] | null
          times_played?: number | null
          title?: string
          typical_set_position?:
            | Database["public"]["Enums"]["set_position"]
            | null
        }
        Relationships: []
      }
      suppressed_emails: {
        Row: {
          created_at: string
          email: string
          id: string
          metadata: Json | null
          reason: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          metadata?: Json | null
          reason: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          metadata?: Json | null
          reason?: string
        }
        Relationships: []
      }
      tape_desk_dispatches: {
        Row: {
          dispatched_at: string
          github_status: number | null
          id: number
          issue_id: string
          note: string | null
          reason: string
        }
        ComputedFields: never
        Insert: {
          dispatched_at?: string
          github_status?: number | null
          id?: never
          issue_id: string
          note?: string | null
          reason: string
        }
        Update: {
          dispatched_at?: string
          github_status?: number | null
          id?: never
          issue_id?: string
          note?: string | null
          reason?: string
        }
        Relationships: [
          {
            foreignKeyName: "tape_desk_dispatches_issue_id_fkey"
            columns: ["issue_id"]
            isOneToOne: false
            referencedRelation: "playback_issues"
            referencedColumns: ["id"]
          },
        ]
      }
      tape_index: {
        Row: {
          duration_s: number | null
          file_name: string | null
          identifier: string
          is_default: boolean
          is_song_default: boolean
          match_score: number | null
          pin_issue: number | null
          pin_note: string | null
          pinned_by: string | null
          servers: string[]
          show_date: string
          song_id: string
          status: string
          title_on_tape: string | null
          track_url: string | null
          verified_at: string
        }
        ComputedFields: never
        Insert: {
          duration_s?: number | null
          file_name?: string | null
          identifier?: string
          is_default?: boolean
          is_song_default?: boolean
          match_score?: number | null
          pin_issue?: number | null
          pin_note?: string | null
          pinned_by?: string | null
          servers?: string[]
          show_date: string
          song_id: string
          status: string
          title_on_tape?: string | null
          track_url?: string | null
          verified_at?: string
        }
        Update: {
          duration_s?: number | null
          file_name?: string | null
          identifier?: string
          is_default?: boolean
          is_song_default?: boolean
          match_score?: number | null
          pin_issue?: number | null
          pin_note?: string | null
          pinned_by?: string | null
          servers?: string[]
          show_date?: string
          song_id?: string
          status?: string
          title_on_tape?: string | null
          track_url?: string | null
          verified_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tape_index_song_id_fkey"
            columns: ["song_id"]
            isOneToOne: false
            referencedRelation: "songs"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "dispatch_recipients"
            referencedColumns: ["user_id"]
          },
        ]
      }
      verified_tapes: {
        Row: {
          archive_url: string | null
          first_ok_at: string
          last_ok_at: string
          ok_count: number
          show_date: string | null
          song_id: string
          track_url: string
        }
        ComputedFields: never
        Insert: {
          archive_url?: string | null
          first_ok_at?: string
          last_ok_at?: string
          ok_count?: number
          show_date?: string | null
          song_id: string
          track_url: string
        }
        Update: {
          archive_url?: string | null
          first_ok_at?: string
          last_ok_at?: string
          ok_count?: number
          show_date?: string | null
          song_id?: string
          track_url?: string
        }
        Relationships: [
          {
            foreignKeyName: "verified_tapes_song_id_fkey"
            columns: ["song_id"]
            isOneToOne: false
            referencedRelation: "songs"
            referencedColumns: ["id"]
          },
        ]
      }
      visitor_attribution: {
        Row: {
          first_landing_path: string | null
          first_referrer: string | null
          first_seen_at: string
          first_source: string | null
          signed_up_at: string | null
          user_id: string | null
          visitor_id: string
        }
        ComputedFields: never
        Insert: {
          first_landing_path?: string | null
          first_referrer?: string | null
          first_seen_at?: string
          first_source?: string | null
          signed_up_at?: string | null
          user_id?: string | null
          visitor_id: string
        }
        Update: {
          first_landing_path?: string | null
          first_referrer?: string | null
          first_seen_at?: string
          first_source?: string | null
          signed_up_at?: string | null
          user_id?: string | null
          visitor_id?: string
        }
        Relationships: []
      }
      web_releases: {
        Row: {
          commit_sha: string
          id: string
          note: string | null
          published_at: string
        }
        ComputedFields: never
        Insert: {
          commit_sha: string
          id?: string
          note?: string | null
          published_at?: string
        }
        Update: {
          commit_sha?: string
          id?: string
          note?: string | null
          published_at?: string
        }
        Relationships: []
      }
      wizard_events: {
        Row: {
          created_at: string
          event_name: string
          id: string
          metadata: Json | null
          mode: string | null
          priority_id: string | null
          user_id: string | null
          vibe_ids: string[] | null
          visitor_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_name: string
          id?: string
          metadata?: Json | null
          mode?: string | null
          priority_id?: string | null
          user_id?: string | null
          vibe_ids?: string[] | null
          visitor_id?: string | null
        }
        Update: {
          created_at?: string
          event_name?: string
          id?: string
          metadata?: Json | null
          mode?: string | null
          priority_id?: string | null
          user_id?: string | null
          vibe_ids?: string[] | null
          visitor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "wizard_events_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "dispatch_recipients"
            referencedColumns: ["user_id"]
          },
        ]
      }
    }
    Views: {
      cosmic_charlie_song_frequency: {
        Row: {
          appearances: number | null
          distinct_audiences: number | null
          last_generated_at: string | null
          song_title: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      dispatch_recipients: {
        Row: {
          dispatch_unsubscribe_token: string | null
          display_name: string | null
          email: string | null
          user_id: string | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      admin_playback_issues: {
        Args: { p_include_closed?: boolean }
        Returns: {
          archive_url: string
          credited: number
          first_reported_at: string
          fix_note: string
          fixed_at: string
          followers: number
          id: string
          kind: string
          last_build_sha: string
          last_reported_at: string
          report_count: number
          setlist_id: string
          show_date: string
          song_id: string
          song_title: string
          status: string
          track_url: string
          verified_at: string
          verified_via: string
        }[]
      }
      claim_email_idempotency: {
        Args: {
          _key: string
          _recipient_email?: string
          _template_name?: string
        }
        Returns: boolean
      }
      cleanup_expired_drafts: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      community_fixes: {
        Args: { p_limit?: number }
        Returns: {
          credited: string[]
          issue_id: string
          show_date: string
          song_title: string
          verified_at: string
        }[]
      }
      delete_email: {
        Args: { message_id: number; queue_name: string }
        Returns: boolean
      }
      email_queue_dispatch: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      enqueue_email: {
        Args: { payload: Json; queue_name: string }
        Returns: number
      }
      ensure_dm_conversation: {
        Args: { _user_a: string; _user_b: string }
        Returns: string
      }
      ensure_favorite_song_setlist: {
        Args: { _user_id: string }
        Returns: string
      }
      follow_playback_issue: { Args: { p_issue_id: string }; Returns: boolean }
      get_admin_traffic_stats: {
        Args: Record<PropertyKey, never>
        Returns: {
          total_page_views: number
          total_unique: number
          unique_24h: number
          unique_30d: number
          unique_7d: number
        }[]
      }
      get_hero_spotlight: {
        Args: Record<PropertyKey, never>
        Returns: {
          setlist_id: string
          spotlight_date: string
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      increment_play_count: {
        Args: { _setlist_id: string }
        Returns: undefined
      }
      increment_upvote_count: {
        Args: { _setlist_id: string }
        Returns: undefined
      }
      is_conversation_member: {
        Args: { _conversation_id: string; _user_id: string }
        Returns: boolean
      }
      is_objectionable: { Args: { p_text: string }; Returns: boolean }
      is_setlist_collaborator: {
        Args: { _setlist_id: string; _user_id: string }
        Returns: boolean
      }
      is_setlist_owner: {
        Args: { _setlist_id: string; _user_id: string }
        Returns: boolean
      }
      is_setlist_public: { Args: { _setlist_id: string }; Returns: boolean }
      link_visitor_to_user: {
        Args: { _visitor_id: string }
        Returns: undefined
      }
      mark_ab_conversion: {
        Args: { p_user_id?: string; p_visitor_id: string }
        Returns: undefined
      }
      mark_fixed_tape_seen: { Args: { p_issue_id: string }; Returns: undefined }
      move_to_dlq: {
        Args: {
          dlq_name: string
          message_id: number
          payload: Json
          source_queue: string
        }
        Returns: number
      }
      my_fixed_tapes: {
        Args: Record<PropertyKey, never>
        Returns: {
          credit_ok: boolean
          issue_id: string
          show_date: string
          song_id: string
          song_title: string
          verified_at: string
        }[]
      }
      next_slots_to_check: {
        Args: { _limit?: number; _stale_days?: number }
        Returns: {
          archive_org_url: string
          slot_id: string
          song_title: string
        }[]
      }
      objectionable_terms: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      playback_archive_url_ok: { Args: { p_url: string }; Returns: boolean }
      playback_creditable_name: { Args: { p_name: string }; Returns: boolean }
      playback_track_matches_night: {
        Args: { p_date: string; p_url: string }
        Returns: boolean
      }
      playback_track_url_ok: { Args: { p_url: string }; Returns: boolean }
      read_email_batch: {
        Args: { batch_size: number; queue_name: string; vt: number }
        Returns: {
          message: Json
          msg_id: number
          read_ct: number
        }[]
      }
      recompute_setlist_playable_count: {
        Args: { _setlist_id: string }
        Returns: undefined
      }
      record_tape_ok: {
        Args: {
          p_archive_url: string
          p_show_date: string
          p_song_id: string
          p_track_url: string
        }
        Returns: undefined
      }
      refresh_admin_traffic_stats: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      report_playback_issue: {
        Args: {
          p_archive_url: string
          p_build_sha: string
          p_kind: string
          p_notify?: boolean
          p_setlist_id: string
          p_show_date: string
          p_song_id: string
          p_song_title: string
          p_track_url: string
        }
        Returns: string
      }
      send_featured_setlist_email_today: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      set_playback_credit: {
        Args: { p_credit: boolean; p_issue_id: string }
        Returns: boolean
      }
      set_playback_issue_status: {
        Args: { p_issue_id: string; p_note?: string; p_status: string }
        Returns: undefined
      }
      setlist_creator_is: {
        Args: { _creator_id: string; _setlist_id: string }
        Returns: boolean
      }
      setlist_has_share_token: {
        Args: { _setlist_id: string }
        Returns: boolean
      }
      slot_notes_text: { Args: { p_notes: string }; Returns: string }
      suggest_known_good_tape: {
        Args: {
          p_exclude_date: string
          p_exclude_track: string
          p_song_id: string
        }
        Returns: {
          archive_url: string
          show_date: string
          song_id: string
          song_title: string
          track_url: string
        }[]
      }
      tape_index_candidates: {
        Args: { p_limit?: number }
        Returns: {
          show_date: string
          song_id: string
          song_title: string
          stored_identifier: string
        }[]
      }
    }
    Enums: {
      app_role: "admin" | "moderator" | "user"
      changelog_tag: "fix" | "new" | "improved" | "beta"
      collaborator_role: "owner" | "editor" | "viewer"
      set_position: "opener" | "early" | "mid" | "late" | "closer" | "encore"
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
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
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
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
      app_role: ["admin", "moderator", "user"],
      changelog_tag: ["fix", "new", "improved", "beta"],
      collaborator_role: ["owner", "editor", "viewer"],
      set_position: ["opener", "early", "mid", "late", "closer", "encore"],
    },
  },
} as const
