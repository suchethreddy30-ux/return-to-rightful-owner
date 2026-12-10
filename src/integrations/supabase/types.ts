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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      app_settings: {
        Row: {
          demo_mode: boolean
          id: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          demo_mode?: boolean
          id?: boolean
          updated_at?: string
        }
        Update: {
          demo_mode?: boolean
          id?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      claim_answers: {
        Row: {
          answer: string | null
          claim_id: string
          created_at: string
          id: string
          is_demo: boolean
          position: number
          question: string
        }
        ComputedFields: never
        Insert: {
          answer?: string | null
          claim_id: string
          created_at?: string
          id?: string
          is_demo?: boolean
          position?: number
          question: string
        }
        Update: {
          answer?: string | null
          claim_id?: string
          created_at?: string
          id?: string
          is_demo?: boolean
          position?: number
          question?: string
        }
        Relationships: [
          {
            foreignKeyName: "claim_answers_claim_id_fkey"
            columns: ["claim_id"]
            isOneToOne: false
            referencedRelation: "claims"
            referencedColumns: ["id"]
          },
        ]
      }
      claims: {
        Row: {
          admin_approved_by: string | null
          approved_by: string | null
          check_summary: string | null
          check_verdict: string | null
          claimant_id: string
          created_at: string
          found_item_id: string
          id: string
          is_demo: boolean
          match_id: string | null
          needs_admin_approval: boolean
          status: Database["public"]["Enums"]["claim_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          admin_approved_by?: string | null
          approved_by?: string | null
          check_summary?: string | null
          check_verdict?: string | null
          claimant_id: string
          created_at?: string
          found_item_id: string
          id?: string
          is_demo?: boolean
          match_id?: string | null
          needs_admin_approval?: boolean
          status?: Database["public"]["Enums"]["claim_status"]
          updated_at?: string
        }
        Update: {
          admin_approved_by?: string | null
          approved_by?: string | null
          check_summary?: string | null
          check_verdict?: string | null
          claimant_id?: string
          created_at?: string
          found_item_id?: string
          id?: string
          is_demo?: boolean
          match_id?: string | null
          needs_admin_approval?: boolean
          status?: Database["public"]["Enums"]["claim_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "claims_admin_approved_by_fkey"
            columns: ["admin_approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "claims_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "claims_claimant_id_fkey"
            columns: ["claimant_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "claims_found_item_id_fkey"
            columns: ["found_item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "claims_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
        ]
      }
      custody_events: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          from_desk_id: string | null
          from_status: Database["public"]["Enums"]["item_status"] | null
          id: string
          is_demo: boolean
          item_id: string
          note: string | null
          to_desk_id: string | null
          to_status: Database["public"]["Enums"]["item_status"] | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          from_desk_id?: string | null
          from_status?: Database["public"]["Enums"]["item_status"] | null
          id?: string
          is_demo?: boolean
          item_id: string
          note?: string | null
          to_desk_id?: string | null
          to_status?: Database["public"]["Enums"]["item_status"] | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          from_desk_id?: string | null
          from_status?: Database["public"]["Enums"]["item_status"] | null
          id?: string
          is_demo?: boolean
          item_id?: string
          note?: string | null
          to_desk_id?: string | null
          to_status?: Database["public"]["Enums"]["item_status"] | null
        }
        Relationships: [
          {
            foreignKeyName: "custody_events_from_desk_id_fkey"
            columns: ["from_desk_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "custody_events_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "custody_events_to_desk_id_fkey"
            columns: ["to_desk_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      disputes: {
        Row: {
          claim_id: string
          created_at: string
          id: string
          is_demo: boolean
          raised_by: string
          reason: string
          resolution: string | null
          resolved_at: string | null
          resolved_by: string | null
          status: Database["public"]["Enums"]["dispute_status"]
        }
        ComputedFields: never
        Insert: {
          claim_id: string
          created_at?: string
          id?: string
          is_demo?: boolean
          raised_by: string
          reason: string
          resolution?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: Database["public"]["Enums"]["dispute_status"]
        }
        Update: {
          claim_id?: string
          created_at?: string
          id?: string
          is_demo?: boolean
          raised_by?: string
          reason?: string
          resolution?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: Database["public"]["Enums"]["dispute_status"]
        }
        Relationships: [
          {
            foreignKeyName: "disputes_claim_id_fkey"
            columns: ["claim_id"]
            isOneToOne: false
            referencedRelation: "claims"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "disputes_raised_by_fkey"
            columns: ["raised_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "disputes_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      item_photos: {
        Row: {
          created_at: string
          id: string
          is_demo: boolean
          item_id: string
          safe_to_show: boolean
          storage_path: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_demo?: boolean
          item_id: string
          safe_to_show?: boolean
          storage_path: string
        }
        Update: {
          created_at?: string
          id?: string
          is_demo?: boolean
          item_id?: string
          safe_to_show?: boolean
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "item_photos_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
        ]
      }
      item_private: {
        Row: {
          contents: string | null
          exact_spot: string | null
          identifying_marks: string | null
          is_demo: boolean
          item_id: string
          serial_number: string | null
        }
        ComputedFields: never
        Insert: {
          contents?: string | null
          exact_spot?: string | null
          identifying_marks?: string | null
          is_demo?: boolean
          item_id: string
          serial_number?: string | null
        }
        Update: {
          contents?: string | null
          exact_spot?: string | null
          identifying_marks?: string | null
          is_demo?: boolean
          item_id?: string
          serial_number?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "item_private_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: true
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
        ]
      }
      items: {
        Row: {
          area_id: string | null
          category: Database["public"]["Enums"]["item_category"]
          colour: string | null
          created_at: string
          desk_id: string | null
          happened_on: string
          high_value: boolean
          id: string
          is_demo: boolean
          kind: Database["public"]["Enums"]["item_kind"]
          last_actor_id: string | null
          reporter_id: string
          status: Database["public"]["Enums"]["item_status"]
          tag_no: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          area_id?: string | null
          category?: Database["public"]["Enums"]["item_category"]
          colour?: string | null
          created_at?: string
          desk_id?: string | null
          happened_on?: string
          high_value?: boolean
          id?: string
          is_demo?: boolean
          kind: Database["public"]["Enums"]["item_kind"]
          last_actor_id?: string | null
          reporter_id: string
          status?: Database["public"]["Enums"]["item_status"]
          tag_no?: string
          title: string
          updated_at?: string
        }
        Update: {
          area_id?: string | null
          category?: Database["public"]["Enums"]["item_category"]
          colour?: string | null
          created_at?: string
          desk_id?: string | null
          happened_on?: string
          high_value?: boolean
          id?: string
          is_demo?: boolean
          kind?: Database["public"]["Enums"]["item_kind"]
          last_actor_id?: string | null
          reporter_id?: string
          status?: Database["public"]["Enums"]["item_status"]
          tag_no?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "items_area_id_fkey"
            columns: ["area_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "items_desk_id_fkey"
            columns: ["desk_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "items_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      locations: {
        Row: {
          created_at: string
          id: string
          is_demo: boolean
          kind: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_demo?: boolean
          kind?: string
          name: string
        }
        Update: {
          created_at?: string
          id?: string
          is_demo?: boolean
          kind?: string
          name?: string
        }
        Relationships: []
      }
      matches: {
        Row: {
          created_at: string
          found_item_id: string
          id: string
          is_demo: boolean
          lost_item_id: string
          reasons: string[]
          score: number
          status: Database["public"]["Enums"]["match_status"]
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          found_item_id: string
          id?: string
          is_demo?: boolean
          lost_item_id: string
          reasons?: string[]
          score: number
          status?: Database["public"]["Enums"]["match_status"]
        }
        Update: {
          created_at?: string
          found_item_id?: string
          id?: string
          is_demo?: boolean
          lost_item_id?: string
          reasons?: string[]
          score?: number
          status?: Database["public"]["Enums"]["match_status"]
        }
        Relationships: [
          {
            foreignKeyName: "matches_found_item_id_fkey"
            columns: ["found_item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_lost_item_id_fkey"
            columns: ["lost_item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
        ]
      }
      pickup_codes: {
        Row: {
          claim_id: string
          code_hash: string
          created_at: string
          expires_at: string
          id: string
          is_demo: boolean
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          claim_id: string
          code_hash: string
          created_at?: string
          expires_at: string
          id?: string
          is_demo?: boolean
          used_at?: string | null
        }
        Update: {
          claim_id?: string
          code_hash?: string
          created_at?: string
          expires_at?: string
          id?: string
          is_demo?: boolean
          used_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pickup_codes_claim_id_fkey"
            columns: ["claim_id"]
            isOneToOne: true
            referencedRelation: "claims"
            referencedColumns: ["id"]
          },
        ]
      }
      profile_private: {
        Row: {
          contact_email: string | null
          face_photo_path: string | null
          is_demo: boolean
          phone: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          contact_email?: string | null
          face_photo_path?: string | null
          is_demo?: boolean
          phone?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          contact_email?: string | null
          face_photo_path?: string | null
          is_demo?: boolean
          phone?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profile_private_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          campus: string | null
          created_at: string
          demo_key: string | null
          display_name: string
          id: string
          is_demo: boolean
        }
        ComputedFields: never
        Insert: {
          campus?: string | null
          created_at?: string
          demo_key?: string | null
          display_name?: string
          id: string
          is_demo?: boolean
        }
        Update: {
          campus?: string | null
          created_at?: string
          demo_key?: string | null
          display_name?: string
          id?: string
          is_demo?: boolean
        }
        Relationships: []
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
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_demo_user: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_staff: { Args: Record<PropertyKey, never>; Returns: boolean }
      reset_demo_data: { Args: Record<PropertyKey, never>; Returns: undefined }
    }
    Enums: {
      app_role: "user" | "mediator" | "admin"
      claim_status:
        | "awaiting_answers"
        | "in_review"
        | "approved"
        | "ready_for_pickup"
        | "collected"
        | "rejected"
        | "disputed"
      dispute_status: "open" | "resolved"
      item_category:
        | "bag"
        | "electronics"
        | "clothing"
        | "keys"
        | "id_card"
        | "valuable"
        | "book"
        | "bottle"
        | "other"
      item_kind: "lost" | "found"
      item_status:
        | "reported"
        | "deposited"
        | "matched"
        | "verifying"
        | "approved"
        | "ready_for_pickup"
        | "closed"
        | "disputed"
      match_status: "suggested" | "confirmed" | "rejected"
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
      app_role: ["user", "mediator", "admin"],
      claim_status: [
        "awaiting_answers",
        "in_review",
        "approved",
        "ready_for_pickup",
        "collected",
        "rejected",
        "disputed",
      ],
      dispute_status: ["open", "resolved"],
      item_category: [
        "bag",
        "electronics",
        "clothing",
        "keys",
        "id_card",
        "valuable",
        "book",
        "bottle",
        "other",
      ],
      item_kind: ["lost", "found"],
      item_status: [
        "reported",
        "deposited",
        "matched",
        "verifying",
        "approved",
        "ready_for_pickup",
        "closed",
        "disputed",
      ],
      match_status: ["suggested", "confirmed", "rejected"],
    },
  },
} as const
