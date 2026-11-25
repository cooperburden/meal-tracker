// Hand-written to match supabase/schema.sql. If the schema changes, update
// this alongside it (or swap in `supabase gen types typescript` output once
// the project is linked).
//
// `Relationships: []` on each table and empty `Views`/`Functions` on the
// schema are required to satisfy @supabase/postgrest-js's generic
// constraints — without them, `.select()` result types silently collapse to
// `never`.

export type Person = "Cooper" | "Tia";
export type WhoAte = "Cooper" | "Tia" | "Both";
export type ItemCategory = "entree" | "side";

export interface Database {
  public: {
    Tables: {
      users: {
        Row: {
          id: string;
          name: Person;
          password_hash: string;
        };
        Insert: {
          id?: string;
          name: Person;
          password_hash: string;
        };
        Update: Partial<Database["public"]["Tables"]["users"]["Insert"]>;
        Relationships: [];
      };
      restaurants: {
        Row: {
          id: string;
          name: string;
          photo_url: string | null;
        };
        Insert: {
          id?: string;
          name: string;
          photo_url?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["restaurants"]["Insert"]>;
        Relationships: [];
      };
      locations: {
        Row: {
          id: string;
          restaurant_id: string;
          address: string;
          lat: number;
          lng: number;
          google_place_id: string;
        };
        Insert: {
          id?: string;
          restaurant_id: string;
          address: string;
          lat: number;
          lng: number;
          google_place_id: string;
        };
        Update: Partial<Database["public"]["Tables"]["locations"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "locations_restaurant_id_fkey";
            columns: ["restaurant_id"];
            referencedRelation: "restaurants";
            referencedColumns: ["id"];
          },
        ];
      };
      item_master: {
        Row: {
          id: string;
          restaurant_id: string;
          category: ItemCategory;
          canonical_name: string;
          last_known_price: number | null;
        };
        Insert: {
          id?: string;
          restaurant_id: string;
          category: ItemCategory;
          canonical_name: string;
          last_known_price?: number | null;
        };
        Update: Partial<Database["public"]["Tables"]["item_master"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "item_master_restaurant_id_fkey";
            columns: ["restaurant_id"];
            referencedRelation: "restaurants";
            referencedColumns: ["id"];
          },
        ];
      };
      meals: {
        Row: {
          id: string;
          logged_by_user_id: string;
          location_id: string;
          date: string;
          who_ate: WhoAte;
          paid_by: Person | null;
          notes: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          logged_by_user_id: string;
          location_id: string;
          date?: string;
          who_ate: WhoAte;
          paid_by?: Person | null;
          notes?: string | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["meals"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "meals_location_id_fkey";
            columns: ["location_id"];
            referencedRelation: "locations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "meals_logged_by_user_id_fkey";
            columns: ["logged_by_user_id"];
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      meal_items: {
        Row: {
          id: string;
          meal_id: string;
          person: Person;
          category: ItemCategory;
          item_name: string;
          price: number | null;
          item_master_id: string | null;
        };
        Insert: {
          id?: string;
          meal_id: string;
          person: Person;
          category: ItemCategory;
          item_name: string;
          price?: number | null;
          item_master_id?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["meal_items"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "meal_items_meal_id_fkey";
            columns: ["meal_id"];
            referencedRelation: "meals";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "meal_items_item_master_id_fkey";
            columns: ["item_master_id"];
            referencedRelation: "item_master";
            referencedColumns: ["id"];
          },
        ];
      };
      meal_photos: {
        Row: {
          id: string;
          meal_id: string;
          photo_url: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          meal_id: string;
          photo_url: string;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["meal_photos"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "meal_photos_meal_id_fkey";
            columns: ["meal_id"];
            referencedRelation: "meals";
            referencedColumns: ["id"];
          },
        ];
      };
      home_locations: {
        Row: {
          id: string;
          name: string;
          lat: number;
          lng: number;
        };
        Insert: {
          id?: string;
          name: string;
          lat: number;
          lng: number;
        };
        Update: Partial<Database["public"]["Tables"]["home_locations"]["Insert"]>;
        Relationships: [];
      };
      home_meals: {
        Row: {
          id: string;
          home_location_id: string;
          logged_by_user_id: string;
          date: string;
          who_ate: WhoAte;
          notes: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          home_location_id: string;
          logged_by_user_id: string;
          date?: string;
          who_ate: WhoAte;
          notes?: string | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["home_meals"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "home_meals_home_location_id_fkey";
            columns: ["home_location_id"];
            referencedRelation: "home_locations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "home_meals_logged_by_user_id_fkey";
            columns: ["logged_by_user_id"];
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      home_meal_photos: {
        Row: {
          id: string;
          home_meal_id: string;
          photo_url: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          home_meal_id: string;
          photo_url: string;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["home_meal_photos"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "home_meal_photos_home_meal_id_fkey";
            columns: ["home_meal_id"];
            referencedRelation: "home_meals";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
