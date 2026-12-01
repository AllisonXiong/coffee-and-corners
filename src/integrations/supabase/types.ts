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
      brand_stores: {
        Row: {
          addr: string
          brand: string
          confidence: string
          coord_quality: string
          country: string
          country_code: string
          id: string
          lat: number
          lng: number
          name: string
          region: string
        }
        ComputedFields: never
        Insert: {
          addr: string
          brand?: string
          confidence: string
          coord_quality: string
          country?: string
          country_code?: string
          id: string
          lat: number
          lng: number
          name: string
          region: string
        }
        Update: {
          addr?: string
          brand?: string
          confidence?: string
          coord_quality?: string
          country?: string
          country_code?: string
          id?: string
          lat?: number
          lng?: number
          name?: string
          region?: string
        }
        Relationships: []
      }
      map_members: {
        Row: {
          created_at: string
          id: string
          letter: string
          map_id: string
          slot: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          letter: string
          map_id: string
          slot: number
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          letter?: string
          map_id?: string
          slot?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "map_members_map_id_fkey"
            columns: ["map_id"]
            isOneToOne: false
            referencedRelation: "maps"
            referencedColumns: ["id"]
          },
        ]
      }
      maps: {
        Row: {
          created_at: string
          created_by: string
          id: string
          invite_code: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          id?: string
          invite_code: string
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          invite_code?: string
        }
        Relationships: []
      }
      places: {
        Row: {
          address: string | null
          archived: boolean
          brand: string
          brand_store_id: string | null
          confidence: string | null
          country: string | null
          country_code: string | null
          country_en: string | null
          country_zh: string | null
          created_at: string
          created_by: string
          external_id: string | null
          google_place_id: string | null
          id: string
          kind: string
          lat: number
          lng: number
          map_id: string
          maps_url: string | null
          name: string
          name_en: string | null
          name_zh: string | null
          names_complete: boolean
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          archived?: boolean
          brand?: string
          brand_store_id?: string | null
          confidence?: string | null
          country?: string | null
          country_code?: string | null
          country_en?: string | null
          country_zh?: string | null
          created_at?: string
          created_by?: string
          external_id?: string | null
          google_place_id?: string | null
          id?: string
          kind: string
          lat: number
          lng: number
          map_id: string
          maps_url?: string | null
          name: string
          name_en?: string | null
          name_zh?: string | null
          names_complete?: boolean
        }
        Update: {
          address?: string | null
          archived?: boolean
          brand?: string
          brand_store_id?: string | null
          confidence?: string | null
          country?: string | null
          country_code?: string | null
          country_en?: string | null
          country_zh?: string | null
          created_at?: string
          created_by?: string
          external_id?: string | null
          google_place_id?: string | null
          id?: string
          kind?: string
          lat?: number
          lng?: number
          map_id?: string
          maps_url?: string | null
          name?: string
          name_en?: string | null
          name_zh?: string | null
          names_complete?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "places_brand_store_id_fkey"
            columns: ["brand_store_id"]
            isOneToOne: false
            referencedRelation: "brand_stores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "places_map_id_fkey"
            columns: ["map_id"]
            isOneToOne: false
            referencedRelation: "maps"
            referencedColumns: ["id"]
          },
        ]
      }
      places_search_limits: {
        Row: {
          requests: string[]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          requests?: string[]
          user_id: string
        }
        Update: {
          requests?: string[]
          user_id?: string
        }
        Relationships: []
      }
      visits: {
        Row: {
          id: string
          map_id: string
          note: string | null
          place_id: string
          updated_at: string
          user_id: string
          visited: boolean
          visited_on: string | null
        }
        ComputedFields: never
        Insert: {
          id?: string
          map_id: string
          note?: string | null
          place_id: string
          updated_at?: string
          user_id?: string
          visited?: boolean
          visited_on?: string | null
        }
        Update: {
          id?: string
          map_id?: string
          note?: string | null
          place_id?: string
          updated_at?: string
          user_id?: string
          visited?: boolean
          visited_on?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "visits_place_id_map_id_fkey"
            columns: ["place_id", "map_id"]
            isOneToOne: false
            referencedRelation: "places"
            referencedColumns: ["id", "map_id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      consume_places_search_request: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      create_map: { Args: { _letter: string }; Returns: string }
      ensure_brand_store_place: {
        Args: { _map_id: string; _store_id: string }
        Returns: string
      }
      is_map_member: { Args: { _map_id: string }; Returns: boolean }
      join_map: { Args: { _code: string; _letter: string }; Returns: string }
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
    Enums: {},
  },
} as const
