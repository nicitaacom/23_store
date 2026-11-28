export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "13.0.4"
  }
  public: {
    Tables: {
      "23_categories": {
        Row: {
          id: string
          name: string
          parent_id: string | null
        }
        Insert: {
          id?: string
          name: string
          parent_id?: string | null
        }
        Update: {
          id?: string
          name?: string
          parent_id?: string | null
        }
        Relationships: []
      }
      "23_category_views": {
        Row: {
          id: string
          created_at: string
          user_id: string
          category_id: string
          view_count: number
          last_viewed_at: string
        }
        Insert: {
          id?: string
          created_at?: string
          user_id: string
          category_id: string
          view_count?: number
          last_viewed_at?: string
        }
        Update: {
          id?: string
          created_at?: string
          user_id?: string
          category_id?: string
          view_count?: number
          last_viewed_at?: string
        }
        Relationships: []
      }
      "23_messages": {
        Row: {
          body: string
          created_at: string
          id: string
          images: string[] | null
          seen: boolean
          sender_avatar_url: string | null
          sender_id: string
          sender_username: string
          ticket_id: string
        }
        Insert: {
          body: string
          created_at?: string
          id?: string
          images?: string[] | null
          seen?: boolean
          sender_avatar_url?: string | null
          sender_id: string
          sender_username: string
          ticket_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          images?: string[] | null
          seen?: boolean
          sender_avatar_url?: string | null
          sender_id?: string
          sender_username?: string
          ticket_id?: string
        }
        Relationships: []
      }
      "23_personalized_designs": {
        Row: {
          id: string
          created_at: string
          user_id: string
          owner_id: string
          product_id: string
          variant_id: string | null
          source_url: string
          source_width_px: number
          source_height_px: number
          print_width_mm: number
          print_height_mm: number
          placement: Json
          effective_dpi: number
          status: string
        }
        Insert: {
          id?: string
          created_at?: string
          user_id: string
          owner_id: string
          product_id: string
          variant_id?: string | null
          source_url: string
          source_width_px: number
          source_height_px: number
          print_width_mm: number
          print_height_mm: number
          placement?: Json
          effective_dpi: number
          status?: string
        }
        Update: {
          variant_id?: string | null
          placement?: Json
          effective_dpi?: number
          status?: string
        }
        Relationships: []
      }
      "23_products": {
        Row: {
          ai_price_baseline: number | null
          ai_pricing_enabled: boolean
          created_at: string
          id: string
          img_url: string[]
          on_stock: number
          owner_id: string
          price: number
          price_id: string
          translations: Json
          variants: Json | null
          category_id: string | null
          replanishment_requests_count: number
          personalization: Json | null
        }
        Insert: {
          ai_price_baseline?: number | null
          ai_pricing_enabled?: boolean
          created_at?: string
          id: string
          img_url: string[]
          on_stock: number
          owner_id: string
          price: number
          price_id: string
          translations: Json
          variants?: Json | null
          category_id?: string | null
          replanishment_requests_count?: number
          personalization?: Json | null
        }
        Update: {
          ai_price_baseline?: number | null
          ai_pricing_enabled?: boolean
          created_at?: string
          id?: string
          img_url?: string[]
          on_stock?: number
          owner_id?: string
          price?: number
          price_id?: string
          translations?: Json
          variants?: Json | null
          category_id?: string | null
          replanishment_requests_count?: number
          personalization?: Json | null
        }
        Relationships: []
      }
      "23_ai_price_proposals": {
        Row: {
          baseline_price: number
          created_at: string
          current_price: number
          id: string
          owner_id: string
          product_id: string
          product_name: string
          proposed_price: number
          proposed_variants: Json | null
          reasoning: string
          reviewed_at: string | null
          run_id: string
          status: string
        }
        Insert: {
          baseline_price: number
          created_at?: string
          current_price: number
          id?: string
          owner_id: string
          product_id: string
          product_name: string
          proposed_price: number
          proposed_variants?: Json | null
          reasoning: string
          reviewed_at?: string | null
          run_id: string
          status?: string
        }
        Update: {
          baseline_price?: number
          created_at?: string
          current_price?: number
          id?: string
          owner_id?: string
          product_id?: string
          product_name?: string
          proposed_price?: number
          proposed_variants?: Json | null
          reasoning?: string
          reviewed_at?: string | null
          run_id?: string
          status?: string
        }
        Relationships: []
      }
      "23_ai_price_runs": {
        Row: {
          completed_at: string | null
          eligible_count: number
          error: string | null
          id: string
          model: string
          openai_response_id: string | null
          proposal_count: number
          sources: Json
          started_at: string
          status: string
          week_key: string
        }
        Insert: {
          completed_at?: string | null
          eligible_count?: number
          error?: string | null
          id?: string
          model?: string
          openai_response_id?: string | null
          proposal_count?: number
          sources?: Json
          started_at?: string
          status?: string
          week_key: string
        }
        Update: {
          completed_at?: string | null
          eligible_count?: number
          error?: string | null
          id?: string
          model?: string
          openai_response_id?: string | null
          proposal_count?: number
          sources?: Json
          started_at?: string
          status?: string
          week_key?: string
        }
        Relationships: []
      }
      "23_tickets": {
        Row: {
          created_at: string
          id: string
          is_open: boolean
          last_message_body: string
          owner_avatar_url: string | null
          owner_id: string
          owner_username: string
          rate: number | null
        }
        Insert: {
          created_at?: string
          id: string
          is_open?: boolean
          last_message_body?: string
          owner_avatar_url?: string | null
          owner_id: string
          owner_username: string
          rate?: number | null
        }
        Update: {
          created_at?: string
          id?: string
          is_open?: boolean
          last_message_body?: string
          owner_avatar_url?: string | null
          owner_id?: string
          owner_username?: string
          rate?: number | null
        }
        Relationships: []
      }
      "23_users": {
        Row: {
          ai_pricing_enabled: boolean
          avatar_url: string | null
          created_at: string
          email: string
          email_confirmed_at: string | null
          id: string
          password_reset_required: boolean
          preferred_language: string | null
          providers: string[] | null
          roles: string[]
          username: string
        }
        Insert: {
          ai_pricing_enabled?: boolean
          avatar_url?: string | null
          created_at?: string
          email: string
          email_confirmed_at?: string | null
          id: string
          password_reset_required?: boolean
          preferred_language?: string | null
          providers?: string[] | null
          roles?: string[]
          username: string
        }
        Update: {
          ai_pricing_enabled?: boolean
          avatar_url?: string | null
          created_at?: string
          email?: string
          email_confirmed_at?: string | null
          id?: string
          password_reset_required?: boolean
          preferred_language?: string | null
          providers?: string[] | null
          roles?: string[]
          username?: string
        }
        Relationships: []
      }
      "23_users_cart": {
        Row: {
          cart_products: Json
          created_at: string
          id: string
        }
        Insert: {
          cart_products?: Json
          created_at?: string
          id: string
        }
        Update: {
          cart_products?: Json
          created_at?: string
          id?: string
        }
        Relationships: []
      }
      "23_version_email_deliveries": {
        Row: {
          id: string
          version: string
          email: string
          status: Database["public"]["Enums"]["23_version_email_status"]
          first_attempt_at: string | null
          sent_at: string | null
        }
        Insert: {
          id?: string
          version: string
          email: string
          status?: Database["public"]["Enums"]["23_version_email_status"]
          first_attempt_at?: string | null
          sent_at?: string | null
        }
        Update: Partial<Database["public"]["Tables"]["23_version_email_deliveries"]["Insert"]>
        Relationships: []
      }
      "23_versions": {
        Row: { version: string; started_at: string; applied_at: string | null }
        Insert: { version: string; started_at?: string; applied_at?: string | null }
        Update: Partial<Database["public"]["Tables"]["23_versions"]["Insert"]>
        Relationships: []
      }
      "23_buying_flow_events": {
        Row: {
          checkout_kind: string | null
          created_at: string
          event: string
          id: string
          locale: string | null
          product_id: string | null
          results_count: number | null
          search_query: string | null
          session_id: string
          url: string
          user_id: string
        }
        Insert: {
          checkout_kind?: string | null
          created_at?: string
          event: string
          id?: string
          locale?: string | null
          product_id?: string | null
          results_count?: number | null
          search_query?: string | null
          session_id: string
          url: string
          user_id: string
        }
        Update: {
          checkout_kind?: string | null
          created_at?: string
          event?: string
          id?: string
          locale?: string | null
          product_id?: string | null
          results_count?: number | null
          search_query?: string | null
          session_id?: string
          url?: string
          user_id?: string
        }
        Relationships: []
      }
      utm_stats: {
        Row: {
          id: string
          created_at: string
          user_agent: string | null
          user_id: string
          source: string | null
          medium: string | null
          campaign: string | null
          url: string | null
          country_code: string | null
          country: string | null
          region: string | null
          city: string | null
        }
        Insert: {
          id?: string
          created_at?: string
          user_agent?: string | null
          user_id: string
          source?: string | null
          medium?: string | null
          campaign?: string | null
          url?: string | null
          country_code?: string | null
          country?: string | null
          region?: string | null
          city?: string | null
        }
        Update: {
          id?: string
          created_at?: string
          user_agent?: string | null
          user_id?: string
          source?: string | null
          medium?: string | null
          campaign?: string | null
          url?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      execute_any_sql: { Args: { query: string }; Returns: undefined }
      get_all_table_names: { Args: Record<string, never>; Returns: { table_name: string }[] }
      "23_storage_usage": { Args: Record<string, never>; Returns: Json }
      "23_storage_update_references": {
        Args: { table_name: string; row_key: Json; before_values: Json; after_values: Json }
        Returns: boolean
      }
      "23_storage_guest_file_referenced": { Args: { candidate_urls: string[] }; Returns: boolean }

      // product likes/ratings counter RPCs (see dev_readme-supbase-sql.md)
      increment_product_likes: {
        Args: { p_id: string; delta: number }
        Returns: number
      }
      add_product_rating: {
        Args: { p_id: string; stars: number }
        Returns: unknown
      }
      increment_category_view: {
        Args: { p_user_id: string; p_category_id: string; p_delta?: number }
        Returns: undefined
      }
      increment_product_replanishment_requests: {
        Args: { p_id: string }
        Returns: number
      }
      approve_ai_price_proposal: {
        Args: {
          p_new_price_id: string
          p_proposal_id: string
        }
        Returns: Json
      }
    }
    Enums: {
      "23_version_email_status": "pending" | "sent"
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
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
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
  DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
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
  DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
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
  PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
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
    Enums: { "23_version_email_status": ["pending", "sent"] },
  },
} as const
